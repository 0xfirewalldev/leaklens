export type Severity = "critical" | "high" | "medium" | "low";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];

export interface Rule {
  /** Stable id, also used in allowlists. */
  id: string;
  /** Human name shown in the UI and CLI. */
  name: string;
  severity: Severity;
  /** What it matches — kept short, shown in the detector table. */
  description: string;
  /** One-line fix shown next to a finding. */
  remediation: string;
  /** Regex source (compiled fresh per scan so there is no shared lastIndex). */
  pattern: string;
  flags?: string;
  /** Capture group holding the secret. Defaults to the whole match. */
  group?: number;
  /** Shannon entropy floor for the captured secret. */
  minEntropy?: number;
  /** Generic heuristics run last and never override a named detector. */
  generic?: boolean;
  tags: string[];
}

export interface Finding {
  ruleId: string;
  ruleName: string;
  severity: Severity;
  line: number;
  column: number;
  /** Secret with the middle masked, safe to show or share. */
  match: string;
  /** Full line with the secret masked. */
  snippet: string;
  entropy: number | null;
  remediation: string;
  confidence: number;
  generic: boolean;
}

export interface ScanSummary {
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  counts: Record<Severity, number>;
  total: number;
  bytes: number;
  lines: number;
  elapsedMs: number;
}

export interface ScanResult {
  findings: Finding[];
  summary: ScanSummary;
  /** Input with every detected secret masked. Safe to paste anywhere. */
  redacted: string;
}
