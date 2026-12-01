import { useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { speak } from '../utils/audio';
import { colors } from '../utils/colors';

interface Props {
  text: string;
  audio?: string | null;
  pace?: number;
  size?: number;
  color?: string;
}

/** Plays Kannada text aloud (tutor voice). Long-press plays it slowly. */
export function SpeakButton({
  text,
  audio,
  size = 20,
  color = colors.textTertiary,
}: Props) {
  const [loading, setLoading] = useState(false);
  const play = async (pace?: number) => {
    setLoading(true);
    try {
      await speak(text, pace ? null : audio, pace);
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Pressable
      onPress={() => play()}
      onLongPress={() => play(0.75)}
      hitSlop={10}
      accessibilityLabel="Play aloud. Long-press for slow."
    >
      {loading ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Ionicons name="volume-medium-outline" size={size} color={color} />
      )}
    </Pressable>
  );
}
