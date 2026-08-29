import React, {useCallback, useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useApp} from '../AppContext';
import {
  TransportCostPayer,
  WaybillType,
} from '../api/rs/constants';
import {endOfDay, startOfDay} from '../api/rs/xml';
import {SelectField} from '../components/SelectField';
import {Banner, Button, Card, SectionTitle, TextField} from '../components/ui';
import {TRANSPORT_COST_PAYER_LABELS} from '../labels';
import type {ScreenProps} from '../navigation';
import {
  catalogSize,
  clearCatalog,
  learnFromWaybills,
} from '../storage/catalog';
import {colors, spacing, typography} from '../theme';

const SYNC_PERIODS = [30, 90, 180, 365];

export function SettingsScreen({navigation}: ScreenProps<'Settings'>) {
  const {
    credentials,
    client,
    settings,
    dictionaries,
    connect,
    disconnect,
    updateSettings,
    syncDictionaries,
    describe,
  } = useApp();
  const insets = useSafeAreaInsets();

  const [su, setSu] = useState(credentials?.su ?? '');
  const [sp, setSp] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [catalog, setCatalog] = useState({buyers: 0, products: 0});
  const [syncPeriod, setSyncPeriod] = useState(90);
  const [syncing, setSyncing] = useState(false);
  const [refreshingDictionaries, setRefreshingDictionaries] = useState(false);

  // Text defaults are edited locally and written once the field loses focus,
  // so typing does not hit storage on every keystroke.
  const [drafts, setDrafts] = useState({
    defaultStartAddress: settings.defaultStartAddress,
    defaultDriverName: settings.defaultDriverName,
    defaultDriverTin: settings.defaultDriverTin,
    defaultCarNumber: settings.defaultCarNumber,
  });

  type TextSetting = keyof typeof drafts;

  const editDraft = useCallback((field: TextSetting, value: string) => {
    setDrafts(current => ({...current, [field]: value}));
  }, []);

  const commitDraft = useCallback(
    (field: TextSetting) => {
      if (drafts[field] !== settings[field]) {
        updateSettings({[field]: drafts[field]});
      }
    },
    [drafts, settings, updateSettings],
  );

  const refreshCatalogSize = useCallback(async () => {
    setCatalog(await catalogSize());
  }, []);

  useEffect(() => {
    refreshCatalogSize();
  }, [refreshCatalogSize]);

  const handleConnect = useCallback(async () => {
    if (!su.trim()) {
      setError('შეიყვანეთ სერვისის მომხმარებელი.');
      return;
    }
    // An existing connection can keep its stored password if the field is left
    // empty, so the user can change only the user name.
    const password = sp || (su.trim() === credentials?.su ? credentials.sp : '');
    if (!password) {
      setError('შეიყვანეთ პაროლი.');
      return;
    }

    setConnecting(true);
    setError(null);
    setNotice(null);
    try {
      const info = await connect(su.trim(), password);
      setSp('');
      setNotice(`დაკავშირება წარმატებულია. გამყიდველის ID: ${info.unId}`);
    } catch (err) {
      setError(describe(err));
    } finally {
      setConnecting(false);
    }
  }, [su, sp, credentials, connect, describe]);

  const handleDisconnect = useCallback(() => {
    Alert.alert(
      'კავშირის გათიშვა',
      'rs.ge-ს მომხმარებელი და პაროლი წაიშლება მოწყობილობიდან. პროდუქციისა და მყიდველების ქეში დარჩება.',
      [
        {text: 'გაუქმება', style: 'cancel'},
        {
          text: 'გათიშვა',
          style: 'destructive',
          onPress: async () => {
            await disconnect();
            setSu('');
            setSp('');
            setNotice('კავშირი გათიშულია.');
          },
        },
      ],
    );
  }, [disconnect]);

  const handleSyncCatalog = useCallback(async () => {
    if (!client) {
      return;
    }
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const from = new Date();
      from.setDate(from.getDate() - syncPeriod);
      const waybills = await client.getWaybillGoodsList({
        createDateFrom: startOfDay(from),
        createDateTo: endOfDay(new Date()),
      });
      await learnFromWaybills(waybills);
      await refreshCatalogSize();
      setNotice(`დამუშავდა ${waybills.length} ზედნადები.`);
    } catch (err) {
      setError(describe(err));
    } finally {
      setSyncing(false);
    }
  }, [client, syncPeriod, refreshCatalogSize, describe]);

  const handleClearCatalog = useCallback(() => {
    Alert.alert(
      'ქეშის გასუფთავება',
      'წაიშლება ლოკალურად შენახული მყიდველები და პროდუქცია. ავტოშევსება აღარ იმუშავებს სანამ თავიდან არ დასინქრონდება.',
      [
        {text: 'გაუქმება', style: 'cancel'},
        {
          text: 'გასუფთავება',
          style: 'destructive',
          onPress: async () => {
            await clearCatalog();
            await refreshCatalogSize();
            setNotice('ქეში გასუფთავდა.');
          },
        },
      ],
    );
  }, [refreshCatalogSize]);

  const handleRefreshDictionaries = useCallback(async () => {
    setRefreshingDictionaries(true);
    setError(null);
    setNotice(null);
    try {
      await syncDictionaries();
      setNotice('ცნობარები განახლდა.');
    } catch (err) {
      setError(describe(err));
    } finally {
      setRefreshingDictionaries(false);
    }
  }, [syncDictionaries, describe]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {paddingBottom: insets.bottom + spacing.xxl},
      ]}
      keyboardShouldPersistTaps="handled">
      {error ? <Banner tone="error" message={error} /> : null}
      {notice ? <Banner tone="success" message={notice} /> : null}
      {credentials?.storage === 'app-private' ? (
        <Banner
          tone="info"
          message="პაროლი ინახება აპლიკაციის დაცულ საქაღალდეში — მოწყობილობის keystore მიუწვდომელია."
        />
      ) : null}

      <Card style={styles.card}>
        <SectionTitle>rs.ge კავშირი</SectionTitle>
        <Text style={styles.description}>
          გამოიყენეთ შემოსავლების სამსახურის „სერვისის მომხმარებელი“ — ეს არ არის
          გადამხდელის პორტალის მთავარი მომხმარებელი.
        </Text>

        <TextField
          label="სერვისის მომხმარებელი"
          required
          value={su}
          onChangeText={setSu}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="მაგ. tbilisi"
        />
        <TextField
          label="პაროლი"
          required={!credentials}
          value={sp}
          onChangeText={setSp}
          secureTextEntry
          autoCapitalize="none"
          placeholder={credentials ? 'შენახულია — შეცვლისთვის აკრიფეთ ახალი' : ''}
        />

        <Button
          title={credentials ? 'შენახვა და შემოწმება' : 'დაკავშირება'}
          loading={connecting}
          onPress={handleConnect}
        />

        {credentials ? (
          <>
            <Text style={styles.status}>
              დაკავშირებულია: {credentials.su}
              {settings.sellerUnId ? ` · გამყიდველის ID ${settings.sellerUnId}` : ''}
            </Text>
            <Button
              title="კავშირის გათიშვა"
              variant="danger"
              style={styles.spacedButton}
              onPress={handleDisconnect}
            />
          </>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <SectionTitle>ნაგულისხმევი მნიშვნელობები</SectionTitle>
        <Text style={styles.description}>
          ეს ველები ავტომატურად ივსება ახალ ზედნადებში.
        </Text>

        <TextField
          label="დაწყების მისამართი"
          value={drafts.defaultStartAddress}
          onChangeText={value => editDraft('defaultStartAddress', value)}
          onBlur={() => commitDraft('defaultStartAddress')}
          placeholder="მაგ. თბილისი, საწყობი"
        />

        <SelectField<WaybillType>
          label="ზედნადების ტიპი"
          value={settings.defaultWaybillType}
          options={dictionaries.waybillTypes.map(item => ({
            value: Number(item.id) as WaybillType,
            label: item.name,
          }))}
          onChange={value => updateSettings({defaultWaybillType: value})}
        />

        <SelectField<number>
          label="ტრანსპორტის ტიპი"
          value={settings.defaultTransId}
          options={[
            {value: 0, label: 'ტრანსპორტირების გარეშე'},
            ...dictionaries.transportTypes.map(item => ({
              value: Number(item.id),
              label: item.name,
            })),
          ]}
          onChange={value => updateSettings({defaultTransId: value})}
        />

        <SelectField<TransportCostPayer>
          label="ტრანსპორტირებას იხდის"
          value={settings.defaultTransportCostPayer}
          options={[TransportCostPayer.Seller, TransportCostPayer.Buyer].map(
            payer => ({
              value: payer,
              label: TRANSPORT_COST_PAYER_LABELS[payer],
            }),
          )}
          onChange={value => updateSettings({defaultTransportCostPayer: value})}
        />

        <TextField
          label="მძღოლი"
          value={drafts.defaultDriverName}
          onChangeText={value => editDraft('defaultDriverName', value)}
          onBlur={() => commitDraft('defaultDriverName')}
        />
        <TextField
          label="მძღოლის პირადი ნომერი"
          value={drafts.defaultDriverTin}
          onChangeText={value => editDraft('defaultDriverTin', value)}
          onBlur={() => commitDraft('defaultDriverTin')}
          keyboardType="number-pad"
        />
        <TextField
          label="ავტომობილის ნომერი"
          value={drafts.defaultCarNumber}
          onChangeText={value => editDraft('defaultCarNumber', value)}
          onBlur={() => commitDraft('defaultCarNumber')}
          autoCapitalize="characters"
        />

        <SelectField<number>
          label="სიის ნაგულისხმევი პერიოდი"
          value={settings.defaultListRangeDays}
          options={[7, 30, 90, 180].map(days => ({
            value: days,
            label: `ბოლო ${days} დღე`,
          }))}
          onChange={value => updateSettings({defaultListRangeDays: value})}
        />
      </Card>

      <Card style={styles.card}>
        <SectionTitle>ლოკალური ქეში</SectionTitle>
        <Text style={styles.description}>
          ავტოშევსება მუშაობს მოწყობილობაზე შენახული მონაცემებით. სინქრონიზაცია
          rs.ge-დან წამოიღებს ზედნადებებს პროდუქციის სიით და შეავსებს ქეშს.
        </Text>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{catalog.buyers}</Text>
            <Text style={styles.statLabel}>მყიდველი</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{catalog.products}</Text>
            <Text style={styles.statLabel}>პროდუქცია</Text>
          </View>
        </View>

        <SelectField<number>
          label="სინქრონიზაციის პერიოდი"
          value={syncPeriod}
          options={SYNC_PERIODS.map(days => ({
            value: days,
            label: `ბოლო ${days} დღე`,
          }))}
          onChange={setSyncPeriod}
        />

        <Button
          title="rs.ge-დან სინქრონიზაცია"
          loading={syncing}
          disabled={!client}
          onPress={handleSyncCatalog}
        />
        <Button
          title="ქეშის გასუფთავება"
          variant="secondary"
          style={styles.spacedButton}
          onPress={handleClearCatalog}
        />
      </Card>

      <Card style={styles.card}>
        <SectionTitle>ცნობარები</SectionTitle>
        <Text style={styles.description}>
          განზომილებები, ტრანსპორტისა და ზედნადების ტიპები, შეცდომების ტექსტები.
        </Text>
        <Text style={styles.status}>
          {dictionaries.units.length} განზომილება ·{' '}
          {dictionaries.transportTypes.length} ტრანსპორტის ტიპი
          {dictionaries.fetchedAt
            ? ` · განახლდა ${new Date(dictionaries.fetchedAt).toLocaleDateString('ka-GE')}`
            : ' · ჯერ არ განახლებულა'}
        </Text>
        <Button
          title="ცნობარების განახლება"
          variant="secondary"
          loading={refreshingDictionaries}
          disabled={!client}
          style={styles.spacedButton}
          onPress={handleRefreshDictionaries}
        />
      </Card>

      <Button
        title="ზედნადებებზე დაბრუნება"
        variant="ghost"
        onPress={() => navigation.goBack()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background},
  content: {padding: spacing.lg, gap: spacing.md},
  card: {marginBottom: 0},
  description: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
    lineHeight: 17,
  },
  status: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  spacedButton: {marginTop: spacing.md},

  stats: {flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md},
  stat: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: spacing.sm,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  statValue: {...typography.title, color: colors.text},
  statLabel: {...typography.caption, color: colors.textMuted},
});
