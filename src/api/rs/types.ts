import {
  TransportCostPayer,
  VatType,
  WaybillStatus,
  WaybillType,
} from './constants';

/** A goods line on a waybill. */
export interface WaybillGoods {
  /** rs.ge line id. `0` for a line that has not been saved yet. */
  id: number;
  name: string;
  unitId: string;
  /** Free text unit, required when `unitId` is `99`. */
  unitText: string;
  quantity: number;
  price: number;
  amount: number;
  barCode: string;
  /** Excise id, `0` when the goods carry no excise. */
  exciseId: string;
  vatType: VatType;
}

export interface Waybill {
  id: number;
  waybillNumber: string;
  type: WaybillType;
  status: WaybillStatus;

  buyerTin: string;
  buyerName: string;
  /** `CHEK_BUYER_TIN`: true when the buyer is a Georgian taxpayer. */
  checkBuyerTin: boolean;

  startAddress: string;
  endAddress: string;

  driverTin: string;
  driverName: string;
  checkDriverTin: boolean;
  carNumber: string;

  transportCost: number;
  transportCostPayer: TransportCostPayer;
  transId: number;
  transText: string;

  comment: string;
  receptionInfo: string;
  receiverInfo: string;

  /** Dates are kept as rs.ge returns them; the UI formats for display only. */
  beginDate: string;
  deliveryDate: string;
  createDate: string;
  activateDate: string;
  closeDate: string;

  fullAmount: number;
  parentId: number;
  sellerUnId: number;
  sellerTin: string;
  sellerName: string;

  goods: WaybillGoods[];
}

/** Filter accepted by `get_waybills` / `get_waybill_goods_list`. */
export interface WaybillFilter {
  buyerTin?: string;
  types?: WaybillType[];
  statuses?: WaybillStatus[];
  carNumber?: string;
  beginDateFrom?: Date;
  beginDateTo?: Date;
  createDateFrom?: Date;
  createDateTo?: Date;
  driverTin?: string;
  deliveryDateFrom?: Date;
  deliveryDateTo?: Date;
  fullAmount?: number;
  waybillNumber?: string;
  closeDateFrom?: Date;
  closeDateTo?: Date;
  comment?: string;
}

export interface WaybillGoodsInput extends WaybillGoods {
  /**
   * An existing line the user removed. It is still sent, with `STATUS` -1, so
   * that rs.ge deletes it; leaving it out entirely keeps it on the waybill.
   */
  deleted?: boolean;
}

/** What the app sends to `save_waybill`. */
export interface WaybillInput {
  /** `0` creates a new waybill, anything else updates that one. */
  id: number;
  waybillNumber: string;
  type: WaybillType;
  status: WaybillStatus;

  buyerTin: string;
  buyerName: string;
  checkBuyerTin: boolean;

  startAddress: string;
  endAddress: string;

  driverTin: string;
  driverName: string;
  checkDriverTin: boolean;
  carNumber: string;

  transportCost: number;
  transportCostPayer: TransportCostPayer;
  transId: number;
  transText: string;

  comment: string;
  receptionInfo: string;
  receiverInfo: string;

  beginDate: Date;
  deliveryDate: Date | null;

  parentId: number;
  sellerUnId: number;

  goods: WaybillGoodsInput[];
}

export interface SaveWaybillResult {
  id: number;
  /** Line ids assigned by rs.ge, in the order they were sent. */
  goodsIds: number[];
}

/** A `{ID, NAME}` pair from one of the dictionary operations. */
export interface RsDictionaryItem {
  id: string;
  name: string;
}

export interface ServiceUserInfo {
  ok: boolean;
  /** Seller's unique rs.ge number — goes into `SELER_UN_ID` on save. */
  unId: number;
  sUserId: number;
}
