<div align="center">

# LeakLens

**Find the secret before it ships.**

A zero-upload secret scanner for diffs, `.env` files and configs.
37 detectors · browser playground · zero-dependency CLI · GitHub Action

[![CI](https://github.com/0xfirewalldev/leaklens/actions/workflows/ci.yml/badge.svg)](https://github.com/0xfirewalldev/leaklens/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-c9f75a.svg)](LICENSE)
[![no telemetry](https://img.shields.io/badge/telemetry-none-000000.svg)](#privacy)

</div>

---

## See it work

![LeakLens CLI scanning samples/leaky.env and reporting 4 findings](assets/leaklens-cli-demo.svg)

*Real terminal output from `node dist-cli/leaklens.js samples/leaky.env --fail-on=high` on the bundled sample file. Every value is masked and every credential in it is fake.*

## The problem

A leaked credential is the cheapest way to lose a company. It usually happens the boring way: someone copies a
staging `.env` into a commit, a webhook URL ends up in a README, a service-role key gets pasted into a support thread.
Secret scanners exist — the good ones are heavy to install, and the fast ones want your source code.

LeakLens is the version you actually reach for:

- **Zero upload.** The playground runs the whole engine in your browser tab. No account, no network request, no log.
- **Zero dependencies.** The CLI is one bundled file. `node leaklens.js .` and you are done.
- **One rule file.** Every detector is ~10 lines in [`src/core/rules.ts`](src/core/rules.ts). Adding a provider is a
  first-PR-sized task, which is exactly the kind of PR that grows a project.
- **A redacted copy, not just a warning.** Every finding comes with a shareable version of the input so you can paste it
  into a ticket without leaking the thing you are reporting.

## Try it

```bash
# 1. Playground (browser, nothing leaves the tab)
npm install && npm run dev   # http://localhost:3000

# 2. CLI (same engine, zero runtime dependencies)
npm run build:cli
node dist-cli/leaklens.js .

# 3. GitHub Action (see below)
```

What the CLI prints (`node dist-cli/leaklens.js samples/leaky.env --fail-on=high`):

```
leaklens v0.1.0 · 37 detectors · 1 files · 0.5 KB · 4ms

samples/leaky.env
  CRITICAL  Database URL with password       :4 Zq7•••••••9wK
  └ Rotate the database user's password — the URL grants direct access to your data.
  DATABASE_URL=postgres://app_user:Zq7•••••••9wK@db.prod-gh.internal:5432/app
  HIGH      High-entropy secret assignment   :5 b7f3••••••••••••••••1b3c
  └ Confirm what this value unlocks, rotate it, and load it from a secret store.
  JWT_SIGNING_SECRET=b7f3••••••••••••••••1b3c
  MEDIUM    High-entropy password assignment :6 Qw8r••••••••••••••••X0cV
  └ If this is a real credential, rotate it and load it from a secret store.
  SMTP_PASSWORD=Qw8r••••••••••••••••X0cV
  MEDIUM    JSON Web Token                   :7 eyJh••••••••••••••••sR8U
  └ Tokens in source are usually test fixtures — confirm it is not a live session or signing secret.
  SESSION_TOKEN=eyJh••••••••••••••••sR8U

4 findings · 1 critical · 1 high · 2 medium
fail-on=high → exit 1
```

Exit codes are the CI contract: `0` clean, `1` findings at or above `--fail-on`, `2` bad arguments (so a typo never
silently passes a build).

## Use it as a GitHub Action

```yaml
name: leak check
on: [push, pull_request]

jobs:
  leaklens:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: 0xfirewalldev/leaklens@main
        with:
          paths: .
          fail-on: high
```

| Input | Default | Notes |
| --- | --- | --- |
| `paths` | `.` | Files or directories, space separated. |
| `fail-on` | `high` | `critical`, `high`, `medium`, `low`, `none`. |
| `max-size` | `1024` | Skip files larger than this (KB). |

The Action builds the scanner from source on first run, so there is no published package to trust and no version drift
between the Action and the CLI.

## What it detects

37 detectors across the services that actually leak in the wild:

| Area | Examples |
| --- | --- |
| Cloud | AWS access key + secret, GCP service accounts, Google API keys, Azure storage keys, DigitalOcean, Cloudflare |
| Source control & CI | GitHub PATs (`ghp_`, `github_pat_`), GitLab PATs, npm, PyPI, Docker Hub |
| Payments & commerce | Stripe secret/restricted keys, Shopify admin tokens |
| AI providers | OpenAI, Anthropic, Hugging Face, Replicate, Groq |
| Email & messaging | SendGrid, Mailgun, Mailchimp, Resend, Slack tokens + webhooks, Discord webhooks, Telegram bots, Twilio |
| Databases & auth | Postgres/MySQL/Mongo/Redis URLs with passwords, Supabase service-role JWTs, private key blocks, bearer tokens |
| Heuristics | High-entropy `secret` / `api_key` / `token` assignments, high-entropy passwords |

The full catalogue, severities and remediations render in the app's **Detectors** tab and live in
[`src/core/rules.ts`](src/core/rules.ts).

## How a scan works

1. **Match** — each rule is a regex; named detectors run before generic ones so a specific hit is never shadowed.
2. **Reject noise** — placeholders (`your_api_key_here`, `AKIAXXXXXXXXXXXXXXXX`, `changeme`, `$ENV_VAR`,
   `process.env.X`) and low-entropy values are dropped before they become a finding.
3. **Collapse** — a secret nested inside a larger detected secret is reported once, not twice.
4. **Score** — critical 34, high 16, medium 6, low 2, capped at 100, mapped to a letter grade. The score is a
   prioritisation aid, not a CVSS.
5. **Redact** — the middle of every secret is masked while the host/prefix stays readable, so a report is safe to share.

```
src/
  core/          engine — rules, entropy, scan, scoring (no DOM, no Node)
  web/           React playground (imports the same core)
  cli/           argument parsing, tree walk, ANSI/JSON reporting
test/            vitest suite: detectors, false positives, redaction, scoring
action.yml       composite GitHub Action
samples/         fabricated fixtures used by CI
```

The core is deliberately framework-free and pure, which is why the browser, the CLI and the tests can share it without a
build matrix.

## Honest limits

- **Pattern scanning, not secret validation.** It cannot tell a dead test key from a live production key. Nothing calls
  out to a provider to check.
- **Working tree only.** The CLI scans files; it does not walk git history. A secret deleted in a later commit is still
  in your history — use `gitleaks`/`trufflehog` for archaeology, and rotate whatever either tool finds.
- **Prose-shaped secrets are missed.** A credential pasted into a sentence without a key name or recognisable prefix
  will usually slip through.
- **False positives are tuned, not eliminated.** Entropy floors cut most of it; use `--quiet` or the rule list when a
  repo legitimately contains token-shaped fixtures (like `samples/` here).
- A clean scan is one control, not proof. Rotate first, investigate second.

## Contributing

Detectors are the easiest and most useful contribution. Add a rule to [`src/core/rules.ts`](src/core/rules.ts), add a
positive and a negative test in [`test/scan.test.ts`](test/scan.test.ts), run `npm test`. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the twenty-line version.

Ideas that would make this materially better: stdin support (`git log -p | leaklens -`), baseline/allowlist files,
SARIF output for GitHub code scanning, and an MCP server so agents can pre-commit scan.

## Privacy

The web app performs no network requests after load: no analytics, no fonts from a CDN, no error reporting. The CLI
reads files and writes to stdout. That is the whole data flow.

## License

[MIT](LICENSE) © Kesiena Micah Irikefe

> Every credential in `samples/`, in the demo and in the tests is fabricated. If one of them is ever real, it is a
> coincidence — and please rotate it anyway.
