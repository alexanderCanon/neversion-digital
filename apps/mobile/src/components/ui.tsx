import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, shadows } from './theme';

export function Field({
  label,
  value,
  change,
  secret = false,
  keyboard = 'default',
  placeholder,
  multiline = false,
  autoComplete,
  hint,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  secret?: boolean;
  keyboard?: 'default' | 'decimal-pad' | 'number-pad' | 'email-address' | 'phone-pad';
  placeholder?: string;
  multiline?: boolean;
  autoComplete?: TextInputProps['autoComplete'];
  hint?: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {!!hint && <Text style={styles.fieldHint}>{hint}</Text>}
      <TextInput
        accessibilityLabel={label}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.inputFocused,
        ]}
        value={value}
        onChangeText={change}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        autoCapitalize={keyboard === 'email-address' || secret ? 'none' : 'sentences'}
        autoComplete={autoComplete}
        keyboardType={keyboard}
        secureTextEntry={secret}
        multiline={multiline}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}

export type ActionVariant = 'primary' | 'gold' | 'subtle' | 'danger' | 'outline';

export function Action({
  label,
  onPress,
  disabled = false,
  subtle = false,
  danger = false,
  variant,
  compact = false,
  fullWidth = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  subtle?: boolean;
  danger?: boolean;
  variant?: ActionVariant;
  compact?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
}) {
  const resolved: ActionVariant = variant ?? (danger ? 'danger' : subtle ? 'subtle' : 'primary');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        fullWidth && styles.buttonFull,
        resolved === 'primary' && styles.btnPrimary,
        resolved === 'gold' && styles.btnGold,
        resolved === 'subtle' && styles.btnSubtle,
        resolved === 'outline' && styles.btnOutline,
        resolved === 'danger' && styles.btnDanger,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          compact && styles.buttonTextCompact,
          resolved === 'primary' && styles.btnPrimaryText,
          resolved === 'gold' && styles.btnGoldText,
          resolved === 'subtle' && styles.btnSubtleText,
          resolved === 'outline' && styles.btnOutlineText,
          resolved === 'danger' && styles.btnDangerText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  tone = 'blue',
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'blue' | 'gold';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        selected && (tone === 'gold' ? styles.chipSelectedGold : styles.chipSelectedBlue),
        pressed && !disabled && styles.chipPressed,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          selected && (tone === 'gold' ? styles.chipTextSelectedGold : styles.chipTextSelectedBlue),
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export type BadgeTone = 'active' | 'soon' | 'overdue' | 'neutral' | 'gold' | 'blue';

const badgeTones: Record<BadgeTone, { bg: string; text: string; dot: string; border: string }> = {
  active: { bg: colors.successBg, text: colors.successText, dot: colors.successDot, border: colors.successBorder },
  soon: { bg: colors.warningBg, text: colors.warningText, dot: colors.warningDot, border: colors.warningBorder },
  overdue: { bg: colors.dangerBg, text: colors.dangerText, dot: colors.dangerDot, border: colors.dangerBorder },
  neutral: { bg: colors.neutralBg, text: colors.neutralText, dot: colors.neutralDot, border: colors.neutralBorder },
  gold: { bg: colors.gold100, text: colors.gold600, dot: colors.gold500, border: colors.goldBorder },
  blue: { bg: colors.royal100, text: colors.royal700, dot: colors.royal600, border: colors.royalBorder },
};

export function Badge({
  label,
  tone = 'blue',
  showDot = true,
}: {
  label: string;
  tone?: BadgeTone;
  showDot?: boolean;
}) {
  const palette = badgeTones[tone];
  return (
    <View style={[styles.badgeWrap, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {showDot && <View style={[styles.badgeDot, { backgroundColor: palette.dot }]} />}
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function Card({
  children,
  accent,
  highlight = false,
}: {
  children: ReactNode;
  accent?: 'blue' | 'gold' | 'danger' | 'success';
  highlight?: boolean;
}) {
  const accentColor =
    accent === 'gold'
      ? colors.gold500
      : accent === 'danger'
        ? colors.dangerDot
        : accent === 'success'
          ? colors.successDot
          : accent === 'blue'
            ? colors.royal600
            : undefined;

  return (
    <View
      style={[
        styles.card,
        highlight && styles.cardHighlight,
        accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : undefined,
      ]}
    >
      {children}
    </View>
  );
}

export function StatCard({
  label,
  value,
  tone = 'blue',
}: {
  label: string;
  value: string | number;
  tone?: 'blue' | 'gold' | 'danger' | 'success';
}) {
  const accentColor =
    tone === 'gold'
      ? colors.gold500
      : tone === 'danger'
        ? colors.dangerDot
        : tone === 'success'
          ? colors.successDot
          : colors.royal600;

  return (
    <View style={styles.statCard}>
      <View style={[styles.statAccentBar, { backgroundColor: accentColor }]} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function CollapsibleFormCard({
  title,
  subtitle,
  open,
  onToggle,
  openLabel,
  closeLabel = 'Cerrar',
  children,
}: {
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  openLabel: string;
  closeLabel?: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.formShell, open && styles.formShellOpen]}>
      <View style={styles.formHeaderRow}>
        <View style={styles.sectionHeaderText}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {!!subtitle && <Text style={styles.muted}>{subtitle}</Text>}
        </View>
        <Action
          label={open ? closeLabel : openLabel}
          variant={open ? 'outline' : 'gold'}
          compact
          onPress={onToggle}
        />
      </View>
      {open && <View style={styles.formBody}>{children}</View>}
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
    <View style={styles.emptyCard}>
      <View style={styles.emptyIcon}>
        <View style={styles.emptyIconInner} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!description && <Text style={styles.emptyDescription}>{description}</Text>}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <View accessibilityRole="alert" style={styles.errorBanner}>
      <View style={styles.errorGlyph}>
        <Text style={styles.errorGlyphText}>!</Text>
      </View>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: colors.navy900,
  },
  bodySurface: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: 18,
    paddingBottom: 48,
    gap: 14,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    color: colors.inkPrimary,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  caption: {
    color: colors.inkSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  muted: {
    color: colors.inkMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  priceText: {
    color: colors.royal700,
    fontSize: 15,
    fontWeight: '700',
  },
  goldHighlightText: {
    color: colors.gold600,
    fontSize: 13,
    fontWeight: '700',
  },

  // Cards
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 10,
    ...shadows.card,
  },
  cardHighlight: {
    borderColor: colors.goldBorder,
    backgroundColor: '#FFFDF8',
  },
  subPanel: {
    gap: 8,
    padding: 12,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: 2,
  },

  // Stats grid
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 3,
    overflow: 'hidden',
    ...shadows.card,
  },
  statAccentBar: {
    width: 24,
    height: 3,
    borderRadius: 2,
    marginBottom: 4,
  },
  statValue: {
    color: colors.inkPrimary,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '600',
  },

  // Section header
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  sectionHeaderText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    color: colors.inkPrimary,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    color: colors.inkMuted,
    fontSize: 13,
  },

  // Collapsible Form Shell
  formShell: {
    backgroundColor: colors.surface,
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    gap: 12,
    ...shadows.card,
  },
  formShellOpen: {
    borderColor: colors.royalBorder,
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  formBody: {
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },

  // Fields & Inputs
  field: {
    gap: 5,
    minWidth: 148,
    flex: 1,
  },
  fieldLabel: {
    color: colors.inkPrimary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  fieldHint: {
    color: colors.inkMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.inkPrimary,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    fontSize: 15,
  },
  inputFocused: {
    borderColor: colors.borderFocus,
    backgroundColor: '#FAFCFF',
  },
  multiline: {
    minHeight: 78,
    textAlignVertical: 'top',
  },

  // Buttons
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  buttonCompact: {
    minHeight: 38,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 10,
  },
  buttonFull: {
    width: '100%',
  },
  buttonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
  btnPrimary: {
    backgroundColor: colors.royal700,
    borderColor: colors.navy800,
  },
  btnPrimaryText: {
    color: colors.inkOnDark,
  },
  btnGold: {
    backgroundColor: colors.gold400,
    borderColor: colors.gold500,
  },
  btnGoldText: {
    color: colors.navy950,
  },
  btnSubtle: {
    backgroundColor: colors.royal100,
    borderColor: colors.royalBorder,
  },
  btnSubtleText: {
    color: colors.royal700,
  },
  btnOutline: {
    backgroundColor: colors.surface,
    borderColor: colors.royalBorder,
  },
  btnOutlineText: {
    color: colors.inkPrimary,
  },
  btnDanger: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  btnDangerText: {
    color: colors.dangerText,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  buttonTextCompact: {
    fontSize: 13,
  },
  disabled: {
    opacity: 0.45,
  },

  // Chips & Tabs
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.royalBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelectedBlue: {
    backgroundColor: colors.royal700,
    borderColor: colors.royal700,
  },
  chipSelectedGold: {
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipText: {
    color: colors.inkSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextSelectedBlue: {
    color: colors.inkOnDark,
    fontWeight: '700',
  },
  chipTextSelectedGold: {
    color: colors.gold600,
    fontWeight: '700',
  },

  // Badges
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Empty State
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.gold100,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyIconInner: {
    width: 14,
    height: 14,
    borderRadius: 4,
    backgroundColor: colors.gold500,
    transform: [{ rotate: '45deg' }],
  },
  emptyTitle: {
    color: colors.inkPrimary,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyDescription: {
    color: colors.inkMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },

  // Error Banner
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    padding: 12,
    borderRadius: 14,
  },
  errorGlyph: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.dangerDot,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorGlyphText: {
    color: colors.inkOnDark,
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    flex: 1,
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
});
