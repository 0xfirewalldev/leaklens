import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { scanText } from "../core/scan";
import { RULE_COUNT } from "../core/rules";
import type { Severity } from "../core/types";
import { SEVERITY_ORDER } from "../core/types";

const VERSION = "0.1.0";

const SKIP_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "dist-cli",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".output",
  ".svelte-kit",
  ".astro",
  "coverage",
  ".turbo",
  ".cache",
  ".parcel-cache",
  "__pycache__",
  ".venv",
  "venv",
  ".mypy_cache",
  "target",
  "vendor",
  "Pods",
  ".idea",
  ".vscode",
]);

const SKIP_FILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "composer.lock",
  "Cargo.lock",
]);

const BINARY_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".bmp",
  ".pdf", ".zip", ".gz", ".tgz", ".bz2", ".7z", ".rar", ".tar",
  ".mp3", ".mp4", ".mov", ".avi", ".wav", ".webm",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".so", ".dylib", ".dll", ".exe", ".bin", ".wasm",
  ".class", ".jar", ".pyc", ".o", ".a", ".node",
  ".sqlite", ".db",
]);

const COLORS = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
};

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "CRITICAL",
  high: "HIGH",
  medium: "MEDIUM",
  low: "LOW",
};

interface Options {
  paths: string[];
  json: boolean;
  failOn: Severity | "none";
  maxSizeKb: number;
  quiet: boolean;
  color: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    paths: [],
    json: false,
    failOn: "critical",
    maxSizeKb: 1024,
    quiet: false,
    color: process.stdout.isTTY === true && !process.env.NO_COLOR,
    help: false,
  };

  for (const arg of argv) {
    if (arg === "--json") options.json = true;
    else if (arg === "--quiet" || arg === "-q") options.quiet = true;
    else if (arg === "--no-color") options.color = false;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg.startsWith("--fail-on=")) {
      const value = arg.slice("--fail-on=".length) as Severity | "none";
      if (value !== "none" && !SEVERITY_ORDER.includes(value)) {
        throw new Error(`--fail-on must be one of: none, ${SEVERITY_ORDER.join(", ")}`);
      }
      options.failOn = value;
    } else if (arg.startsWith("--max-size=")) {
      const kb = Number(arg.slice("--max-size=".length));
      if (!Number.isFinite(kb) || kb <= 0) throw new Error("--max-size must be a positive number of KB");
      options.maxSizeKb = kb;
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      options.paths.push(arg);
    }
  }

  if (options.paths.length === 0) options.paths.push(".");
  return options;
}

function paint(text: string, color: string, enabled: boolean): string {
  return enabled ? `${color}${text}${COLORS.reset}` : text;
}

interface FileTarget {
  path: string;
  display: string;
  size: number;
}

function collect(target: string, maxBytes: number, out: FileTarget[], root: string, depth = 0): void {
  if (depth > 24) return;
  let stats;
  try {
    stats = statSync(target);
  } catch {
    return;
  }

  if (stats.isDirectory()) {
    const base = target.split(sep).pop() ?? target;
    if (SKIP_DIRS.has(base)) return;
    let entries: string[];
    try {
      entries = readdirSync(target);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      collect(join(target, entry), maxBytes, out, root, depth + 1);
    }
    return;
  }

  if (!stats.isFile()) return;
  const name = target.split(sep).pop() ?? target;
  if (SKIP_FILES.has(name)) return;
  if (BINARY_EXT.has(extname(name).toLowerCase())) return;
  if (stats.size > maxBytes) return;

  out.push({
    path: target,
    display: relative(root, target) || name,
    size: stats.size,
  });
}

function looksBinary(buffer: Buffer): boolean {
  const limit = Math.min(buffer.length, 8000);
  for (let i = 0; i < limit; i += 1) {
    if (buffer[i] === 0) return true;
  }
  return false;
}

interface FileFinding {
  file: string;
  line: number;
  ruleId: string;
  ruleName: string;
  severity: Severity;
  match: string;
  snippet: string;
  remediation: string;
}

function run(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 2;
  }

  if (options.help) {
    process.stdout.write(helpText());
    return 0;
  }

  const root = process.cwd();
  const maxBytes = options.maxSizeKb * 1024;
  const targets: FileTarget[] = [];
  for (const path of options.paths) collect(resolve(path), maxBytes, targets, root);

  const findings: FileFinding[] = [];
  let scanned = 0;
  let skipped = 0;
  let bytes = 0;
  const started = Date.now();

  for (const target of targets) {
    let buffer: Buffer;
    try {
      buffer = readFileSync(target.path);
    } catch {
      skipped += 1;
      continue;
    }
    if (looksBinary(buffer)) {
      skipped += 1;
      continue;
    }
    scanned += 1;
    bytes += target.size;

    const result = scanText(buffer.toString("utf8"));
    for (const finding of result.findings) {
      findings.push({
        file: target.display,
        line: finding.line,
        ruleId: finding.ruleId,
        ruleName: finding.ruleName,
        severity: finding.severity,
        match: finding.match,
        snippet: finding.snippet,
        remediation: finding.remediation,
      });
    }
  }

  const elapsed = Date.now() - started;
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const finding of findings) counts[finding.severity] += 1;

  const failOnRank = options.failOn === "none" ? -1 : SEVERITY_ORDER.indexOf(options.failOn);
  const failure = failOnRank >= 0 && findings.some((f) => SEVERITY_ORDER.indexOf(f.severity) <= failOnRank);

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          version: VERSION,
          filesScanned: scanned,
          filesSkipped: skipped,
          bytes,
          ms: elapsed,
          counts,
          findings,
          failed: failure,
        },
        null,
        2,
      )}\n`,
    );
    return failure ? 1 : 0;
  }

  const color = options.color;
  const lines: string[] = [];

  if (!options.quiet) {
    lines.push(
      `${paint("leaklens", COLORS.bold + COLORS.cyan, color)} ${paint(`v${VERSION}`, COLORS.dim, color)} ${paint(
        `· ${RULE_COUNT} detectors · ${scanned} files · ${(bytes / 1024).toFixed(1)} KB · ${elapsed}ms`,
        COLORS.dim,
        color,
      )}`,
    );
    lines.push("");
  }

  const sorted = [...findings].sort(
    (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.file.localeCompare(b.file),
  );

  let currentFile = "";
  for (const finding of sorted) {
    if (finding.file !== currentFile) {
      currentFile = finding.file;
      lines.push(paint(finding.file, COLORS.bold, color));
    }
    const sevColor =
      finding.severity === "critical"
        ? COLORS.red
        : finding.severity === "high"
          ? COLORS.yellow
          : finding.severity === "medium"
            ? COLORS.blue
            : COLORS.magenta;
    lines.push(
      `  ${paint(SEVERITY_LABEL[finding.severity].padEnd(9), sevColor, color)} ${finding.ruleName.padEnd(32)} ${paint(
        `:${finding.line}`,
        COLORS.dim,
        color,
      )} ${paint(finding.match, COLORS.dim, color)}`,
    );
    if (options.quiet) continue;
    lines.push(`  ${paint(`└ ${finding.remediation}`, COLORS.dim, color)}`);
    lines.push(`  ${paint(`${finding.snippet.trim().slice(0, 140)}`, COLORS.dim, color)}`);
  }

  if (findings.length === 0) {
    lines.push(`${paint("✓", COLORS.green, color)} no credentials found in ${scanned} files.`);
  } else {
    lines.push("");
    const parts = SEVERITY_ORDER.filter((s) => counts[s] > 0).map(
      (s) =>
        `${paint(String(counts[s]), COLORS.bold, color)} ${
          s === "critical" ? paint("critical", COLORS.red, color) : s
        }`,
    );
    lines.push(
      `${paint(String(findings.length), COLORS.bold, color)} finding${findings.length === 1 ? "" : "s"} · ${parts.join(" · ")}`,
    );
    lines.push(
      paint(
        failure
          ? `fail-on=${options.failOn} → exit 1`
          : `nothing at or above ${options.failOn} → exit 0`,
        COLORS.dim,
        color,
      ),
    );
  }

  process.stdout.write(`${lines.join("\n")}\n`);
  return failure ? 1 : 0;
}

function helpText(): string {
  return `leaklens v${VERSION} — zero-upload secret scanner

Usage
  leaklens [paths...] [options]

Options
  --json               Machine-readable output
  --fail-on=<sev>      Exit 1 on findings at/above: critical (default) | high | medium | low | none
  --max-size=<kb>      Skip files larger than this (default 1024)
  --quiet, -q          Findings only, no remediation or snippets
  --no-color           Disable ANSI colour
  --help, -h           Show this help

Examples
  leaklens .                      scan the current directory
  leaklens .env src/ --quiet      scan specific paths
  leaklens . --json > report.json
  leaklens . --fail-on=high       strict CI gate

Exit codes
  0  no findings at or above --fail-on
  1  findings at or above --fail-on
  2  bad arguments

${RULE_COUNT} detectors. No file contents leave the machine.
`;
}

process.exitCode = run(process.argv.slice(2));
