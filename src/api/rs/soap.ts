import {RS_NAMESPACE, WAYBILL_SERVICE_URL} from './constants';
import {RsTransportError} from './errors';
import {escapeXml, formatRsDateTime, parseXml, XmlNode} from './xml';

/**
 * SOAP 1.1 transport for the rs.ge waybill ASMX service.
 *
 * Parameters are positional in WSDL order. `null`/`undefined` values are left
 * out of the envelope entirely, which is how the service expects an optional
 * filter to be "not set" — sending an empty element makes it filter on "".
 */
export type SoapParam =
  | string
  | number
  | boolean
  | Date
  | null
  | undefined
  /** Pre-built XML, inserted verbatim (used for the `waybill` node). */
  | {xml: string};

export type SoapParams = ReadonlyArray<readonly [string, SoapParam]>;

const DEFAULT_TIMEOUT_MS = 45_000;

function renderParam(name: string, value: SoapParam): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object' && 'xml' in value) {
    return `<${name}>${value.xml}</${name}>`;
  }
  if (value instanceof Date) {
    return `<${name}>${formatRsDateTime(value)}</${name}>`;
  }
  if (typeof value === 'boolean') {
    return `<${name}>${value ? 'true' : 'false'}</${name}>`;
  }
  return `<${name}>${escapeXml(String(value))}</${name}>`;
}

export function buildEnvelope(method: string, params: SoapParams): string {
  const body = params
    .map(([name, value]) => renderParam(name, value))
    .join('');
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
    ' xmlns:xsd="http://www.w3.org/2001/XMLSchema"' +
    ' xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    '<soap:Body>' +
    `<${method} xmlns="${RS_NAMESPACE}">${body}</${method}>` +
    '</soap:Body>' +
    '</soap:Envelope>'
  );
}

export interface SoapResult {
  /** The `<methodResponse>` node, namespace prefixes already stripped. */
  body: XmlNode;
  requestXml: string;
  responseXml: string;
}

function readFault(envelope: XmlNode): string | null {
  const soapBody = (envelope.Envelope as XmlNode | undefined)?.Body as
    | XmlNode
    | undefined;
  const fault = soapBody?.Fault as XmlNode | undefined;
  if (!fault) {
    return null;
  }
  const faultstring = fault.faultstring;
  return typeof faultstring === 'string' && faultstring.length > 0
    ? faultstring
    : 'SOAP Fault';
}

export async function callSoap(
  method: string,
  params: SoapParams,
  options: {timeoutMs?: number; url?: string} = {},
): Promise<SoapResult> {
  const url = options.url ?? WAYBILL_SERVICE_URL;
  const requestXml = buildEnvelope(method, params);

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: `${RS_NAMESPACE}${method}`,
      },
      body: requestXml,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new RsTransportError(
        'შემოსავლების სამსახურმა დროულად ვერ უპასუხა. სცადეთ თავიდან.',
      );
    }
    throw new RsTransportError(
      'ვერ დაუკავშირდა შემოსავლების სამსახურს. შეამოწმეთ ინტერნეტი.',
    );
  } finally {
    clearTimeout(timeout);
  }

  const responseXml = await response.text();

  // ASMX answers a SOAP fault with HTTP 500 and a body worth reading, so parse
  // before deciding the call failed.
  let envelope: XmlNode;
  try {
    envelope = parseXml(responseXml);
  } catch {
    throw new RsTransportError(
      `შემოსავლების სამსახურის პასუხი წაუკითხავია (HTTP ${response.status})`,
      response.status,
    );
  }

  const fault = readFault(envelope);
  if (fault) {
    throw new RsTransportError(fault, response.status);
  }

  if (!response.ok) {
    throw new RsTransportError(
      `შემოსავლების სამსახურის შეცდომა (HTTP ${response.status})`,
      response.status,
    );
  }

  const soapBody = (envelope.Envelope as XmlNode | undefined)?.Body as
    | XmlNode
    | undefined;
  const methodResponse = soapBody?.[`${method}Response`] as XmlNode | undefined;

  if (!methodResponse) {
    throw new RsTransportError('შემოსავლების სამსახურის პასუხი მოულოდნელია');
  }

  return {body: methodResponse, requestXml, responseXml};
}
