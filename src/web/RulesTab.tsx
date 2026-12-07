import { useMemo, useState } from "react";
import { RULES } from "../core/rules";
import type { Severity } from "../core/types";
import { SEVERITY_ORDER } from "../core/types";

export function RulesTab() {
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return RULES.filter((rule) => {
      if (severity !== "all" && rule.severity !== severity) return false;
      if (!needle) return true;
      return (
        rule.name.toLowerCase().includes(needle) ||
        rule.description.toLowerCase().includes(needle) ||
        rule.id.includes(needle) ||
        rule.tags.some((tag) => tag.includes(needle))
      );
    });
  }, [severity, query]);

  const counts = useMemo(() => {
    const base: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const rule of RULES) base[rule.severity] += 1;
    return base;
  }, []);

  return (
    <section className="tab-section">
      <div className="section-head">
        <div>
          <h2>
            {RULES.length} detectors, <span className="muted">all in one file</span>
          </h2>
          <p className="section-note">
            Every rule lives in <code>src/core/rules.ts</code> as a pattern, a severity, and a one-line fix. Adding a
            provider is a ~10 line PR — that is the point.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="chips" role="group" aria-label="Filter by severity">
          <button
            type="button"
            className={severity === "all" ? "chip is-active" : "chip"}
            onClick={() => setSeverity("all")}
          >
            All <b>{RULES.length}</b>
          </button>
          {SEVERITY_ORDER.map((level) => (
            <button
              key={level}
              type="button"
              className={severity === level ? `chip is-active sev-${level}` : `chip sev-${level}`}
              onClick={() => setSeverity(level)}
            >
              {level} <b>{counts[level]}</b>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="search"
          placeholder="Filter: aws, stripe, email, ai…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Filter detectors"
        />
      </div>

      <div className="rule-table">
        <div className="rule-row rule-head">
          <span>Detector</span>
          <span>Severity</span>
          <span>Matches</span>
          <span>Tags</span>
        </div>
        {visible.map((rule) => (
          <div className="rule-row" key={rule.id}>
            <span className="rule-name">
              {rule.name}
              <code>{rule.id}</code>
            </span>
            <span>
              <span className={`sev-tag sev-${rule.severity}`}>{rule.severity}</span>
            </span>
            <span className="rule-desc">{rule.description}</span>
            <span className="rule-tags">
              {rule.tags.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </span>
          </div>
        ))}
        {visible.length === 0 && <p className="rule-empty">No detector matches that filter.</p>}
      </div>
    </section>
  );
}
