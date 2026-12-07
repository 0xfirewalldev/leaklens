import { describe, expect, it } from "vitest";
import { scanText, redactSecret, shannonEntropy } from "../src/core/index";
import { RULE_COUNT } from "../src/core/rules";

/**
 * Fixture credentials are fabricated, and assembled from parts at runtime so
 * that repository secret scanning (including LeakLens itself, which fails CI on
 * high-severity findings) does not block or flag this file at rest.
 */
const token = (...parts: string[]) => parts.join("");

const AWS_ID = token("AKIA", "4T7YQ2FZ9LKMP3WX");
const GITHUB_PAT = token("ghp_", "9fK2mQ7vT1pLxR4sB8nD3zY6wC0aH5jE2uVg");
const STRIPE = token("sk_", "live_", "51H8xQ2LkdIwHu7ixQ8pQ9rT2mZ1vB6nC");
const PRIVATE_KEY = token("-----BEGIN ", "RSA PRIVATE KEY-----");
const DB_URL = "postgres://app_user:Zq7!mRt2pLx9wK@db.prod-gh.internal:5432/app";

describe("detectors", () => {
  it("exposes a rule catalogue", () => {
    expect(RULE_COUNT).toBeGreaterThanOrEqual(30);
  });

  it("finds an AWS access key id with file position", () => {
    const result = scanText(`line one\nAWS_ACCESS_KEY_ID=${AWS_ID}\n`);
    const finding = result.findings.find((f) => f.ruleId === "aws-access-key-id");
    expect(finding).toBeDefined();
    expect(finding?.line).toBe(2);
    expect(finding?.severity).toBe("critical");
    expect(result.summary.grade).not.toBe("A");
  });

  it("finds GitHub, Stripe and private key patterns", () => {
    const ids = scanText(`${GITHUB_PAT}\n${STRIPE}\n${PRIVATE_KEY}`).findings.map((f) => f.ruleId);
    expect(ids).toContain("github-token");
    expect(ids).toContain("stripe-secret-key");
    expect(ids).toContain("private-key-block");
  });

  it("flags a database URL by its password group", () => {
    const result = scanText(`DATABASE_URL=${DB_URL}`);
    const db = result.findings.find((f) => f.ruleId === "database-url");
    expect(db).toBeDefined();
    expect(db?.match.startsWith("Zq7")).toBe(true);
    expect(db?.match).not.toContain("Zq7!mRt2pLx9wK");
    // The host stays readable, the password does not.
    expect(db?.snippet).toContain("db.prod-gh.internal");
    expect(db?.snippet).not.toContain("Zq7!mRt2pLx9wK");
  });

  it("prefers the specific detector over the generic heuristic", () => {
    const result = scanText(`api_key = "${GITHUB_PAT}"`);
    const ids = result.findings.map((f) => f.ruleId);
    expect(ids).toContain("github-token");
    expect(ids).not.toContain("generic-secret-assignment");
    expect(result.summary.total).toBe(1);
  });

  it("catches a generic high-entropy secret", () => {
    const result = scanText('signing_key = "b7f3c9d1e2a8465f9c0d3e7a1b5f8c2d"');
    expect(result.findings.some((f) => f.generic)).toBe(true);
  });
});

describe("false positives", () => {
  it("ignores placeholders and env references", () => {
    const text = [
      "AWS_ACCESS_KEY_ID=AKIAXXXXXXXXXXXXXXXX",
      "api_key=your_api_key_here",
      "token=${GITHUB_TOKEN}",
      "password=changeme",
      "secret=process.env.SECRET",
    ].join("\n");
    expect(scanText(text).summary.total).toBe(0);
  });

  it("leaves clean code alone", () => {
    const text = [
      "export function add(a: number, b: number) {",
      "  return a + b;",
      "}",
      "const token = await getToken();",
    ].join("\n");
    const result = scanText(text);
    expect(result.findings).toEqual([]);
    expect(result.summary.score).toBe(0);
    expect(result.summary.grade).toBe("A");
    expect(result.redacted).toBe(text);
  });

  it("drops low-entropy generic values", () => {
    expect(scanText('password = "aaaaaaaaaaaaaaaa"').summary.total).toBe(0);
  });
});

describe("reporting", () => {
  it("redacts the middle of a secret and keeps a hint", () => {
    const masked = redactSecret(AWS_ID);
    expect(masked).not.toBe(AWS_ID);
    expect(masked.startsWith("AKIA")).toBe(true);
    expect(masked.endsWith(AWS_ID.slice(-4))).toBe(true);
    expect(masked).toContain("•");
  });

  it("produces a shareable redacted copy that no longer trips the scanner", () => {
    const text = `DATABASE_URL=${DB_URL}\nSTRIPE=${STRIPE}`;
    const result = scanText(text);
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.redacted).not.toContain(STRIPE);
    expect(scanText(result.redacted).findings).toEqual([]);
  });

  it("scores by severity and degrades the grade", () => {
    const one = scanText(`x=${AWS_ID}`);
    const two = scanText(`x=${AWS_ID}\ny=${STRIPE}`);
    expect(two.summary.score).toBeGreaterThan(one.summary.score);
    expect(["C", "D", "F"]).toContain(two.summary.grade);
    expect(two.summary.counts.critical).toBe(2);
  });

  it("computes shannon entropy", () => {
    expect(shannonEntropy("aaaaaaaa")).toBe(0);
    expect(shannonEntropy("aB3$xY9!qZ")).toBeGreaterThan(3);
  });
});
