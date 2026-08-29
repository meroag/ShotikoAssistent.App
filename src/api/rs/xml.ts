import {XMLParser} from 'fast-xml-parser';

/**
 * XML helpers shared by the SOAP layer.
 *
 * Everything is parsed as text on purpose: waybill numbers ("0000014722") and
 * taxpayer identification numbers keep their leading zeros, and we decide
 * ourselves what to turn into a number.
 */
const parser = new XMLParser({
  ignoreAttributes: true,
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
});

export type XmlNode = Record<string, unknown>;

export function parseXml(xml: string): XmlNode {
  return parser.parse(xml) as XmlNode;
}

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, char => XML_ESCAPES[char]);
}

/** Builds `<name>escaped text</name>`. */
export function tag(name: string, value: string | number | null | undefined) {
  const content = value === null || value === undefined ? '' : String(value);
  return `<${name}>${escapeXml(content)}</${name}>`;
}

/**
 * rs.ge accepts dates as local `yyyy-MM-ddTHH:mm:ss` with no timezone marker.
 * Anything else (a `Z` suffix in particular) shifts the date by the offset.
 */
export function formatRsDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** Start of day, for the "from" side of a date range filter. */
export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** End of day, for the "to" side of a date range filter. */
export function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 0);
  return copy;
}

/**
 * rs.ge omits repeated elements entirely when there are none and collapses a
 * single one into an object, so every list has to go through this.
 */
export function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === null || value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/**
 * Reads a leaf value out of a parsed node. `fast-xml-parser` turns
 * `<COMMENT/>` into an empty object rather than an empty string.
 */
export function text(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    return '';
  }
  return String(value);
}

/** Reads a leaf as a number, falling back to `fallback` for junk input. */
export function num(value: unknown, fallback = 0): number {
  const parsed = Number(text(value));
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Formats a number for rs.ge. `String` always uses a dot as the decimal
 * separator regardless of device locale, which is what the service expects,
 * but it switches to exponent notation for very small or very large values —
 * and rs.ge cannot parse `1e-7`.
 */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const plain = String(value);
  if (!plain.includes('e') && !plain.includes('E')) {
    return plain;
  }
  // Six decimals is well past any quantity or price rs.ge accepts.
  return value.toFixed(6).replace(/\.?0+$/, '');
}
