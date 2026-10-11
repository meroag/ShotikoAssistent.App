import {
  TransportCostPayer,
  WaybillType,
} from '../api/rs/constants';
import {readJson, writeJson} from './store';

const SETTINGS_KEY = '@shotiko/settings';

/**
 * Values the user sets once and that pre-fill every new waybill, plus the
 * seller identifiers we learn from `chek_service_user`.
 */
export interface AppSettings {
  /** Default `START_ADDRESS` — usually the warehouse the goods leave from. */
  defaultStartAddress: string;
  defaultWaybillType: WaybillType;
  /** `TRANS_ID` from the rs.ge transport type dictionary; 0 = not set. */
  defaultTransId: number;
  defaultTransText: string;
  defaultTransportCostPayer: TransportCostPayer;
  defaultDriverName: string;
  defaultDriverTin: string;
  defaultCarNumber: string;
  /** How many days back the list screen looks by default. */
  defaultListRangeDays: number;
  /** `SELER_UN_ID`, cached from the last successful credentials check. */
  sellerUnId: number;
  sellerSUserId: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultStartAddress: '',
  defaultWaybillType: WaybillType.WithTransportation,
  // 1 = საავტომობილო in the rs.ge transport type dictionary. A waybill of type
  // "ტრანსპორტირებით" needs a real transport type; leaving this at 0 showed
  // "ტრანსპორტირების გარეშე" on a form that is transporting something, and
  // dropped the driver and vehicle fields from the saved document.
  defaultTransId: 1,
  defaultTransText: '',
  defaultTransportCostPayer: TransportCostPayer.Seller,
  defaultDriverName: '',
  defaultDriverTin: '',
  defaultCarNumber: '',
  defaultListRangeDays: 30,
  sellerUnId: 0,
  sellerSUserId: 0,
};

export async function loadSettings(): Promise<AppSettings> {
  const stored = await readJson<Partial<AppSettings>>(SETTINGS_KEY, {});
  return {...DEFAULT_SETTINGS, ...stored};
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await writeJson(SETTINGS_KEY, settings);
}

export async function patchSettings(
  patch: Partial<AppSettings>,
): Promise<AppSettings> {
  const next = {...(await loadSettings()), ...patch};
  await saveSettings(next);
  return next;
}

export const SETTINGS_STORAGE_KEY = SETTINGS_KEY;
