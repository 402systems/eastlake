# Parley eval

`cases.json` lists utterances with known mistakes, plus clean ones (`"expect": []`)
to catch over-correction. `expect` holds fragments that should appear in the
tutor's fixes. Separate accepted alternatives with `|`, e.g.
`"ಬರುತ್ತದೆ|ಬರುತ್ತೆ"` (formal | spoken).

Run it with `pnpm eval`. The script reads keys from `.dev.vars` and makes billed
calls to OpenRouter, and to Sarvam when cases have audio.

## Adding recordings (speech-to-text check)

1. Record yourself saying a case's `said` text exactly, mistakes included.
2. Save it as `audio/<id>.m4a` (any format Sarvam accepts works).
3. Add `"audio": "<id>.m4a"` to that case.

For each recording, the eval compares the transcript with `said` and reports
character error rate (CER). It also flags a case when the transcript no longer
contains the mistake, which means the speech-to-text "fixed" your grammar
before the tutor could see it.

Aim for about 30 cases, roughly a third of them clean.
