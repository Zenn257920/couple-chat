import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Image, Pressable, Text, View, StyleSheet } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { api, post } from './api';
import { choosePhoto, tempAudio } from './media';
import { Avatar, Button, Busy, Field, Hint, palette, ui } from './ui';
import { quote } from './protocol.cjs';

const REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏', '🔥', '🎉'];
const empty = { messages: [], typing: null, presence: {}, users: [] };
function time(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function Photo({ message, fail }) {
  const [encoded, setEncoded] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    try {
      const data = await api('/api/photo?id=' + message.id);
      setEncoded(data.photoBase64);
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  }
  return encoded
    ? <Image accessibilityLabel="Shared photo" source={{ uri: 'data:image/jpeg;base64,' + encoded }} style={{ width: 220, maxWidth: '100%', aspectRatio: Math.max(.6, Math.min(1.5, message.photo_width / message.photo_height || 1)), borderRadius: 9 }} resizeMode="cover" />
    : <Button quiet title={busy ? 'Loading…' : 'View photo'} onPress={load} disabled={busy} />;
}

function Voice({ message, fail, player, status, playingId, play }) {
  const [busy, setBusy] = useState(false);
  const active = playingId === message.id && status.playing;
  async function toggle() {
    if (active) return player.pause();
    setBusy(true);
    try {
      await play(message.id);
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  }
  const duration = message.audio_duration || 0;
  return <Button quiet disabled={busy} title={busy ? 'Loading…' : (active ? 'Pause' : 'Play voice') + '  ' + Math.floor(duration / 60) + ':' + String(duration % 60).padStart(2, '0')} onPress={toggle} />;
}

export function Chat({ room, me, title, onBack, onExpired }) {
  const [data, setData] = useState(empty);
  const [ready, setReady] = useState(false);
  const [date, setDate] = useState(room.together_since || '');
  const [dateEdit, setDateEdit] = useState(false);
  const [dateEntry, setDateEntry] = useState(room.together_since || '');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null);
  const [edit, setEdit] = useState(null);
  const [actions, setActions] = useState(null);
  const [recording, setRecording] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, bitRate: 64000, numberOfChannels: 1 });
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const playbackFile = useRef(null), startAt = useRef(0), lastRead = useRef(0), lastTyping = useRef(0), active = useRef(true), version = useRef(0), busyRef = useRef(false), localRecordRef = useRef(false);

  const fail = useCallback(error => {
    if (error.status === 401) onExpired();
    else setError(error.message || 'Something went wrong.');
  }, [onExpired]);

  const refresh = useCallback(async (manual = false) => {
    const requestVersion = ++version.current;
    try {
      const result = await api('/api/messages?roomId=' + room.id);
      if (!active.current || requestVersion !== version.current) return;
      setData(result); setReady(true); setStale(false);
      const latest = result.messages.at(-1);
      if (latest && latest.id !== lastRead.current && AppState.currentState === 'active') {
        const currentId = latest.id;
        lastRead.current = currentId;
        void post('/api/messages/read', { roomId: room.id }).catch(() => { if (lastRead.current === currentId) lastRead.current = 0; });
      }
    } catch (error) {
      if (!active.current || requestVersion !== version.current) return;
      if (error.status === 401) onExpired();
      else if (manual || error.status === 403) { setReady(true); fail(error); }
      else setStale(true);
    }
  }, [room.id, onExpired, fail]);

  useEffect(() => {
    active.current = true;
    let stopped = false;
    let timer;
    async function poll(first = false) {
      if (AppState.currentState === 'active' || first) await refresh(first);
      if (!stopped) timer = setTimeout(poll, 1500);
    }
    void poll(true);
    return () => {
      stopped = true; active.current = false; clearTimeout(timer);
      if (localRecordRef.current) {
        void recorder.stop().finally(() => {
          try { if (recorder.uri) new File(recorder.uri).delete(); } catch {}
          void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        }).catch(() => {});
      }
      try { playbackFile.current?.delete(); } catch {}
    };
  }, [refresh, recorder]);

  useEffect(() => {
    let timer;
    if (recording) timer = setTimeout(() => { void finishRecording(true); }, 175_000);
    return () => clearTimeout(timer);
  }, [recording]);

  function onTyping(next) {
    setBody(next);
    if (next && !edit && Date.now() - lastTyping.current >= 3000) {
      lastTyping.current = Date.now();
      void post('/api/typing', { roomId: room.id }).catch(() => {});
    }
  }
  async function operation(task) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try { await task(); } catch (error) { fail(error); }
    finally { busyRef.current = false; setBusy(false); }
  }
  function send() {
    return operation(async () => {
      const text = body.trim();
      if (!text) return;
      if (edit) {
        await api('/api/messages', { method: 'PATCH', body: { id: edit.id, body: text } });
        setEdit(null);
      } else {
        await post('/api/messages', { roomId: room.id, body: text, replyToId: reply?.id });
        setReply(null);
      }
      setBody('');
      await refresh(true);
    });
  }
  function photo() {
    return operation(async () => {
      const image = await choosePhoto(1200, 2_000_000);
      if (!image) return;
      await post('/api/messages', { roomId: room.id, kind: 'photo', photoBase64: image.base64, photoWidth: image.width, photoHeight: image.height, replyToId: reply?.id });
      setReply(null);
      await refresh(true);
    });
  }
  async function play(id) {
    if (playingId === id) { if (status.didJustFinish || status.currentTime >= status.duration) await player.seekTo(0); player.play(); return; }
    const voice = await api('/api/audio?id=' + id);
    if (!active.current) return;
    const old = playbackFile.current;
    playbackFile.current = tempAudio(voice.audioBase64, voice.audioMime);
    player.replace(playbackFile.current.uri);
    try { old?.delete(); } catch {}
    player.play(); setPlayingId(id);
  }
  async function startRecording() {
    await operation(async () => {
      const result = await AudioModule.requestRecordingPermissionsAsync();
      if (!result.granted) throw new Error('Enable microphone permission to record a voice message.');
      player.pause();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      try {
        await recorder.prepareToRecordAsync();
        recorder.record();
        startAt.current = Date.now(); localRecordRef.current = true; setRecording(true);
      } catch (error) {
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        throw error;
      }
    });
  }
  async function finishRecording(sendVoice) {
    if (!localRecordRef.current) return;
    localRecordRef.current = false; setRecording(false);
    await operation(async () => {
      let file;
      try {
        await recorder.stop();
        if (!recorder.uri) throw new Error('Recording was not saved.');
        file = new File(recorder.uri);
        if (!sendVoice) return;
        const duration = Math.min(180, Math.round((Date.now() - startAt.current) / 1000));
        if (duration < 1) throw new Error('Record for at least one second.');
        if ((file.size || 0) > 1_499_000) throw new Error('The recording is too large. Record a shorter message.');
        await post('/api/messages', { roomId: room.id, kind: 'voice', audioBase64: await file.base64(), audioDuration: duration, audioMime: 'audio/mp4', replyToId: reply?.id });
        setReply(null);
        await refresh(true);
      } finally {
        try { file?.delete(); } catch {}
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    });
  }
  const together = date ? Math.max(0, Math.floor((Date.now() - new Date(date + 'T00:00:00').getTime()) / 86400000)) : null;
  const other = room.memberIds?.find(id => id !== me.id);
  const lastSeen = other && data.presence?.[other];
  const lastSeenAt = lastSeen && new Date(lastSeen);
  const typing = data.typing?.sender && data.typing.sender !== me.id && Date.now() - Date.parse(data.typing.updated_at) < 5000;
  function command(item, kind) {
    setActions(null);
    if (kind === 'reply') { setEdit(null);setReply(item);return; }
    if (kind === 'edit') { setReply(null);setEdit(item);setBody(item.body);return; }
    void operation(async () => { await post('/api/reactions', { messageId: item.id, emoji: kind }); await refresh(true); });
  }
  function render({ item }) {
    const mine = item.sender === me.id;
    const sender = data.users.find(user => user.id === item.sender);
    return <View style={[styles.messageRow, mine && { alignSelf: 'flex-end' }]}>
      {!mine && room.type === 'group' && <Avatar name={sender?.name} photo={sender?.photo} size={30} />}
      <Pressable accessibilityLabel={`${mine ? 'You' : sender?.name || 'Friend'}: ${quote(item)}. Long press for message actions.`} onLongPress={() => setActions(item)} style={[styles.bubble, mine && styles.mine]}>
        {!mine && room.type === 'group' && <Text style={[ui.eyebrow, { letterSpacing: 0 }]}>{sender?.name || 'Friend'}</Text>}
        {!!item.reply_to && <Text numberOfLines={2} style={styles.reply}>↪ {item.reply_to.body}</Text>}
        {item.has_photo ? <Photo message={item} fail={fail} /> : item.has_audio ? <Voice message={item} fail={fail} player={player} status={status} playingId={playingId} play={play} /> : <Text style={styles.text}>{item.body}</Text>}
        <Text style={styles.meta}>{item.edited_at ? 'edited · ' : ''}{time(item.created_at)} {mine ? (item.read_at ? '✓✓' : '✓') : ''}</Text>
        {!!item.reactions?.length && <View style={styles.reactions}>{item.reactions.map(reaction => <Pressable key={reaction.emoji} onPress={() => command(item, reaction.emoji)} style={styles.pill}><Text>{reaction.emoji} {reaction.senders.length}</Text></Pressable>)}</View>}
      </Pressable>
    </View>;
  }
  return <View style={ui.fill}>
    <View style={ui.header}>
      <Button quiet title="‹  Chats" onPress={onBack} disabled={recording || busy} />
      <View style={ui.fill}><Text style={ui.subtitle} numberOfLines={1}>{title}</Text>
      {typing ? <Hint>Typing…</Hint> : lastSeenAt ? <Hint>{Date.now() - lastSeenAt.getTime() < 20000 ? 'Online' : 'Last seen ' + lastSeenAt.toLocaleString()}</Hint> : <Hint>{room.type === 'group' ? 'Group conversation' : 'Private conversation'}</Hint>}</View>
      {!!date && <Button quiet title="Date" disabled={recording || busy} onPress={() => { setDateEntry(date); setDateEdit(!dateEdit); }} />}
    </View>
    {together !== null && <Text style={[ui.note, { margin: 7, textAlign: 'center' }]}>Together for {together} {together === 1 ? 'day' : 'days'} 💙</Text>}
    {dateEdit && <View style={[ui.row, { padding: 8 }]}>
      <Field style={ui.fill} placeholder="YYYY-MM-DD" maxLength={10} value={dateEntry} onChangeText={setDateEntry} />
      <Button title="Save" disabled={busy} onPress={() => {
        const next = dateEntry.trim();
        const save = () => operation(async () => {
          if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next)) throw new Error('Use YYYY-MM-DD.');
          await post('/api/together', { roomId: room.id, date: next || null });
          setDate(next); setDateEdit(false);
        });
        if (next) return save();
        Alert.alert('Clear Together date?', 'The counter will disappear and you will not be able to set it again in this chat.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Clear date', style: 'destructive', onPress: save },
        ]);
      }} />
    </View>}
    {!ready ? <View style={ui.fill}><Busy /></View> : <FlatList
      inverted={data.messages.length > 0} data={[...data.messages].reverse()} renderItem={render}
      keyExtractor={item => String(item.id)} contentContainerStyle={{ padding: 10, gap: 8, flexGrow: data.messages.length === 0 ? 1 : 0 }}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={<View style={ui.stack}><Hint>No messages yet. Say hello!</Hint></View>}
    />}
    {stale && <Text style={ui.note}>Reconnecting…</Text>}
    {!!error && <Pressable onPress={() => { setError(''); void refresh(true); }}><Text accessibilityRole="alert" style={ui.error}>{error} · Tap to retry</Text></Pressable>}
    {actions && <View style={styles.actionSheet}>
      <View style={ui.row}>
        <Button quiet title="Reply" onPress={() => command(actions, 'reply')} />
        {actions.sender === me.id && actions.kind === 'text' && <Button quiet title="Edit" onPress={() => command(actions, 'edit')} />}
        <Button quiet title="Close" onPress={() => setActions(null)} />
      </View>
      <View style={styles.reactions}>{REACTIONS.map(emoji => <Pressable key={emoji} accessibilityLabel={'React ' + emoji} style={styles.pill} onPress={() => command(actions, emoji)}><Text>{emoji}</Text></Pressable>)}</View>
    </View>}
    {(reply || edit) && <View style={[ui.row, { paddingHorizontal: 10, backgroundColor: palette.white }]}><Text numberOfLines={1} style={[ui.fill, styles.text]}>{edit ? 'Editing message' : 'Replying to: ' + quote(reply)}</Text><Button quiet title="Cancel" onPress={() => { if (edit) setBody(''); setEdit(null); setReply(null); }} /></View>}
    {recording ? <View style={[ui.tabs, { alignItems: 'center' }]}><Text style={[ui.subtitle, ui.fill]}>Recording…</Text><Button quiet title="Discard" onPress={() => finishRecording(false)} /><Button title="Send voice" onPress={() => finishRecording(true)} /></View>
      : <View style={[ui.tabs, { alignItems: 'flex-end' }]}>
        {!edit && <><Button quiet title="Photo" disabled={busy} onPress={photo} /><Button quiet title="Mic" disabled={busy} onPress={startRecording} /></>}
        <Field placeholder="Message" style={[ui.fill, { maxHeight: 96 }]} multiline maxLength={2000} value={body} onChangeText={onTyping} />
        <Button title={edit ? 'Save' : 'Send'} disabled={busy || !body.trim()} onPress={send} />
      </View>}
  </View>;
}

const styles = StyleSheet.create({
  messageRow: { alignSelf: 'flex-start', flexDirection: 'row', maxWidth: '92%', gap: 7, alignItems: 'flex-end' },
  bubble: { borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 12, paddingVertical: 7, gap: 4, flexShrink: 1 },
  mine: { backgroundColor: '#DAEEFF', borderColor: '#C4E3FF' },
  text: { color: palette.ink, fontSize: 16, lineHeight: 22 },
  meta: { color: palette.muted, fontSize: 11, alignSelf: 'flex-end' },
  reply: { borderLeftWidth: 2, borderColor: palette.blue, paddingLeft: 6, color: palette.muted },
  reactions: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  pill: { padding: 7, borderRadius: 11, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.faint },
  actionSheet: { gap: 8, padding: 10, backgroundColor: palette.white, borderTopWidth: 1, borderColor: palette.line },
});
