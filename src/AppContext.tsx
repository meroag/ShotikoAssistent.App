import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {RsClient} from './api/rs/client';
import {describeError, RsError} from './api/rs/errors';
import {ServiceUserInfo} from './api/rs/types';
import {
  clearCredentials,
  loadCredentials,
  saveCredentials,
  StoredCredentials,
} from './storage/credentials';
import {
  clearDictionaries,
  Dictionaries,
  FALLBACK_DICTIONARIES,
  isStale,
  loadDictionaries,
  refreshDictionaries,
} from './storage/dictionaries';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  loadSettings,
  patchSettings,
} from './storage/settings';

interface AppContextValue {
  /** False until credentials and cached data have been read from disk. */
  ready: boolean;
  credentials: StoredCredentials | null;
  client: RsClient | null;
  settings: AppSettings;
  dictionaries: Dictionaries;
  /** Verifies credentials against rs.ge, then stores them. */
  connect(su: string, sp: string): Promise<ServiceUserInfo>;
  disconnect(): Promise<void>;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  syncDictionaries(): Promise<void>;
  /** Turns an error into a message, using the cached rs.ge error texts. */
  describe(error: unknown): string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({children}: {children: React.ReactNode}) {
  const [ready, setReady] = useState(false);
  const [credentials, setCredentials] = useState<StoredCredentials | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [dictionaries, setDictionaries] = useState<Dictionaries>(
    FALLBACK_DICTIONARIES,
  );
  const backgroundSyncStarted = useRef(false);

  const client = useMemo(
    () =>
      credentials
        ? new RsClient({su: credentials.su, sp: credentials.sp})
        : null,
    [credentials],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedCredentials, storedSettings, storedDictionaries] =
        await Promise.all([
          loadCredentials(),
          loadSettings(),
          loadDictionaries(),
        ]);
      if (cancelled) {
        return;
      }
      setCredentials(storedCredentials);
      setSettings(storedSettings);
      setDictionaries(storedDictionaries);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh reference data in the background when it is old. Failures are
  // ignored: the cached copy stays usable offline.
  useEffect(() => {
    if (!ready || !client || backgroundSyncStarted.current) {
      return;
    }
    if (!isStale(dictionaries)) {
      return;
    }
    backgroundSyncStarted.current = true;
    refreshDictionaries(client)
      .then(setDictionaries)
      .catch(() => undefined);
  }, [ready, client, dictionaries]);

  const connect = useCallback(async (su: string, sp: string) => {
    const trimmed = {su: su.trim(), sp};
    const probe = new RsClient(trimmed);
    const info = await probe.checkServiceUser();

    const storage = await saveCredentials(trimmed);
    setCredentials({...trimmed, storage});

    const nextSettings = await patchSettings({
      sellerUnId: info.unId,
      sellerSUserId: info.sUserId,
    });
    setSettings(nextSettings);

    // Reference data is small and only worth fetching once per connection.
    try {
      setDictionaries(await refreshDictionaries(probe));
    } catch {
      // Keep whatever is cached; the form falls back to free-text entry.
    }

    return info;
  }, []);

  const disconnect = useCallback(async () => {
    await clearCredentials();
    await clearDictionaries();
    setCredentials(null);
    setDictionaries(FALLBACK_DICTIONARIES);
    backgroundSyncStarted.current = false;
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings(await patchSettings(patch));
  }, []);

  const syncDictionaries = useCallback(async () => {
    if (!client) {
      return;
    }
    setDictionaries(await refreshDictionaries(client));
  }, [client]);

  const describe = useCallback(
    (error: unknown) => {
      if (error instanceof RsError) {
        const fromRs = dictionaries.errorCodes[error.code];
        if (fromRs) {
          return fromRs;
        }
      }
      return describeError(error);
    },
    [dictionaries],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      credentials,
      client,
      settings,
      dictionaries,
      connect,
      disconnect,
      updateSettings,
      syncDictionaries,
      describe,
    }),
    [
      ready,
      credentials,
      client,
      settings,
      dictionaries,
      connect,
      disconnect,
      updateSettings,
      syncDictionaries,
      describe,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return context;
}
