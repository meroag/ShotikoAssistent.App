import {
  asArray,
  endOfDay,
  escapeXml,
  formatNumber,
  formatRsDateTime,
  num,
  parseXml,
  startOfDay,
  tag,
  text,
} from '../xml';

describe('escapeXml and tag', () => {
  it('escapes every character that would break the document', () => {
    expect(escapeXml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&apos;');
  });

  it('renders an empty element for null and undefined', () => {
    expect(tag('COMMENT', null)).toBe('<COMMENT></COMMENT>');
    expect(tag('COMMENT', undefined)).toBe('<COMMENT></COMMENT>');
    expect(tag('ID', 0)).toBe('<ID>0</ID>');
  });
});

describe('formatRsDateTime', () => {
  it('emits local time with no timezone marker', () => {
    expect(formatRsDateTime(new Date(2026, 0, 5, 7, 3, 9))).toBe(
      '2026-01-05T07:03:09',
    );
  });
});

describe('startOfDay and endOfDay', () => {
  it('covers the whole day for a range filter', () => {
    const day = new Date(2026, 7, 29, 14, 30, 0);
    expect(formatRsDateTime(startOfDay(day))).toBe('2026-08-29T00:00:00');
    expect(formatRsDateTime(endOfDay(day))).toBe('2026-08-29T23:59:59');
  });
});

describe('formatNumber', () => {
  it('always uses a dot as the decimal separator', () => {
    expect(formatNumber(2.5)).toBe('2.5');
    expect(formatNumber(1000)).toBe('1000');
  });

  it('never falls back to exponent notation, which rs.ge cannot parse', () => {
    expect(formatNumber(0.0000001)).toBe('0');
    expect(formatNumber(0.000123)).toBe('0.000123');
  });

  it('substitutes zero for values that are not finite', () => {
    expect(formatNumber(Number.NaN)).toBe('0');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('0');
  });
});

describe('response parsing helpers', () => {
  it('strips namespace prefixes and keeps values as text', () => {
    const parsed = parseXml(
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
        '<soap:Body><WAYBILL><WAYBILL_NUMBER>0000000003</WAYBILL_NUMBER>' +
        '</WAYBILL></soap:Body></soap:Envelope>',
    );

    const body = (parsed.Envelope as Record<string, any>).Body;
    // Kept as a string, otherwise the leading zeros would be lost.
    expect(body.WAYBILL.WAYBILL_NUMBER).toBe('0000000003');
  });

  it('normalises a missing, single and repeated element to an array', () => {
    expect(asArray(undefined)).toEqual([]);
    expect(asArray({ID: '1'})).toEqual([{ID: '1'}]);
    expect(asArray([{ID: '1'}, {ID: '2'}])).toHaveLength(2);
  });

  it('reads an empty element as an empty string rather than an object', () => {
    const parsed = parseXml('<WAYBILL><COMMENT/></WAYBILL>');
    const waybill = parsed.WAYBILL as Record<string, unknown>;
    expect(text(waybill.COMMENT)).toBe('');
  });

  it('falls back when a numeric field is missing or unparsable', () => {
    expect(num('12.5')).toBe(12.5);
    expect(num(undefined)).toBe(0);
    expect(num('abc', -1)).toBe(-1);
  });
});
