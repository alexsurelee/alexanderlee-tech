import * as Sentry from "@sentry/astro";

// Previews are built exactly like production, so only the address tells them apart.
const environment = import.meta.env.DEV
  ? "development"
  : location.hostname === new URL(import.meta.env.SITE).hostname
    ? "production"
    : "preview";

// The site is static, so Sentry only runs in the browser. Builds report to the
// production project by default; dev has no DSN, so it sends nothing unless
// PUBLIC_SENTRY_DSN is set. A DSN is public by design: it can only submit events.
Sentry.init({
  dsn:
    import.meta.env.PUBLIC_SENTRY_DSN ||
    (import.meta.env.DEV
      ? undefined
      : "https://d45eb04c3b98f4b7a337ec5a55c4786d@o4506505098100736.ingest.us.sentry.io/4512706485878784"),
  environment,
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: import.meta.env.DEV ? 1.0 : 0.1,
  // Readers have no accounts, so don't attach user details such as IP addresses.
  dataCollection: { userInfo: false },
});
