import AsyncStorage from '@react-native-async-storage/async-storage';

import {VatType, WaybillStatus, WaybillType} from '../../api/rs/constants';
import {Waybill} from '../../api/rs/types';
import {
  catalogSize,
  clearCatalog,
  learnFromWaybills,
  rememberUsage,
  searchBuyers,
  searchProducts,
  upsertBuyers,
  upsertProducts,
} from '../catalog';

beforeEach(async () => {
  await AsyncStorage.clear();
});

function waybill(overrides: Partial<Waybill> = {}): Waybill {
  return {
    id: 1,
    waybillNumber: '0000000001',
    type: WaybillType.WithTransportation,
    status: WaybillStatus.Active,
    buyerTin: '01001000000',
    buyerName: 'შპს ალფა',
    checkBuyerTin: true,
    startAddress: 'თბილისი',
    endAddress: 'ბათუმი',
    driverTin: '',
    driverName: '',
    checkDriverTin: true,
    carNumber: '',
    transportCost: 0,
    transportCostPayer: 0,
    transId: 0,
    transText: '',
    comment: '',
    receptionInfo: '',
    receiverInfo: '',
    beginDate: '2026-08-01T10:00:00',
    deliveryDate: '',
    createDate: '2026-08-01',
    activateDate: '',
    closeDate: '',
    fullAmount: 100,
    parentId: 0,
    sellerUnId: 731937,
    sellerTin: '',
    sellerName: '',
    goods: [
      {
        id: 10,
        name: 'შაქარი',
        unitId: '2',
        unitText: '',
        quantity: 10,
        price: 3,
        amount: 30,
        barCode: '01',
        exciseId: '0',
        vatType: VatType.Standard,
      },
    ],
    ...overrides,
  };
}

describe('buyer catalogue', () => {
  it('learns buyers and their last delivery address from waybills', async () => {
    await learnFromWaybills([waybill()]);

    const [buyer] = await searchBuyers('ალფა');
    expect(buyer).toMatchObject({
      tin: '01001000000',
      name: 'შპს ალფა',
      lastAddress: 'ბათუმი',
      isGeorgian: true,
    });
  });

  it('finds a buyer by identification number as well as by name', async () => {
    await learnFromWaybills([waybill()]);

    await expect(searchBuyers('0100100')).resolves.toHaveLength(1);
  });

  it('keeps one entry per identification number', async () => {
    await upsertBuyers([{tin: '01001000000', name: 'ძველი სახელი'}]);
    await upsertBuyers([{tin: '01001000000', name: 'ახალი სახელი'}]);

    const buyers = await searchBuyers('');
    expect(buyers).toHaveLength(1);
    expect(buyers[0].name).toBe('ახალი სახელი');
  });

  it('ranks a prefix match above a match in the middle of the name', async () => {
    await upsertBuyers([
      {tin: '1', name: 'შპს ბეტა'},
      {tin: '2', name: 'ბეტა ჯგუფი'},
    ]);

    const results = await searchBuyers('ბეტა');
    expect(results[0].name).toBe('ბეტა ჯგუფი');
  });

  it('puts buyers used from the app ahead of ones only seen in the register', async () => {
    await upsertBuyers([
      {tin: '1', name: 'ალფა ერთი'},
      {tin: '2', name: 'ალფა ორი'},
    ]);
    await upsertBuyers([{tin: '2', name: 'ალფა ორი'}], {touch: true});

    const results = await searchBuyers('ალფა');
    expect(results[0].tin).toBe('2');
  });

  it('ignores entries with no identification number', async () => {
    await upsertBuyers([{tin: '   ', name: 'უცნობი'}]);

    await expect(searchBuyers('')).resolves.toEqual([]);
  });
});

describe('product catalogue', () => {
  it('learns products with their unit, price and barcode', async () => {
    await learnFromWaybills([waybill()]);

    const [product] = await searchProducts('შაქ');
    expect(product).toMatchObject({
      name: 'შაქარი',
      unitId: '2',
      lastPrice: 3,
      barCode: '01',
      vatType: VatType.Standard,
    });
  });

  it('treats the same name with a different unit as a separate product', async () => {
    await upsertProducts([
      {name: 'შაქარი', unitId: '2', price: 3},
      {name: 'შაქარი', unitId: '1', price: 5},
    ]);

    await expect(searchProducts('შაქარი')).resolves.toHaveLength(2);
  });

  it('keeps the most recent price for a product', async () => {
    await upsertProducts([{name: 'შაქარი', unitId: '2', price: 3}]);
    await upsertProducts([{name: 'შაქარი', unitId: '2', price: 4.2}]);

    const [product] = await searchProducts('შაქარი');
    expect(product.lastPrice).toBe(4.2);
  });

  it('finds a product by barcode', async () => {
    await learnFromWaybills([waybill()]);

    await expect(searchProducts('01')).resolves.toHaveLength(1);
  });
});

describe('catalogue maintenance', () => {
  it('counts both catalogues', async () => {
    await learnFromWaybills([
      waybill(),
      waybill({id: 2, buyerTin: '02002000000', buyerName: 'შპს ბეტა'}),
    ]);

    await expect(catalogSize()).resolves.toEqual({buyers: 2, products: 1});
  });

  it('marks everything from a saved waybill as used', async () => {
    await rememberUsage({
      buyerTin: '03003000000',
      buyerName: 'შპს გამა',
      checkBuyerTin: true,
      endAddress: 'ქუთაისი',
      goods: waybill().goods,
    });

    const [buyer] = await searchBuyers('გამა');
    const [product] = await searchProducts('შაქარი');
    expect(buyer.usageCount).toBe(1);
    expect(product.usageCount).toBe(1);
  });

  it('empties both catalogues', async () => {
    await learnFromWaybills([waybill()]);
    await clearCatalog();

    await expect(catalogSize()).resolves.toEqual({buyers: 0, products: 0});
  });
});
