import { useState } from "react";
import { copyText } from "./clipboard";

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{label ?? "shell"}</span>
        <button
          type="button"
          className="btn btn-small"
          onClick={async () => {
            if (await copyText(code)) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            }
          }}
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

const RUN_LOCAL = `git clone https://github.com/0xfirewalldev/leaklens.git
cd leaklens
npm install
npm run build:cli

# scan a repo, a folder, or a single file
node dist-cli/leaklens.js .`;

const USAGE = `# CI gate: fail on critical or high
node dist-cli/leaklens.js . --fail-on=high

# machine-readable output for a dashboard
node dist-cli/leaklens.js . --json > leaklens.json

# just the findings, no remediation text
node dist-cli/leaklens.js src/ --quiet`;

const ACTION = `name: leak check
on: [push, pull_request]

jobs:
  leaklens:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: 0xfirewalldev/leaklens@main
        with:
          paths: .
          fail-on: high`;

export function CliTab() {
  return (
    <section className="tab-section">
      <div className="section-head">
        <div>
          <h2>
            Same engine, <span className="muted">your terminal</span>
          </h2>
          <p className="section-note">
            The browser playground and the CLI share <code>src/core/scan.ts</code> — no second implementation, no
            drifting rules. The CLI has zero runtime dependencies.
          </p>
        </div>
      </div>

      <div className="cli-grid">
        <div className="cli-col">
          <h3>Run it locally</h3>
          <CodeBlock code={RUN_LOCAL} />

          <h3>Flags that matter</h3>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Flag</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <code>--fail-on=&lt;sev&gt;</code>
                </td>
                <td>Exit 1 at or above a severity. Default <code>critical</code>.</td>
              </tr>
              <tr>
                <td>
                  <code>--json</code>
                </td>
                <td>Stable report shape for dashboards and bots.</td>
              </tr>
              <tr>
                <td>
                  <code>--max-size=&lt;kb&gt;</code>
                </td>
                <td>Skips vendored blobs and lockfiles fast.</td>
              </tr>
              <tr>
                <td>
                  <code>--quiet</code>
                </td>
                <td>Findings only — good for logs.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="cli-col">
          <h3>Wire it into CI</h3>
          <CodeBlock code={ACTION} label=".github/workflows/leak-check.yml" />
          <h3>Everyday usage</h3>
          <CodeBlock code={USAGE} />
        </div>
      </div>

      <div className="callout">
        <h3>Honest limits</h3>
        <p>
          LeakLens is a pattern and entropy scanner. It does not parse git history (use{" "}
          <code>git log -p | leaklens -</code> pipelines once stdin support lands), cannot tell a dead test key from a
          live production key, and will miss secrets that look like prose. Treat a clean scan as one control, not as
          proof. If you rotate nothing else this quarter, rotate what it finds here.
        </p>
      </div>
    </section>
  );
}
