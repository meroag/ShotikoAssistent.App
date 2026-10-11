import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useApp} from '../AppContext';
import {
  TRANS_ID_OTHER,
  TransportCostPayer,
  UNIT_ID_OTHER,
  VatType,
  WaybillStatus,
  WaybillType,
} from '../api/rs/constants';
import {WaybillGoodsInput, WaybillInput} from '../api/rs/types';
import {Autocomplete} from '../components/Autocomplete';
import {DateField} from '../components/DateField';
import {SelectField} from '../components/SelectField';
import {
  Badge,
  Banner,
  Button,
  Card,
  SectionTitle,
  TextField,
} from '../components/ui';
import {
  formatAmount,
  statusColors,
  statusLabel,
  TRANSPORT_COST_PAYER_LABELS,
  VAT_TYPE_LABELS,
} from '../labels';
import type {ScreenProps} from '../navigation';
import {
  CachedBuyer,
  CachedProduct,
  rememberUsage,
  searchBuyers,
  searchProducts,
} from '../storage/catalog';
import {colors, radius, spacing, typography} from '../theme';

/** A goods line while it is being edited: numbers stay as text. */
interface GoodsDraft {
  /** Stable key for React; unrelated to the rs.ge line id. */
  key: string;
  /** rs.ge line id, 0 for a line that does not exist there yet. */
  id: number;
  name: string;
  unitId: string;
  unitText: string;
  quantity: string;
  price: string;
  barCode: string;
  vatType: VatType;
}

interface FormState {
  type: WaybillType;
  status: WaybillStatus;
  waybillNumber: string;

  buyerTin: string;
  buyerName: string;
  buyerIsGeorgian: boolean;

  startAddress: string;
  endAddress: string;

  transId: number;
  transText: string;
  carNumber: string;
  driverName: string;
  driverTin: string;
  driverIsGeorgian: boolean;
  transportCost: string;
  transportCostPayer: TransportCostPayer;

  /**
   * One date carries both `BEGIN_DATE` and `DELIVERY_DATE`: goods on this
   * route leave and arrive the same day, and keeping two fields in step was
   * the single most error-prone part of the form.
   */
  beginDate: Date;
  comment: string;

  goods: GoodsDraft[];
  /** Existing lines the user removed; sent with STATUS -1 on save. */
  removedGoods: WaybillGoodsInput[];
}

/**
 * Default transportation start. rs.ge rejects a waybill activated with a start
 * time already in the past, so the default leaves a little room to fill the
 * form in.
 */
const ACTIVATION_LEAD_MINUTES = 10;

function defaultBeginDate(): Date {
  const date = new Date();
  date.setMinutes(date.getMinutes() + ACTIVATION_LEAD_MINUTES, 0, 0);
  return date;
}

let goodsKeySeed = 0;
function nextGoodsKey(): string {
  goodsKeySeed += 1;
  return `goods-${goodsKeySeed}`;
}

function emptyGoods(): GoodsDraft {
  return {
    key: nextGoodsKey(),
    id: 0,
    name: '',
    unitId: '',
    unitText: '',
    quantity: '',
    price: '',
    barCode: '',
    vatType: VatType.Standard,
  };
}

/** Accepts both `1.5` and `1,5`, which Georgian keyboards produce. */
function toNumber(value: string): number {
  const parsed = Number(value.replace(',', '.').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function lineAmount(line: GoodsDraft): number {
  return Math.round(toNumber(line.quantity) * toNumber(line.price) * 100) / 100;
}

export function WaybillFormScreen({
  navigation,
  route,
}: ScreenProps<'WaybillForm'>) {
  const waybillId = route.params?.waybillId;
  const isEdit = typeof waybillId === 'number';
  const {client, settings, dictionaries, describe, updateSettings} = useApp();
  const insets = useSafeAreaInsets();

  const [form, setForm] = useState<FormState>(() => ({
    type: settings.defaultWaybillType,
    status: WaybillStatus.Saved,
    waybillNumber: '',
    buyerTin: '',
    buyerName: '',
    buyerIsGeorgian: true,
    startAddress: settings.defaultStartAddress,
    endAddress: '',
    transId: settings.defaultTransId,
    transText: settings.defaultTransText,
    carNumber: settings.defaultCarNumber,
    driverName: settings.defaultDriverName,
    driverTin: settings.defaultDriverTin,
    driverIsGeorgian: true,
    transportCost: '',
    transportCostPayer: settings.defaultTransportCostPayer,
    beginDate: defaultBeginDate(),
    comment: '',
    goods: [emptyGoods()],
    removedGoods: [],
  }));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tinLookupBusy, setTinLookupBusy] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: isEdit ? 'ზედნადების რედაქტირება' : 'ახალი ზედნადები',
    });
  }, [navigation, isEdit]);

  // ------------------------------------------------------------- loading ---

  useEffect(() => {
    if (!isEdit || !client) {
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const waybill = await client.getWaybill(waybillId);
        if (cancelled) {
          return;
        }
        setForm({
          type: waybill.type,
          status: waybill.status,
          waybillNumber: waybill.waybillNumber,
          buyerTin: waybill.buyerTin,
          buyerName: waybill.buyerName,
          buyerIsGeorgian: waybill.checkBuyerTin,
          startAddress: waybill.startAddress,
          endAddress: waybill.endAddress,
          transId: waybill.transId,
          transText: waybill.transText,
          carNumber: waybill.carNumber,
          driverName: waybill.driverName,
          driverTin: waybill.driverTin,
          driverIsGeorgian: waybill.checkDriverTin,
          transportCost: waybill.transportCost ? String(waybill.transportCost) : '',
          transportCostPayer: waybill.transportCostPayer,
          beginDate: parseRsDate(waybill.beginDate) ?? defaultBeginDate(),
          comment: waybill.comment,
          goods:
            waybill.goods.length > 0
              ? waybill.goods.map(line => ({
                  key: nextGoodsKey(),
                  id: line.id,
                  name: line.name,
                  unitId: line.unitId,
                  unitText: line.unitText,
                  quantity: String(line.quantity),
                  price: String(line.price),
                  barCode: line.barCode,
                  vatType: line.vatType,
                }))
              : [emptyGoods()],
          removedGoods: [],
        });
      } catch (err) {
        if (!cancelled) {
          setError(describe(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, client, waybillId, describe]);

  // --------------------------------------------------------------- state ---

  const patch = useCallback((changes: Partial<FormState>) => {
    setForm(current => ({...current, ...changes}));
  }, []);

  const patchGoods = useCallback(
    (key: string, changes: Partial<GoodsDraft>) => {
      setForm(current => ({
        ...current,
        goods: current.goods.map(line =>
          line.key === key ? {...line, ...changes} : line,
        ),
      }));
    },
    [],
  );

  const removeGoods = useCallback((key: string) => {
    setForm(current => {
      const line = current.goods.find(item => item.key === key);
      const goods = current.goods.filter(item => item.key !== key);
      return {
        ...current,
        goods: goods.length > 0 ? goods : [emptyGoods()],
        // Lines rs.ge already knows about must be sent back marked deleted.
        removedGoods:
          line && line.id > 0
            ? [...current.removedGoods, {...toGoodsInput(line), deleted: true}]
            : current.removedGoods,
      };
    });
  }, []);

  const total = useMemo(
    () => form.goods.reduce((sum, line) => sum + lineAmount(line), 0),
    [form.goods],
  );

  const readOnly =
    form.status === WaybillStatus.Closed ||
    form.status === WaybillStatus.Cancelled;
  const needsBuyer = form.type !== WaybillType.Movement;

  // ------------------------------------------------------------ lookups ----

  const lookupTin = useCallback(async () => {
    if (!client || !form.buyerTin.trim()) {
      return;
    }
    setTinLookupBusy(true);
    setError(null);
    try {
      const name = await client.getNameFromTin(form.buyerTin.trim());
      if (name) {
        patch({buyerName: name});
      } else {
        setNotice('ამ საიდენტიფიკაციო კოდზე დასახელება ვერ მოიძებნა.');
      }
    } catch (err) {
      setError(describe(err));
    } finally {
      setTinLookupBusy(false);
    }
  }, [client, form.buyerTin, patch, describe]);

  // -------------------------------------------------------------- saving ---

  const validate = useCallback((): string | null => {
    if (needsBuyer && !form.buyerName.trim()) {
      return 'მიუთითეთ მყიდველის დასახელება.';
    }
    if (needsBuyer && form.buyerIsGeorgian && !/^\d{9,11}$/.test(form.buyerTin.trim())) {
      return 'საქართველოს რეზიდენტის საიდენტიფიკაციო კოდი უნდა შედგებოდეს 9-11 ციფრისგან.';
    }
    if (!form.startAddress.trim()) {
      return 'მიუთითეთ ტრანსპორტირების დაწყების მისამართი.';
    }
    if (!form.endAddress.trim()) {
      return 'მიუთითეთ ტრანსპორტირების დასრულების მისამართი.';
    }
    if (form.transId === TRANS_ID_OTHER && !form.transText.trim()) {
      return 'ტრანსპორტის ტიპი „სხვა“-ს შემთხვევაში აღწერა სავალდებულოა.';
    }
    // rs.ge answers -1012 ("მძღოლის მითითება აუცილებელია") for any waybill
    // that has a transport type but no driver, so catch it here rather than
    // letting the user meet the code after a round trip.
    if (form.transId) {
      if (!form.driverName.trim()) {
        return 'ტრანსპორტირების ტიპის ზედნადებზე მძღოლის სახელი სავალდებულოა.';
      }
      if (!form.driverTin.trim()) {
        return 'ტრანსპორტირების ტიპის ზედნადებზე მძღოლის პირადი ნომერი სავალდებულოა.';
      }
      if (
        form.driverIsGeorgian &&
        !/^\d{9,11}$/.test(form.driverTin.trim())
      ) {
        return 'მძღოლის პირადი ნომერი უნდა შედგებოდეს 9-11 ციფრისგან.';
      }
    }
    const filled = form.goods.filter(line => line.name.trim());
    if (filled.length === 0) {
      return 'დაამატეთ სულ მცირე ერთი პროდუქცია.';
    }
    for (const line of filled) {
      if (!line.unitId) {
        return `„${line.name}“ — აირჩიეთ განზომილება.`;
      }
      if (line.unitId === UNIT_ID_OTHER && !line.unitText.trim()) {
        return `„${line.name}“ — განზომილება „სხვა“-ს შემთხვევაში აღწერა სავალდებულოა.`;
      }
      if (toNumber(line.quantity) <= 0) {
        return `„${line.name}“ — რაოდენობა უნდა იყოს ნულზე მეტი.`;
      }
    }
    return null;
  }, [form, needsBuyer]);

  const save = useCallback(async () => {
    if (!client) {
      return;
    }
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // SELER_UN_ID is required on save; recover it if settings were cleared.
      let sellerUnId = settings.sellerUnId;
      if (!sellerUnId) {
        const info = await client.checkServiceUser();
        sellerUnId = info.unId;
        await updateSettings({
          sellerUnId: info.unId,
          sellerSUserId: info.sUserId,
        });
      }

      // A line whose name was cleared is a removal too: leaving it out of the
      // payload would keep it on the waybill, since rs.ge only deletes lines
      // that come back with STATUS -1.
      const blanked: WaybillGoodsInput[] = form.goods
        .filter(line => !line.name.trim() && line.id > 0)
        .map(line => ({...toGoodsInput(line), deleted: true}));

      const goods: WaybillGoodsInput[] = form.goods
        .filter(line => line.name.trim())
        .map(toGoodsInput)
        .concat(blanked, form.removedGoods);

      const input: WaybillInput = {
        id: isEdit ? waybillId : 0,
        waybillNumber: form.waybillNumber,
        type: form.type,
        status: form.status,
        buyerTin: needsBuyer ? form.buyerTin.trim() : '',
        buyerName: needsBuyer ? form.buyerName.trim() : '',
        checkBuyerTin: form.buyerIsGeorgian,
        startAddress: form.startAddress.trim(),
        endAddress: form.endAddress.trim(),
        driverTin: form.driverTin.trim(),
        driverName: form.driverName.trim(),
        checkDriverTin: form.driverIsGeorgian,
        carNumber: form.carNumber.trim(),
        transportCost: toNumber(form.transportCost),
        transportCostPayer: form.transportCostPayer,
        transId: form.transId,
        transText: form.transText.trim(),
        comment: form.comment.trim(),
        receptionInfo: '',
        receiverInfo: '',
        beginDate: form.beginDate,
        // One field drives both dates; see `FormState.beginDate`.
        deliveryDate: form.beginDate,
        parentId: 0,
        sellerUnId,
        goods,
      };

      const result = await client.saveWaybill(input);

      // Activation is a separate call: save_waybill only stores the document.
      // It always runs — a waybill that is merely saved has no number and no
      // legal effect, which is never what the user meant by "save".
      let activatedNumber: string | null = null;
      let activationError: string | null = null;
      if (form.status === WaybillStatus.Saved) {
        try {
          activatedNumber = await client.sendWaybill(result.id);
        } catch (err) {
          // The document is already stored, so this must not read as a total
          // failure: report it as saved-but-not-activated and let the user
          // reopen it and retry.
          activationError = describe(err);
        }
      }

      await rememberUsage({
        buyerTin: input.buyerTin,
        buyerName: input.buyerName,
        checkBuyerTin: input.checkBuyerTin,
        endAddress: input.endAddress,
        goods: goods.filter(line => !line.deleted),
      });

      Alert.alert(
        activationError
          ? 'ზედნადები შენახულია, მაგრამ არ გააქტიურდა'
          : isEdit
          ? 'ზედნადები განახლდა'
          : 'ზედნადები შეიქმნა',
        activationError
          ? `${activationError}\n\nზედნადების ID: ${result.id}`
          : activatedNumber
          ? `ზედნადები გააქტიურდა. ნომერი: ${activatedNumber}`
          : `ზედნადების ID: ${result.id}`,
        [{text: 'კარგი', onPress: () => navigation.goBack()}],
      );
    } catch (err) {
      setError(describe(err));
    } finally {
      setSaving(false);
    }
  }, [
    client,
    validate,
    settings.sellerUnId,
    updateSettings,
    form,
    isEdit,
    waybillId,
    needsBuyer,

    navigation,
    describe,
  ]);

  // ----------------------------------------------------------- rendering ---

  const unitOptions = useMemo(
    () => dictionaries.units.map(unit => ({value: unit.id, label: unit.name})),
    [dictionaries.units],
  );
  const typeOptions = useMemo(
    () =>
      dictionaries.waybillTypes.map(item => ({
        value: Number(item.id) as WaybillType,
        label: item.name,
      })),
    [dictionaries.waybillTypes],
  );
  const transportOptions = useMemo(
    () => [
      {value: 0, label: 'ტრანსპორტირების გარეშე'},
      ...dictionaries.transportTypes.map(item => ({
        value: Number(item.id),
        label: item.name,
      })),
    ],
    [dictionaries.transportTypes],
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const statusPalette = statusColors(form.status);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: insets.bottom + spacing.xxl},
        ]}
        keyboardShouldPersistTaps="handled">
        {isEdit ? (
          <View style={styles.statusRow}>
            <Text style={styles.statusNumber}>
              {form.waybillNumber || `#${waybillId}`}
            </Text>
            <Badge
              label={statusLabel(form.status)}
              background={statusPalette.background}
              color={statusPalette.text}
            />
          </View>
        ) : null}

        {readOnly ? (
          <Banner
            tone="info"
            message="დასრულებული ან გაუქმებული ზედნადების რედაქტირება შეუძლებელია."
          />
        ) : null}
        {error ? <Banner tone="error" message={error} /> : null}
        {notice ? <Banner tone="info" message={notice} /> : null}

        <Card style={styles.card}>
          <SectionTitle>ძირითადი</SectionTitle>

          <SelectField<WaybillType>
            label="ზედნადების ტიპი"
            required
            value={form.type}
            options={typeOptions}
            disabled={readOnly}
            onChange={type => patch({type})}
          />

          <DateField
            label="ტრანსპორტირებისა და მიწოდების დრო"
            required
            withTime
            value={form.beginDate}
            onChange={date => date && patch({beginDate: date})}
          />
        </Card>

        {needsBuyer ? (
          <Card style={styles.card}>
            <SectionTitle>მყიდველი</SectionTitle>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>საქართველოს რეზიდენტი</Text>
              <Switch
                value={form.buyerIsGeorgian}
                disabled={readOnly}
                onValueChange={value => patch({buyerIsGeorgian: value})}
                trackColor={{true: colors.primary, false: colors.borderStrong}}
              />
            </View>

            <Autocomplete<CachedBuyer>
              label="დასახელება"
              required
              value={form.buyerName}
              placeholder="მყიდველის სახელი"
              onChangeText={value => patch({buyerName: value})}
              onSelect={buyer =>
                patch({
                  buyerName: buyer.name,
                  buyerTin: buyer.tin,
                  buyerIsGeorgian: buyer.isGeorgian,
                  endAddress: form.endAddress || buyer.lastAddress,
                })
              }
              search={query => searchBuyers(query)}
              keyExtractor={buyer => buyer.tin}
              renderTitle={buyer => buyer.name || buyer.tin}
              renderSubtitle={buyer => buyer.tin}
            />

            <View style={styles.tinRow}>
              <TextField
                label="საიდენტიფიკაციო კოდი"
                required={form.buyerIsGeorgian}
                value={form.buyerTin}
                onChangeText={value => patch({buyerTin: value})}
                keyboardType="number-pad"
                editable={!readOnly}
                containerStyle={styles.tinField}
              />
              <Button
                title="rs.ge"
                variant="secondary"
                loading={tinLookupBusy}
                disabled={readOnly || !form.buyerTin.trim()}
                onPress={lookupTin}
                style={styles.tinButton}
              />
            </View>
            <Text style={styles.hint}>
              „rs.ge“ ავსებს დასახელებას საიდენტიფიკაციო კოდის მიხედვით.
            </Text>
          </Card>
        ) : null}

        <Card style={styles.card}>
          <SectionTitle>მისამართები</SectionTitle>
          <TextField
            label="დაწყების მისამართი"
            required
            value={form.startAddress}
            onChangeText={value => patch({startAddress: value})}
            editable={!readOnly}
          />
          <TextField
            label="დასრულების მისამართი"
            required
            value={form.endAddress}
            onChangeText={value => patch({endAddress: value})}
            editable={!readOnly}
          />
        </Card>

        <Card style={styles.card}>
          <SectionTitle>ტრანსპორტი</SectionTitle>

          <SelectField<number>
            label="ტრანსპორტის ტიპი"
            value={form.transId}
            options={transportOptions}
            disabled={readOnly}
            onChange={transId => patch({transId})}
          />

          {form.transId === TRANS_ID_OTHER ? (
            <TextField
              label="ტრანსპორტის აღწერა"
              required
              value={form.transText}
              onChangeText={value => patch({transText: value})}
              editable={!readOnly}
            />
          ) : null}

          {form.transId ? (
            <>
              <TextField
                label="ავტომობილის ნომერი"
                value={form.carNumber}
                onChangeText={value => patch({carNumber: value})}
                autoCapitalize="characters"
                editable={!readOnly}
              />
              <TextField
                label="მძღოლი"
                value={form.driverName}
                onChangeText={value => patch({driverName: value})}
                editable={!readOnly}
              />
              <TextField
                label="მძღოლის პირადი ნომერი"
                value={form.driverTin}
                onChangeText={value => patch({driverTin: value})}
                keyboardType="number-pad"
                editable={!readOnly}
              />
              <View style={styles.twoColumns}>
                <View style={styles.column}>
                  <TextField
                    label="ტრანსპორტირების ღირებულება"
                    value={form.transportCost}
                    onChangeText={value => patch({transportCost: value})}
                    keyboardType="decimal-pad"
                    editable={!readOnly}
                  />
                </View>
                <View style={styles.column}>
                  <SelectField<TransportCostPayer>
                    label="ვინ იხდის"
                    value={form.transportCostPayer}
                    options={[
                      TransportCostPayer.Seller,
                      TransportCostPayer.Buyer,
                    ].map(payer => ({
                      value: payer,
                      label: TRANSPORT_COST_PAYER_LABELS[payer],
                    }))}
                    disabled={readOnly}
                    onChange={payer => patch({transportCostPayer: payer})}
                  />
                </View>
              </View>
            </>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <View style={styles.goodsHeader}>
            <SectionTitle>პროდუქცია</SectionTitle>
            <Text style={styles.goodsTotal}>{formatAmount(total)} ₾</Text>
          </View>

          {form.goods.map((line, index) => (
            <GoodsEditor
              key={line.key}
              index={index}
              line={line}
              unitOptions={unitOptions}
              readOnly={readOnly}
              onChange={changes => patchGoods(line.key, changes)}
              onRemove={() => removeGoods(line.key)}
            />
          ))}

          {!readOnly ? (
            <Button
              title="+ პროდუქციის დამატება"
              variant="secondary"
              onPress={() =>
                setForm(current => ({
                  ...current,
                  goods: [...current.goods, emptyGoods()],
                }))
              }
            />
          ) : null}
        </Card>

        <Card style={styles.card}>
          <SectionTitle>დამატებითი</SectionTitle>
          <TextField
            label="კომენტარი"
            value={form.comment}
            onChangeText={value => patch({comment: value})}
            multiline
            editable={!readOnly}
            style={styles.multiline}
          />

          {!isEdit || form.status === WaybillStatus.Saved ? (
            <Text style={styles.activationHint}>
              შენახვისთანავე ზედნადები გააქტიურდება, იღებს ნომერს და ძალაში
              შედის.
            </Text>
          ) : null}
        </Card>

        {!readOnly ? (
          <Button
            title={isEdit ? 'ცვლილებების შენახვა' : 'ზედნადების შენახვა'}
            loading={saving}
            onPress={save}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function GoodsEditor({
  index,
  line,
  unitOptions,
  readOnly,
  onChange,
  onRemove,
}: {
  index: number;
  line: GoodsDraft;
  unitOptions: Array<{value: string; label: string}>;
  readOnly: boolean;
  onChange: (changes: Partial<GoodsDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.goodsLine}>
      <View style={styles.goodsLineHeader}>
        <Text style={styles.goodsLineTitle}>#{index + 1}</Text>
        <View style={styles.goodsLineHeaderRight}>
          <Text style={styles.goodsLineAmount}>
            {formatAmount(lineAmount(line))} ₾
          </Text>
          {!readOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`პროდუქციის წაშლა ${index + 1}`}
              hitSlop={8}
              onPress={onRemove}>
              <Text style={styles.goodsRemove}>წაშლა</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Autocomplete<CachedProduct>
        value={line.name}
        placeholder="პროდუქციის დასახელება"
        onChangeText={value => onChange({name: value})}
        onSelect={product =>
          onChange({
            name: product.name,
            unitId: product.unitId,
            unitText: product.unitText,
            barCode: product.barCode,
            vatType: product.vatType,
            price: line.price || (product.lastPrice ? String(product.lastPrice) : ''),
          })
        }
        search={query => searchProducts(query)}
        keyExtractor={product => product.key}
        renderTitle={product => product.name}
        renderSubtitle={product =>
          product.lastPrice
            ? `${formatAmount(product.lastPrice)} ₾${
                product.barCode ? ` · ${product.barCode}` : ''
              }`
            : product.barCode || undefined
        }
      />

      <View style={styles.twoColumns}>
        <View style={styles.column}>
          <TextField
            label="რაოდენობა"
            value={line.quantity}
            onChangeText={value => onChange({quantity: value})}
            keyboardType="decimal-pad"
            editable={!readOnly}
          />
        </View>
        <View style={styles.column}>
          <TextField
            label="ფასი"
            value={line.price}
            onChangeText={value => onChange({price: value})}
            keyboardType="decimal-pad"
            editable={!readOnly}
          />
        </View>
      </View>

      <View style={styles.twoColumns}>
        <View style={styles.column}>
          <SelectField<string>
            label="განზომილება"
            required
            value={line.unitId || null}
            options={unitOptions}
            disabled={readOnly}
            onChange={unitId => onChange({unitId})}
          />
        </View>
        <View style={styles.column}>
          <SelectField<VatType>
            label="დღგ"
            value={line.vatType}
            options={[VatType.Standard, VatType.Zero, VatType.Exempt].map(
              vat => ({value: vat, label: VAT_TYPE_LABELS[vat]}),
            )}
            disabled={readOnly}
            onChange={vatType => onChange({vatType})}
          />
        </View>
      </View>

      {line.unitId === UNIT_ID_OTHER ? (
        <TextField
          label="განზომილების დასახელება"
          required
          value={line.unitText}
          onChangeText={value => onChange({unitText: value})}
          editable={!readOnly}
        />
      ) : null}

      <TextField
        label="შტრიხკოდი"
        value={line.barCode}
        onChangeText={value => onChange({barCode: value})}
        editable={!readOnly}
      />
    </View>
  );
}

function toGoodsInput(line: GoodsDraft): WaybillGoodsInput {
  return {
    id: line.id,
    name: line.name.trim(),
    unitId: line.unitId,
    unitText: line.unitText.trim(),
    quantity: toNumber(line.quantity),
    price: toNumber(line.price),
    amount: lineAmount(line),
    barCode: line.barCode.trim(),
    exciseId: '0',
    vatType: line.vatType,
  };
}

/** rs.ge returns `2024-03-09T12:15:21` or `2024-03-09`; both parse locally. */
function parseRsDate(value: string): Date | null {
  if (!value) {
    return null;
  }
  const [datePart, timePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  if (!year || !month || !day) {
    return null;
  }
  const [hours = 0, minutes = 0, seconds = 0] = (timePart ?? '')
    .split(':')
    .map(Number);
  return new Date(year, month - 1, day, hours, minutes, seconds);
}

const styles = StyleSheet.create({
  flex: {flex: 1, backgroundColor: colors.background},
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  content: {padding: spacing.lg, gap: spacing.md},
  card: {marginBottom: 0},

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  statusNumber: {...typography.title, color: colors.text, flexShrink: 1},

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  switchLabel: {...typography.body, color: colors.text},
  switchHint: {...typography.caption, color: colors.textMuted},
  activationHint: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },

  tinRow: {flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm},
  tinField: {flex: 1, marginBottom: 0},
  tinButton: {minWidth: 84, marginBottom: 0},
  hint: {
    ...typography.caption,
    color: colors.textFaint,
    marginTop: spacing.xs,
  },

  twoColumns: {flexDirection: 'row', gap: spacing.md},
  column: {flex: 1},
  multiline: {minHeight: 80, textAlignVertical: 'top'},

  goodsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goodsTotal: {...typography.heading, color: colors.primary},
  goodsLine: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.background,
  },
  goodsLineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  goodsLineHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  goodsLineTitle: {...typography.label, color: colors.textMuted},
  goodsLineAmount: {...typography.bodyStrong, color: colors.text},
  goodsRemove: {...typography.caption, color: colors.danger, fontWeight: '600'},
});
