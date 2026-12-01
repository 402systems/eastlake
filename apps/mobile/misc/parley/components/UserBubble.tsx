import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Correction, TutorOutput } from '../api/types';
import { colors } from '../utils/colors';
import { SpeakButton } from './SpeakButton';

const TYPE_LABEL: Record<Correction['type'], string> = {
  case: 'Case ending',
  tense: 'Tense',
  agreement: 'Agreement',
  honorific: 'Honorific',
  vocab: 'Word choice',
  word_order: 'Word order',
  unnatural: 'Sounds unnatural',
};

interface Props {
  text: string;
  /** The tutor's assessment of this message (from the next tutor turn). */
  tutor: TutorOutput;
}

export function UserBubble({ text, tutor }: Props) {
  const [expanded, setExpanded] = useState(true);
  const { corrections, corrected_sentence } = tutor;
  const clean = corrections.length === 0;

  return (
    <View style={styles.row}>
      <View style={styles.bubble}>
        <Text style={styles.text}>{text}</Text>
        {clean && <Text style={styles.clean}>✓ Sounds right</Text>}
      </View>

      {!clean && (
        <Pressable style={styles.card} onPress={() => setExpanded((v) => !v)}>
          {corrected_sentence && (
            <View style={styles.better}>
              <Text style={styles.betterText}>{corrected_sentence}</Text>
              <SpeakButton text={corrected_sentence} color={colors.good} />
            </View>
          )}
          {expanded &&
            corrections.map((c, i) => (
              <View key={i} style={styles.correction}>
                <Text style={styles.type}>{TYPE_LABEL[c.type]}</Text>
                <Text style={styles.diff}>
                  <Text style={styles.wrong}>{c.you_said}</Text>
                  {'  →  '}
                  <Text style={styles.right}>{c.correct}</Text>
                </Text>
                <Text style={styles.explanation}>{c.explanation}</Text>
              </View>
            ))}
          {!expanded && (
            <Text style={styles.collapsed}>
              {corrections.length} correction{corrections.length > 1 ? 's' : ''}
              . Tap to show.
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-end', marginBottom: 12 },
  bubble: {
    maxWidth: '88%',
    backgroundColor: colors.bgUser,
    borderRadius: 18,
    borderTopRightRadius: 6,
    padding: 14,
  },
  text: { fontSize: 19, lineHeight: 28, color: colors.primary },
  clean: { marginTop: 6, fontSize: 12, color: colors.good, fontWeight: '600' },
  card: {
    maxWidth: '88%',
    marginTop: 6,
    backgroundColor: colors.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  better: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.goodBg,
    borderRadius: 10,
    padding: 10,
  },
  betterText: { flex: 1, fontSize: 17, lineHeight: 26, color: colors.good },
  correction: { gap: 2 },
  type: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.accent,
  },
  diff: { fontSize: 16, lineHeight: 24, color: colors.textTertiary },
  wrong: { color: colors.error, textDecorationLine: 'line-through' },
  right: { color: colors.good, fontWeight: '600' },
  explanation: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  collapsed: { fontSize: 12, color: colors.textMuted },
});
