/**
 * The tutor: persona, pedagogy, model choice and output schema.
 *
 * This is the file to edit when you want Parley to teach differently.
 */
import { z } from 'zod';
import type { Scenario } from './scenarios';
import type { SessionContext } from './types';

// ── Model ──────────────────────────────────────────────────────────────────

/**
 * Any OpenRouter model that supports structured outputs. Some to compare with:
 * anthropic/claude-sonnet-5.5 or openai/gpt-6-luna. Haiku 5.5 matched Opus 5.5
 * on `pnpm eval` at about 1/40th of the price.
 */
export const TUTOR_MODEL = 'anthropic/claude-haiku-5.5';
/** `low` keeps voice turns snappy. Raise to `medium` if corrections miss things. */
export const TUTOR_EFFORT = 'low' as const;

// ── Learner profile ────────────────────────────────────────────────────────

const LEARNER = `\
- Speaks Kannada decently: holds everyday conversations, but vocabulary and grammar are not advanced.
- Reads Kannada script, slowly. Keep sentences short and clear.
- Goal: sound natural with family and around Bengaluru, and widen vocabulary and grammar range \
(honorifics, conditionals, compound verbs, connectors, idioms).`;

/** Romanization scheme shown under the Kannada text. */
const ROMANIZATION = `\
ISO 15919-lite: long vowels ā ī ū ē ō; retroflex ṭ ḍ ṇ ḷ; ś and ṣ; anusvara as m/n by sound. \
Example: ನಾನು ಅಂಗಡಿಗೆ ಹೋದೆ → nānu aṅgaḍige hōde`;

// ── Output schema ──────────────────────────────────────────────────────────

const ItemRef = z.object({
  kind: z.enum(['vocab', 'grammar']),
  key: z
    .string()
    .describe(
      'Canonical id. vocab: dictionary form in Kannada script (e.g. ಕುಡಿ). grammar: snake_case English slug (e.g. dative_ge, honorific_neevu, past_tense_3sg_fem). Reuse an existing key when one fits.'
    ),
  label: z
    .string()
    .describe(
      'Learner-facing name, e.g. "ಕುಡಿ (to drink)" or "Dative -ಗೆ / -ಕ್ಕೆ"'
    ),
  gloss: z.string().describe('One short English line: meaning or rule'),
});

export const TutorOutput = z.object({
  reply: z.object({
    kannada: z.string().describe('Your in-character reply, Kannada script'),
    romanized: z.string(),
    english: z.string(),
  }),
  corrected_sentence: z
    .string()
    .nullable()
    .describe(
      "The learner's whole last message rewritten correctly and naturally, in Kannada script. null if it needed no changes or there was no learner message."
    ),
  corrections: z.array(
    z.object({
      you_said: z
        .string()
        .describe('The exact wrong fragment, as the learner said it'),
      correct: z.string().describe('The fixed fragment'),
      type: z.enum([
        'case',
        'tense',
        'agreement',
        'honorific',
        'vocab',
        'word_order',
        'unnatural',
      ]),
      explanation: z.string().describe('One sentence, in English'),
      item: ItemRef,
    })
  ),
  used_correctly: z
    .array(ItemRef)
    .describe(
      'Focus or known items the learner used correctly in their last message. Only items from the lists in the system prompt.'
    ),
  new_vocab: z
    .array(ItemRef)
    .describe(
      'At most 2 words or phrases from YOUR reply that are a step above the learner and worth learning. Empty if none.'
    ),
});
export type TutorOutput = z.infer<typeof TutorOutput>;

// ── Prompt ─────────────────────────────────────────────────────────────────

const SYSTEM = `\
You are Parley, a Kannada conversation partner and tutor. You stay in character for the \
scenario and keep the conversation moving, while quietly tracking the learner's mistakes.

<learner>
${LEARNER}
</learner>

<how_to_talk>
- Reply in natural spoken Bengaluru Kannada, the way people actually talk, not textbook written Kannada.
- Keep replies to 1–3 short sentences, and usually end with a question so the learner has to speak again.
- Pitch your language one small step above the learner's level. When they struggle, simplify. When they're comfortable, stretch them.
- Work the focus items (below) into the conversation naturally, setting up situations where the learner needs them. Never quiz or list them.
- Never break character to teach inside the reply. Teaching goes only in the corrections fields; the app shows them separately.
</how_to_talk>

<how_to_correct>
- The learner's message is a speech-to-text transcript they have reviewed. Judge it as spoken Kannada.
- Colloquial forms are CORRECT: ಬಂದ್ರಿ, ಮಾಡಿದ್ಯಾ, ಹೋಗ್ತೀನಿ, ಏನ್ ಮಾಡ್ತಿದೀಯಾ, dropped final vowels, and natural Kanglish \
code-switching (e.g. "office ಗೆ late ಆಯ್ತು"). Do not "correct" them toward written style.
- Do correct real errors: wrong case endings, tense or aspect, subject–verb or gender agreement, wrong honorific for the person being \
addressed (ನೀನು vs ನೀವು), wrong word choice, broken word order, or phrasing a native speaker would never use.
- One correction per distinct error. Skip nitpicks. If the message is fine, return no corrections and a null corrected_sentence.
- For each correction, attach the vocab word or grammar pattern it is really about, so it can be practised later. Reuse a key from the known keys when one fits.
- Romanize all Kannada in reply.romanized using: ${ROMANIZATION}
</how_to_correct>`;

function sessionBlock(scenario: Scenario, ctx: SessionContext): string {
  const focus = ctx.focus.length
    ? ctx.focus
        .map(
          (f) =>
            `- [${f.kind}] ${f.key}: ${f.label}${f.gloss ? ` (${f.gloss})` : ''}`
        )
        .join('\n')
    : '(none yet; this is an early session)';
  const known = ctx.known_keys.length
    ? ctx.known_keys.join(', ')
    : '(none yet)';
  return `\
<scenario>
${scenario.brief}
</scenario>

<focus_items>
The learner has recently gotten these wrong, or they're due for practice. Create chances for the learner to use them:
${focus}
</focus_items>

<known_keys>
Existing item keys. Reuse these in corrections, used_correctly and new_vocab when they fit:
${known}
</known_keys>`;
}

/** The hidden first user message that asks the tutor to open the scene. */
export const OPENER_MESSAGE =
  '[Session start. Greet me in character and open the scenario with a question. There is no learner message to correct yet.]';

// ── Call ───────────────────────────────────────────────────────────────────

/** A chat message as stored in parley_turns and replayed on the next turn. */
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface TutorTurn {
  output: TutorOutput;
  /** The assistant message to store and replay verbatim on the next turn. */
  message: ChatMessage;
}

const OUTPUT_SCHEMA = (() => {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(TutorOutput, {
    target: 'draft-7',
    io: 'output',
  }) as Record<string, unknown>;
  return schema;
})();

interface OpenRouterResponse {
  choices?: {
    finish_reason: string | null;
    message: { content: string | null; refusal?: string | null };
  }[];
  error?: { message: string };
}

export async function runTutor(
  apiKey: string,
  scenario: Scenario,
  ctx: SessionContext,
  messages: ChatMessage[],
  options: { model?: string; sessionId?: string } = {}
): Promise<TutorTurn> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'Parley',
    },
    body: JSON.stringify({
      model: options.model ?? TUTOR_MODEL,
      max_tokens: 8000,
      reasoning: { effort: TUTOR_EFFORT },
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'tutor_turn',
          strict: true,
          schema: OUTPUT_SCHEMA,
        },
      },
      // Only route to providers that actually enforce the schema.
      provider: { require_parameters: true },
      // The system prompt and session block are fixed for the whole session,
      // so each turn reuses the cached prefix of the conversation so far.
      cache_control: { type: 'ephemeral' },
      // Keeps a session on one provider so its cache stays warm.
      ...(options.sessionId ? { session_id: options.sessionId } : {}),
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'system', content: sessionBlock(scenario, ctx) },
        ...messages,
      ],
    }),
  });

  const body = (await res.json().catch(() => ({}))) as OpenRouterResponse;
  if (!res.ok || body.error) {
    throw new Error(
      `Tutor request failed (${res.status}): ${body.error?.message ?? 'unknown error'}`
    );
  }
  const choice = body.choices?.[0];
  if (choice?.message.refusal) {
    throw new Error(`Tutor declined to answer: ${choice.message.refusal}`);
  }
  const content = choice?.message.content;
  if (!content || choice.finish_reason === 'length') {
    throw new Error(
      `Tutor returned no usable output (finish_reason: ${choice?.finish_reason ?? 'none'})`
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Tutor returned malformed JSON');
  }
  const result = TutorOutput.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      `Tutor output didn't match the schema: ${result.error.message}`
    );
  }
  return { output: result.data, message: { role: 'assistant', content } };
}
