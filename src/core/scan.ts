import { RULES } from "./rules";
import { shannonEntropy } from "./entropy";
import type { Finding, Rule, ScanResult, ScanSummary, Severity } from "./types";
import { SEVERITY_ORDER } from "./types";

const MAX_FINDINGS = 250;
const MAX_MATCHES_PER_RULE = 200;

/** Values that are obviously placeholders, not credentials. */
const PLACEHOLDER_PATTERNS = [
  /example/i,
  /x{4,}/i,
  /your[_-]?(?:api[_-]?)?(?:key|token|secret|password|pwd)/i,
  /change[_-]?me/i,
  /placeholder/i,
  /redacted/i,
  /\bdummy\b/i,
  /\bfake\b/i,
  /\bsample\b/i,
  /\bprocess\.env\b/i,
  /^\$\{?[A-Z_][A-Z0-9_]*\}?$/, // $VAR / ${VAR}
  /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\}?$/, // ENV_VAR_NAME (must contain an underscore)
  /^[.\-_*x]+$/i,
];

const WEIGHT: Record<Severity, number> = {
  critical: 34,
  high: 16,
  medium: 6,
  low: 2,
};

const CONFIDENCE: Record<Severity, number> = {
  critical: 0.97,
  high: 0.9,
  medium: 0.75,
  low: 0.55,
};

export function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

/** Keep a recognisable prefix and suffix, mask the middle. */
export function redactSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 8) {
    return "•".repeat(Math.max(4, trimmed.length));
  }
  const visible = Math.min(4, Math.floor(trimmed.length / 4));
  const masked = "•".repeat(Math.min(16, Math.max(4, trimmed.length - visible * 2)));
  return `${trimmed.slice(0, visible)}${masked}${trimmed.slice(-visible)}`;
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

/** Line number (1-based) containing a character offset. */
function lineOf(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

function maskLine(line: string, localStart: number, localEnd: number): string {
  const before = line.slice(0, Math.max(0, localStart));
  const secret = line.slice(Math.max(0, localStart), Math.max(0, localEnd));
  const after = line.slice(Math.max(0, localEnd));
  return `${before}${redactSecret(secret)}${after}`;
}

function compile(rule: Rule): RegExp {
  const flags = new Set((rule.flags ?? "").split("").filter(Boolean));
  flags.add("g");
  flags.add("d"); // enables match indices for exact capture-group offsets
  return new RegExp(rule.pattern, [...flags].join(""));
}

interface Candidate {
  finding: Finding;
  start: number;
  end: number;
  raw: string;
}

function gradeFor(score: number): ScanSummary["grade"] {
  if (score >= 80) return "F";
  if (score >= 55) return "D";
  if (score >= 30) return "C";
  if (score >= 10) return "B";
  return "A";
}

export interface ScanOptions {
  /** Skip these rule ids (useful for allowlisting a known-safe pattern). */
  ignoreRules?: string[];
}

/**
 * Scan arbitrary text for credentials. Pure function: the same input always
 * produces the same result, and nothing is written anywhere.
 */
export function scanText(text: string, options: ScanOptions = {}): ScanResult {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const ignore = new Set(options.ignoreRules ?? []);
  const starts = lineStarts(text);
  const candidates: Candidate[] = [];
  const namedMatches = new Set<string>();

  // Named detectors first so generic heuristics cannot shadow them.
  const ordered = [...RULES.filter((r) => !r.generic), ...RULES.filter((r) => r.generic)];

  for (const rule of ordered) {
    if (ignore.has(rule.id)) continue;
    const re = compile(rule);
    let match: RegExpExecArray | null;
    let seenForRule = 0;

    while ((match = re.exec(text)) !== null && seenForRule < MAX_MATCHES_PER_RULE) {
      if (match[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      const groupIndex = rule.group ?? 0;
      const indices = match.indices?.[groupIndex];
      if (!indices) continue;
      const [start, end] = indices;
      const raw = text.slice(start, end);

      seenForRule += 1;
      if (raw.length < 6 || isPlaceholder(raw)) continue;
      if (rule.minEntropy !== undefined && shannonEntropy(raw) < rule.minEntropy) continue;
      if (rule.generic && namedMatches.has(raw)) continue;

      if (!rule.generic) namedMatches.add(raw);

      const line = lineOf(starts, start);
      const lineStart = starts[line - 1];
      const lineEnd = line < starts.length ? starts[line] - 1 : text.length;
      const entropy = shannonEntropy(raw) >= 3 ? shannonEntropy(raw) : null;

      candidates.push({
        start,
        end,
        raw,
        finding: {
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          line,
          column: start - lineStart + 1,
          match: redactSecret(raw),
          snippet: maskLine(text.slice(lineStart, lineEnd), start - lineStart, end - lineStart),
          entropy,
          remediation: rule.remediation,
          confidence: rule.generic ? Math.min(CONFIDENCE[rule.severity], 0.6) : CONFIDENCE[rule.severity],
          generic: Boolean(rule.generic),
        },
      });
    }
  }

  // A secret nested inside a larger detected secret is one finding, not two.
  candidates.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: Candidate[] = [];
  for (const candidate of candidates) {
    const nested = kept.some((k) => candidate.start >= k.start && candidate.end <= k.end);
    if (!nested) kept.push(candidate);
  }

  kept.sort((a, b) => a.finding.line - b.finding.line || a.start - b.start);
  const findings = kept.slice(0, MAX_FINDINGS).map((c) => c.finding);

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const finding of findings) counts[finding.severity] += 1;

  const weighted = findings.reduce((sum, f) => sum + WEIGHT[f.severity], 0);
  const score = Math.min(100, weighted);

  const elapsed = (typeof performance !== "undefined" ? performance.now() : Date.now()) - started;

  const summary: ScanSummary = {
    score,
    grade: gradeFor(score),
    counts,
    total: findings.length,
    bytes: new TextEncoder().encode(text).length,
    lines: starts.length,
    elapsedMs: Math.round(elapsed * 10) / 10,
  };

  return {
    findings,
    summary,
    redacted: findings.length > 0 ? redactAll(text, kept) : text,
  };
}

function redactAll(text: string, kept: Candidate[]): string {
  let output = "";
  let cursor = 0;
  for (const candidate of kept) {
    output += text.slice(cursor, candidate.start);
    output += redactSecret(candidate.raw);
    cursor = candidate.end;
  }
  return output + text.slice(cursor);
}

export function severityRank(severity: Severity): number {
  return SEVERITY_ORDER.indexOf(severity);
}
