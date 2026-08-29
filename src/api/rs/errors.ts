/**
 * Errors raised by the rs.ge layer.
 *
 * rs.ge reports failures as negative status codes rather than SOAP faults, so
 * most of what the user sees comes from `RsError` built out of a status code.
 * The human readable text for a code comes from `get_error_codes`, which the
 * app caches; the few codes below are the ones documented inline in the
 * protocol and are used before that cache is warm.
 */

export const KNOWN_ERROR_CODES: Record<number, string> = {
  [-1]: 'ოპერაცია ვერ შესრულდა',
  [-2]: 'შემოსავლების სამსახურის პასუხი ცარიელია',
  [-100]: 'სერვისის მომხმარებელი ან პაროლი არასწორია',
  [-101]: 'ზედნადები სხვისია და ვერ დაამუშავებთ',
};

export class RsError extends Error {
  readonly code: number;
  /** Raw request body, kept for the "details" view when a save fails. */
  readonly requestXml?: string;
  readonly responseXml?: string;

  constructor(
    code: number,
    message?: string,
    details?: {requestXml?: string; responseXml?: string},
  ) {
    super(
      message ??
        KNOWN_ERROR_CODES[code] ??
        `შემოსავლების სამსახურის შეცდომა (კოდი ${code})`,
    );
    this.name = 'RsError';
    this.code = code;
    this.requestXml = details?.requestXml;
    this.responseXml = details?.responseXml;
  }
}

/** Network, TLS or HTTP-level failure — the service was never reached. */
export class RsTransportError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'RsTransportError';
    this.status = status;
  }
}

/** Raised before a call when no service user has been configured yet. */
export class RsNotConfiguredError extends Error {
  constructor() {
    super('rs.ge-ს მომხმარებელი არ არის მითითებული. გახსენით პარამეტრები.');
    this.name = 'RsNotConfiguredError';
  }
}

export function describeError(error: unknown): string {
  if (error instanceof RsError || error instanceof RsTransportError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
