/// <reference types="astro/client" />
/// <reference types="@storybook-astro/framework/shim" />

interface ImportMetaEnv {
  /** Overrides where book covers are served from; see COVERS_BASE_URL. */
  readonly PUBLIC_COVERS_BASE_URL?: string;
  /** Overrides where the browser sends errors and traces; see sentry.client.config.ts. */
  readonly PUBLIC_SENTRY_DSN?: string;
}
