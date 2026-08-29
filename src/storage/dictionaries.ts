import {RsClient} from '../api/rs/client';
import {UNIT_ID_OTHER, WaybillType} from '../api/rs/constants';
import {RsDictionaryItem} from '../api/rs/types';
import {readJson, removeKeys, writeJson} from './store';

/**
 * rs.ge reference data (units, transport types, waybill types, error texts)
 * cached on the device so the form works without a round trip every time.
 */

const DICTIONARIES_KEY = '@shotiko/dictionaries';
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export interface Dictionaries {
  units: RsDictionaryItem[];
  transportTypes: RsDictionaryItem[];
  waybillTypes: RsDictionaryItem[];
  errorCodes: Record<number, string>;
  fetchedAt: number;
}

/**
 * Used until the first successful sync. `99` ("other") is always available, so
 * a waybill can be filled in with a free-text unit even before rs.ge answers.
 * The transport and waybill type ids match those used by the Mark4 backend.
 */
export const FALLBACK_DICTIONARIES: Dictionaries = {
  units: [{id: UNIT_ID_OTHER, name: 'სხვა'}],
  transportTypes: [
    {id: '1', name: 'ტრანსპორტირებით'},
    {id: '4', name: 'სხვა'},
    {id: '7', name: 'მოპედი/მოტოციკლი'},
  ],
  waybillTypes: [
    {id: String(WaybillType.Movement), name: 'გადაზიდვა'},
    {id: String(WaybillType.WithTransportation), name: 'ტრანსპორტირებით'},
    {
      id: String(WaybillType.WithoutTransportation),
      name: 'ტრანსპორტირების გარეშე',
    },
    {id: String(WaybillType.Distribution), name: 'დისტრიბუცია'},
    {id: String(WaybillType.Return), name: 'დაბრუნება'},
  ],
  errorCodes: {},
  fetchedAt: 0,
};

export async function loadDictionaries(): Promise<Dictionaries> {
  const stored = await readJson<Partial<Dictionaries> | null>(
    DICTIONARIES_KEY,
    null,
  );
  if (!stored) {
    return FALLBACK_DICTIONARIES;
  }
  return {
    units: stored.units?.length ? stored.units : FALLBACK_DICTIONARIES.units,
    transportTypes: stored.transportTypes?.length
      ? stored.transportTypes
      : FALLBACK_DICTIONARIES.transportTypes,
    waybillTypes: stored.waybillTypes?.length
      ? stored.waybillTypes
      : FALLBACK_DICTIONARIES.waybillTypes,
    errorCodes: stored.errorCodes ?? {},
    fetchedAt: stored.fetchedAt ?? 0,
  };
}

export function isStale(dictionaries: Dictionaries): boolean {
  return Date.now() - dictionaries.fetchedAt > REFRESH_AFTER_MS;
}

/**
 * Pulls every dictionary from rs.ge. Each one is optional: if a single call
 * fails we keep whatever was cached before rather than failing the sync.
 */
export async function refreshDictionaries(
  client: RsClient,
): Promise<Dictionaries> {
  const previous = await loadDictionaries();

  const [units, transportTypes, waybillTypes, errorCodes] = await Promise.all([
    client.getWaybillUnits().catch(() => previous.units),
    client.getTransTypes().catch(() => previous.transportTypes),
    client.getWaybillTypes().catch(() => previous.waybillTypes),
    client.getErrorCodes().catch(() => previous.errorCodes),
  ]);

  const next: Dictionaries = {
    units: units.length ? units : previous.units,
    transportTypes: transportTypes.length
      ? transportTypes
      : previous.transportTypes,
    waybillTypes: waybillTypes.length ? waybillTypes : previous.waybillTypes,
    errorCodes,
    fetchedAt: Date.now(),
  };

  await writeJson(DICTIONARIES_KEY, next);
  return next;
}

export async function clearDictionaries(): Promise<void> {
  await removeKeys([DICTIONARIES_KEY]);
}
