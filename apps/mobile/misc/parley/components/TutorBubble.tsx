import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TutorOutput } from '../api/types';
import { colors } from '../utils/colors';
import { SpeakButton } from './SpeakButton';

interface Props {
  tutor: TutorOutput;
  audio?: string | null;
  showRomanization: boolean;
}

export function TutorBubble({ tutor, audio, showRomanization }: Props) {
  const [showEnglish, setShowEnglish] = useState(false);
  const { reply, new_vocab } = tutor;
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.bubble}
        onPress={() => setShowEnglish((v) => !v)}
        accessibilityHint="Tap to show the English meaning"
      >
        <View style={styles.header}>
          <Text style={styles.kannada}>{reply.kannada}</Text>
          <SpeakButton text={reply.kannada} audio={audio} />
        </View>
        {showRomanization && (
          <Text style={styles.roman}>{reply.romanized}</Text>
        )}
        {showEnglish ? (
          <Text style={styles.english}>{reply.english}</Text>
        ) : (
          <Text style={styles.hint}>Tap for English</Text>
        )}
        {new_vocab.length > 0 && (
          <View style={styles.vocabRow}>
            {new_vocab.map((v) => (
              <View key={`${v.kind}:${v.key}`} style={styles.vocabChip}>
                <Text style={styles.vocabLabel}>{v.label}</Text>
                <Text style={styles.vocabGloss}>{v.gloss}</Text>
              </View>
            ))}
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', marginBottom: 12 },
  bubble: {
    maxWidth: '88%',
    backgroundColor: colors.bgTutor,
    borderRadius: 18,
    borderTopLeftRadius: 6,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  kannada: { flex: 1, fontSize: 21, lineHeight: 32, color: colors.primary },
  roman: {
    marginTop: 4,
    fontSize: 14,
    color: colors.textTertiary,
    fontStyle: 'italic',
  },
  english: { marginTop: 8, fontSize: 14, color: colors.textSecondary },
  hint: { marginTop: 8, fontSize: 12, color: colors.textMuted },
  vocabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  vocabChip: {
    backgroundColor: colors.turmericBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  vocabLabel: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  vocabGloss: { fontSize: 12, color: colors.textTertiary },
});
