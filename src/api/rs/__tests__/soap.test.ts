import {buildEnvelope, callSoap} from '../soap';
import {RsTransportError} from '../errors';

const RS_NS = 'http://tempuri.org/';

function soapResponse(inner: string): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    `<soap:Body>${inner}</soap:Body>` +
    '</soap:Envelope>'
  );
}

function mockFetch(body: string, status = 200) {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body),
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('buildEnvelope', () => {
  it('wraps the method in a SOAP 1.1 body under the rs.ge namespace', () => {
    const xml = buildEnvelope('chek_service_user', [
      ['su', 'tbilisi'],
      ['sp', '123456'],
    ]);

    expect(xml).toContain(`<chek_service_user xmlns="${RS_NS}">`);
    expect(xml).toContain('<su>tbilisi</su><sp>123456</sp>');
    expect(xml).toContain('<soap:Envelope');
  });

  it('omits null and undefined parameters so rs.ge treats them as unset', () => {
    const xml = buildEnvelope('get_waybills', [
      ['su', 'u'],
      ['sp', 'p'],
      ['itypes', null],
      ['buyer_tin', undefined],
      ['statuses', '1,2'],
    ]);

    expect(xml).not.toContain('itypes');
    expect(xml).not.toContain('buyer_tin');
    expect(xml).toContain('<statuses>1,2</statuses>');
  });

  it('formats dates as local time without a timezone marker', () => {
    const xml = buildEnvelope('get_waybills', [
      ['create_date_s', new Date(2026, 2, 9, 12, 15, 21)],
    ]);

    expect(xml).toContain('<create_date_s>2026-03-09T12:15:21</create_date_s>');
  });

  it('escapes text but inserts pre-built XML verbatim', () => {
    const xml = buildEnvelope('save_waybill', [
      ['sp', 'a&b<c'],
      ['waybill', {xml: '<WAYBILL><ID>0</ID></WAYBILL>'}],
    ]);

    expect(xml).toContain('<sp>a&amp;b&lt;c</sp>');
    expect(xml).toContain('<waybill><WAYBILL><ID>0</ID></WAYBILL></waybill>');
  });
});

describe('callSoap', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts with the SOAPAction header and returns the method response node', async () => {
    const fetchMock = mockFetch(
      soapResponse(
        '<get_name_from_tinResponse xmlns="http://tempuri.org/">' +
          '<get_name_from_tinResult>შპს ტესტი</get_name_from_tinResult>' +
          '</get_name_from_tinResponse>',
      ),
    );

    const result = await callSoap('get_name_from_tin', [['su', 'u']]);

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.SOAPAction).toBe(`${RS_NS}get_name_from_tin`);
    expect(init.headers['Content-Type']).toBe('text/xml; charset=utf-8');
    expect(result.body.get_name_from_tinResult).toBe('შპს ტესტი');
  });

  it('turns a SOAP fault into a transport error even on HTTP 500', async () => {
    mockFetch(
      soapResponse(
        '<soap:Fault><faultcode>soap:Server</faultcode>' +
          '<faultstring>Server was unable to process request.</faultstring>' +
          '</soap:Fault>',
      ),
      500,
    );

    await expect(callSoap('get_waybills', [])).rejects.toThrow(
      RsTransportError,
    );
  });

  it('reports a network failure without leaking the underlying error', async () => {
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(
        new TypeError('Network request failed'),
      ) as unknown as typeof fetch;

    await expect(callSoap('get_waybills', [])).rejects.toBeInstanceOf(
      RsTransportError,
    );
  });
});
