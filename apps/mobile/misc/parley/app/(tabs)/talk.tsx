import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../api/client';
import type { Scenario, Session, Turn } from '../../api/types';
import { Composer } from '../../components/Composer';
import { TutorBubble } from '../../components/TutorBubble';
import { UserBubble } from '../../components/UserBubble';
import { useAppContext } from '../../context/AppContext';
import { playBase64Mp3 } from '../../utils/audio';
import { colors } from '../../utils/colors';

const CURRENT_SESSION_KEY = 'parley:current-session';
/** Pick up where you left off if the last conversation is this recent. */
const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;

export default function TalkScreen() {
  const { settings, updateSettings } = useAppContext();
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [audio, setAudio] = useState<Record<string, string | null>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  const autoplay = useCallback(
    (clip: string | null) => {
      if (clip && settings.autoPlayReplies)
        playBase64Mp3(clip).catch(console.warn);
    },
    [settings.autoPlayReplies]
  );

  useEffect(() => {
    api
      .scenarios()
      .then(setScenarios)
      .catch(() => setScenarios([]));
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(CURRENT_SESSION_KEY);
        if (!saved) return;
        const { id, at } = JSON.parse(saved) as { id: string; at: number };
        if (Date.now() - at > RESUME_WINDOW_MS) return;
        const res = await api.getSession(id);
        setSession(res.session);
        setTurns(res.turns);
      } catch {
        await AsyncStorage.removeItem(CURRENT_SESSION_KEY);
      } finally {
        setRestoring(false);
      }
    })();
  }, []);

  const start = async (scenario: string) => {
    setStarting(true);
    setError(null);
    try {
      const res = await api.startSession(scenario);
      setSession(res.session);
      setTurns([res.turn]);
      setAudio({ [res.turn.id]: res.audio });
      await AsyncStorage.setItem(
        CURRENT_SESSION_KEY,
        JSON.stringify({ id: res.session.id, at: Date.now() })
      );
      autoplay(res.audio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start');
    } finally {
      setStarting(false);
    }
  };

  const send = async (text: string, rawTranscript: string | null) => {
    if (!session) return;
    setPending(text);
    setError(null);
    try {
      const res = await api.takeTurn(session.id, text, rawTranscript);
      setTurns((t) => [...t, res.turn]);
      setAudio((a) => ({ ...a, [res.turn.id]: res.audio }));
      await AsyncStorage.setItem(
        CURRENT_SESSION_KEY,
        JSON.stringify({ id: session.id, at: Date.now() })
      );
      autoplay(res.audio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setPending(null);
    }
  };

  const endSession = () =>
    Alert.alert(
      'New conversation?',
      'Your mistakes from this one are already saved for review.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'New conversation',
          onPress: async () => {
            await AsyncStorage.removeItem(CURRENT_SESSION_KEY);
            setSession(null);
            setTurns([]);
            setAudio({});
          },
        },
      ]
    );

  const header = (
    <View style={styles.header}>
      <Text style={styles.title}>
        {session
          ? (scenarios.find((s) => s.id === session.scenario)?.title ??
            'Conversation')
          : 'Parley'}
      </Text>
      <View style={styles.headerActions}>
        <Pressable
          onPress={() =>
            updateSettings({ showRomanization: !settings.showRomanization })
          }
          hitSlop={8}
          style={[styles.toggle, settings.showRomanization && styles.toggleOn]}
          accessibilityLabel="Toggle romanization"
        >
          <Text
            style={[
              styles.toggleText,
              settings.showRomanization && styles.toggleTextOn,
            ]}
          >
            abc
          </Text>
        </Pressable>
        <Pressable
          onPress={() =>
            updateSettings({ autoPlayReplies: !settings.autoPlayReplies })
          }
          hitSlop={8}
          accessibilityLabel="Toggle auto-play"
        >
          <Ionicons
            name={
              settings.autoPlayReplies
                ? 'volume-high-outline'
                : 'volume-mute-outline'
            }
            size={22}
            color={colors.textSecondary}
          />
        </Pressable>
        {session && (
          <Pressable
            onPress={endSession}
            hitSlop={8}
            accessibilityLabel="New conversation"
          >
            <Ionicons
              name="add-circle-outline"
              size={24}
              color={colors.textSecondary}
            />
          </Pressable>
        )}
      </View>
    </View>
  );

  if (restoring) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <ActivityIndicator color={colors.textMuted} />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {header}
        <ScrollView contentContainerStyle={styles.pickerContent}>
          <Text style={styles.pickerTitle}>
            What do you want to talk about?
          </Text>
          <View style={styles.grid}>
            {scenarios.map((s) => (
              <Pressable
                key={s.id}
                style={styles.scenario}
                onPress={() => start(s.id)}
                disabled={starting}
              >
                <Text style={styles.scenarioEmoji}>{s.emoji}</Text>
                <Text style={styles.scenarioTitle}>{s.title}</Text>
              </Pressable>
            ))}
          </View>
          {scenarios.length === 0 && !starting && (
            <Pressable style={styles.scenario} onPress={() => start('free')}>
              <Text style={styles.scenarioEmoji}>💬</Text>
              <Text style={styles.scenarioTitle}>Free chat</Text>
            </Pressable>
          )}
          {starting && (
            <ActivityIndicator
              style={{ marginTop: 24 }}
              color={colors.accent}
            />
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {header}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.chat}
          onContentSizeChange={() =>
            scroll.current?.scrollToEnd({ animated: true })
          }
        >
          {turns.map((t) => (
            <View key={t.id}>
              {t.user_text && <UserBubble text={t.user_text} tutor={t.tutor} />}
              <TutorBubble
                tutor={t.tutor}
                audio={audio[t.id]}
                showRomanization={settings.showRomanization}
              />
            </View>
          ))}
          {pending && (
            <View style={styles.pendingRow}>
              <View style={styles.pending}>
                <Text style={styles.pendingText}>{pending}</Text>
              </View>
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
        <Composer busy={!!pending} onSend={send} onError={setError} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgScreen },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 1,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggle: {
    borderWidth: 1,
    borderColor: colors.borderMuted,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  toggleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: colors.textSecondary,
  },
  toggleTextOn: { color: colors.bgCard },
  pickerContent: { padding: 20 },
  pickerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 16,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  scenario: {
    width: '47%',
    backgroundColor: colors.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 8,
  },
  scenarioEmoji: { fontSize: 28 },
  scenarioTitle: { fontSize: 15, fontWeight: '600', color: colors.primary },
  chat: { padding: 16, paddingBottom: 24 },
  pendingRow: { alignItems: 'flex-end', marginBottom: 12 },
  pending: {
    maxWidth: '88%',
    backgroundColor: colors.bgUser,
    borderRadius: 18,
    borderTopRightRadius: 6,
    padding: 14,
    opacity: 0.6,
  },
  pendingText: { fontSize: 19, lineHeight: 28, color: colors.primary },
  error: {
    marginTop: 12,
    color: colors.error,
    backgroundColor: colors.errorBg,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
  },
});
