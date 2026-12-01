import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { api } from '../api/client';

let player: AudioPlayer | null = null;
let lastFile: File | null = null;

/** Recent tutor audio, keyed by text, so replays don't hit the API again. */
const cache = new Map<string, string>();
const CACHE_LIMIT = 30;

function remember(key: string, audio: string) {
  cache.set(key, audio);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

export async function playBase64Mp3(base64: string): Promise<void> {
  // Leave recording mode, or iOS plays through the earpiece.
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });

  const file = new File(Paths.cache, `parley-${Date.now()}.mp3`);
  file.create({ overwrite: true });
  file.write(base64, { encoding: 'base64' });

  player?.remove();
  try {
    lastFile?.delete();
  } catch {
    // Already gone; nothing to clean up.
  }
  lastFile = file;
  player = createAudioPlayer(file.uri);
  player.play();
}

/** Plays Kannada text, using audio the server already sent when available. */
export async function speak(
  text: string,
  audio?: string | null,
  pace?: number
): Promise<void> {
  const key = `${pace ?? 1}:${text}`;
  if (audio) remember(key, audio);
  let clip = cache.get(key);
  if (!clip) {
    clip = (await api.tts(text, pace)).audio;
    remember(key, clip);
  }
  await playBase64Mp3(clip);
}
