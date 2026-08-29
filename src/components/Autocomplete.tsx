import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {colors, radius, spacing, typography} from '../theme';
import {FieldLabel} from './ui';

/**
 * Text input with suggestions from the local catalogue.
 *
 * Suggestions render inline underneath the field rather than as a floating
 * dropdown: inside a ScrollView an absolutely positioned list gets clipped on
 * Android, and pushing the content down always works.
 */
export function Autocomplete<T>({
  label,
  required,
  value,
  onChangeText,
  onSelect,
  search,
  keyExtractor,
  renderTitle,
  renderSubtitle,
  placeholder,
  error,
  hint,
  autoCapitalize = 'sentences',
  keyboardType,
  maxSuggestions = 8,
}: {
  label?: string;
  required?: boolean;
  value: string;
  onChangeText: (value: string) => void;
  onSelect: (item: T) => void;
  search: (query: string) => Promise<T[]>;
  keyExtractor: (item: T) => string;
  renderTitle: (item: T) => string;
  renderSubtitle?: (item: T) => string | undefined;
  placeholder?: string;
  error?: string;
  hint?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'number-pad';
  maxSuggestions?: number;
}) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  // Guards against an earlier, slower search overwriting a newer one.
  const requestId = useRef(0);

  const runSearch = useCallback(
    async (query: string) => {
      const id = ++requestId.current;
      setLoading(true);
      try {
        const results = await search(query);
        if (requestId.current === id) {
          setSuggestions(results.slice(0, maxSuggestions));
        }
      } catch {
        if (requestId.current === id) {
          setSuggestions([]);
        }
      } finally {
        if (requestId.current === id) {
          setLoading(false);
        }
      }
    },
    [search, maxSuggestions],
  );

  useEffect(() => {
    if (!focused) {
      return;
    }
    const timer = setTimeout(() => runSearch(value), 180);
    return () => clearTimeout(timer);
  }, [value, focused, runSearch]);

  const showSuggestions = focused && suggestions.length > 0;

  return (
    <View style={styles.container}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          // Delayed so a tap on a suggestion registers before the list closes.
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          style={[styles.input, !!error && styles.inputError]}
        />
        {loading ? (
          <ActivityIndicator style={styles.spinner} size="small" color={colors.textFaint} />
        ) : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hint}>{hint}</Text> : null}

      {showSuggestions ? (
        <View style={styles.suggestions}>
          {suggestions.map((item, index) => {
            const subtitle = renderSubtitle?.(item);
            return (
              <Pressable
                key={keyExtractor(item)}
                accessibilityRole="button"
                onPress={() => {
                  onSelect(item);
                  setFocused(false);
                }}
                style={[
                  styles.suggestion,
                  index > 0 && styles.suggestionDivider,
                ]}>
                <Text style={styles.suggestionTitle} numberOfLines={1}>
                  {renderTitle(item)}
                </Text>
                {subtitle ? (
                  <Text style={styles.suggestionSubtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {marginBottom: spacing.md},
  inputRow: {justifyContent: 'center'},
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingRight: spacing.xl + spacing.sm,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.text,
  },
  inputError: {borderColor: colors.danger},
  spinner: {position: 'absolute', right: spacing.md},
  error: {...typography.caption, color: colors.danger, marginTop: spacing.xs},
  hint: {...typography.caption, color: colors.textFaint, marginTop: spacing.xs},

  suggestions: {
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  suggestion: {paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  suggestionDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  suggestionTitle: {...typography.body, color: colors.text},
  suggestionSubtitle: {...typography.caption, color: colors.textMuted},
});
