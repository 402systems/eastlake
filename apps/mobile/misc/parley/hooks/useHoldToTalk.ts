import { useCallback, useRef, useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { config } from '../parley.config';

/**
 * Press-and-hold recording. `start` on press-in, `stop` on press-out; stop
 * resolves to the recording's file URI, or null if the press was too short or
 * the mic is unavailable.
 */
export function useHoldToTalk() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const starting = useRef<Promise<boolean> | null>(null);
  const startedAt = useRef(0);

  const start = useCallback(() => {
    starting.current = (async () => {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        return false;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setIsRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      return true;
    })();
  }, [recorder]);

  const stop = useCallback(async (): Promise<string | null> => {
    const started = await starting.current;
    starting.current = null;
    if (!started) return null;
    await recorder.stop();
    setIsRecording(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (Date.now() - startedAt.current < config.minRecordingMs) return null;
    return recorder.uri;
  }, [recorder]);

  return { start, stop, isRecording, permissionDenied };
}
