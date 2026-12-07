# Security policy

## Reporting a vulnerability

Please do not open a public issue for anything that could be exploited. Use GitHub's private vulnerability reporting on
this repository (Security → Report a vulnerability), or email the maintainer from the address on their GitHub profile.

Include what you did, what happened, and the smallest input that reproduces it. Expect an acknowledgement within a few
days.

## Scope

LeakLens reads untrusted text. The areas worth attacking:

- **ReDoS** — a rule pattern that backtracks catastrophically on crafted input. Include the input and the timing.
- **Redaction bypass** — any input where a detected secret survives into `summary`, `snippet` or the redacted copy, or
  where the redacted output still trips the scanner.
- **XSS in the playground** — rendered findings must never execute markup from scanned text.
- **CLI path handling** — symlink escapes, or reading outside the paths the user named.

## Out of scope

- A provider credential that LeakLens does not detect. That is a missing detector — open a normal issue or a PR.
- False positives on fabricated fixtures.
- The fact that pattern scanning cannot validate whether a key is live.
