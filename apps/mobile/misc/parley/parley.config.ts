/**
 * App-side settings. Pedagogy (prompt, model, scenarios) lives in the worker:
 * apps/api/misc/parley-api/src/tutor.ts and src/scenarios.ts.
 */
export const config = {
  appTitle: 'Parley',
  tagline: 'Speak Kannada. Get corrected. Remember it.',
  apiBase:
    process.env.EXPO_PUBLIC_PARLEY_API_URL ??
    'https://api.402systems.com/parley',
  /** Defaults for the in-app toggles (the user's choice is saved on device). */
  defaults: {
    showRomanization: true,
    autoPlayReplies: true,
  },
  /** Presses shorter than this are treated as accidental taps. */
  minRecordingMs: 500,
};
