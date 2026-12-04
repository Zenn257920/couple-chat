import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const palette = { ink: '#12304A', muted: '#526F86', blue: '#1768AC', background: '#EEF6FC', white: '#FFF', line: '#D8E7F3', faint: '#E4F2FF', error: '#9D2939' };

export function Button({ title, onPress, disabled, quiet, style }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed }) => [ui.button, quiet && ui.quiet, (pressed || disabled) && { opacity: 0.56 }, style]}>
    <Text style={[ui.label, quiet && ui.link]}>{title}</Text>
  </Pressable>;
}
export function Field({ label, style, ...props }) {
  return <TextInput accessibilityLabel={label ?? props.placeholder} placeholderTextColor={palette.muted} style={[ui.field, style]} {...props} />;
}
export function Avatar({ name = '?', photo, size = 48 }) {
  const style = [ui.avatar, { width: size, height: size, borderRadius: size * .4 }];
  if (photo) return <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={style} />;
  return <View style={style}><Text style={[ui.avatarLabel, { fontSize: size * .36 }]}>{name.trim().slice(0, 2).toUpperCase() || '?'}</Text></View>;
}
export function Hint({ children }) { return <Text style={ui.hint}>{children}</Text>; }
export function Heading({ children }) { return <Text accessibilityRole="header" style={ui.heading}>{children}</Text>; }
export function Busy() { return <ActivityIndicator accessibilityLabel="Loading" color={palette.blue} size="large" style={{ padding: 32 }} />; }

export const ui = StyleSheet.create({
  button: { minHeight: 46, backgroundColor: palette.blue, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  quiet: { backgroundColor: palette.faint },
  label: { color: palette.white, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  link: { color: palette.blue },
  field: { borderColor: palette.line, borderWidth: 1, borderRadius: 14, backgroundColor: palette.white, color: palette.ink, minHeight: 48, paddingHorizontal: 13, fontSize: 16 },
  avatar: { backgroundColor: '#D7EDFF', justifyContent: 'center', alignItems: 'center' },
  avatarLabel: { color: palette.blue, fontWeight: '800' },
  hint: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  heading: { color: palette.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' },
  subtitle: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  eyebrow: { color: palette.blue, fontWeight: '800', fontSize: 11, letterSpacing: 2 },
  screen: { flex: 1, backgroundColor: palette.background },
  fill: { flex: 1 },
  stack: { padding: 18, gap: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  card: { backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 16, padding: 13, gap: 7 },
  error: { padding: 12, backgroundColor: '#FBE6EC', color: palette.error, borderRadius: 12 },
  note: { padding: 12, backgroundColor: palette.faint, color: palette.blue, borderRadius: 12 },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 13, backgroundColor: palette.white, borderBottomWidth: 1, borderColor: palette.line },
  tabs: { padding: 9, flexDirection: 'row', gap: 8, backgroundColor: palette.white, borderTopWidth: 1, borderColor: palette.line },
});
