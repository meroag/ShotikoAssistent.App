import {
  GOODS_STATUS_DELETE,
  GOODS_STATUS_KEEP,
  NO_EXCISE,
  TransportCostPayer,
  VatType,
  WaybillStatus,
  WaybillType,
} from './constants';
import {RsError} from './errors';
import {callSoap, SoapParams} from './soap';
import {
  RsDictionaryItem,
  SaveWaybillResult,
  ServiceUserInfo,
  Waybill,
  WaybillFilter,
  WaybillGoods,
  WaybillInput,
} from './types';
import {
  asArray,
  formatNumber,
  formatRsDateTime,
  num,
  tag,
  text,
  XmlNode,
} from './xml';

export interface RsCredentials {
  /** Service user (`su`) — created in the rs.ge portal, not the main login. */
  su: string;
  sp: string;
}

function node(value: unknown): XmlNode | undefined {
  return value && typeof value === 'object' ? (value as XmlNode) : undefined;
}

function mapGoods(raw: XmlNode): WaybillGoods {
  return {
    id: num(raw.ID),
    name: text(raw.W_NAME),
    unitId: text(raw.UNIT_ID),
    unitText: text(raw.UNIT_TXT),
    quantity: num(raw.QUANTITY),
    price: num(raw.PRICE),
    amount: num(raw.AMOUNT),
    barCode: text(raw.BAR_CODE),
    exciseId: text(raw.A_ID) || NO_EXCISE,
    vatType: num(raw.VAT_TYPE, VatType.Standard) as VatType,
  };
}

function mapWaybill(raw: XmlNode): Waybill {
  const goodsList = node(raw.GOODS_LIST);
  return {
    id: num(raw.ID),
    waybillNumber: text(raw.WAYBILL_NUMBER),
    type: num(raw.TYPE, WaybillType.WithTransportation) as WaybillType,
    status: num(raw.STATUS, WaybillStatus.Saved) as WaybillStatus,

    buyerTin: text(raw.BUYER_TIN),
    buyerName: text(raw.BUYER_NAME),
    checkBuyerTin: text(raw.CHEK_BUYER_TIN) !== '0',

    startAddress: text(raw.START_ADDRESS),
    endAddress: text(raw.END_ADDRESS),

    driverTin: text(raw.DRIVER_TIN),
    driverName: text(raw.DRIVER_NAME),
    checkDriverTin: text(raw.CHEK_DRIVER_TIN) !== '0',
    carNumber: text(raw.CAR_NUMBER),

    transportCost: num(raw.TRANSPORT_COAST),
    transportCostPayer: num(
      raw.TRAN_COST_PAYER,
      TransportCostPayer.Seller,
    ) as TransportCostPayer,
    transId: num(raw.TRANS_ID),
    transText: text(raw.TRANS_TXT),

    // The register calls this WAYBILL_COMMENT; get_waybill calls it COMMENT.
    comment: text(raw.COMMENT) || text(raw.WAYBILL_COMMENT),
    receptionInfo: text(raw.RECEPTION_INFO),
    receiverInfo: text(raw.RECEIVER_INFO),

    beginDate: text(raw.BEGIN_DATE),
    deliveryDate: text(raw.DELIVERY_DATE),
    createDate: text(raw.CREATE_DATE),
    activateDate: text(raw.ACTIVATE_DATE),
    closeDate: text(raw.CLOSE_DATE),

    fullAmount: num(raw.FULL_AMOUNT),
    parentId: num(raw.PAR_ID),
    sellerUnId: num(raw.SELER_UN_ID),
    sellerTin: text(raw.SELLER_TIN),
    sellerName: text(raw.SELLER_NAME),

    goods: goodsList ? asArray(goodsList.GOODS).map(g => mapGoods(g as XmlNode)) : [],
  };
}

/**
 * `get_waybill_goods_list` answers with a different shape to the register: it
 * returns one `<WAYBILL>` per goods line, with the line's fields flattened
 * onto the waybill element instead of nested under `<GOODS_LIST>`, and names
 * the buyer `TIN`/`NAME` rather than `BUYER_TIN`/`BUYER_NAME`. Read through
 * `mapWaybill` alone every row comes back with no buyer and no goods, which
 * left the autocomplete catalogue empty however often the user synced.
 */
function mapGoodsListRow(raw: XmlNode): Waybill {
  const line = mapGoods(raw);
  return {
    ...mapWaybill(raw),
    buyerTin: text(raw.TIN),
    buyerName: text(raw.NAME),
    // `ID` on these rows is the waybill's; the line itself has no id here.
    goods: line.name ? [{...line, id: 0}] : [],
  };
}

function mapDictionary(container: unknown, itemKey: string): RsDictionaryItem[] {
  const wrapper = node(container);
  if (!wrapper) {
    return [];
  }
  return asArray(wrapper[itemKey]).map(item => {
    const raw = item as XmlNode;
    return {id: text(raw.ID), name: text(raw.NAME)};
  });
}

/** Serialises a list filter into `get_waybills`-shaped positional parameters. */
function filterParams(filter: WaybillFilter): SoapParams {
  const join = (values?: Array<number | string>) =>
    values && values.length > 0 ? values.join(',') : null;

  return [
    ['itypes', join(filter.types)],
    ['buyer_tin', filter.buyerTin || null],
    ['statuses', join(filter.statuses)],
    ['car_number', filter.carNumber || null],
    ['begin_date_s', filter.beginDateFrom ?? null],
    ['begin_date_e', filter.beginDateTo ?? null],
    ['create_date_s', filter.createDateFrom ?? null],
    ['create_date_e', filter.createDateTo ?? null],
    ['driver_tin', filter.driverTin || null],
    ['delivery_date_s', filter.deliveryDateFrom ?? null],
    ['delivery_date_e', filter.deliveryDateTo ?? null],
    ['full_amount', filter.fullAmount ?? null],
    ['waybill_number', filter.waybillNumber || null],
    ['close_date_s', filter.closeDateFrom ?? null],
    ['close_date_e', filter.closeDateTo ?? null],
    ['s_user_ids', null],
    ['comment', filter.comment || null],
  ];
}

/**
 * Builds the `<WAYBILL>` document for `save_waybill`.
 *
 * Field order mirrors the production Mark4 integration, which rs.ge accepts.
 * Driver and transport fields are only sent when a transport type is chosen —
 * sending them empty makes rs.ge reject waybills that need no transportation.
 */
export function buildWaybillXml(input: WaybillInput): string {
  const head = [
    tag('ID', input.id),
    tag('WAYBILL_NUMBER', input.waybillNumber),
    tag('TYPE', input.type),
    tag('BUYER_TIN', input.buyerTin),
    tag('CHEK_BUYER_TIN', input.checkBuyerTin ? 1 : 0),
    tag('BUYER_NAME', input.buyerName),
    tag('START_ADDRESS', input.startAddress),
    tag('END_ADDRESS', input.endAddress),
    tag('TRANSPORT_COAST', formatNumber(input.transportCost)),
    tag('RECEPTION_INFO', input.receptionInfo),
    tag('RECEIVER_INFO', input.receiverInfo),
    tag(
      'DELIVERY_DATE',
      input.deliveryDate ? formatRsDateTime(input.deliveryDate) : '',
    ),
    tag('STATUS', input.status),
    tag('SELER_UN_ID', input.sellerUnId),
    tag('PAR_ID', input.parentId || ''),
    tag('BEGIN_DATE', formatRsDateTime(input.beginDate)),
    tag('TRAN_COST_PAYER', input.transportCostPayer),
    tag('COMMENT', input.comment),
    tag('TRANSPORTER_TIN', ''),
  ];

  if (input.transId) {
    head.push(
      tag('TRANS_ID', input.transId),
      tag('TRANS_TXT', input.transText),
      tag('DRIVER_NAME', input.driverName),
      tag('CHEK_DRIVER_TIN', input.checkDriverTin ? 1 : 0),
      tag('CAR_NUMBER', input.carNumber),
      tag('DRIVER_TIN', input.driverTin),
    );
  }

  const goods = input.goods
    .map(line =>
      [
        '<GOODS>',
        tag('ID', line.id),
        tag('W_NAME', line.name),
        tag('UNIT_ID', line.unitId),
        tag('UNIT_TXT', line.unitText),
        tag('QUANTITY', formatNumber(line.quantity)),
        tag('PRICE', formatNumber(line.price)),
        tag('AMOUNT', formatNumber(line.amount)),
        tag('BAR_CODE', line.barCode),
        tag('A_ID', line.exciseId || NO_EXCISE),
        tag('STATUS', line.deleted ? GOODS_STATUS_DELETE : GOODS_STATUS_KEEP),
        tag('VAT_TYPE', line.vatType),
        '</GOODS>',
      ].join(''),
    )
    .join('');

  return `<WAYBILL>${head.join('')}<GOODS_LIST>${goods}</GOODS_LIST></WAYBILL>`;
}

export class RsClient {
  private readonly su: string;
  private readonly sp: string;

  constructor(credentials: RsCredentials) {
    this.su = credentials.su;
    this.sp = credentials.sp;
  }

  private auth(): SoapParams {
    return [
      ['su', this.su],
      ['sp', this.sp],
    ];
  }

  private async call(method: string, params: SoapParams = []) {
    return callSoap(method, [...this.auth(), ...params]);
  }

  /** Verifies the credentials and returns the seller's rs.ge identifiers. */
  async checkServiceUser(): Promise<ServiceUserInfo> {
    const {body} = await this.call('chek_service_user');
    const ok = text(body.chek_service_userResult) === 'true';
    if (!ok) {
      throw new RsError(-100);
    }
    return {ok, unId: num(body.un_id), sUserId: num(body.s_user_id)};
  }

  /** Waybill register — header rows only, no goods. */
  async getWaybills(filter: WaybillFilter = {}): Promise<Waybill[]> {
    const {body} = await this.call('get_waybills', filterParams(filter));
    const list = node(node(body.get_waybillsResult)?.WAYBILL_LIST);
    return asArray(list?.WAYBILL).map(item => mapWaybill(item as XmlNode));
  }

  /**
   * Same register as `getWaybills` but with the goods of every waybill. Used
   * to seed the local product catalogue.
   */
  async getWaybillGoodsList(filter: WaybillFilter = {}): Promise<Waybill[]> {
    const {body} = await this.call('get_waybill_goods_list', filterParams(filter));
    const list = node(node(body.get_waybill_goods_listResult)?.WAYBILL_LIST);
    return asArray(list?.WAYBILL).map(item => mapGoodsListRow(item as XmlNode));
  }

  async getWaybill(id: number): Promise<Waybill> {
    const {body} = await this.call('get_waybill', [['waybill_id', id]]);
    const raw = node(node(body.get_waybillResult)?.WAYBILL);
    if (!raw) {
      throw new RsError(-2);
    }
    return mapWaybill(raw);
  }

  /**
   * Creates or updates a waybill.
   *
   * rs.ge reports failures inside the response: `RESULT/STATUS` is `0` on
   * success and a negative error code otherwise.
   */
  async saveWaybill(input: WaybillInput): Promise<SaveWaybillResult> {
    const {body, requestXml, responseXml} = await this.call('save_waybill', [
      ['waybill', {xml: buildWaybillXml(input)}],
    ]);

    const result = node(node(body.save_waybillResult)?.RESULT);
    if (!result) {
      throw new RsError(-2, undefined, {requestXml, responseXml});
    }

    const status = num(result.STATUS, -1);
    if (status < 0) {
      throw new RsError(status, undefined, {requestXml, responseXml});
    }

    const goodsList = node(result.GOODS_LIST);
    return {
      id: num(result.ID),
      goodsIds: goodsList
        ? asArray(goodsList.GOODS).map(g => num((g as XmlNode).ID))
        : [],
    };
  }

  /** Activates a saved waybill and returns the number rs.ge assigned to it. */
  async sendWaybill(id: number): Promise<string> {
    const {body} = await this.call('send_waybill', [['waybill_id', id]]);
    return text(body.send_waybillResult);
  }

  /** Looks up a taxpayer's registered name by identification number. */
  async getNameFromTin(tin: string): Promise<string> {
    const {body} = await this.call('get_name_from_tin', [['tin', tin]]);
    return text(body.get_name_from_tinResult);
  }

  async getWaybillUnits(): Promise<RsDictionaryItem[]> {
    const {body} = await this.call('get_waybill_units');
    return mapDictionary(
      node(body.get_waybill_unitsResult)?.WAYBILL_UNITS,
      'WAYBILL_UNIT',
    );
  }

  async getWaybillTypes(): Promise<RsDictionaryItem[]> {
    const {body} = await this.call('get_waybill_types');
    return mapDictionary(
      node(body.get_waybill_typesResult)?.WAYBILL_TYPES,
      'WAYBILL_TYPE',
    );
  }

  async getTransTypes(): Promise<RsDictionaryItem[]> {
    const {body} = await this.call('get_trans_types');
    return mapDictionary(
      node(body.get_trans_typesResult)?.TRANSPORT_TYPES,
      'TRANSPORT_TYPE',
    );
  }

  /** Error code table, used to turn a negative status into a message. */
  async getErrorCodes(): Promise<Record<number, string>> {
    const {body} = await this.call('get_error_codes');
    const wrapper = node(node(body.get_error_codesResult)?.ERROR_CODES);
    const codes: Record<number, string> = {};
    if (wrapper) {
      for (const item of asArray(wrapper.ERROR_CODE)) {
        const raw = item as XmlNode;
        codes[num(raw.ID)] = text(raw.TEXT);
      }
    }
    return codes;
  }
}
