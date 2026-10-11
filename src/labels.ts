import {
  TransportCostPayer,
  VatType,
  WaybillStatus,
  WaybillType,
} from './api/rs/constants';
import {colors} from './theme';

export const WAYBILL_STATUS_LABELS: Record<WaybillStatus, string> = {
  [WaybillStatus.Saved]: 'შენახული',
  [WaybillStatus.Active]: 'აქტიური',
  [WaybillStatus.Closed]: 'დასრულებული',
  [WaybillStatus.Cancelled]: 'გაუქმებული',
};

export const WAYBILL_TYPE_LABELS: Record<WaybillType, string> = {
  [WaybillType.Movement]: 'გადაზიდვა',
  [WaybillType.WithTransportation]: 'ტრანსპორტირებით',
  [WaybillType.WithoutTransportation]: 'ტრანსპორტირების გარეშე',
  [WaybillType.Distribution]: 'დისტრიბუცია',
  [WaybillType.Return]: 'დაბრუნება',
  [WaybillType.SubWaybill]: 'ქვეზედნადები',
};

export const VAT_TYPE_LABELS: Record<VatType, string> = {
  [VatType.Standard]: 'სტანდარტული',
  [VatType.Zero]: 'ნულოვანი',
  [VatType.Exempt]: 'დაუბეგრავი',
};

export const TRANSPORT_COST_PAYER_LABELS: Record<TransportCostPayer, string> = {
  [TransportCostPayer.Seller]: 'გამყიდველი',
  [TransportCostPayer.Buyer]: 'მყიდველი',
};

export function statusLabel(status: WaybillStatus): string {
  return WAYBILL_STATUS_LABELS[status] ?? `სტატუსი ${status}`;
}

export function typeLabel(type: WaybillType): string {
  return WAYBILL_TYPE_LABELS[type] ?? `ტიპი ${type}`;
}

export function statusColors(status: WaybillStatus): {
  background: string;
  text: string;
} {
  switch (status) {
    case WaybillStatus.Active:
      return {background: colors.successSoft, text: colors.success};
    case WaybillStatus.Closed:
      return {background: colors.primarySoft, text: colors.primaryDark};
    case WaybillStatus.Cancelled:
      return {background: colors.dangerSoft, text: colors.danger};
    case WaybillStatus.Saved:
    default:
      return {background: colors.warningSoft, text: colors.warning};
  }
}

/** rs.ge returns dates as `2024-03-09T12:15:21` or `2024-03-09`. */
export function formatDisplayDate(value: string): string {
  if (!value) {
    return '—';
  }
  const [datePart] = value.split('T');
  const [year, month, day] = datePart.split('-');
  if (!year || !month || !day) {
    return value;
  }
  return `${day}.${month}.${year}`;
}

export function formatAmount(value: number): string {
  return value.toLocaleString('ka-GE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Same as `formatDateInput` but with the time, for fields that carry both. */
export function formatDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${formatDateInput(date)} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}
