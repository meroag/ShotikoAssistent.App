import DateTimePicker from '@react-native-community/datetimepicker';
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {formatDateInput, formatDateTimeInput} from '../labels';
import {colors, radius, spacing, typography} from '../theme';
import {FieldLabel} from './ui';

/**
 * Date input backed by the platform picker. When `clearable` is set the field
 * can be emptied again, which the list filter needs and the form does not.
 *
 * With `withTime` the field also carries a time: the platform picker only
 * shows one mode at a time on Android, so the date step hands over to a time
 * step and the two are combined before `onChange` fires.
 */
export function DateField({
  label,
  required,
  value,
  onChange,
  placeholder = 'აირჩიეთ თარიღი',
  clearable,
  withTime,
  error,
}: {
  label?: string;
  required?: boolean;
  value: Date | null;
  onChange: (value: Date | null) => void;
  placeholder?: string;
  clearable?: boolean;
  withTime?: boolean;
  error?: string;
}) {
  const [step, setStep] = useState<'closed' | 'date' | 'time'>('closed');
  // The day chosen in the first step, waiting for the time step to complete it.
  const [pendingDate, setPendingDate] = useState<Date | null>(null);
  const open = step !== 'closed';

  return (
    <View style={styles.container}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <View style={styles.controlRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setStep('date')}
          style={[styles.control, !!error && styles.controlError]}>
          <Text style={value ? styles.value : styles.placeholder}>
            {value
              ? withTime
                ? formatDateTimeInput(value)
                : formatDateInput(value)
              : placeholder}
          </Text>
        </Pressable>
        {clearable && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="თარიღის გასუფთავება"
            onPress={() => onChange(null)}
            style={styles.clear}>
            <Text style={styles.clearText}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {open ? (
        <DateTimePicker
          value={(step === 'time' ? pendingDate : value) ?? new Date()}
          mode={step === 'time' ? 'time' : 'date'}
          is24Hour
          display="default"
          onChange={(event, selected) => {
            if (event.type !== 'set' || !selected) {
              setStep('closed');
              setPendingDate(null);
              return;
            }
            if (step === 'date' && withTime) {
              // Carry the previously chosen time over, so reopening the field
              // to change only the day does not reset it.
              const base = value ?? new Date();
              const combined = new Date(selected);
              combined.setHours(
                base.getHours(),
                base.getMinutes(),
                base.getSeconds(),
                0,
              );
              setPendingDate(combined);
              setStep('time');
              return;
            }
            if (step === 'time') {
              const day = pendingDate ?? value ?? new Date();
              const combined = new Date(day);
              combined.setHours(
                selected.getHours(),
                selected.getMinutes(),
                0,
                0,
              );
              setStep('closed');
              setPendingDate(null);
              onChange(combined);
              return;
            }
            setStep('closed');
            onChange(selected);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {marginBottom: spacing.md},
  controlRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  control: {
    flex: 1,
    minHeight: 46,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  controlError: {borderColor: colors.danger},
  value: {...typography.body, color: colors.text},
  placeholder: {...typography.body, color: colors.textFaint},
  clear: {
    width: 40,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  clearText: {color: colors.textMuted, fontSize: 14},
  error: {...typography.caption, color: colors.danger, marginTop: spacing.xs},
});
