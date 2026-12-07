import { useMemo, useRef, useState } from "react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { scanText } from "../core/scan";
import { RULES } from "../core/rules";
import type { Severity } from "../core/types";
import { SEVERITY_ORDER } from "../core/types";
import { SAMPLE } from "./sample";
import { copyText } from "./clipboard";
import { RulesTab } from "./RulesTab";
import { CliTab } from "./CliTab";

type Tab = "scan" | "detectors" | "cli";

const REPO = "https://github.com/0xfirewalldev/leaklens";

const SEVERITY_TITLE: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function App() {
  const [tab, setTab] = useState<Tab>("scan");
  const [text, setText] = useState(SAMPLE);
  const [copied, setCopied] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const result = useMemo(() => scanText(text), [text]);
  const { summary, findings } = result;

  async function handleCopy() {
    const ok = await copyText(result.redacted);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const content = await file.text();
    setText(content);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">leaklens</span>
          <span className="brand-version">v0.1.0</span>
        </a>

        <nav className="nav" aria-label="Sections">
          {(
            [
              ["scan", "Scan"],
              ["detectors", `Detectors (${RULES.length})`],
              ["cli", "CLI + Action"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? "nav-link is-active" : "nav-link"}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
            >
              {label}
            </button>
          ))}
        </nav>

        <a className="gh-link" href={REPO} target="_blank" rel="noreferrer">
          GitHub <span aria-hidden="true">↗</span>
        </a>
      </header>

      <main id="top">
        <section className="hero">
          <p className="eyebrow">zero-upload secret scanner</p>
          <h1>
            Ship code, not <span className="underline">your keys</span>.
          </h1>
          <p className="lede">
            Paste a diff, a <code>.env</code>, or a config file. LeakLens runs {RULES.length} credential detectors plus
            an entropy check, then hands you a redacted copy you can share. Everything runs in this tab —{" "}
            <strong>nothing is uploaded, nothing is logged.</strong>
          </p>
          <ul className="hero-facts">
            <li>{RULES.length} detectors</li>
            <li>Browser + CLI + GitHub Action</li>
            <li>MIT, no account</li>
          </ul>
        </section>

        {tab === "scan" && (
          <section className="scan">
            <div className="panel input-panel">
              <div className="panel-head">
                <span className="panel-label">Input</span>
                <div className="panel-actions">
                  <button type="button" className="btn" onClick={() => setText(SAMPLE)}>
                    Load demo
                  </button>
                  <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
                    Open file
                  </button>
                  <button type="button" className="btn" onClick={() => setText("")}>
                    Clear
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".env,.txt,.json,.yaml,.yml,.toml,.ini,.conf,.js,.ts,.py,.md,.sh,.xml,.properties"
                    className="sr-only"
                    onChange={(event) => {
                      void handleFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </div>
              </div>

              <textarea
                className="editor"
                spellCheck={false}
                aria-label="Text to scan"
                placeholder={"Paste a .env file, a diff, or a config block…\n\nNothing you paste leaves this browser tab."}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  void handleFile(event.dataTransfer.files?.[0]);
                }}
              />

              <div className="panel-foot">
                <span>
                  {text.length.toLocaleString()} chars · {summary.lines.toLocaleString()} lines
                </span>
                <span className="scan-time">scanned in {summary.elapsedMs} ms</span>
              </div>
            </div>

            <div className="results">
              <div className={`score grade-${summary.grade.toLowerCase()}`}>
                <div className="score-main">
                  <span className="score-value">{summary.score}</span>
                  <div className="score-copy">
                    <span className="score-label">risk score</span>
                    <span className="grade-chip">grade {summary.grade}</span>
                  </div>
                </div>
                <div className="score-bar" role="presentation">
                  <span style={{ width: `${Math.max(2, summary.score)}%` }} />
                </div>
                <div className="score-counts">
                  {SEVERITY_ORDER.map((severity) => (
                    <span key={severity} className={`count sev-${severity}`}>
                      <b>{summary.counts[severity]}</b> {SEVERITY_TITLE[severity]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="panel findings-panel">
                <div className="panel-head">
                  <span className="panel-label">
                    Findings {findings.length > 0 && <span className="pill">{findings.length}</span>}
                  </span>
                </div>

                {findings.length === 0 ? (
                  <div className="empty">
                    <span className="empty-mark" aria-hidden="true">
                      ✓
                    </span>
                    <p className="empty-title">No credentials matched</p>
                    <p className="empty-note">
                      {text.trim().length === 0
                        ? "Paste something above, or load the demo to see LeakLens in action."
                        : "Clean against all known patterns — but a scanner is a seatbelt, not a guarantee. Check high-entropy values by hand."}
                    </p>
                  </div>
                ) : (
                  <ul className="findings">
                    {findings.map((finding) => (
                      <li
                        key={`${finding.ruleId}-${finding.line}-${finding.column}`}
                        className={`finding sev-${finding.severity}`}
                      >
                        <div className="finding-top">
                          <span className={`sev-tag sev-${finding.severity}`}>{finding.severity}</span>
                          <span className="finding-name">{finding.ruleName}</span>
                          <span className="finding-loc">line {finding.line}</span>
                        </div>
                        <code className="finding-value">{finding.match}</code>
                        <p className="finding-snippet">{finding.snippet.trim()}</p>
                        <p className="finding-fix">{finding.remediation}</p>
                        <div className="finding-meta">
                          {finding.entropy !== null && <span>entropy {finding.entropy}</span>}
                          <span>confidence {Math.round(finding.confidence * 100)}%</span>
                          <span>{finding.ruleId}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {findings.length > 0 && (
                <div className="panel redacted-panel">
                  <div className="panel-head">
                    <span className="panel-label">Redacted copy</span>
                    <button type="button" className="btn btn-accent" onClick={() => void handleCopy()}>
                      {copied ? "Copied ✓" : "Copy"}
                    </button>
                  </div>
                  <pre className="redacted">{result.redacted}</pre>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === "detectors" && <RulesTab />}
        {tab === "cli" && <CliTab />}
      </main>

      <footer className="footer">
        <span>
          leaklens v0.1.0 · MIT · built by{" "}
          <a href="https://github.com/0xfirewalldev" target="_blank" rel="noreferrer">
            0xfirewalldev
          </a>
        </span>
        <span className="footer-note">No telemetry. No network calls. Scan a real repo with the CLI.</span>
      </footer>
      <SpeedInsights />
    </div>
  );
}
