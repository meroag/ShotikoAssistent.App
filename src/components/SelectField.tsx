import React, {useState} from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {colors, radius, spacing, typography} from '../theme';
import {FieldLabel} from './ui';

function Separator() {
  return <View style={styles.separator} />;
}

export interface SelectOption<T> {
  value: T;
  label: string;
  /** Optional second line, e.g. a code next to a name. */
  description?: string;
}

/** A tap-to-open picker; a full sheet works better than a dropdown on phones. */
export function SelectField<T extends string | number>({
  label,
  required,
  value,
  options,
  onChange,
  placeholder = 'აირჩიეთ',
  disabled,
  error,
}: {
  label?: string;
  required?: boolean;
  value: T | null;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  return (
    <View style={styles.container}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{disabled: !!disabled, expanded: open}}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.control,
          !!error && styles.controlError,
          disabled && styles.controlDisabled,
        ]}>
        <Text
          numberOfLines={1}
          style={selected ? styles.value : styles.placeholder}>
          {selected ? selected.label : placeholder}
        </Text>
        <Text style={styles.chevron}>⌄</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {label ? <Text style={styles.sheetTitle}>{label}</Text> : null}
            <FlatList
              data={options}
              keyExtractor={item => String(item.value)}
              keyboardShouldPersistTaps="handled"
              ItemSeparatorComponent={Separator}
              renderItem={({item}) => {
                const isSelected = item.value === value;
                return (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.option}
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}>
                    <View style={styles.optionText}>
                      <Text
                        style={[
                          styles.optionLabel,
                          isSelected && styles.optionLabelSelected,
                        ]}>
                        {item.label}
                      </Text>
                      {item.description ? (
                        <Text style={styles.optionDescription}>
                          {item.description}
                        </Text>
                      ) : null}
                    </View>
                    {isSelected ? <Text style={styles.check}>✓</Text> : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {marginBottom: spacing.md},
  control: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  controlError: {borderColor: colors.danger},
  controlDisabled: {backgroundColor: colors.surfaceMuted},
  value: {...typography.body, color: colors.text, flexShrink: 1},
  placeholder: {...typography.body, color: colors.textFaint, flexShrink: 1},
  chevron: {color: colors.textMuted, fontSize: 18, marginTop: -6},
  error: {...typography.caption, color: colors.danger, marginTop: spacing.xs},

  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: '70%',
  },
  sheetTitle: {
    ...typography.heading,
    color: colors.text,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  separator: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  optionText: {flexShrink: 1},
  optionLabel: {...typography.body, color: colors.text},
  optionLabelSelected: {fontWeight: '700', color: colors.primary},
  optionDescription: {...typography.caption, color: colors.textMuted},
  check: {color: colors.primary, fontSize: 16, fontWeight: '700'},
});
