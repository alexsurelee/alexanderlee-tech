import * as Sentry from "@sentry/astro";

Sentry.init({
  // Public by design: a DSN can only submit events.
  dsn: "https://d45eb04c3b98f4b7a337ec5a55c4786d@o4506505098100736.ingest.us.sentry.io/4512706485878784",
  enabled: import.meta.env.PROD,
  // Previews are built exactly like production, so only the address tells them apart.
  environment:
    location.hostname === new URL(import.meta.env.SITE).hostname
      ? "production"
      : "preview",
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: 0.1,
  // Readers have no accounts, so don't attach user details such as IP addresses.
  dataCollection: { userInfo: false },
});
