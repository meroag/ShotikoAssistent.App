/**
 * Constants for the Revenue Service (rs.ge) electronic waybill SOAP service.
 *
 * Service description: "ელექტრონული ზედნადების სერვისის აღწერა", v4.0.0.3,
 * published by the Revenue Service IT centre. The endpoint is a classic ASMX
 * service, so every call is SOAP 1.1 with a `SOAPAction` header.
 */

export const WAYBILL_SERVICE_URL =
  'https://services.rs.ge/WayBillService/WayBillService.asmx';

/** XML namespace every operation lives in. */
export const RS_NAMESPACE = 'http://tempuri.org/';

/** Credentials published in the protocol document for testing against rs.ge. */
export const RS_TEST_CREDENTIALS = {su: 'tbilisi', sp: '123456'};

/** `TYPE` — waybill kind. */
export enum WaybillType {
  Movement = 1,
  WithTransportation = 2,
  WithoutTransportation = 3,
  Distribution = 4,
  Return = 5,
  SubWaybill = 6,
}

/** `STATUS` — waybill lifecycle state. */
export enum WaybillStatus {
  /** Saved at rs.ge but not activated: no legal number yet. */
  Saved = 0,
  /** Activated — transportation has been declared as started. */
  Active = 1,
  /** Delivered to the buyer. */
  Closed = 2,
  /** Cancelled. */
  Cancelled = -2,
}

/** `VAT_TYPE` on a goods line. */
export enum VatType {
  Standard = 0,
  Zero = 1,
  Exempt = 2,
}

/**
 * `TRAN_COST_PAYER` — who pays for transportation.
 *
 * The protocol document says 1/2, but the production Mark4 integration sends
 * 0/1 and rs.ge accepts it, so we follow the values that are known to work.
 */
export enum TransportCostPayer {
  Seller = 0,
  Buyer = 1,
}

/** `UNIT_ID` value that means "unit is free text in UNIT_TXT". */
export const UNIT_ID_OTHER = '99';

/** `TRANS_ID` value that means "transport type is free text in TRANS_TXT". */
export const TRANS_ID_OTHER = 4;

/** `A_ID` value for goods that carry no excise. */
export const NO_EXCISE = '0';

/** Goods line `STATUS`: keep the line, or delete it on the next save. */
export const GOODS_STATUS_KEEP = '1';
export const GOODS_STATUS_DELETE = '-1';
