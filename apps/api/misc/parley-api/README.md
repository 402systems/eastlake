# Parley API

Cloudflare Worker behind `api-gateway` at `/parley/*`. It runs the Kannada voice
tutor: speech-to-text, then grading and a reply from the tutor, then
text-to-speech. Every mistake goes into spaced-repetition items, which later
conversations bring back.

```
app ──audio──▶ /transcribe ──▶ Sarvam Saaras v4 (verbatim mode)
app ◀─transcript── (you review/edit it)
app ──text──▶ /sessions/:id/turns ──▶ Claude Haiku 5.5 via OpenRouter (structured output)
                                   ├─▶ parley_items / parley_attempts (SRS)
app ◀─reply + corrections ─────────┘
app ──text──▶ /tts (only on HD tap) ──▶ Sarvam Bulbul v4 Flash
```

## Where things live

| File               | What it holds                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `src/tutor.ts`     | **Pedagogy.** Model, effort, learner profile, romanization, system prompt, output schema |
| `src/scenarios.ts` | Conversation scenarios (darshini, auto, family call, …)                                  |
| `src/srs.ts`       | Spaced-repetition scheduler                                                              |
| `src/items.ts`     | Picks focus items for a session; records hits and misses after each turn                 |
| `src/sarvam.ts`    | Speech-to-text / text-to-speech clients, voice choice                                    |
| `sql/schema.sql`   | Supabase tables (`parley_*`) and RLS                                                     |
| `eval/`            | Utterances with known mistakes, used to check model choices                              |

## Setup

1. Run `sql/schema.sql` in the Supabase SQL editor.
2. Create `.dev.vars`:
   ```
   SUPABASE_URL=...
   SUPABASE_PUBLISHABLE_KEY=...
   OPENROUTER_API_KEY=...
   SARVAM_API_KEY=...        # https://dashboard.sarvam.ai
   ```
3. `pnpm dev` (localhost:8787)

Production secrets: `npx wrangler secret put <NAME>` for each of the four.

## Endpoints

All of them except `/scenarios` need `Authorization: Bearer <supabase jwt>`.

| Method | Path                  | Body                      | Returns                                      |
| ------ | --------------------- | ------------------------- | -------------------------------------------- |
| `GET`  | `/scenarios`          |                           | `[{id, title, emoji}]`                       |
| `POST` | `/transcribe`         | multipart `file`          | `{transcript, language_code}`                |
| `POST` | `/sessions`           | `{scenario}`              | `{session, turn}` (the tutor's opener)       |
| `GET`  | `/sessions/:id`       |                           | `{session, turns}`                           |
| `POST` | `/sessions/:id/turns` | `{text, raw_transcript?}` | `{turn}`                                     |
| `POST` | `/tts`                | `{text, pace?}`           | `{audio}` (base64 MP3)                       |
| `GET`  | `/items`              |                           | items, the ones you struggle with most first |
| `GET`  | `/items/:id/attempts` |                           | recent right/wrong uses                      |

`turn.tutor` contains `reply {kannada, romanized, english}`, `corrected_sentence`,
`corrections[] {you_said, correct, type, explanation, item}`, `used_correctly[]`
and `new_vocab[]`.

## How reinforcement works

- When a session starts, items that are due are ranked by how often you miss
  them. The top 8 are frozen into the session as **focus items**, and the tutor
  is told to set up situations where you need them.
- Each correction counts as a miss: the item is created if needed, its
  stability drops, and it becomes due right away. A correct use of a focus or
  known item counts as a hit and pushes it further out.
- Words the tutor uses that are a step above your level (`new_vocab`) become
  items too, so they come back later.

## Eval

```bash
pnpm eval              # tutor on eval/cases.json (billed API calls)
pnpm eval dative       # subset
MODEL=google/gemini-3.8-flash pnpm eval   # compare another model
```

See `eval/README.md` to add your own recordings. The eval then also measures
speech-to-text accuracy and whether the transcript kept your mistakes.

## Deploy

GitHub Actions → **Deploy Worker** → `@eastlake/app-misc-parley-api`, then
redeploy `@eastlake/app-core-api-gateway` (it now routes `/parley`).
