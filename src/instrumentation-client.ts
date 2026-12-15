// This file configures the initialization of Sentry on the client.
// The Sentry SDK is loaded after first paint so it does not block the app's
// initial JavaScript bundle.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

type SentryModule = typeof import("@sentry/nextjs");

let sentryPromise: Promise<SentryModule> | undefined;

const loadSentry = () => {
  sentryPromise ??= import("@sentry/nextjs");
  return sentryPromise;
};

const initSentry = async () => {
  const Sentry = await loadSentry();

  Sentry.init({
    dsn: "https://5568f5b34027cb678ed94b4c716a37fb@o4509451278221312.ingest.us.sentry.io/4510334608605184",

    // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
    tracesSampleRate: 1,
    // Enable logs to be sent to Sentry
    enableLogs: true,

    // Enable sending user PII (Personally Identifiable Information)
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
    sendDefaultPii: true,
  });
};

if (typeof window !== "undefined") {
  if (window.requestIdleCallback) {
    window.requestIdleCallback(() => void initSentry(), { timeout: 2000 });
  } else {
    setTimeout(() => void initSentry(), 2000);
  }
}

type CaptureRouterTransitionStart =
  SentryModule["captureRouterTransitionStart"];

export const onRouterTransitionStart: (
  ...args: Parameters<CaptureRouterTransitionStart>
) => void = (...args) => {
  void loadSentry().then((Sentry) => Sentry.captureRouterTransitionStart(...args));
};
