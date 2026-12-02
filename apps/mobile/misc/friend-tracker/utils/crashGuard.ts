import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'ft:last_crash';

type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = {
  getGlobalHandler: () => Handler;
  setGlobalHandler: (h: Handler) => void;
};

/** Remembers the last fatal JS error so the next launch can show it. */
export function installCrashGuard() {
  const utils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    const e = error as Error | undefined;
    AsyncStorage.setItem(
      KEY,
      `${new Date().toISOString()}\n${e?.message ?? String(error)}\n${e?.stack ?? ''}`
    ).catch(() => {});
    previous(error, isFatal);
  });
}

export async function readLastCrash(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function clearLastCrash() {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
