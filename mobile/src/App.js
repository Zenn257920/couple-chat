import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Auth } from './Auth';
import { Chat } from './Chat';
import { api, clearSession, post, session, signOut } from './api';
import { choosePhoto, removeVoiceCache } from './media';
import { roomTitle } from './protocol.cjs';
import { Avatar, Busy, Button, Field, Heading, Hint, palette, ui } from './ui';

function Friends({ me, openRoom, onExpired }) {
  const [list, setList] = useState({ friends: [], incoming: [], outgoing: [] });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [group, setGroup] = useState(false);
  const [selected, setSelected] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const act = useCallback(async task => {
    setError('');setNote('');setBusy(true);
    try { await task(); }
    catch (e) { if (e.status === 401) onExpired(); else setError(e.message); }
    finally { setBusy(false); }
  }, [onExpired]);
  const load = useCallback(async () => setList(await api('/api/friends')), []);
  useEffect(() => { void act(load); }, [act, load]);

  function search() {
    if (query.trim().length < 2) return setError('Enter at least two characters.');
    void act(async () => { const response = await api('/api/users/search?q=' + encodeURIComponent(query.trim())); setResults(response.users); });
  }
  function request(user) {
    void act(async () => {
      const response = await post('/api/friends/request', { userId: user.id });
      const status = response.status === 'accepted' || response.status === 'already' ? 'accepted' : 'pending';
      setResults(previous => previous?.map(row => row.id === user.id ? { ...row, friendship_status: status, friendship_requester: me.id } : row));
      await load();
      setNote(status === 'accepted' ? 'You are connected.' : 'Friend request sent.');
    });
  }
  function respond(user, accept) {
    void act(async () => { await post('/api/friends/respond', { requesterId: user.id, accept }); setResults(null); await load(); });
  }
  function dm(user) {
    void act(async () => {
      const result = await post('/api/rooms/dm', { friendId: user.id });
      openRoom({ ...result.room, memberIds: [me.id, user.id] }, user.name);
    });
  }
  function makeGroup() {
    void act(async () => {
      const result = await post('/api/rooms/group', { name: name.trim(), memberIds: selected });
      openRoom({ ...result.room, memberIds: [me.id, ...selected] }, result.room.name);
    });
  }
  function person(user, actions) {
    return <View key={user.id} style={ui.card}>
      <View style={ui.row}><Avatar name={user.name} photo={user.photo} size={38} /><View style={ui.fill}>
        <Text numberOfLines={1} style={ui.subtitle}>{user.name}</Text>
        <Text numberOfLines={1} style={ui.hint}>{user.email}</Text>
      </View></View>
      {actions}
    </View>;
  }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.stack}>
    <View style={ui.row}><View style={ui.fill}><Text style={ui.eyebrow}>YOUR CIRCLE</Text><Heading>Friends</Heading></View><Button quiet title={group ? 'Cancel group' : 'New group'} onPress={() => { setGroup(!group); setSelected([]); }} disabled={busy} /></View>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    {!!note && <Text style={ui.note}>{note}</Text>}
    {group ? <>
      <Field placeholder="Group name" value={name} onChangeText={setName} maxLength={100} />
      <Text style={ui.subtitle}>Choose friends</Text>
      {list.friends.map(user => person(user, <Button quiet title={selected.includes(user.id) ? 'Selected ✓' : 'Select'} onPress={() => setSelected(previous => previous.includes(user.id) ? previous.filter(id => id !== user.id) : [...previous, user.id])} />))}
      {!list.friends.length && <Hint>Add a friend before creating a group.</Hint>}
      <Button title="Create group" onPress={makeGroup} disabled={busy || !name.trim() || !selected.length} />
    </> : <>
      <View style={ui.row}><Field style={ui.fill} placeholder="Search name or email" value={query} onChangeText={setQuery} autoCapitalize="none" onSubmitEditing={search} /><Button title="Find" disabled={busy} onPress={search} /></View>
      {results && <Text style={ui.subtitle}>Search results</Text>}
      {results?.length === 0 && <Hint>No matching users.</Hint>}
      {results?.map(user => person(user, !user.friendship_status
        ? <Button quiet title="Send request" disabled={busy} onPress={() => request(user)} />
        : user.friendship_status === 'accepted' ? <Button quiet title="Message" disabled={busy} onPress={() => dm(user)} />
        : user.friendship_status === 'pending' && <Hint>{user.friendship_requester === me.id ? 'Request pending' : 'They sent you a request. Reply below.'}</Hint>))}
      {!!list.incoming.length && <Text style={ui.subtitle}>Incoming requests</Text>}
      {list.incoming.map(user => person(user, <View style={ui.row}><Button title="Accept" disabled={busy} onPress={() => respond(user, true)} /><Button quiet title="Decline" disabled={busy} onPress={() => respond(user, false)} /></View>))}
      {!!list.outgoing.length && <Text style={ui.subtitle}>Sent requests</Text>}
      {list.outgoing.map(user => person(user, <Hint>Waiting for a reply</Hint>))}
      <View style={ui.row}><Text style={[ui.subtitle, ui.fill]}>Your friends</Text><Button quiet title="Refresh" disabled={busy} onPress={() => act(load)} /></View>
      {list.friends.map(user => person(user, <Button quiet title="Message" disabled={busy} onPress={() => dm(user)} />))}
      {!list.friends.length && <Hint>{busy ? 'Loading friends…' : 'No friends yet. Search for someone you know above.'}</Hint>}
    </>}
  </ScrollView>;
}

function Account({ me, onLogout, onExpired }) {
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api('/api/profile-photo?ids=' + encodeURIComponent(me.id)).then(result => { if (active) setPhoto(result.photos?.[me.id] || null); }).catch(error => {
      if (!active) return;
      if (error.status === 401) onExpired();
      else setError(error.message);
    });
    return () => { active = false; };
  }, [me.id, onExpired]);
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
  function exit() {
    Alert.alert('Sign out?', 'You can sign back in with your existing We Talk account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: async () => {
        setBusy(true);
        try { await signOut(); } catch {}
        onLogout();
      } },
    ]);
  }
  return <ScrollView contentContainerStyle={ui.stack}>
    <Text style={ui.eyebrow}>YOUR DETAILS</Text><Heading>Account</Heading>
    <View style={ui.card}><View style={ui.row}><Avatar name={me.name} photo={photo} size={62} /><View style={ui.fill}><Text style={ui.subtitle}>{me.name}</Text><Hint>{me.email}</Hint></View></View>
    <View style={ui.row}><Button quiet title="Change photo" onPress={() => change(false)} disabled={busy} />{!!photo && <Button quiet title="Remove photo" onPress={() => change(true)} disabled={busy} />}</View></View>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button title="Sign out" disabled={busy} onPress={exit} />
    <Hint>Your existing account, friends and chats stay on the We Talk server.</Hint>
  </ScrollView>;
}

function Home({ me, onLogout, onExpired }) {
  const [tab, setTab] = useState('Chats');
  const [activeRoom, setActiveRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ rooms: [], users: [], presence: {} });
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const pollVersion = useRef(0);
  const open = (room, title) => setActiveRoom({ room, title: title || roomTitle(room, data.users, me.id) });
  const reload = useCallback(async () => {
    const current = ++pollVersion.current;
    try {
      const result = await api('/api/rooms');
      if (current === pollVersion.current) { setData(result); setError(''); }
    } catch (error) {
      if (current !== pollVersion.current) return;
      if (error.status === 401) onExpired();
      else setError(error.message);
    } finally {
      if (current === pollVersion.current) setLoading(false);
    }
  }, [onExpired]);
  useEffect(() => {
    if (activeRoom || tab !== 'Chats') return;
    let stopped = false;
    let timer;
    async function poll(force = false) {
      if (force || AppState.currentState === 'active') await reload();
      if (!stopped) timer = setTimeout(poll, 3000);
    }
    void poll(true);
    return () => { stopped = true; pollVersion.current++; clearTimeout(timer); };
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
      if (activeRoom) { setActiveRoom(null); return true; }
      if (tab !== 'Chats') { setTab('Chats'); return true; }
      return false;
    });
    return () => back.remove();
  }, [activeRoom, tab]);

  if (activeRoom) return <Chat key={activeRoom.room.id} {...activeRoom} me={me} onExpired={onExpired} onBack={() => { setActiveRoom(null); setTab('Chats'); }} />;
  const filtered = data.rooms.filter(room => roomTitle(room, data.users, me.id).toLowerCase().includes(query.trim().toLowerCase()));
  return <View style={ui.fill}>
    {tab === 'Chats' ? <>
      <View style={[ui.stack, { paddingBottom: 11 }]}>
        <Text style={ui.eyebrow}>WE TALK</Text><Heading>Chats</Heading>
        <Field placeholder="Search conversations" value={query} onChangeText={setQuery} />
        {!!error && <Pressable onPress={reload}><Text accessibilityRole="alert" style={ui.error}>{error} · Tap to retry</Text></Pressable>}
      </View>
      {loading ? <Busy /> : <FlatList data={filtered} keyExtractor={item => String(item.id)} style={ui.fill} onRefresh={reload} refreshing={false}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 12, gap: 9 }}
        ListEmptyComponent={<View style={ui.card}><Hint>{query ? 'No matching chats.' : 'Your conversations will show up here. Add a friend to get started.'}</Hint>{!query && <Button quiet title="Find friends" onPress={() => setTab('Friends')} />}</View>}
        renderItem={({ item: room }) => {
          const title = roomTitle(room, data.users, me.id);
          const peer = room.type === 'dm' && data.users.find(user => user.id !== me.id && room.memberIds?.includes(user.id));
          return <Pressable accessibilityRole="button" onPress={() => open(room, title)} style={({ pressed }) => [ui.card, ui.row, pressed && { backgroundColor: palette.faint }]}>
            <Avatar name={title} photo={peer?.photo} />
            <View style={ui.fill}><Text style={ui.subtitle} numberOfLines={1}>{title}</Text><Text numberOfLines={1} style={ui.hint}>{room.lastMessage?.body || 'Start the conversation'}</Text></View>
            {room.unread > 0 && <Text style={[ui.note, { padding: 6 }]}>{room.unread}</Text>}
          </Pressable>;
        }} />}
    </> : tab === 'Friends' ? <Friends me={me} openRoom={open} onExpired={onExpired} /> : <Account me={me} onLogout={onLogout} onExpired={onExpired} />}
    <View style={ui.tabs}>{['Chats', 'Friends', 'Account'].map(label => <Button key={label} title={label} quiet={label !== tab} style={ui.fill} onPress={() => setTab(label)} />)}</View>
  </View>;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  const expire = useCallback(() => {
    void clearSession().catch(() => {});
    removeVoiceCache();setError('Your session expired. Sign in again.');setUser(null);
  }, []);
  const logout = useCallback(() => { removeVoiceCache();setError('');setUser(null); }, []);
  useEffect(() => {
    let mounted = true;
    removeVoiceCache();
    session().then(result => { if (mounted) setUser(result); }).catch(error => {
      if (mounted) { setError(error.message);setUser(null); }
    });
    return () => { mounted = false; };
  }, []);
  return <SafeAreaProvider><SafeAreaView style={ui.screen} edges={['top', 'bottom', 'left', 'right']}>
    <StatusBar barStyle="dark-content" />
    <KeyboardAvoidingView style={ui.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {user === undefined ? <Busy /> : user ? <Home me={user} onLogout={logout} onExpired={expire} /> : <Auth onLogin={setUser} initialError={error} />}
    </KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>;
}
