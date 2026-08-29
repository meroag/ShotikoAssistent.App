import DateTimePicker from '@react-native-community/datetimepicker';
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {formatDateInput} from '../labels';
import {colors, radius, spacing, typography} from '../theme';
import {FieldLabel} from './ui';

/**
 * Date input backed by the platform picker. When `clearable` is set the field
 * can be emptied again, which the list filter needs and the form does not.
 */
export function DateField({
  label,
  required,
  value,
  onChange,
  placeholder = 'აირჩიეთ თარიღი',
  clearable,
  error,
}: {
  label?: string;
  required?: boolean;
  value: Date | null;
  onChange: (value: Date | null) => void;
  placeholder?: string;
  clearable?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.container}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <View style={styles.controlRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          style={[styles.control, !!error && styles.controlError]}>
          <Text style={value ? styles.value : styles.placeholder}>
            {value ? formatDateInput(value) : placeholder}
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
          value={value ?? new Date()}
          mode="date"
          display="default"
          onChange={(event, selected) => {
            setOpen(false);
            if (event.type === 'set' && selected) {
              onChange(selected);
            }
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
