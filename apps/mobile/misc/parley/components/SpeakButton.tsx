import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hasDeviceKannadaVoice, speakDevice, speakHD } from '../utils/audio';
import { colors } from '../utils/colors';

interface Props {
  text: string;
  size?: number;
  color?: string;
}

/**
 * 🔊 plays the free phone voice (long-press: slow). HD plays Sarvam's natural
 * voice, which costs a little per reply. Without a Kannada phone voice, 🔊
 * falls back to HD.
 */
export function SpeakButton({
  text,
  size = 20,
  color = colors.textTertiary,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [hasDevice, setHasDevice] = useState(true);

  useEffect(() => {
    hasDeviceKannadaVoice().then(setHasDevice);
  }, []);

  const hd = async (pace = 1) => {
    setLoading(true);
    try {
      await speakHD(text, pace);
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
    }
  };

  const free = async (rate = 1) => {
    if (!(await speakDevice(text, rate))) await hd(rate);
  };

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => free()}
        onLongPress={() => free(0.7)}
        hitSlop={10}
        accessibilityLabel="Play aloud. Long-press for slow."
      >
        <Ionicons name="volume-medium-outline" size={size} color={color} />
      </Pressable>
      {hasDevice &&
        (loading ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <Pressable
            onPress={() => hd()}
            onLongPress={() => hd(0.75)}
            hitSlop={8}
            style={[styles.hd, { borderColor: color }]}
            accessibilityLabel="Play in the natural HD voice"
          >
            <Text style={[styles.hdText, { color }]}>HD</Text>
          </Pressable>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hd: {
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  hdText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
});
