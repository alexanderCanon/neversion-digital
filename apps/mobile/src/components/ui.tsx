import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export function Field({
  label,
  value,
  change,
  secret = false,
  keyboard = 'default',
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  secret?: boolean;
  keyboard?: 'default' | 'decimal-pad' | 'number-pad' | 'email-address' | 'phone-pad';
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.caption}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={change}
        placeholder={placeholder}
        placeholderTextColor="#697B9B"
        autoCapitalize={keyboard === 'email-address' || secret ? 'none' : 'sentences'}
        keyboardType={keyboard}
        secureTextEntry={secret}
        multiline={multiline}
      />
    </View>
  );
}

export function Action({
  label,
  onPress,
  disabled = false,
  subtle = false,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  subtle?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        subtle && styles.subtle,
        danger && styles.danger,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, subtle && styles.subtleText, danger && styles.dangerText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#0B101D' },
  content: { padding: 20, paddingBottom: 44, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginVertical: 8 },
  brand: { color: '#F8FAFF', fontSize: 27, fontWeight: '800', letterSpacing: -0.7 },
  card: { backgroundColor: '#151D2F', borderColor: '#27324A', borderWidth: 1, borderRadius: 18, padding: 16, gap: 12 },
  title: { color: '#F0F5FF', fontSize: 18, fontWeight: '700' },
  caption: { color: '#BDCAE2', fontSize: 15, lineHeight: 22 },
  muted: { color: '#8A9BB8', fontSize: 13, lineHeight: 19 },
  field: { gap: 5, minWidth: 148, flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: {
    backgroundColor: '#0B101D',
    color: '#F0F5FF',
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#496080',
    fontSize: 16,
  },
  multiline: { minHeight: 74, textAlignVertical: 'top' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 13,
    backgroundColor: '#9CB9FF',
    borderRadius: 10,
  },
  buttonText: { color: '#0B101D', fontSize: 14, fontWeight: '700' },
  subtle: { backgroundColor: '#222D44' },
  subtleText: { color: '#E5EDFF' },
  danger: { backgroundColor: '#412334' },
  dangerText: { color: '#FFDCEA' },
  disabled: { opacity: 0.5 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#222D44',
    color: '#9CB9FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: '700',
  },
  error: { backgroundColor: '#412334', color: '#FFDCEA', padding: 12, borderRadius: 10, fontSize: 15 },
});
