import '../global.css';
import { useEffect, useState } from 'react';
import { ScrollView, Text, Pressable, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  installCrashGuard,
  readLastCrash,
  clearLastCrash,
} from '../utils/crashGuard';

installCrashGuard();

function CrashScreen({
  text,
  onDismiss,
}: {
  text: string;
  onDismiss?: () => void;
}) {
  return (
    <View
      style={{ flex: 1, paddingTop: 60, padding: 16, backgroundColor: '#fff' }}
    >
      <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 8 }}>
        Friend Tracker hit an error
      </Text>
      <ScrollView style={{ flex: 1 }}>
        <Text selectable style={{ fontFamily: 'monospace', fontSize: 12 }}>
          {text}
        </Text>
      </ScrollView>
      {onDismiss && (
        <Pressable
          onPress={onDismiss}
          style={{ padding: 14, backgroundColor: '#111', marginTop: 12 }}
        >
          <Text style={{ color: '#fff', textAlign: 'center' }}>Dismiss</Text>
        </Pressable>
      )}
    </View>
  );
}

export function ErrorBoundary({ error }: { error: Error }) {
  return <CrashScreen text={`${error.message}\n${error.stack ?? ''}`} />;
}

/** Loads the app lazily so an error while importing it is shown, not fatal. */
// Lazy require on purpose: an import-time crash must be catchable here.
/* eslint-disable @typescript-eslint/no-require-imports */
function loadApp() {
  try {
    return {
      mod: require('../context/AppContext') as typeof import('../context/AppContext'),
      error: null,
    };
  } catch (e) {
    return { mod: null, error: e as Error };
  }
}

function App() {
  const [loaded] = useState(loadApp);
  if (!loaded.mod) {
    return (
      <CrashScreen
        text={`Startup error: ${loaded.error?.message}\n${loaded.error?.stack ?? ''}`}
      />
    );
  }
  const { AppProvider } = loaded.mod;
  return (
    <AppProvider>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="dark" />
    </AppProvider>
  );
}

export default function RootLayout() {
  const [lastCrash, setLastCrash] = useState<string | null>(null);
  useEffect(() => {
    readLastCrash().then(setLastCrash);
  }, []);
  if (lastCrash) {
    return (
      <CrashScreen
        text={`Previous launch crashed:\n${lastCrash}`}
        onDismiss={() => {
          clearLastCrash();
          setLastCrash(null);
        }}
      />
    );
  }
  return <App />;
}
