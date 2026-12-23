# Parley

A conversation-first Kannada tutor. Hold the mic and speak; the tutor answers
in character and corrects you, and the mistakes you make come back in later
conversations until they stick.

Backend: [`apps/api/misc/parley-api`](../../../api/misc/parley-api) (the prompt
and pedagogy live there in `src/tutor.ts`).

## How a turn works

1. **Hold to speak.** The recording goes to Sarvam speech-to-text in
   _verbatim_ mode, so your mistakes are kept, not cleaned up.
2. **Check the transcript.** Fix anything it misheard. Only what you confirm
   gets graded.
3. **The tutor replies:** Kannada script first, romanization underneath
   (toggle with **abc**), English on tap. Replies play aloud in your phone's
   free built-in Kannada voice (toggle with the speaker icon). Tap **HD** to hear
   Sarvam's natural voice, which costs about ₹0.3 per reply. If the phone has no
   Kannada voice, install one under Settings → Text-to-speech → Install voice
   data; until then 🔊 uses HD.
4. **Corrections** show under your message, with the corrected sentence in green.
   Tap 🔊 to hear it, or long-press for slow playback.
5. The **Review** tab lists what you struggle with. The tutor works those items
   into your next conversations.

## Run

```bash
# .env (not committed)
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=...
# optional, e.g. a local worker: http://<your-lan-ip>:8787
EXPO_PUBLIC_PARLEY_API_URL=...

pnpm start
```

Recording needs a development build or a real device. Microphone permission is
declared in `app.json`.

## Files

| Path                      | What                                          |
| ------------------------- | --------------------------------------------- |
| `parley.config.ts`        | API base URL, defaults for toggles            |
| `app/(tabs)/talk.tsx`     | Scenario picker + conversation                |
| `app/(tabs)/review.tsx`   | Items you're working on, with attempt history |
| `components/Composer.tsx` | Hold-to-talk → transcript review → send       |
| `hooks/useHoldToTalk.ts`  | expo-audio recorder                           |
| `utils/audio.ts`          | Free phone voice + billed Sarvam HD voice     |
