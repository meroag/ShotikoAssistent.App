import {VatType} from '../api/rs/constants';
import {Waybill, WaybillGoods} from '../api/rs/types';
import {readJson, removeKeys, writeJson} from './store';

/**
 * Local catalogues of buyers and products.
 *
 * The app has no backend, so autocomplete is served entirely from what the
 * device has already seen: waybills pulled from rs.ge and waybills created in
 * the app. Entries are ranked by how often and how recently they were used.
 */

const BUYERS_KEY = '@shotiko/buyers';
const PRODUCTS_KEY = '@shotiko/products';

/** Keeps a busy account's catalogue from growing without bound. */
const MAX_BUYERS = 2000;
const MAX_PRODUCTS = 5000;

export interface CachedBuyer {
  tin: string;
  name: string;
  /** Mirrors `CHEK_BUYER_TIN`: false for foreign buyers. */
  isGeorgian: boolean;
  /** Last delivery address used for this buyer, offered as a suggestion. */
  lastAddress: string;
  usageCount: number;
  lastUsedAt: number;
}

export interface CachedProduct {
  /** Stable identity: normalised name plus unit. */
  key: string;
  name: string;
  unitId: string;
  unitText: string;
  barCode: string;
  lastPrice: number;
  vatType: VatType;
  usageCount: number;
  lastUsedAt: number;
}

function normalise(value: string): string {
  return value.trim().toLocaleLowerCase('ka-GE');
}

export function productKey(name: string, unitId: string): string {
  return `${normalise(name)}|${unitId}`;
}

/**
 * Scores an entry against the query: 0 for a prefix hit, 1 for a hit anywhere,
 * `null` when it does not match. An empty query matches everything equally, so
 * the tie-breakers below decide the order.
 */
function rank(haystacks: string[], needle: string): number | null {
  if (needle.length === 0) {
    return 2;
  }
  let best: number | null = null;
  for (const haystack of haystacks) {
    const value = normalise(haystack);
    if (value.startsWith(needle)) {
      best = 0;
      break;
    }
    if (value.includes(needle)) {
      best = best === null ? 1 : Math.min(best, 1);
    }
  }
  return best;
}

function sortMatches<T extends {usageCount: number; lastUsedAt: number}>(
  matches: Array<{entry: T; score: number}>,
): T[] {
  return matches
    .sort((a, b) => {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      if (a.entry.usageCount !== b.entry.usageCount) {
        return b.entry.usageCount - a.entry.usageCount;
      }
      return b.entry.lastUsedAt - a.entry.lastUsedAt;
    })
    .map(match => match.entry);
}

function trim<T extends {usageCount: number; lastUsedAt: number}>(
  entries: T[],
  limit: number,
): T[] {
  if (entries.length <= limit) {
    return entries;
  }
  return [...entries]
    .sort((a, b) => {
      if (a.usageCount !== b.usageCount) {
        return b.usageCount - a.usageCount;
      }
      return b.lastUsedAt - a.lastUsedAt;
    })
    .slice(0, limit);
}

// ---------------------------------------------------------------- buyers ----

export async function loadBuyers(): Promise<CachedBuyer[]> {
  return readJson<CachedBuyer[]>(BUYERS_KEY, []);
}

export async function searchBuyers(
  query: string,
  limit = 20,
): Promise<CachedBuyer[]> {
  const needle = normalise(query);
  const buyers = await loadBuyers();
  const matches: Array<{entry: CachedBuyer; score: number}> = [];
  for (const buyer of buyers) {
    const score = rank([buyer.name, buyer.tin], needle);
    if (score !== null) {
      matches.push({entry: buyer, score});
    }
  }
  return sortMatches(matches).slice(0, limit);
}

export interface BuyerSeed {
  tin: string;
  name: string;
  isGeorgian?: boolean;
  lastAddress?: string;
}

/** Adds or refreshes buyers. `touch` marks them as actively used just now. */
export async function upsertBuyers(
  seeds: BuyerSeed[],
  options: {touch?: boolean} = {},
): Promise<void> {
  const usable = seeds.filter(seed => seed.tin.trim().length > 0);
  if (usable.length === 0) {
    return;
  }

  const existing = await loadBuyers();
  const byTin = new Map(existing.map(buyer => [buyer.tin, buyer]));
  const now = Date.now();

  for (const seed of usable) {
    const tin = seed.tin.trim();
    const current = byTin.get(tin);
    byTin.set(tin, {
      tin,
      name: seed.name.trim() || current?.name || '',
      isGeorgian: seed.isGeorgian ?? current?.isGeorgian ?? true,
      lastAddress: seed.lastAddress?.trim() || current?.lastAddress || '',
      usageCount: (current?.usageCount ?? 0) + (options.touch ? 1 : 0),
      lastUsedAt: options.touch ? now : current?.lastUsedAt ?? now,
    });
  }

  await writeJson(BUYERS_KEY, trim([...byTin.values()], MAX_BUYERS));
}

// -------------------------------------------------------------- products ----

export async function loadProducts(): Promise<CachedProduct[]> {
  return readJson<CachedProduct[]>(PRODUCTS_KEY, []);
}

export async function searchProducts(
  query: string,
  limit = 20,
): Promise<CachedProduct[]> {
  const needle = normalise(query);
  const products = await loadProducts();
  const matches: Array<{entry: CachedProduct; score: number}> = [];
  for (const product of products) {
    const score = rank([product.name, product.barCode], needle);
    if (score !== null) {
      matches.push({entry: product, score});
    }
  }
  return sortMatches(matches).slice(0, limit);
}

export interface ProductSeed {
  name: string;
  unitId: string;
  unitText?: string;
  barCode?: string;
  price?: number;
  vatType?: VatType;
}

export async function upsertProducts(
  seeds: ProductSeed[],
  options: {touch?: boolean} = {},
): Promise<void> {
  const usable = seeds.filter(seed => seed.name.trim().length > 0);
  if (usable.length === 0) {
    return;
  }

  const existing = await loadProducts();
  const byKey = new Map(existing.map(product => [product.key, product]));
  const now = Date.now();

  for (const seed of usable) {
    const name = seed.name.trim();
    const key = productKey(name, seed.unitId);
    const current = byKey.get(key);
    byKey.set(key, {
      key,
      name,
      unitId: seed.unitId,
      unitText: seed.unitText?.trim() || current?.unitText || '',
      barCode: seed.barCode?.trim() || current?.barCode || '',
      lastPrice: seed.price ?? current?.lastPrice ?? 0,
      vatType: seed.vatType ?? current?.vatType ?? VatType.Standard,
      usageCount: (current?.usageCount ?? 0) + (options.touch ? 1 : 0),
      lastUsedAt: options.touch ? now : current?.lastUsedAt ?? now,
    });
  }

  await writeJson(PRODUCTS_KEY, trim([...byKey.values()], MAX_PRODUCTS));
}

// ----------------------------------------------------------------- both -----

function goodsToSeed(line: WaybillGoods): ProductSeed {
  return {
    name: line.name,
    unitId: line.unitId,
    unitText: line.unitText,
    barCode: line.barCode,
    price: line.price,
    vatType: line.vatType,
  };
}

/**
 * Feeds a batch of waybills into both catalogues. Used after a register
 * refresh and by the catalogue sync in Settings.
 */
export async function learnFromWaybills(waybills: Waybill[]): Promise<void> {
  const buyers: BuyerSeed[] = [];
  const products: ProductSeed[] = [];

  for (const waybill of waybills) {
    if (waybill.buyerTin) {
      buyers.push({
        tin: waybill.buyerTin,
        name: waybill.buyerName,
        isGeorgian: waybill.checkBuyerTin,
        lastAddress: waybill.endAddress,
      });
    }
    for (const line of waybill.goods) {
      products.push(goodsToSeed(line));
    }
  }

  await upsertBuyers(buyers);
  await upsertProducts(products);
}

/** Called after the user saves a waybill, so their own entries rank first. */
export async function rememberUsage(waybill: {
  buyerTin: string;
  buyerName: string;
  checkBuyerTin: boolean;
  endAddress: string;
  goods: WaybillGoods[];
}): Promise<void> {
  if (waybill.buyerTin) {
    await upsertBuyers(
      [
        {
          tin: waybill.buyerTin,
          name: waybill.buyerName,
          isGeorgian: waybill.checkBuyerTin,
          lastAddress: waybill.endAddress,
        },
      ],
      {touch: true},
    );
  }
  await upsertProducts(waybill.goods.map(goodsToSeed), {touch: true});
}

export async function clearCatalog(): Promise<void> {
  await removeKeys([BUYERS_KEY, PRODUCTS_KEY]);
}

export async function catalogSize(): Promise<{
  buyers: number;
  products: number;
}> {
  const [buyers, products] = await Promise.all([loadBuyers(), loadProducts()]);
  return {buyers: buyers.length, products: products.length};
}
