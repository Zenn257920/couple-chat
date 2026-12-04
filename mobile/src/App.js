import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { Auth } from './Auth';
import { Chat } from './Chat';
import { api, clearSession, post, session, signOut } from './api';
import { choosePhoto, removeVoiceCache } from './media';
import { roomTitle } from './protocol.cjs';
import { Avatar, Busy, Button, Empty, Field, Heading, Hint, Icon, IconButton, SearchField, Sheet, Skeleton, Wallpaper, palette, wallpapers, ui } from './ui';

const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [] };
const TABS = [['Chats','chats'], ['Friends','users'], ['Settings','settings'], ['Profile','person']];
const WALLPAPER = 'we-talk.wallpaper';

function online(value) {
  return !!value && Date.now() - Date.parse(value) < 20_000;
}
function time(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}
function Header({ title, text, onBack, action, children }) {
  return <View style={ui.header}>
    {!!onBack && <IconButton icon="arrow" label="Back" onPress={onBack} size={42} />}
    {children}
    <View style={ui.fill}><Text accessibilityRole="header" numberOfLines={1} style={ui.subtitle}>{title}</Text>{!!text && <Hint style={{ fontSize: 12 }} numberOfLines={1}>{text}</Hint>}</View>
    {action}
  </View>;
}
function DeckTitle({ title, children }) {
  return <View style={[ui.row, styles.title]}><View style={ui.fill}><Heading>{title}</Heading></View>{children}</View>;
}
function Nav({ active, go, unread, photo }) {
  return <View style={{ position: 'relative' }}>
    <View style={ui.tabs}>{TABS.map(([label, icon]) => <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active === label }} onPress={() => go(label)} style={({ pressed }) => [styles.navItem, active === label && { backgroundColor: palette.faint }, pressed && { opacity: .6 }]}>
      <View>
        {label === 'Profile' && !!photo ? <Avatar size={22} photo={photo} /> : <Icon name={icon} color={active === label ? palette.blue : palette.muted} size={22} />}
        {label === 'Chats' && unread > 0 && <Text style={styles.navBadge}>{unread > 99 ? '99+' : unread}</Text>}
      </View>
      <Text style={[styles.navLabel, { color: active === label ? palette.blue : palette.muted }]}>{label}</Text>
    </Pressable>)}</View>
  </View>;
}

function Friends({ me, list, loading, refresh, presence, mode, setMode, openRoom, goChats, onExpired }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const searchVersion = useRef(0);

  const act = useCallback(async task => {
    if (busyRef.current) return;
    busyRef.current = true; setError(''); setNote(''); setBusy(true);
    try { await task(); }
    catch (e) { if (e.status === 401) onExpired(); else setError(e.message); }
    finally { busyRef.current = false; setBusy(false); }
  }, [onExpired]);

  useEffect(() => {
    if (mode !== 'add') { setQuery(''); setResults(null); setSearching(false); }
    if (mode !== 'group') { setName('');setSelected([]); }
    setError('');setNote('');
  }, [mode]);
  useEffect(() => {
    const version = ++searchVersion.current;
    const text = query.trim();
    if (mode !== 'add' || text.length < 2) { setResults(null);setSearching(false);return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const response = await api('/api/users/search?q=' + encodeURIComponent(text));
        if (searchVersion.current === version) setResults(response.users);
      } catch (e) {
        if (searchVersion.current === version) {
          if (e.status === 401) onExpired();
          else setError(e.message);
        }
      } finally { if (searchVersion.current === version) setSearching(false); }
    }, 350);
    return () => { clearTimeout(timer); searchVersion.current++; };
  }, [query, mode, onExpired]);

  function changeResult(user, status) {
    setResults(previous => previous?.map(row => row.id === user.id ? { ...row, friendship_status: status, friendship_requester: me.id } : row) || null);
  }
  function request(user) {
    void act(async () => {
      const response = await post('/api/friends/request', { userId: user.id });
      const status = response.status === 'accepted' || response.status === 'already' ? 'accepted' : 'pending';
      changeResult(user, status); await refresh();
      setNote(status === 'accepted' ? 'You are connected.' : 'Friend request sent.');
    });
  }
  function respond(user, accept) {
    void act(async () => { await post('/api/friends/respond', { requesterId: user.id, accept });changeResult(user, accept ? 'accepted' : null); await refresh(); });
  }
  function dm(user) {
    void act(async () => {
      const result = await post('/api/rooms/dm', { friendId: user.id });
      openRoom({ ...result.room, memberIds: [me.id, user.id] }, user.name, user);
    });
  }
  function makeGroup() {
    void act(async () => {
      const result = await post('/api/rooms/group', { name: name.trim(), memberIds: selected });
      openRoom({ ...result.room, memberIds: [me.id, ...selected] }, result.room.name);
    });
  }
  function person(user, actions, { onPress, status } = {}) {
    const row = <>
      <Avatar name={user.name} photo={user.photo} image={user.image} online={status ? online(presence[user.id]) : undefined} size={44} />
      <View style={ui.fill}><Text numberOfLines={1} style={styles.rowName}>{user.name}</Text>
        <Hint numberOfLines={1} style={{ fontSize: 12 }}>{status && online(presence[user.id]) ? 'Online' : user.email}</Hint></View>
      {actions}
    </>;
    const style = [ui.card, ui.row, { gap: 10 }];
    return onPress ? <Pressable key={user.id} accessibilityRole="button" accessibilityLabel={'Chat with ' + user.name} onPress={onPress} disabled={busy} style={({ pressed }) => [style, pressed && { opacity: .64 }]}>{row}</Pressable>
      : <View key={user.id} style={style}>{row}</View>;
  }
  return <View style={ui.fill}>
    <Header title={mode === 'add' ? 'Add friend' : 'Friends'} text={mode === 'add' ? 'Search people, send a request' : 'Only friends can message each other'}
      onBack={mode === 'add' ? () => setMode(null) : goChats} action={mode !== 'add' && <IconButton icon="plus" label="Add friend" active size={42} onPress={() => setMode('add')} />} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.stack} refreshControl={mode !== 'add' ? <RefreshControl refreshing={loading} onRefresh={() => void refresh()} tintColor={palette.blue} colors={[palette.blue]} /> : undefined}>
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {!!note && <Text style={ui.note}>{note}</Text>}
      {mode === 'add' ? <>
        <SearchField placeholder="Search by name or email…" value={query} onChangeText={setQuery} autoCapitalize="none" />
        {searching && <Hint>Searching…</Hint>}
        {!searching && results?.length === 0 && <Hint>No matching users.</Hint>}
        {results?.map(user => person(user, !user.friendship_status ? <Button title="Add" disabled={busy} onPress={() => request(user)} />
          : user.friendship_status === 'accepted' ? <Button quiet title="Chat" disabled={busy} onPress={() => dm(user)} />
          : user.friendship_status === 'pending' && (user.friendship_requester === me.id
            ? <Hint>Requested</Hint> : <Button title="Accept" disabled={busy} onPress={() => respond(user, true)} />)))}
      </> : <>
        {!!list.incoming.length && <Text style={styles.sectionLabel}>Friend requests</Text>}
        {list.incoming.map(user => person(user, <View style={ui.row}><Button title="Accept" disabled={busy} onPress={() => respond(user, true)} /><IconButton icon="cross" label={'Decline request from ' + user.name} disabled={busy} size={40} onPress={() => respond(user, false)} /></View>))}
        <Text style={styles.sectionLabel}>My friends ({list.friends.length})</Text>
        {list.friends.map(user => person(user, <Text style={{ color: palette.blue, fontWeight: '700' }}>Chat ›</Text>, { onPress: () => dm(user), status: true }))}
        {!list.friends.length && (loading ? <Skeleton count={3} /> : <View style={ui.card}><Hint style={{ textAlign: 'center', padding: 4 }}>No friends yet. Tap + above to add someone.</Hint></View>)}
        {!!list.outgoing.length && <Hint style={{ textAlign: 'center', marginTop: 5 }}>{list.outgoing.length} {list.outgoing.length === 1 ? 'request' : 'requests'} waiting for a reply</Hint>}
      </>}
    </ScrollView>
    <Sheet visible={mode === 'group'} onClose={() => { if (!busy) setMode(null); }}>
      <Heading>New group</Heading>
      <Text style={ui.fieldLabel}>Group name</Text>
      <Field placeholder="Group name" value={name} onChangeText={setName} maxLength={100} />
      <Text style={styles.sectionLabel}>Choose friends</Text>
      {!!error && <Text style={ui.error}>{error}</Text>}
      {!list.friends.length && <Hint>Add a friend before creating a group.</Hint>}
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 250 }} contentContainerStyle={{ gap: 5 }}>
        {list.friends.map(user => <Pressable key={user.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(user.id) }} onPress={() => setSelected(old => old.includes(user.id) ? old.filter(id => id !== user.id) : [...old, user.id])} style={[ui.row, styles.groupOption, selected.includes(user.id) && { borderColor: palette.blue, backgroundColor: palette.faint }]}>
          <Avatar name={user.name} photo={user.photo} image={user.image} size={39} /><Text numberOfLines={1} style={[ui.fill, styles.rowName]}>{user.name}</Text>
          <View style={[styles.checkbox, selected.includes(user.id) && { backgroundColor: palette.blue }]}>{selected.includes(user.id) && <Icon name="check" color={palette.white} size={16} />}</View>
        </Pressable>)}
      </ScrollView>
      <View style={ui.row}><Button quiet title="Cancel" style={ui.fill} disabled={busy} onPress={() => setMode(null)} /><Button title={busy ? 'Creating…' : 'Create group'} style={ui.fill} onPress={makeGroup} disabled={busy || !name.trim() || !selected.length} /></View>
    </Sheet>
  </View>;
}

function Profile({ me, photo, setPhoto, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function change(remove) {
    setBusy(true);setError('');
    try {
      const image = remove ? null : await choosePhoto(480, 500_000);
      if (!image && !remove) return;
      const encoded = image?.base64 || null;
      await post('/api/profile-photo', { photoBase64: encoded });
      setPhoto(encoded);
    } catch (error) {
      if (error.status === 401) onExpired();
      else setError(error.message);
    } finally { setBusy(false); }
  }
  return <View style={ui.fill}><DeckTitle title="Profile" />
    <ScrollView contentContainerStyle={ui.stack}>
      <View style={[ui.card, { alignItems: 'center', padding: 22, gap: 9 }]}>
        <Avatar name={me.name} photo={photo} image={me.image} symbol="heart" size={96} />
        <Text style={[ui.subtitle, { fontSize: 19, marginTop: 2 }]}>{me.name}</Text><Hint>{me.email}</Hint>
        {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
        <Button quiet title={busy ? 'Please wait…' : photo ? 'Change photo' : 'Upload a photo'} style={{ alignSelf: 'stretch', marginTop: 7 }} disabled={busy} onPress={() => change(false)} />
        {!!photo && <Button destructive title="Remove photo" disabled={busy} onPress={() => Alert.alert('Remove profile photo?', 'Your friends will see your default profile icon.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => change(true) },
        ])} />}
      </View>
    </ScrollView>
  </View>;
}
function Settings({ wallpaper, setWallpaper, onLogout, onBack }) {
  const [busy, setBusy] = useState(false);
  function exit() {
    Alert.alert('Log out?', 'You can sign back in with your existing We Talk account.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: async () => {
        setBusy(true);
        try { await signOut(); } catch {}
        onLogout();
      } },
    ]);
  }
  return <View style={ui.fill}>
    {onBack ? <Header title="Settings" onBack={onBack} /> : <DeckTitle title="Settings" />}
    <ScrollView contentContainerStyle={ui.stack}>
      <Text style={styles.sectionLabel}>Chat wallpaper</Text>
      <View style={[ui.card, ui.row, { gap: 5 }]}>
        {wallpapers.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: wallpaper === item.id }} onPress={() => setWallpaper(item.id)} style={[styles.swatch, { backgroundColor: item.color, borderColor: wallpaper === item.id ? palette.blue : 'transparent' }]}>
          {item.id === 'default' && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Wallpaper id="default" /></View>}
          {wallpaper === item.id && <Icon name="check" size={16} />}
        </Pressable>)}
      </View>
      <Text style={[styles.sectionLabel, { marginTop: 8 }]}>Account</Text>
      <View style={[ui.card, { paddingVertical: 0 }]}><Button destructive title="Log out" icon="logout" disabled={busy} onPress={exit} /></View>
    </ScrollView>
  </View>;
}

function Home({ me, onLogout, onExpired, wallpaper, setWallpaper }) {
  const [tab, setTab] = useState('Chats');
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomSettings, setRoomSettings] = useState(false);
  const [friendMode, setFriendMode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [friendLoading, setFriendLoading] = useState(true);
  const [data, setData] = useState({ rooms: [], users: [], presence: {} });
  const [friendData, setFriendData] = useState(EMPTY_FRIENDS);
  const [myPhoto, setMyPhoto] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [opening, setOpening] = useState(false);
  const openLock = useRef(false);
  const pollVersion = useRef(0);
  const peers = [...data.users, ...friendData.friends];
  function openRoom(room, title, peer) {
    setRoomSettings(false);setFriendMode(null);
    setActiveRoom({ room, title: title || roomTitle(room, peers, me.id),
      peer: peer || peers.find(user => user.id !== me.id && room.memberIds?.includes(user.id)) });
  }
  function leaveRoom() {setRoomSettings(false);setActiveRoom(null);setTab('Chats');}
  function go(next) {setTab(next);setFriendMode(null);}
  const reload = useCallback(async () => {
    const current = ++pollVersion.current;
    try {
      const result = await api('/api/rooms');
      if (current === pollVersion.current) { setData(result); setError(''); }
    } catch (e) {
      if (current !== pollVersion.current) return;
      if (e.status === 401) onExpired();
      else setError(e.message);
    } finally { if (current === pollVersion.current) setLoading(false); }
  }, [onExpired]);
  const refreshFriends = useCallback(async () => {
    setFriendLoading(true);
    try { setFriendData(await api('/api/friends')); }
    catch (error) { if (error.status === 401) onExpired(); }
    finally {setFriendLoading(false);}
  }, [onExpired]);
  useEffect(() => {
    let stay = true;
    api('/api/profile-photo?ids=' + encodeURIComponent(me.id)).then(result => { if (stay) setMyPhoto(result?.photos?.[me.id] || null); }).catch(() => {});
    return () => { stay = false; };
  }, [me.id]);
  useEffect(() => { if (tab === 'Chats' || tab === 'Friends') void refreshFriends(); }, [refreshFriends, tab]);
  useEffect(() => {
    if (activeRoom || tab !== 'Chats') return;
    let stopped = false;
    let timer;
    async function poll(force = false) {
      if (force || AppState.currentState === 'active') await reload();
      if (!stopped) timer = setTimeout(poll, 3000);
    }
    void poll(true);
    return () => {stopped = true;pollVersion.current++;clearTimeout(timer);};
  }, [activeRoom, tab, reload]);
  useEffect(() => {
    const heartbeat = () => {
      if (AppState.currentState === 'active') void post('/api/presence').catch(error => { if (error.status === 401) onExpired(); });
    };
    heartbeat();
    const interval = setInterval(heartbeat, 10000);
    return () => clearInterval(interval);
  }, [onExpired]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (roomSettings) {setRoomSettings(false);return true;}
      if (activeRoom) {leaveRoom();return true;}
      if (friendMode) {setFriendMode(null);return true;}
      if (tab !== 'Chats') {go('Chats');return true;}
      return false;
    });
    return () => back.remove();
  }, [activeRoom, tab, roomSettings, friendMode]);

  async function quickChat(peer) {
    if (openLock.current) return;
    openLock.current = true;setOpening(true);setError('');
    try {
      const result = await post('/api/rooms/dm', { friendId: peer.id });
      openRoom({ ...result.room, memberIds: [me.id, peer.id] }, peer.name, peer);
    } catch (e) { if (e.status === 401) onExpired(); else setError(e.message); }
    finally { openLock.current = false;setOpening(false); }
  }
  async function pull() { setPulling(true);try { await Promise.all([reload(), refreshFriends()]); } finally {setPulling(false);} }

  if (activeRoom) {
    return <View style={ui.fill}>
      <Chat key={activeRoom.room.id} {...activeRoom} me={me} suspended={roomSettings} onExpired={onExpired} onBack={leaveRoom} onSettings={() => setRoomSettings(true)} />
      {roomSettings && <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]}><Wallpaper id={wallpaper} />
        <Settings wallpaper={wallpaper} setWallpaper={setWallpaper} onLogout={onLogout} onBack={() => setRoomSettings(false)} />
      </View>}
    </View>;
  }

  const grouped = data.rooms.filter(room => room.type === 'group');
  const filtered = (folder === 'groups' ? grouped : data.rooms).filter(room => roomTitle(room, peers, me.id).toLowerCase().includes(query.trim().toLowerCase()));
  const unread = data.rooms.reduce((total, room) => total + (room.unread || 0), 0);
  return <View style={ui.fill}>
    {tab === 'Chats' ? <>
      <DeckTitle title="We Talk"><IconButton icon="more" label="Open Settings" white onPress={() => go('Settings')} size={40} /></DeckTitle>
      {!query && !!friendData.friends.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.friendStrip}>
        {friendData.friends.map(peer => <Pressable key={peer.id} accessibilityRole="button" accessibilityLabel={'Chat with ' + peer.name} onPress={() => quickChat(peer)} disabled={opening} style={styles.friendItem}>
          <Avatar name={peer.name} photo={peer.photo} image={peer.image} size={49} online={online(data.presence[peer.id])} ring />
          <Text numberOfLines={1} style={styles.friendName}>{peer.name}</Text>
        </Pressable>)}
      </ScrollView>}
      <View style={{ marginHorizontal: 16, marginTop: 7 }}><SearchField placeholder="Search chats" value={query} onChangeText={setQuery} /></View>
      <View style={styles.folders}>{[['all', 'All Chats', data.rooms.length], ['groups', 'Groups', grouped.length]].map(([key, label, count]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: folder === key }} onPress={() => setFolder(key)} style={[styles.folder, folder === key && { backgroundColor: palette.blue }]}>
        <Text style={[styles.folderText, folder === key && { color: palette.white }]}>{label}</Text>
        {count > 0 && <Text style={[styles.folderCount, folder === key && { color: palette.white, backgroundColor: palette.blueDeep }]}>{count}</Text>}
      </Pressable>)}</View>
      {!!error && <Pressable onPress={reload} style={{ marginHorizontal: 16 }}><Text accessibilityRole="alert" style={ui.error}>{error} · Tap to retry</Text></Pressable>}
      {loading ? <View style={ui.stack}><Skeleton /></View> : <FlatList data={filtered} keyExtractor={item => String(item.id)} style={ui.fill}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={palette.blue} colors={[palette.blue]} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 7, paddingBottom: 65, gap: 8, flexGrow: 1 }}
        ListEmptyComponent={<Empty title={data.rooms.length ? 'No chats found' : 'No chats yet'} text={data.rooms.length ? 'Try a different search or tab.' : 'Add a friend to start chatting, one-to-one or in a group.'} button={!data.rooms.length ? 'Find friends' : undefined} onPress={() => go('Friends')} />}
        renderItem={({ item: room }) => {
          const title = roomTitle(room, peers, me.id);
          const group = room.type === 'group';
          const peer = !group && peers.find(user => user.id !== me.id && room.memberIds?.includes(user.id));
          const last = room.lastMessage;
          const prefix = group && last ? (peers.find(user => user.id === last.senderId)?.name || (last.senderId === me.id ? 'You' : 'Member')) + ': ' : '';
          const preview = !last ? 'No messages yet' : last.kind === 'photo' ? '📷 Photo' : last.kind === 'voice' ? '🎤 Voice message' : prefix + last.body;
          return <Pressable accessibilityRole="button" accessibilityLabel={title + (room.unread ? ', ' + room.unread + ' unread' : '')} onPress={() => openRoom(room, title, peer)} style={({ pressed }) => [ui.card, ui.row, styles.roomRow, pressed && { opacity: .62 }]}>
            <Avatar name={title} group={group} photo={peer?.photo} image={peer?.image} online={peer ? online(data.presence[peer.id]) : undefined} />
            <View style={ui.fill}>
              <View style={ui.row}><Text numberOfLines={1} style={[ui.fill, styles.rowName]}>{title}{group && <Text style={styles.members}>  {room.memberIds.length} members</Text>}</Text>{last && <Text style={styles.rowTime}>{time(last.createdAt)}</Text>}</View>
              <View style={ui.row}><Hint numberOfLines={1} style={ui.fill}>{preview}</Hint>{room.unread > 0 && <Text style={styles.roomBadge}>{room.unread > 99 ? '99+' : room.unread}</Text>}</View>
            </View>
          </Pressable>;
        }} />}
    </> : tab === 'Friends' ? <Friends me={me} list={friendData} loading={friendLoading} refresh={refreshFriends} presence={data.presence} mode={friendMode} setMode={setFriendMode} openRoom={openRoom} goChats={() => go('Chats')} onExpired={onExpired} />
      : tab === 'Settings' ? <Settings wallpaper={wallpaper} setWallpaper={setWallpaper} onLogout={onLogout} />
      : <Profile me={me} photo={myPhoto} setPhoto={setMyPhoto} onExpired={onExpired} />}
    {tab === 'Chats' && <IconButton icon="plus" label="New group" active size={54} style={styles.fab} onPress={() => {setTab('Friends');setFriendMode('group');}} />}
    <Nav active={tab} go={go} unread={unread} photo={myPhoto} />
  </View>;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  const [wallpaper, setWallpaperState] = useState('default');
  const expire = useCallback(() => {
    void clearSession().catch(() => {});
    removeVoiceCache();setError('Your session expired. Sign in again.');setUser(null);
  }, []);
  const logout = useCallback(() => {removeVoiceCache();setError('');setUser(null);}, []);
  function setWallpaper(id) {setWallpaperState(id);void SecureStore.setItemAsync(WALLPAPER, id).catch(() => {});}
  useEffect(() => {
    let mounted = true;
    removeVoiceCache();
    session().then(result => { if (mounted) setUser(result); }).catch(error => { if (mounted) {setError(error.message);setUser(null);} });
    SecureStore.getItemAsync(WALLPAPER).then(id => { if (mounted && wallpapers.some(item => item.id === id)) setWallpaperState(id); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  return <SafeAreaProvider><SafeAreaView style={ui.screen} edges={['top', 'bottom', 'left', 'right']}>
    {!!user && <Wallpaper id={wallpaper} />}
    <StatusBar barStyle="dark-content" />
    <KeyboardAvoidingView style={ui.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {user === undefined ? <Busy /> : user ? <Home me={user} onLogout={logout} onExpired={expire} wallpaper={wallpaper} setWallpaper={setWallpaper} /> : <Auth onLogin={setUser} initialError={error} />}
    </KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: 16, paddingTop: 11, paddingBottom: 3, minHeight: 53 },
  navItem: { flex: 1, minHeight: 47, justifyContent: 'center', alignItems: 'center', gap: 2, borderRadius: 12 },
  navLabel: { fontSize: 11, fontWeight: '800' },
  navBadge: { position: 'absolute', top: -6, right: -13, minWidth: 17, textAlign: 'center', color: palette.white, backgroundColor: palette.blue, borderRadius: 10, fontSize: 9, paddingHorizontal: 3, lineHeight: 15, fontWeight: '800' },
  fab: { position: 'absolute', bottom: 72, right: 24, elevation: 6, zIndex: 3 },
  friendStrip: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 2, gap: 12 },
  friendItem: { width: 57, alignItems: 'center', gap: 2 },
  friendName: { color: palette.muted, fontSize: 11, fontWeight: '700', maxWidth: 57 },
  folders: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 9, paddingBottom: 3, gap: 6 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, minHeight: 37, borderRadius: 22 },
  folderText: { color: palette.muted, fontWeight: '800', fontSize: 14 },
  folderCount: { color: palette.muted, backgroundColor: palette.faint, borderRadius: 11, minWidth: 18, paddingHorizontal: 5, textAlign: 'center', fontWeight: '700', fontSize: 11, lineHeight: 17 },
  roomRow: { gap: 12, minHeight: 70 },
  rowName: { fontSize: 15, color: palette.ink, fontWeight: '800' },
  members: { fontSize: 11, fontWeight: '600', color: palette.muted },
  rowTime: { fontSize: 11, color: palette.muted },
  roomBadge: { backgroundColor: palette.blue, color: palette.white, borderRadius: 11, minWidth: 21, lineHeight: 20, paddingHorizontal: 5, textAlign: 'center', fontSize: 11, fontWeight: '800' },
  sectionLabel: { color: palette.muted, fontSize: 14, fontWeight: '800' },
  swatch: { flex: 1, height: 42, borderWidth: 2, borderRadius: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  groupOption: { padding: 8, borderRadius: 13, borderColor: palette.line, borderWidth: 1 },
  checkbox: { width: 23, height: 23, borderWidth: 1, borderColor: palette.blue, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
