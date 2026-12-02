/**
 * Sarvam AI speech APIs (https://docs.sarvam.ai).
 *
 * STT uses `verbatim` mode on purpose: a learner's mistakes must survive
 * transcription. Modes that clean up the text would quietly "fix" the
 * grammar we are trying to catch.
 */

const BASE = 'https://api.sarvam.ai';

export const STT_MODEL = 'saaras:v4';
export const STT_MODE = 'verbatim';
export const TTS_MODEL = 'bulbul:v4-flash';
/** Kannada voices for bulbul:v4-flash: chaitra_kn_conversation, chetan_kn_conversation, chaitra_kn_narration, suchitra_kn_narration */
export const TTS_SPEAKER = 'chaitra_kn_conversation';

export interface Transcript {
  transcript: string;
  language_code: string | null;
}

/**
 * Sarvam checks the upload's MIME type and rejects non-standard labels such
 * as `audio/m4a`, which is what phones send for their AAC recordings. Map
 * those to the standard type; the bytes are unchanged.
 */
const MIME_FIXES: Record<string, string> = {
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mp4a-latm': 'audio/mp4',
};

function sarvamMimeType(audio: Blob, filename: string): string {
  const type = audio.type.toLowerCase();
  if (MIME_FIXES[type]) return MIME_FIXES[type];
  if (type && type !== 'application/octet-stream') return type;
  return /\.(m4a|mp4)$/i.test(filename)
    ? 'audio/mp4'
    : type || 'application/octet-stream';
}

export async function transcribe(
  apiKey: string,
  audio: Blob,
  filename: string
): Promise<Transcript> {
  const upload = new Blob([await audio.arrayBuffer()], {
    type: sarvamMimeType(audio, filename),
  });
  const form = new FormData();
  form.append('file', upload, filename);
  form.append('model', STT_MODEL);
  form.append('mode', STT_MODE);
  form.append('language_code', 'kn-IN');

  const res = await fetch(`${BASE}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': apiKey },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Sarvam STT failed (${res.status}): ${await res.text()}`);
  }
  const body = (await res.json()) as Transcript;
  return { transcript: body.transcript, language_code: body.language_code };
}

/** Returns base64-encoded MP3. Text must be in Kannada script. */
export async function synthesize(
  apiKey: string,
  text: string,
  pace = 1.0
): Promise<string> {
  const res = await fetch(`${BASE}/text-to-speech`, {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: text.slice(0, 2500),
      language_code: 'kn-IN',
      model: TTS_MODEL,
      speaker: TTS_SPEAKER,
      pace,
      output_audio_codec: 'mp3',
      speech_sample_rate: 24000,
    }),
  });
  if (!res.ok) {
    throw new Error(`Sarvam TTS failed (${res.status}): ${await res.text()}`);
  }
  const body = (await res.json()) as { audios: string[] };
  return body.audios[0];
}
