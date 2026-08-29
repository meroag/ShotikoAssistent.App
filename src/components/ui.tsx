import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import {colors, radius, spacing, typography} from '../theme';

// ---------------------------------------------------------------- Button ----

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{disabled: !!isDisabled, busy: !!loading}}
      onPress={onPress}
      disabled={isDisabled}
      style={({pressed}) => [
        styles.button,
        buttonVariants[variant].container,
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={buttonVariants[variant].label.color}
        />
      ) : (
        <Text style={[styles.buttonLabel, buttonVariants[variant].label]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const buttonVariants: Record<
  ButtonVariant,
  {container: ViewStyle; label: TextStyle}
> = {
  primary: {
    container: {backgroundColor: colors.primary},
    label: {color: '#FFFFFF'},
  },
  secondary: {
    container: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    label: {color: colors.text},
  },
  ghost: {
    container: {backgroundColor: 'transparent'},
    label: {color: colors.primary},
  },
  danger: {
    container: {backgroundColor: colors.dangerSoft},
    label: {color: colors.danger},
  },
};

// ------------------------------------------------------------- TextField ----

export function FieldLabel({
  children,
  required,
}: {
  children: string;
  required?: boolean;
}) {
  return (
    <Text style={styles.fieldLabel}>
      {children}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

export function TextField({
  label,
  required,
  error,
  hint,
  containerStyle,
  ...inputProps
}: TextInputProps & {
  label?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.field, containerStyle]}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...inputProps}
        style={[styles.input, !!error && styles.inputError, inputProps.style]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

// ------------------------------------------------------------ containers ----

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({children}: {children: string}) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function Badge({
  label,
  background,
  color,
}: {
  label: string;
  background: string;
  color: string;
}) {
  return (
    <View style={[styles.badge, {backgroundColor: background}]}>
      <Text style={[styles.badgeText, {color}]}>{label}</Text>
    </View>
  );
}

export function Banner({
  tone,
  message,
  action,
}: {
  tone: 'error' | 'info' | 'success';
  message: string;
  action?: {label: string; onPress: () => void};
}) {
  const palette = {
    error: {background: colors.dangerSoft, text: colors.danger},
    info: {background: colors.primarySoft, text: colors.primaryDark},
    success: {background: colors.successSoft, text: colors.success},
  }[tone];

  return (
    <View style={[styles.banner, {backgroundColor: palette.background}]}>
      <Text style={[styles.bannerText, {color: palette.text}]}>{message}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress}>
          <Text style={[styles.bannerAction, {color: palette.text}]}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? (
        <Text style={styles.emptyDescription}>{description}</Text>
      ) : null}
    </View>
  );
}

export function Row({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonPressed: {opacity: 0.85},
  buttonDisabled: {opacity: 0.5},
  buttonLabel: {...typography.bodyStrong},

  field: {marginBottom: spacing.md},
  fieldLabel: {
    ...typography.label,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  required: {color: colors.danger},
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.text,
  },
  inputError: {borderColor: colors.danger},
  errorText: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  hintText: {
    ...typography.caption,
    color: colors.textFaint,
    marginTop: spacing.xs,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
    marginBottom: spacing.md,
  },

  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {...typography.caption, fontWeight: '600'},

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerText: {...typography.caption, flexShrink: 1, lineHeight: 17},
  bannerAction: {...typography.caption, fontWeight: '700'},

  empty: {alignItems: 'center', paddingVertical: spacing.xxl},
  emptyTitle: {...typography.bodyStrong, color: colors.text},
  emptyDescription: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },

  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
});
