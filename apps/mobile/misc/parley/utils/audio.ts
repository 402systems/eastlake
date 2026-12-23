import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { api } from '../api/client';

/**
 * Two voices:
 * - device: the phone's built-in Kannada text-to-speech. Free, a bit robotic.
 *   Used for auto-play and the 🔊 button.
 * - hd: Sarvam's Bulbul voice. Natural, but billed per character (about
 *   ₹0.3 a reply), so it only plays when you ask for it.
 */

let player: AudioPlayer | null = null;
let lastFile: File | null = null;

/** HD clips already fetched this session, keyed by pace + text, so replays are free. */
const cache = new Map<string, string>();
const CACHE_LIMIT = 30;

function remember(key: string, audio: string) {
  cache.set(key, audio);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

async function stopAll() {
  player?.pause();
  await Speech.stop();
}

let kannadaVoice: Promise<boolean> | null = null;

/** Whether the phone has a Kannada text-to-speech voice installed. */
export function hasDeviceKannadaVoice(): Promise<boolean> {
  kannadaVoice ??= Speech.getAvailableVoicesAsync()
    .then((voices) =>
      voices.some((v) => v.language.toLowerCase().startsWith('kn'))
    )
    .catch(() => false);
  return kannadaVoice;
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

/** Sarvam HD voice (billed). */
export async function speakHD(text: string, pace = 1): Promise<void> {
  await stopAll();
  const key = `${pace}:${text}`;
  let clip = cache.get(key);
  if (!clip) {
    clip = (await api.tts(text, pace)).audio;
    remember(key, clip);
  }
  await playBase64Mp3(clip);
}

/**
 * Free on-device voice. Returns false (and plays nothing) when the phone has
 * no Kannada voice; Settings → Text-to-speech → Install voice data → Kannada.
 */
export async function speakDevice(text: string, rate = 1): Promise<boolean> {
  if (!(await hasDeviceKannadaVoice())) return false;
  await stopAll();
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
  Speech.speak(text, { language: 'kn-IN', rate });
  return true;
}
