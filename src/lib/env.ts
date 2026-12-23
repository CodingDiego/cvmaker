import "server-only";

/**
 * Centralized, lazily-validated access to server environment variables.
 * `typedEnv` (next.config) already types `process.env` from .env files, but we
 * add runtime guards + helpers so missing optional services degrade gracefully
 * in development instead of crashing the whole app.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. Add it to .env.local.`,
    );
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

export const env = {
  // Database (Neon) — required for the app to function.
  databaseUrl: () => required("DATABASE_URL"),
  // Local development only: HTTP endpoint of the Neon proxy container in
  // compose.yaml (e.g. http://localhost:4444/sql). Unset everywhere else.
  localNeonProxy: () => optional("LOCAL_NEON_PROXY"),

  // Auth secrets.
  jwtSecret: () => required("AUTH_JWT_SECRET"),
  refreshPepper: () => required("AUTH_REFRESH_PEPPER"),
  totpEncryptionKey: () => required("AUTH_TOTP_ENCRYPTION_KEY"),

  // Email (Resend) — optional in dev (logs link to console instead).
  resendApiKey: () => optional("RESEND_API_KEY"),
  resendFrom: () => optional("RESEND_FROM_EMAIL") ?? "CVMaker <noreply@free-cv.com>",
  hasResend: () => Boolean(optional("RESEND_API_KEY")),

  // Polar payments — optional in dev (payment routes degrade until configured).
  polarAccessToken: () => optional("POLAR_ACCESS_TOKEN"),
  polarWebhookSecret: () => optional("POLAR_WEBHOOK_SECRET"),
  polarProductPro: () => optional("POLAR_PRODUCT_PRO"),
  polarSuccessUrl: () =>
    optional("POLAR_SUCCESS_URL") ?? `${env.appUrl()}/success?checkout_id={CHECKOUT_ID}`,
  polarReturnUrl: () => optional("POLAR_RETURN_URL") ?? `${env.appUrl()}/return`,
  // Legacy hosted checkout link. Kept only for backward compatibility.
  polarCheckoutLink: () => optional("POLAR_CHECKOUT_LINK"),
  // "sandbox" for test mode, "production" for live. Defaults to sandbox off prod.
  polarServer: (): "sandbox" | "production" =>
    optional("POLAR_SERVER") === "production" ? "production" : "sandbox",
  hasPolar: () => Boolean(optional("POLAR_ACCESS_TOKEN")),

  // Vercel Cron — shared secret sent as `Authorization: Bearer <CRON_SECRET>`.
  cronSecret: () => optional("CRON_SECRET"),

  // App URL — the default-locale origin. Locale lives in the subdomain, so this
  // is the English host (`en.<root>`); other locales are derived from it via
  // `localeUrl()` in seo.ts. APP_URL's host MUST be `en.<NEXT_PUBLIC_ROOT_DOMAIN>`.
  // Transactional links (verify/reset/Polar return) build on this, so they
  // land directly on the English subdomain without the apex→subdomain hop.
  appUrl: () => optional("APP_URL") ?? "https://en.free-cv.com",

  // Deployment environment (Vercel).
  vercelEnv: () => optional("VERCEL_ENV"), // "production" | "preview" | "development"
  isProd: () => process.env.NODE_ENV === "production",
};
