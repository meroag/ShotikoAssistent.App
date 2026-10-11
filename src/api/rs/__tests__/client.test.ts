import {buildWaybillXml, RsClient} from '../client';
import {
  TransportCostPayer,
  VatType,
  WaybillStatus,
  WaybillType,
} from '../constants';
import {RsError} from '../errors';
import {WaybillInput} from '../types';

function soapResponse(inner: string): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    `<soap:Body>${inner}</soap:Body>` +
    '</soap:Envelope>'
  );
}

function mockFetch(body: string) {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: () => Promise.resolve(body),
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const client = new RsClient({su: 'tbilisi', sp: '123456'});

function baseInput(overrides: Partial<WaybillInput> = {}): WaybillInput {
  return {
    id: 0,
    waybillNumber: '',
    type: WaybillType.WithTransportation,
    status: WaybillStatus.Saved,
    buyerTin: '12345678910',
    buyerName: 'შპს მყიდველი',
    checkBuyerTin: true,
    startAddress: 'თბილისი, საწყობი',
    endAddress: 'ბათუმი, მაღაზია',
    driverTin: '',
    driverName: '',
    checkDriverTin: true,
    carNumber: '',
    transportCost: 0,
    transportCostPayer: TransportCostPayer.Seller,
    transId: 0,
    transText: '',
    comment: '',
    receptionInfo: '',
    receiverInfo: '',
    beginDate: new Date(2026, 2, 9, 12, 15, 21),
    deliveryDate: null,
    parentId: 0,
    sellerUnId: 731937,
    goods: [
      {
        id: 0,
        name: 'შაქარი',
        unitId: '2',
        unitText: '',
        quantity: 10,
        price: 2.5,
        amount: 25,
        barCode: '01',
        exciseId: '0',
        vatType: VatType.Standard,
      },
    ],
    ...overrides,
  };
}

describe('buildWaybillXml', () => {
  it('writes the documented header and goods fields', () => {
    const xml = buildWaybillXml(baseInput());

    expect(xml).toContain('<ID>0</ID>');
    expect(xml).toContain('<TYPE>2</TYPE>');
    expect(xml).toContain('<BUYER_TIN>12345678910</BUYER_TIN>');
    expect(xml).toContain('<CHEK_BUYER_TIN>1</CHEK_BUYER_TIN>');
    expect(xml).toContain('<SELER_UN_ID>731937</SELER_UN_ID>');
    expect(xml).toContain('<BEGIN_DATE>2026-03-09T12:15:21</BEGIN_DATE>');
    expect(xml).toContain('<W_NAME>შაქარი</W_NAME>');
    expect(xml).toContain('<QUANTITY>10</QUANTITY>');
    expect(xml).toContain('<PRICE>2.5</PRICE>');
    expect(xml).toContain('<AMOUNT>25</AMOUNT>');
    expect(xml).toContain('<STATUS>1</STATUS>');
  });

  it('leaves out driver and transport fields when no transport type is set', () => {
    const xml = buildWaybillXml(baseInput({transId: 0}));

    expect(xml).not.toContain('<TRANS_ID>');
    expect(xml).not.toContain('<DRIVER_TIN>');
    expect(xml).not.toContain('<CAR_NUMBER>');
  });

  it('includes driver and transport fields once a transport type is set', () => {
    const xml = buildWaybillXml(
      baseInput({
        transId: 1,
        transText: 'სატვირთო',
        carNumber: 'AA123BB',
        driverName: 'გიორგი',
        driverTin: '01001000000',
      }),
    );

    expect(xml).toContain('<TRANS_ID>1</TRANS_ID>');
    expect(xml).toContain('<CAR_NUMBER>AA123BB</CAR_NUMBER>');
    expect(xml).toContain('<DRIVER_TIN>01001000000</DRIVER_TIN>');
  });

  it('marks removed lines with STATUS -1 so rs.ge deletes them', () => {
    const xml = buildWaybillXml(
      baseInput({
        goods: [
          {
            id: 2774,
            name: 'ძველი',
            unitId: '2',
            unitText: '',
            quantity: 1,
            price: 1,
            amount: 1,
            barCode: '',
            exciseId: '0',
            vatType: VatType.Standard,
            deleted: true,
          },
        ],
      }),
    );

    expect(xml).toContain('<ID>2774</ID>');
    expect(xml).toContain('<STATUS>-1</STATUS>');
  });

  it('escapes characters that would break the XML', () => {
    const xml = buildWaybillXml(
      baseInput({buyerName: 'შპს "ა & ბ" <ჯგუფი>'}),
    );

    expect(xml).toContain(
      '<BUYER_NAME>შპს &quot;ა &amp; ბ&quot; &lt;ჯგუფი&gt;</BUYER_NAME>',
    );
  });
});

describe('RsClient', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads the seller identifiers from chek_service_user', async () => {
    mockFetch(
      soapResponse(
        '<chek_service_userResponse xmlns="http://tempuri.org/">' +
          '<chek_service_userResult>true</chek_service_userResult>' +
          '<un_id>731937</un_id><s_user_id>20350</s_user_id>' +
          '</chek_service_userResponse>',
      ),
    );

    await expect(client.checkServiceUser()).resolves.toEqual({
      ok: true,
      unId: 731937,
      sUserId: 20350,
    });
  });

  it('raises the credentials error when chek_service_user returns false', async () => {
    mockFetch(
      soapResponse(
        '<chek_service_userResponse xmlns="http://tempuri.org/">' +
          '<chek_service_userResult>false</chek_service_userResult>' +
          '<un_id>0</un_id><s_user_id>0</s_user_id>' +
          '</chek_service_userResponse>',
      ),
    );

    await expect(client.checkServiceUser()).rejects.toMatchObject({code: -100});
  });

  it('parses a register with several waybills', async () => {
    mockFetch(
      soapResponse(
        '<get_waybillsResponse xmlns="http://tempuri.org/"><get_waybillsResult>' +
          '<WAYBILL_LIST>' +
          '<WAYBILL><ID>1668</ID><TYPE>2</TYPE><STATUS>1</STATUS>' +
          '<BUYER_TIN>01001000000</BUYER_TIN><BUYER_NAME>მყიდველი ა</BUYER_NAME>' +
          '<WAYBILL_NUMBER>0000000003</WAYBILL_NUMBER><FULL_AMOUNT>35</FULL_AMOUNT>' +
          '<CREATE_DATE>2026-02-06</CREATE_DATE></WAYBILL>' +
          '<WAYBILL><ID>1669</ID><TYPE>3</TYPE><STATUS>0</STATUS>' +
          '<BUYER_TIN>02002000000</BUYER_TIN><BUYER_NAME>მყიდველი ბ</BUYER_NAME>' +
          '<FULL_AMOUNT>12.5</FULL_AMOUNT></WAYBILL>' +
          '</WAYBILL_LIST>' +
          '</get_waybillsResult></get_waybillsResponse>',
      ),
    );

    const waybills = await client.getWaybills({buyerTin: '01001000000'});

    expect(waybills).toHaveLength(2);
    expect(waybills[0]).toMatchObject({
      id: 1668,
      // A leading-zero number must survive as a string.
      waybillNumber: '0000000003',
      buyerName: 'მყიდველი ა',
      fullAmount: 35,
      status: WaybillStatus.Active,
    });
    expect(waybills[1].fullAmount).toBe(12.5);
  });

  it('parses a register that contains a single waybill', async () => {
    mockFetch(
      soapResponse(
        '<get_waybillsResponse xmlns="http://tempuri.org/"><get_waybillsResult>' +
          '<WAYBILL_LIST><WAYBILL><ID>1</ID><BUYER_TIN>01001000000</BUYER_TIN>' +
          '</WAYBILL></WAYBILL_LIST>' +
          '</get_waybillsResult></get_waybillsResponse>',
      ),
    );

    await expect(client.getWaybills()).resolves.toHaveLength(1);
  });

  it('returns an empty register rather than throwing', async () => {
    mockFetch(
      soapResponse(
        '<get_waybillsResponse xmlns="http://tempuri.org/"><get_waybillsResult>' +
          '<WAYBILL_LIST /></get_waybillsResult></get_waybillsResponse>',
      ),
    );

    await expect(client.getWaybills()).resolves.toEqual([]);
  });

  it('reads a single waybill together with its goods', async () => {
    mockFetch(
      soapResponse(
        '<get_waybillResponse xmlns="http://tempuri.org/"><get_waybillResult>' +
          '<WAYBILL><ID>1551</ID><TYPE>2</TYPE><STATUS>1</STATUS>' +
          '<GOODS_LIST><GOODS><ID>2774</ID><W_NAME>შაქარი</W_NAME>' +
          '<UNIT_ID>2</UNIT_ID><QUANTITY>1000</QUANTITY><PRICE>1</PRICE>' +
          '<AMOUNT>1000</AMOUNT><BAR_CODE>01</BAR_CODE><VAT_TYPE>1</VAT_TYPE>' +
          '</GOODS></GOODS_LIST></WAYBILL>' +
          '</get_waybillResult></get_waybillResponse>',
      ),
    );

    const waybill = await client.getWaybill(1551);

    expect(waybill.goods).toHaveLength(1);
    expect(waybill.goods[0]).toMatchObject({
      id: 2774,
      name: 'შაქარი',
      quantity: 1000,
      vatType: VatType.Zero,
    });
  });

  it('returns the new id when save_waybill succeeds', async () => {
    mockFetch(
      soapResponse(
        '<save_waybillResponse xmlns="http://tempuri.org/"><save_waybillResult>' +
          '<RESULT><STATUS>0</STATUS><ID>1551</ID>' +
          '<GOODS_LIST><GOODS><ID>2774</ID></GOODS></GOODS_LIST>' +
          '</RESULT></save_waybillResult></save_waybillResponse>',
      ),
    );

    await expect(client.saveWaybill(baseInput())).resolves.toEqual({
      id: 1551,
      goodsIds: [2774],
    });
  });

  it('throws with the rs.ge code when save_waybill reports a negative status', async () => {
    mockFetch(
      soapResponse(
        '<save_waybillResponse xmlns="http://tempuri.org/"><save_waybillResult>' +
          '<RESULT><STATUS>-100</STATUS><ID>0</ID></RESULT>' +
          '</save_waybillResult></save_waybillResponse>',
      ),
    );

    const error = await client.saveWaybill(baseInput()).catch(e => e);
    expect(error).toBeInstanceOf(RsError);
    expect(error.code).toBe(-100);
    // The request is kept so the failure can be inspected.
    expect(error.requestXml).toContain('<BUYER_NAME>');
  });

  it('activates a waybill and returns the assigned number', async () => {
    mockFetch(
      soapResponse(
        '<send_waybillResponse xmlns="http://tempuri.org/">' +
          '<send_waybillResult>0000014722</send_waybillResult>' +
          '</send_waybillResponse>',
      ),
    );

    await expect(client.sendWaybill(1551)).resolves.toBe('0000014722');
  });

  it('parses the unit dictionary', async () => {
    mockFetch(
      soapResponse(
        '<get_waybill_unitsResponse xmlns="http://tempuri.org/">' +
          '<get_waybill_unitsResult><WAYBILL_UNITS>' +
          '<WAYBILL_UNIT><ID>1</ID><NAME>ცალი</NAME></WAYBILL_UNIT>' +
          '<WAYBILL_UNIT><ID>2</ID><NAME>კგ</NAME></WAYBILL_UNIT>' +
          '</WAYBILL_UNITS></get_waybill_unitsResult>' +
          '</get_waybill_unitsResponse>',
      ),
    );

    await expect(client.getWaybillUnits()).resolves.toEqual([
      {id: '1', name: 'ცალი'},
      {id: '2', name: 'კგ'},
    ]);
  });

  it('parses the error code table', async () => {
    mockFetch(
      soapResponse(
        '<get_error_codesResponse xmlns="http://tempuri.org/">' +
          '<get_error_codesResult><ERROR_CODES>' +
          '<ERROR_CODE><ID>-100</ID><TEXT>არასწორი მომხმარებელი</TEXT></ERROR_CODE>' +
          '</ERROR_CODES></get_error_codesResult>' +
          '</get_error_codesResponse>',
      ),
    );

    await expect(client.getErrorCodes()).resolves.toEqual({
      '-100': 'არასწორი მომხმარებელი',
    });
  });
});

describe('getWaybillGoodsList', () => {
  // Trimmed from a real services.rs.ge response: the goods fields sit directly
  // on <WAYBILL>, there is no <GOODS_LIST>, and the buyer is TIN/NAME.
  const flattened =
    '<get_waybill_goods_listResponse xmlns="http://tempuri.org/">' +
    '<get_waybill_goods_listResult><WAYBILL_LIST>' +
    '<WAYBILL><TYPE>3</TYPE><BEGIN_DATE>2026-08-27T14:50:59</BEGIN_DATE>' +
    '<TIN>206322102</TIN><NAME>სატესტო კოდი1</NAME>' +
    '<START_ADDRESS>თბილისი</START_ADDRESS><END_ADDRESS>ბათუმი</END_ADDRESS>' +
    '<FULL_AMOUNT>1000</FULL_AMOUNT><STATUS>2</STATUS>' +
    '<W_NAME>მაისური მამაკაცის (XXL)</W_NAME><UNIT_ID>1</UNIT_ID>' +
    '<QUANTITY>2</QUANTITY><PRICE>500</PRICE><AMOUNT>1000</AMOUNT>' +
    '<BAR_CODE>000034</BAR_CODE><A_ID>0</A_ID><VAT_TYPE>0</VAT_TYPE>' +
    '<ID>1043736449</ID></WAYBILL>' +
    '</WAYBILL_LIST></get_waybill_goods_listResult>' +
    '</get_waybill_goods_listResponse>';

  it('reads the buyer from TIN/NAME and the goods line off the waybill', async () => {
    mockFetch(soapResponse(flattened));

    const [waybill] = await client.getWaybillGoodsList({});

    expect(waybill.id).toBe(1043736449);
    expect(waybill.buyerTin).toBe('206322102');
    expect(waybill.buyerName).toBe('სატესტო კოდი1');
    expect(waybill.goods).toHaveLength(1);
    expect(waybill.goods[0]).toMatchObject({
      // The row's ID belongs to the waybill, not to the goods line.
      id: 0,
      name: 'მაისური მამაკაცის (XXL)',
      unitId: '1',
      quantity: 2,
      price: 500,
      barCode: '000034',
      vatType: VatType.Standard,
    });
  });

  it('yields no goods for a row that carries no line', async () => {
    mockFetch(
      soapResponse(
        flattened.replace(
          '<W_NAME>მაისური მამაკაცის (XXL)</W_NAME>',
          '',
        ),
      ),
    );

    const [waybill] = await client.getWaybillGoodsList({});

    expect(waybill.goods).toEqual([]);
  });
});
