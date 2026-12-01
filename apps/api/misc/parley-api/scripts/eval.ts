/**
 * Scores the tutor (and speech-to-text, for cases with audio) on eval/cases.json.
 *
 *   pnpm eval            # all cases
 *   pnpm eval dative     # only cases whose id contains "dative"
 *   MODEL=google/gemini-3.8-flash pnpm eval   # compare another model
 *
 * Reads OPENROUTER_API_KEY and SARVAM_API_KEY from the environment or .dev.vars.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { transcribe } from '../src/sarvam';
import { getScenario } from '../src/scenarios';
import {
  runTutor,
  TUTOR_MODEL,
  TUTOR_EFFORT,
  type TutorOutput,
} from '../src/tutor';

interface Case {
  id: string;
  said: string;
  expect: string[];
  audio?: string;
}

const root = join(import.meta.dirname, '..');

function loadEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  const path = join(root, '.dev.vars');
  if (existsSync(path)) {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);
      if (m) env[m[1]] = m[2];
    }
  }
  return { ...env, ...(process.env as Record<string, string>) };
}

const normalize = (s: string) =>
  s.replace(/[\s.,!?।"'-]+/g, '').normalize('NFC');

function cer(ref: string, hyp: string): number {
  const a = [...normalize(ref)];
  const b = [...normalize(hyp)];
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(
        d[j] + 1,
        d[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      prev = tmp;
    }
  }
  return a.length ? d[b.length] / a.length : 0;
}

/** An expected fragment may list accepted alternatives: "ಬರುತ್ತದೆ|ಬರುತ್ತೆ". */
function found(out: TutorOutput, expected: string): boolean {
  return expected.split('|').some((alt) => {
    const f = normalize(alt);
    return (
      out.corrections.some((c) => normalize(c.correct).includes(f)) ||
      normalize(out.corrected_sentence ?? '').includes(f)
    );
  });
}

async function main() {
  const env = loadEnv();
  if (!env.OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY not set');
  const filter = process.argv[2];
  const cases = (
    JSON.parse(readFileSync(join(root, 'eval/cases.json'), 'utf8')) as Case[]
  ).filter((c) => !filter || c.id.includes(filter));

  const model = env.MODEL || TUTOR_MODEL;
  console.log(
    `Tutor: ${model} (effort ${TUTOR_EFFORT}), ${cases.length} cases\n`
  );
  let expected = 0;
  let hits = 0;
  let cleanCases = 0;
  let falseAlarms = 0;
  const cers: number[] = [];
  let sttHidMistake = 0;

  for (const c of cases) {
    let text = c.said;
    let sttNote = '';
    if (c.audio) {
      if (!env.SARVAM_API_KEY)
        throw new Error('SARVAM_API_KEY not set (needed for audio cases)');
      const bytes = readFileSync(join(root, 'eval/audio', c.audio));
      const t = await transcribe(
        env.SARVAM_API_KEY,
        new Blob([bytes]),
        c.audio
      );
      const score = cer(c.said, t.transcript);
      cers.push(score);
      // If the transcript already contains the fix, STT corrected the learner.
      const hid = c.expect.some((e) =>
        e
          .split('|')
          .some((alt) => normalize(t.transcript).includes(normalize(alt)))
      );
      if (hid) sttHidMistake++;
      sttNote = `  stt: "${t.transcript}" CER ${(score * 100).toFixed(1)}%${hid ? ' ⚠ STT fixed the mistake' : ''}\n`;
      text = t.transcript;
    }

    const { output } = await runTutor(
      env.OPENROUTER_API_KEY,
      getScenario('free'),
      { focus: [], known_keys: [] },
      [{ role: 'user', content: text }],
      { model }
    );

    let verdict: string;
    if (c.expect.length === 0) {
      cleanCases++;
      if (output.corrections.length) falseAlarms++;
      verdict = output.corrections.length ? '✗ over-corrected' : '✓ clean';
    } else {
      const got = c.expect.filter((e) => found(output, e));
      expected += c.expect.length;
      hits += got.length;
      verdict =
        got.length === c.expect.length
          ? '✓'
          : `✗ missed ${c.expect.filter((e) => !got.includes(e)).join(', ')}`;
    }

    console.log(`${verdict}  ${c.id}: ${text}`);
    process.stdout.write(sttNote);
    for (const k of output.corrections) {
      console.log(
        `    [${k.type}] ${k.you_said} → ${k.correct}  (${k.item.kind}:${k.item.key})  ${k.explanation}`
      );
    }
  }

  console.log('\n── Summary');
  if (expected)
    console.log(
      `Mistakes caught: ${hits}/${expected} (${((hits / expected) * 100).toFixed(0)}%)`
    );
  if (cleanCases)
    console.log(`Clean cases over-corrected: ${falseAlarms}/${cleanCases}`);
  if (cers.length) {
    const mean = cers.reduce((a, b) => a + b, 0) / cers.length;
    console.log(
      `STT mean CER: ${(mean * 100).toFixed(1)}% over ${cers.length} recordings`
    );
    console.log(`STT hid the mistake: ${sttHidMistake} recordings`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
