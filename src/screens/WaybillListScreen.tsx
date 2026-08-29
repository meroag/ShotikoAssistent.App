import {useFocusEffect} from '@react-navigation/native';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useApp} from '../AppContext';
import {endOfDay, startOfDay} from '../api/rs/xml';
import {Waybill, WaybillFilter} from '../api/rs/types';
import {Autocomplete} from '../components/Autocomplete';
import {DateField} from '../components/DateField';
import {Badge, Banner, Button, EmptyState} from '../components/ui';
import {
  formatAmount,
  formatDateInput,
  formatDisplayDate,
  statusColors,
  statusLabel,
  typeLabel,
} from '../labels';
import type {ScreenProps} from '../navigation';
import {CachedBuyer, learnFromWaybills, searchBuyers} from '../storage/catalog';
import {colors, radius, spacing, typography} from '../theme';

/** Which rs.ge date the range filter applies to. */
type DateBasis = 'create' | 'begin';

const DATE_BASIS_LABELS: Record<DateBasis, string> = {
  create: 'შექმნის თარიღი',
  begin: 'ტრანსპორტირების თარიღი',
};

interface Filters {
  from: Date;
  to: Date;
  basis: DateBasis;
  buyerTin: string;
  buyerLabel: string;
}

function daysAgo(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return startOfDay(date);
}

function toRsFilter(filters: Filters): WaybillFilter {
  const from = startOfDay(filters.from);
  const to = endOfDay(filters.to);
  const dates: WaybillFilter =
    filters.basis === 'create'
      ? {createDateFrom: from, createDateTo: to}
      : {beginDateFrom: from, beginDateTo: to};
  return {
    ...dates,
    buyerTin: filters.buyerTin.trim() || undefined,
  };
}

function SettingsHeaderButton({onPress}: {onPress: () => void}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="პარამეტრები"
      hitSlop={8}
      onPress={onPress}>
      <Text style={styles.headerAction}>პარამეტრები</Text>
    </Pressable>
  );
}

export function WaybillListScreen({navigation}: ScreenProps<'WaybillList'>) {
  const {ready, client, settings, describe} = useApp();
  const insets = useSafeAreaInsets();

  const initialFilters = useCallback(
    (): Filters => ({
      from: daysAgo(settings.defaultListRangeDays),
      to: new Date(),
      basis: 'create',
      buyerTin: '',
      buyerLabel: '',
    }),
    [settings.defaultListRangeDays],
  );

  // `draft` is what the filter panel edits; `applied` is what the register was
  // last loaded with. Splitting them keeps typing in the buyer field from
  // firing a request per keystroke.
  const [draft, setDraft] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(draft);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [waybills, setWaybills] = useState<Waybill[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped to re-run the load without changing the filters themselves.
  const [reloadToken, setReloadToken] = useState(0);

  const applyFilters = useCallback((next: Filters) => {
    setDraft(next);
    setApplied(next);
  }, []);

  const openSettings = useCallback(
    () => navigation.navigate('Settings'),
    [navigation],
  );

  useEffect(() => {
    navigation.setOptions({
      // The arrow is react-navigation's render prop; the component it returns
      // is defined at module level, so its identity is stable.
      // eslint-disable-next-line react/no-unstable-nested-components
      headerRight: () => <SettingsHeaderButton onPress={openSettings} />,
    });
  }, [navigation, openSettings]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (!client) {
        setWaybills([]);
        return;
      }
      if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const result = await client.getWaybills(toRsFilter(applied));
        result.sort((a, b) => b.id - a.id);
        setWaybills(result);
        // Every register refresh doubles as a catalogue update.
        learnFromWaybills(result).catch(() => undefined);
      } catch (err) {
        setError(describe(err));
        setWaybills([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, applied, describe],
  );

  useEffect(() => {
    if (!ready) {
      return;
    }
    load('initial');
    // `reloadToken` re-runs the effect after a waybill is saved.
  }, [ready, load, reloadToken]);

  // Coming back from the form should show the change straight away. The first
  // focus is skipped so the mount above is not loaded twice.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      setReloadToken(token => token + 1);
    }, []),
  );

  const total = useMemo(
    () => waybills.reduce((sum, waybill) => sum + waybill.fullAmount, 0),
    [waybills],
  );

  const selectBuyer = useCallback((buyer: CachedBuyer) => {
    setDraft(current => ({
      ...current,
      buyerTin: buyer.tin,
      buyerLabel: buyer.name || buyer.tin,
    }));
  }, []);

  if (!client) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title="rs.ge არ არის დაკავშირებული"
          description="ზედნადებების სანახავად შეიყვანეთ შემოსავლების სამსახურის სერვისის მომხმარებელი და პაროლი."
        />
        <Button title="პარამეტრების გახსნა" onPress={openSettings} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{expanded: filtersOpen}}
          onPress={() => setFiltersOpen(open => !open)}
          style={styles.filterSummary}>
          <View style={styles.filterSummaryText}>
            <Text style={styles.filterSummaryTitle}>
              {formatDateInput(applied.from)} – {formatDateInput(applied.to)}
            </Text>
            <Text style={styles.filterSummarySubtitle} numberOfLines={1}>
              {DATE_BASIS_LABELS[applied.basis]}
              {applied.buyerLabel ? ` · ${applied.buyerLabel}` : ''}
            </Text>
          </View>
          <Text style={styles.filterToggle}>
            {filtersOpen ? 'დახურვა' : 'ფილტრი'}
          </Text>
        </Pressable>

        {filtersOpen ? (
          <View style={styles.filterPanel}>
            <View style={styles.presetRow}>
              {[
                {label: 'დღეს', days: 0},
                {label: '7 დღე', days: 7},
                {label: '30 დღე', days: 30},
                {label: '90 დღე', days: 90},
              ].map(preset => (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  // A preset is an unambiguous one-tap action, so it searches
                  // immediately instead of waiting for the search button.
                  onPress={() =>
                    applyFilters({
                      ...draft,
                      from: daysAgo(preset.days),
                      to: new Date(),
                    })
                  }
                  style={styles.preset}>
                  <Text style={styles.presetText}>{preset.label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateCell}>
                <DateField
                  label="დან"
                  value={draft.from}
                  onChange={date =>
                    date && setDraft(current => ({...current, from: date}))
                  }
                />
              </View>
              <View style={styles.dateCell}>
                <DateField
                  label="მდე"
                  value={draft.to}
                  onChange={date =>
                    date && setDraft(current => ({...current, to: date}))
                  }
                />
              </View>
            </View>

            <View style={styles.basisRow}>
              {(Object.keys(DATE_BASIS_LABELS) as DateBasis[]).map(basis => {
                const active = draft.basis === basis;
                return (
                  <Pressable
                    key={basis}
                    accessibilityRole="button"
                    accessibilityState={{selected: active}}
                    onPress={() => setDraft(current => ({...current, basis}))}
                    style={[styles.basis, active && styles.basisActive]}>
                    <Text
                      style={[
                        styles.basisText,
                        active && styles.basisTextActive,
                      ]}>
                      {DATE_BASIS_LABELS[basis]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Autocomplete<CachedBuyer>
              label="მყიდველი"
              value={draft.buyerLabel}
              placeholder="სახელი ან საიდენტიფიკაციო კოდი"
              onChangeText={value =>
                setDraft(current => ({
                  ...current,
                  buyerLabel: value,
                  // Free text is treated as a code only once it looks like one.
                  buyerTin: /^\d{6,11}$/.test(value.trim()) ? value.trim() : '',
                }))
              }
              onSelect={selectBuyer}
              search={query => searchBuyers(query)}
              keyExtractor={buyer => buyer.tin}
              renderTitle={buyer => buyer.name || buyer.tin}
              renderSubtitle={buyer => buyer.tin}
              hint="ფილტრი მუშაობს საიდენტიფიკაციო კოდით — აირჩიეთ შემოთავაზებული მყიდველი."
            />

            <View style={styles.filterActions}>
              <Button
                title="გასუფთავება"
                variant="secondary"
                style={styles.filterButton}
                onPress={() => applyFilters(initialFilters())}
              />
              <Button
                title="ძებნა"
                style={styles.filterButton}
                onPress={() => {
                  setFiltersOpen(false);
                  applyFilters(draft);
                  setReloadToken(token => token + 1);
                }}
              />
            </View>
          </View>
        ) : null}
      </View>

      {error ? (
        <View style={styles.bannerWrap}>
          <Banner
            tone="error"
            message={error}
            action={{
              label: 'თავიდან',
              onPress: () => setReloadToken(token => token + 1),
            }}
          />
        </View>
      ) : null}

      {loading && waybills.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={waybills}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={[
            styles.listContent,
            {paddingBottom: insets.bottom + 96},
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load('refresh')}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            waybills.length > 0 ? (
              <View style={styles.summary}>
                <Text style={styles.summaryText}>
                  {waybills.length} ზედნადები
                </Text>
                <Text style={styles.summaryAmount}>
                  {formatAmount(total)} ₾
                </Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            error ? undefined : (
              <EmptyState
                title="ზედნადები ვერ მოიძებნა"
                description="შეცვალეთ თარიღის ან მყიდველის ფილტრი, ან შექმენით ახალი ზედნადები."
              />
            )
          }
          renderItem={({item}) => (
            <WaybillRow
              waybill={item}
              onPress={() =>
                navigation.navigate('WaybillForm', {waybillId: item.id})
              }
            />
          )}
        />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ახალი ზედნადები"
        onPress={() => navigation.navigate('WaybillForm')}
        style={({pressed}) => [
          styles.fab,
          {bottom: insets.bottom + spacing.lg},
          pressed && styles.fabPressed,
        ]}>
        <Text style={styles.fabIcon}>+</Text>
      </Pressable>
    </View>
  );
}

function WaybillRow({
  waybill,
  onPress,
}: {
  waybill: Waybill;
  onPress: () => void;
}) {
  const palette = statusColors(waybill.status);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowNumber}>
          {waybill.waybillNumber || `#${waybill.id}`}
        </Text>
        <Badge
          label={statusLabel(waybill.status)}
          background={palette.background}
          color={palette.text}
        />
      </View>

      <Text style={styles.rowBuyer} numberOfLines={1}>
        {waybill.buyerName || waybill.buyerTin || 'მყიდველი მითითებული არაა'}
      </Text>

      <View style={styles.rowFooter}>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {formatDisplayDate(waybill.createDate || waybill.beginDate)} ·{' '}
          {typeLabel(waybill.type)}
        </Text>
        <Text style={styles.rowAmount}>{formatAmount(waybill.fullAmount)} ₾</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  headerAction: {...typography.label, color: colors.primary},

  filterBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  filterSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  filterSummaryText: {flexShrink: 1},
  filterSummaryTitle: {...typography.bodyStrong, color: colors.text},
  filterSummarySubtitle: {...typography.caption, color: colors.textMuted},
  filterToggle: {...typography.label, color: colors.primary},
  filterPanel: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  presetRow: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md},
  preset: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  presetText: {...typography.caption, color: colors.text, fontWeight: '600'},
  dateRow: {flexDirection: 'row', gap: spacing.md},
  dateCell: {flex: 1},
  basisRow: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md},
  basis: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  basisActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  basisText: {...typography.caption, color: colors.textMuted},
  basisTextActive: {color: colors.primaryDark, fontWeight: '700'},
  filterActions: {flexDirection: 'row', gap: spacing.md},
  filterButton: {flex: 1},

  bannerWrap: {paddingHorizontal: spacing.lg, paddingTop: spacing.md},

  listContent: {padding: spacing.lg, gap: spacing.md},
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  summaryText: {...typography.caption, color: colors.textMuted},
  summaryAmount: {...typography.label, color: colors.text},

  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowPressed: {backgroundColor: colors.surfaceMuted},
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowNumber: {...typography.bodyStrong, color: colors.text, flexShrink: 1},
  rowBuyer: {...typography.body, color: colors.text},
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowMeta: {...typography.caption, color: colors.textMuted, flexShrink: 1},
  rowAmount: {...typography.bodyStrong, color: colors.text},

  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabPressed: {backgroundColor: colors.primaryDark},
  fabIcon: {color: '#FFFFFF', fontSize: 30, lineHeight: 34},
});
