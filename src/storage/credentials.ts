import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

import {RsCredentials} from '../api/rs/client';

/**
 * Storage for the rs.ge service user.
 *
 * The password goes into the Android keystore through `react-native-keychain`.
 * If the keystore is unavailable (some vendor ROMs refuse to create keys) we
 * fall back to app-private storage and say so in Settings, rather than leaving
 * the user unable to use the app at all.
 */

const KEYCHAIN_SERVICE = 'ge.rs.shotiko-assistent';
const FALLBACK_KEY = '@shotiko/credentials';
const FALLBACK_FLAG_KEY = '@shotiko/credentials-fallback';

export type CredentialsStorageKind = 'keystore' | 'app-private';

export interface StoredCredentials extends RsCredentials {
  storage: CredentialsStorageKind;
}

async function saveToFallback(credentials: RsCredentials): Promise<void> {
  await AsyncStorage.setMany({
    [FALLBACK_KEY]: JSON.stringify(credentials),
    [FALLBACK_FLAG_KEY]: 'true',
  });
}

export async function saveCredentials(
  credentials: RsCredentials,
): Promise<CredentialsStorageKind> {
  try {
    await Keychain.setGenericPassword(credentials.su, credentials.sp, {
      service: KEYCHAIN_SERVICE,
    });
    await AsyncStorage.removeMany([FALLBACK_KEY, FALLBACK_FLAG_KEY]);
    return 'keystore';
  } catch {
    await saveToFallback(credentials);
    return 'app-private';
  }
}

export async function loadCredentials(): Promise<StoredCredentials | null> {
  try {
    const entry = await Keychain.getGenericPassword({service: KEYCHAIN_SERVICE});
    if (entry && entry.username) {
      return {su: entry.username, sp: entry.password, storage: 'keystore'};
    }
  } catch {
    // Fall through to the app-private copy below.
  }

  const raw = await AsyncStorage.getItem(FALLBACK_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as RsCredentials;
    if (!parsed.su) {
      return null;
    }
    return {...parsed, storage: 'app-private'};
  } catch {
    return null;
  }
}

export async function clearCredentials(): Promise<void> {
  try {
    await Keychain.resetGenericPassword({service: KEYCHAIN_SERVICE});
  } catch {
    // Nothing stored in the keystore; the fallback below is still cleared.
  }
  await AsyncStorage.removeMany([FALLBACK_KEY, FALLBACK_FLAG_KEY]);
}
