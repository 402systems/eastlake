import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { api } from '../../api/client';
import type { Attempt, Item } from '../../api/types';
import { useAppContext } from '../../context/AppContext';
import { colors } from '../../utils/colors';

function dueLabel(item: Item): string {
  const ms = new Date(item.due_at).getTime() - Date.now();
  if (ms <= 0) return 'Practising next session';
  const days = Math.round(ms / 86_400_000);
  return days <= 1 ? 'Back tomorrow' : `Back in ${days} days`;
}

export default function ReviewScreen() {
  const { signOut } = useAppContext();
  const [items, setItems] = useState<Item[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Record<string, Attempt[]>>({});

  const load = useCallback(async () => {
    try {
      setItems(await api.items());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const toggle = async (item: Item) => {
    if (openId === item.id) return setOpenId(null);
    setOpenId(item.id);
    if (!attempts[item.id]) {
      const list = await api.attempts(item.id).catch(() => []);
      setAttempts((a) => ({ ...a, [item.id]: list }));
    }
  };

  if (!items && !error) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <ActivityIndicator color={colors.textMuted} />
      </SafeAreaView>
    );
  }

  const list = items ?? [];
  const struggling = list.filter((i) => i.times_wrong > i.times_correct);
  const learning = list.filter(
    (i) =>
      i.times_wrong <= i.times_correct && i.times_wrong + i.times_correct > 0
  );
  const fresh = list.filter((i) => i.times_wrong + i.times_correct === 0);
  const sections = [
    { title: 'Needs work', data: struggling },
    { title: 'Getting there', data: learning },
    { title: 'New words from your tutor', data: fresh },
  ].filter((s) => s.data.length > 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Review</Text>
        <Pressable onPress={signOut} hitSlop={8}>
          <Text style={styles.signOut}>Sign out</Text>
        </Pressable>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.id}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {error ??
              'Nothing here yet. Have a conversation and your mistakes will show up here. The tutor brings them back in later chats.'}
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.section}>
            {section.title} · {section.data.length}
          </Text>
        )}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => toggle(item)}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.kind}>
                  {item.kind === 'vocab' ? 'Word' : 'Grammar'}
                </Text>
                <Text style={styles.label}>{item.label}</Text>
                {item.gloss && <Text style={styles.gloss}>{item.gloss}</Text>}
              </View>
              <View style={styles.counts}>
                <Text style={styles.right}>✓ {item.times_correct}</Text>
                <Text style={styles.wrong}>✗ {item.times_wrong}</Text>
              </View>
            </View>
            <Text style={styles.due}>{dueLabel(item)}</Text>
            {openId === item.id && (
              <View style={styles.attempts}>
                {(attempts[item.id] ?? []).length === 0 ? (
                  <Text style={styles.gloss}>No attempts recorded yet.</Text>
                ) : (
                  attempts[item.id].map((a) => (
                    <View key={a.id} style={styles.attempt}>
                      {a.correct ? (
                        <Text style={styles.right}>✓ Used correctly</Text>
                      ) : (
                        <>
                          <Text style={styles.diff}>
                            <Text style={styles.strike}>{a.you_said}</Text>
                            {'  →  '}
                            <Text style={styles.right}>{a.correction}</Text>
                          </Text>
                          {a.explanation && (
                            <Text style={styles.gloss}>{a.explanation}</Text>
                          )}
                        </>
                      )}
                    </View>
                  ))
                )}
              </View>
            )}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgScreen },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.primary },
  signOut: { fontSize: 14, color: colors.textTertiary },
  content: { padding: 16, paddingBottom: 40 },
  empty: {
    marginTop: 40,
    textAlign: 'center',
    color: colors.textTertiary,
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  section: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.textTertiary,
    marginTop: 16,
    marginBottom: 8,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 8,
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  kind: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.accent,
    textTransform: 'uppercase',
  },
  label: { fontSize: 18, color: colors.primary, marginTop: 2 },
  gloss: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  counts: { alignItems: 'flex-end', gap: 2 },
  right: { color: colors.good, fontWeight: '600' },
  wrong: { color: colors.error, fontWeight: '600' },
  due: { fontSize: 12, color: colors.textMuted, marginTop: 8 },
  attempts: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 10,
  },
  attempt: { gap: 2 },
  diff: { fontSize: 15, color: colors.textTertiary },
  strike: { color: colors.error, textDecorationLine: 'line-through' },
});
