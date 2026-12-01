import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { useAuth } from '@eastlake/lib-core-supabase-auth/native/hooks/useAuth';
import { config } from '../parley.config';

const SETTINGS_KEY = 'parley:settings';

export interface Settings {
  showRomanization: boolean;
  autoPlayReplies: boolean;
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user, loading, signIn, signUp, signOut } = useAuth();
  const [settings, setSettings] = useState<Settings>(config.defaults);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then((raw) => {
      if (raw) setSettings({ ...config.defaults, ...JSON.parse(raw) });
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading: loading,
        signIn,
        signUp,
        signOut,
        settings,
        updateSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
