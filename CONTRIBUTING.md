# Contributing

Thanks for looking. The most valuable contribution is a detector for a credential format that is missing, and it takes
about ten lines.

## Add a detector

1. Add a rule to `RULES` in [`src/core/rules.ts`](src/core/rules.ts):

```ts
{
  id: "acme-api-key",
  name: "Acme API key",
  severity: "critical",
  description: "acme_sk_ keys",
  remediation: "Revoke the key in the Acme dashboard, then reissue a scoped one.",
  pattern: "\\bacme_sk_[A-Za-z0-9]{32}\\b",
  tags: ["acme"],
}
```

2. Add one positive and one negative test to [`test/scan.test.ts`](test/scan.test.ts).
3. `npm test` (and `npx tsc --noEmit` if you touched types).

Rules are plain regex sources with no `g` flag of your own — the scanner adds `g` and `d` and compiles a fresh regex
per scan.

## Rule checklist

- **Specific prefix first.** `\bacme_sk_[A-Za-z0-9]{32}\b` beats `\b[A-Za-z0-9]{32}\b` every time.
- **Anchor with word boundaries** unless the format forbids it; unanchored patterns produce noise.
- **Use a capture group** (`group: 1`) when the secret is a slice of a larger match — for example the password inside a
  database URL. The scanner redacts only the captured range, so hosts stay readable.
- **Set `minEntropy`** on anything that is "some string after a key name". Without it you will flag `token: "not-set"`.
- **Mark heuristics `generic: true`.** Generic rules run last and never shadow a named detector.
- **Write the remediation as an instruction**, not a description: "Revoke in X, then rotate Y".
- Never include a real credential in a test or issue. Fabricate structurally valid values, and assemble provider-shaped
  tokens from parts so repository secret scanning does not block your PR.

## Local workflow

```bash
npm install
npm test           # vitest
npm run dev        # playground on :3000
npm run build      # typecheck + web build + CLI bundle
npm run build:cli  # just the CLI, into dist-cli/leaklens.js
```

The Action builds `dist-cli/leaklens.js` from source at run time, so build output is not committed.

## Pull requests

- One idea per PR, with the reason in the description.
- Keep the diff focused; formatting-only churn makes review slower.
- CI must be green: typecheck, tests, and both CLI exit paths against `samples/`.
