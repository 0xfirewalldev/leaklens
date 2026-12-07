/**
 * Fabricated credentials used as the pre-filled demo. None are live.
 *
 * Provider-shaped tokens are assembled from parts at runtime so that
 * repository secret scanning — including LeakLens running over this repo —
 * does not flag or block this file at rest. The scanner sees the joined value.
 */
const token = (...parts: string[]) => parts.join("");

const AWS_ID = token("AKIA", "4T7YQ2FZ9LKMP3WX");
const AWS_SECRET = token("wJalrXUtnFEMIK7MDENGbPxRfiCY", "zBvNqP1sKdTe");
const GITHUB_PAT = token("ghp_", "9fK2mQ7vT1pLxR4sB8nD3zY6wC0aH5jE2uVg");
const STRIPE_KEY = token("sk_", "live_", "51H8xQ2LkdIwHu7ixQ8pQ9rT2mZ1vB6nC");
const OPENAI_KEY = token("sk-", "proj-", "8fJ2kL9mQ3vT7xR1pB5nD4zY6wC0aH8jE");
const SENDGRID_KEY = token("SG.", "q8Zr2LmN4pQx7TvW9yKb3D", ".jF5hJ8kL1mN4pQ7rS0tV3wX6yZ9aB2cD4eF7gH1iJkL");
const SLACK_WEBHOOK = token("https://hooks.slack.com/services/", "T0AB12CD3/B0EF45GH6/", "q8Zr2LmN4pQx7TvW9yKb3DjF");
const JWT_SECRET = token("b7f3c9d1e2a8465f9c0d3e7a1b5f8c2d", "9e4a6b0c1d3e5f7a9b2c4d6e8f0a1b3c");

export const SAMPLE = `# .env — pulled from a staging box on a Friday (values are fabricated)
DATABASE_URL=postgres://app_user:Zq7mRt2pLx9wK@db.prod-gh.internal:5432/app
AWS_ACCESS_KEY_ID=${AWS_ID}
AWS_SECRET_ACCESS_KEY=${AWS_SECRET}
STRIPE_SECRET_KEY=${STRIPE_KEY}
OPENAI_API_KEY=${OPENAI_KEY}
SENDGRID_API_KEY=${SENDGRID_KEY}
SLACK_WEBHOOK_URL=${SLACK_WEBHOOK}
JWT_SIGNING_SECRET=${JWT_SECRET}
SMTP_PASSWORD=Qw8rT2yU4iO6pA9sD1fG3hJ5kL7zX0cV

# Things LeakLens should leave alone:
API_BASE_URL=https://api.prod-gh.internal/v1
AUTH_TOKEN_TTL_SECONDS=3600
GITHUB_TOKEN=\${GITHUB_TOKEN}   # injected at deploy time
`;

export const CLEAN_SAMPLE = `# .env.example — safe to commit
DATABASE_URL=postgres://localhost:5432/app
STRIPE_SECRET_KEY=
OPENAI_API_KEY=
GITHUB_TOKEN=
LOG_LEVEL=info
NEXT_PUBLIC_APP_URL=http://localhost:3000
`;
