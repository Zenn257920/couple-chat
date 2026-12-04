import React from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const palette = { ink: '#12293F', muted: '#33475E', blue: '#174A7C', blueDeep: '#0F3559', accent: '#6EA8D8', background: '#EAF2F8', white: '#FFFFFF', line: '#D3E2EE', faint: '#DCEAF6', error: '#A82138', green: '#188249' };
export const wallpapers = [
  { id: 'default', label: 'Default dots', color: '#EAF2F8' },
  { id: 'ocean', label: 'Ocean mist', color: '#D8ECF6' },
  { id: 'sunset', label: 'Sunset glow', color: '#FBE3CD' },
  { id: 'mint', label: 'Mint leaf', color: '#D7EEE0' },
  { id: 'lavender', label: 'Lavender', color: '#E8E3F8' },
  { id: 'rose', label: 'Rose petal', color: '#FAE0E9' },
];
const assets = {
  chats: require('../assets/ui/chats.png'), users: require('../assets/ui/users.png'), settings: require('../assets/ui/settings.png'),
  person: require('../assets/ui/person.png'), heart: require('../assets/ui/heart.png'), more: require('../assets/ui/more.png'),
  arrow: require('../assets/ui/arrow.png'), search: require('../assets/ui/search.png'), plus: require('../assets/ui/plus.png'),
  cross: require('../assets/ui/cross.png'), camera: require('../assets/ui/camera.png'), smile: require('../assets/ui/smile.png'),
  mic: require('../assets/ui/mic.png'), send: require('../assets/ui/send.png'), check: require('../assets/ui/check.png'),
  check2: require('../assets/ui/check2.png'), reply: require('../assets/ui/reply.png'), edit: require('../assets/ui/edit.png'),
  play: require('../assets/ui/play.png'), pause: require('../assets/ui/pause.png'), stop: require('../assets/ui/stop.png'),
  down: require('../assets/ui/down.png'), logout: require('../assets/ui/logout.png'), image: require('../assets/ui/image.png'),
};

export function Icon({ name, color = palette.blue, size = 22 }) {
  return <Image accessible={false} source={assets[name]} style={{ width: size, height: size, tintColor: color }} resizeMode="contain" />;
}
export function Brand({ size = 84 }) {
  return <Image accessibilityRole="image" accessibilityLabel="We Talk logo" source={require('../assets/ui/we-talk.png')} style={{ width: size, height: size }} resizeMode="contain" />;
}
export function IconButton({ icon, label, onPress, active = false, disabled = false, size = 44, white = false, style, tint }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} hitSlop={2} onPress={onPress} disabled={disabled} style={({ pressed }) => [ui.iconButton, { width: size, height: size, borderRadius: size / 2 }, white && ui.iconWhite, active && ui.iconActive, tint && { backgroundColor: tint }, (pressed || disabled) && { opacity: .6 }, style]}>
    <Icon name={icon} size={size > 48 ? 25 : 20} color={active || tint ? palette.white : palette.blue} />
  </Pressable>;
}
export function Button({ title, onPress, disabled, quiet, ghost, style, icon, destructive }) {
  const color = destructive ? palette.error : quiet || ghost ? palette.blue : palette.white;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => [ui.button, quiet && ui.quiet, (ghost || destructive) && ui.ghost, (pressed || disabled) && { opacity: .58 }, style]}>
    {icon && <Icon name={icon} color={color} size={18} />}<Text style={[ui.label, { color }]}>{title}</Text>
  </Pressable>;
}
export function Field({ label, style, inputRef, ...props }) {
  return <TextInput ref={inputRef} accessibilityLabel={label ?? props.placeholder} placeholderTextColor={palette.muted} style={[ui.field, style]} {...props} />;
}
export function SearchField({ placeholder, value, onChangeText, ...props }) {
  return <View style={[ui.card, ui.search]}><Icon name="search" color={palette.muted} size={18} />
    <TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={palette.muted} style={ui.searchInput} value={value} onChangeText={onChangeText} {...props} />
    {!!value && <IconButton icon="cross" label="Clear search" size={32} onPress={() => onChangeText('')} />}
  </View>;
}
export function Avatar({ name = '?', photo, image, group = false, size = 48, online, ring = false, symbol }) {
  const letters = (name || '?').trim().slice(0, 1).toUpperCase() || '?';
  const source = photo ? { uri: `data:image/jpeg;base64,${photo}` } : typeof image === 'string' && /^https:\/\//.test(image) ? { uri: image } : null;
  const avatar = <View style={[ui.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {source ? <Image source={source} style={{ width: '100%', height: '100%' }} /> : group || symbol ? <Icon name={symbol || 'users'} color={palette.white} size={size * .44} /> : <Text style={[ui.avatarLabel, { fontSize: size * .36 }]}>{letters}</Text>}
  </View>;
  return <View style={ring && { padding: 3, borderRadius: size, backgroundColor: online ? '#31846C' : palette.line }}>
    {avatar}
    {!ring && online !== undefined && <View style={[ui.presence, { backgroundColor: online ? '#24A461' : '#9AA7B1' }]} />}
  </View>;
}
export function Hint({ children, style, ...props }) { return <Text style={[ui.hint, style]} {...props}>{children}</Text>; }
export function Heading({ children }) { return <Text accessibilityRole="header" style={ui.heading}>{children}</Text>; }
export function Busy() { return <ActivityIndicator accessibilityLabel="Loading" color={palette.blue} size="large" style={{ padding: 32 }} />; }
export function Empty({ title, text, button, onPress, icon = 'heart' }) {
  return <View style={ui.empty}><Icon name={icon} size={46} /><Text style={ui.emptyTitle}>{title}</Text><Hint style={{ textAlign: 'center', maxWidth: 280 }}>{text}</Hint>
    {!!button && <Button title={button} onPress={onPress} style={{ marginTop: 6, paddingHorizontal: 24 }} />}
  </View>;
}
export function Wallpaper({ id }) {
  const wallpaper = wallpapers.find(item => item.id === id) || wallpapers[0];
  return id !== 'default' && wallpaper.id !== 'default'
    ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: wallpaper.color }]} />
    : <Image pointerEvents="none" accessible={false} source={require('../assets/ui/dots.png')} resizeMode="stretch" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />;
}
export function Sheet({ visible, onClose, children }) {
  return <Modal transparent visible={!!visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <View style={ui.modal}><Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close dialog" onPress={onClose} />
      <View accessibilityViewIsModal style={ui.sheet}><View style={ui.handle} />{children}</View>
    </View>
  </Modal>;
}
export function Skeleton({ count = 4 }) {
  return <View pointerEvents="none" accessibilityLabel="Loading" style={{ gap: 8 }}>
    {Array.from({ length: count }, (_, i) => <View key={i} style={[ui.card, ui.row, { gap: 12 }]}><View style={[ui.skeleton, { height: 46, width: 46, borderRadius: 23 }]} /><View style={{ flex: 1, gap: 8 }}><View style={[ui.skeleton, { height: 11, width: i % 2 ? '44%' : '58%', borderRadius: 5 }]} /><View style={[ui.skeleton, { height: 9, width: '74%', borderRadius: 5 }]} /></View></View>)}
  </View>;
}

export const ui = StyleSheet.create({
  button: { minHeight: 46, backgroundColor: palette.blue, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 14, flexDirection: 'row', gap: 6 },
  quiet: { backgroundColor: palette.faint },
  ghost: { backgroundColor: 'transparent' },
  label: { color: palette.white, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  iconButton: { backgroundColor: palette.faint, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  iconActive: { backgroundColor: palette.blue },
  iconWhite: { backgroundColor: palette.white, elevation: 1 },
  field: { borderColor: palette.line, borderWidth: 1, borderRadius: 12, backgroundColor: palette.white, color: palette.ink, minHeight: 44, paddingHorizontal: 13, fontSize: 16 },
  fieldLabel: { color: palette.muted, fontSize: 14, fontWeight: '700', marginBottom: 4 },
  search: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0, minHeight: 46, borderRadius: 13, gap: 8, paddingLeft: 12, paddingRight: 7 },
  searchInput: { flex: 1, color: palette.ink, fontSize: 15, minHeight: 46, padding: 0 },
  avatar: { backgroundColor: palette.blue, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarLabel: { color: palette.white, fontWeight: '800' },
  presence: { position: 'absolute', bottom: -1, right: -1, width: 13, height: 13, borderWidth: 2, borderColor: palette.white, borderRadius: 7 },
  hint: { color: palette.muted, fontSize: 14, lineHeight: 19 },
  heading: { color: palette.ink, fontSize: 25, lineHeight: 32, fontWeight: '800' },
  subtitle: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  eyebrow: { color: palette.blue, fontWeight: '800', fontSize: 11, letterSpacing: 1.4 },
  screen: { flex: 1, backgroundColor: palette.background },
  fill: { flex: 1 },
  stack: { padding: 16, gap: 11 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  card: { backgroundColor: palette.white, borderRadius: 16, padding: 12, gap: 7, elevation: 1 },
  error: { padding: 11, backgroundColor: '#FBE6EC', color: palette.error, borderRadius: 12, fontWeight: '600' },
  note: { padding: 11, backgroundColor: palette.faint, color: palette.blue, borderRadius: 12, fontWeight: '600' },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 11, marginHorizontal: 16, marginTop: 8, backgroundColor: palette.white, borderRadius: 17, elevation: 3 },
  tabs: { padding: 7, flexDirection: 'row', gap: 4, backgroundColor: palette.white, marginHorizontal: 16, marginTop: 5, marginBottom: 7, borderRadius: 17, elevation: 4 },
  empty: { justifyContent: 'center', alignItems: 'center', flex: 1, gap: 9, padding: 22, minHeight: 200 },
  emptyTitle: { color: palette.ink, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  skeleton: { backgroundColor: palette.faint },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,29,47,.46)' },
  sheet: { backgroundColor: palette.white, padding: 16, paddingBottom: 28, gap: 9, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { alignSelf: 'center', marginBottom: 3, width: 36, height: 4, borderRadius: 2, backgroundColor: palette.line },
});
