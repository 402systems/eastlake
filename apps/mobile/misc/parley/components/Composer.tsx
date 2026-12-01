import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { useHoldToTalk } from '../hooks/useHoldToTalk';
import { colors } from '../utils/colors';

type Phase = 'idle' | 'transcribing' | 'review' | 'typing';

interface Props {
  busy: boolean;
  onSend: (text: string, rawTranscript: string | null) => void;
  onError: (message: string) => void;
}

/**
 * Hold the mic to speak. The transcript comes back for you to check, since
 * speech-to-text can mishear, and only what you confirm gets graded.
 */
export function Composer({ busy, onSend, onError }: Props) {
  const { start, stop, isRecording, permissionDenied } = useHoldToTalk();
  const [phase, setPhase] = useState<Phase>('idle');
  const [draft, setDraft] = useState('');
  const [raw, setRaw] = useState<string | null>(null);

  const handleRelease = async () => {
    const uri = await stop();
    if (!uri) return;
    setPhase('transcribing');
    try {
      const { transcript } = await api.transcribe(uri);
      if (!transcript.trim()) {
        onError("Didn't catch that. Hold the mic and try again.");
        setPhase('idle');
        return;
      }
      setRaw(transcript);
      setDraft(transcript);
      setPhase('review');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Transcription failed');
      setPhase('idle');
    }
  };

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text, raw);
    setDraft('');
    setRaw(null);
    setPhase('idle');
  };

  const reset = () => {
    setDraft('');
    setRaw(null);
    setPhase('idle');
  };

  if (busy) {
    return (
      <View style={[styles.bar, styles.center]}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.status}>Listening to you carefully…</Text>
      </View>
    );
  }

  if (phase === 'review' || phase === 'typing') {
    return (
      <View style={styles.bar}>
        {phase === 'review' && (
          <Text style={styles.label}>
            Is this what you said? Fix anything it misheard.
          </Text>
        )}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          style={styles.input}
          multiline
          autoFocus={phase === 'typing'}
          placeholder="ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ…"
          placeholderTextColor={colors.textMuted}
        />
        <View style={styles.actions}>
          <Pressable onPress={reset} style={styles.secondary}>
            <Ionicons
              name={phase === 'review' ? 'refresh' : 'mic-outline'}
              size={18}
              color={colors.textSecondary}
            />
            <Text style={styles.secondaryText}>
              {phase === 'review' ? 'Re-record' : 'Speak instead'}
            </Text>
          </Pressable>
          <Pressable
            onPress={send}
            style={[styles.send, !draft.trim() && styles.disabled]}
            disabled={!draft.trim()}
          >
            <Text style={styles.sendText}>Send</Text>
            <Ionicons name="arrow-up" size={18} color={colors.bgCard} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bar, styles.center]}>
      {phase === 'transcribing' ? (
        <>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.status}>Transcribing…</Text>
        </>
      ) : (
        <>
          <Pressable
            onPressIn={start}
            onPressOut={handleRelease}
            style={[styles.mic, isRecording && styles.micActive]}
            accessibilityLabel="Hold to speak"
          >
            <Ionicons name="mic" size={34} color={colors.bgCard} />
          </Pressable>
          <Text style={styles.status}>
            {permissionDenied
              ? 'Microphone access is off. Enable it in Settings.'
              : isRecording
                ? 'Listening… release to stop'
                : 'Hold to speak'}
          </Text>
          <Pressable
            onPress={() => setPhase('typing')}
            hitSlop={8}
            style={styles.typeLink}
          >
            <Ionicons
              name="create-outline"
              size={16}
              color={colors.textTertiary}
            />
            <Text style={styles.typeLinkText}>Type instead</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bgCard,
    padding: 14,
    gap: 10,
  },
  center: { alignItems: 'center', paddingVertical: 18 },
  mic: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micActive: { transform: [{ scale: 1.12 }], backgroundColor: '#8f1b21' },
  status: { fontSize: 13, color: colors.textTertiary },
  typeLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  typeLinkText: { fontSize: 13, color: colors.textTertiary },
  label: { fontSize: 13, color: colors.textSecondary },
  input: {
    backgroundColor: colors.bgInput,
    borderRadius: 12,
    padding: 12,
    fontSize: 19,
    lineHeight: 28,
    color: colors.primary,
    minHeight: 56,
    maxHeight: 140,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  secondary: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 },
  secondaryText: { fontSize: 14, color: colors.textSecondary },
  send: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  sendText: { fontSize: 15, fontWeight: '600', color: colors.bgCard },
  disabled: { opacity: 0.4 },
});
