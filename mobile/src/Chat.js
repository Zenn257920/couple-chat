import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Image, Keyboard, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { api, post } from './api';
import { choosePhoto, tempAudio } from './media';
import { Avatar, Button, Empty, Field, Hint, Icon, IconButton, Sheet, Skeleton, palette, ui } from './ui';
import { quote } from './protocol.cjs';

const REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏', '🔥', '🎉'];
const EMOJIS = ['😀','😄','😂','🥹','😊','🥰','😍','😘','🤭','🤔','😎','😭','❤️','💙','💜','💕','👍','👏','🙌','🙏','🤝','🔥','✨','🎉','🌈','🐻','🐱','🌸','☕','🍰','🎁','💯'];
const AUDIO = { ...RecordingPresets.HIGH_QUALITY, bitRate: 64000, numberOfChannels: 1 };
const TZ = 'Asia/Yangon';
const EMPTY = { messages: [], typing: null, presence: {}, users: [] };

function time(value) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit', timeZone:TZ }) : '';
}
function dayKey(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-GB', { timeZone:TZ }) : '';
}
function labelDay(value, now) {
  const day = dayKey(value);
  if (day === dayKey(now)) return 'Today';
  if (day === dayKey(now - 86_400_000)) return 'Yesterday';
  return new Date(value).toLocaleDateString('en-GB', { day:'numeric',month:'short',year:'numeric', timeZone:TZ });
}
function duration(value) {
  const seconds = Math.max(0, Math.floor(value || 0));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function togetherLabel(date, now) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(date + 'T00:00:00+06:30')) / 1000));
  if (!Number.isFinite(seconds)) return '';
  const days = Math.floor(seconds / 86400);
  return `${days} ${days === 1 ? 'day' : 'days'} · ${[Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60].map(v => String(v).padStart(2,'0')).join(':')}`;
}
function discard(file) {try { file?.delete(); } catch {}}

function Photo({ message, fail, mine, onView }) {
  const [encoded, setEncoded] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await api('/api/photo?id=' + message.id);
      const image = 'data:image/jpeg;base64,' + response.photoBase64;
      setEncoded(image);onView(image);
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  }
  return encoded
    ? <Pressable accessibilityRole="button" accessibilityLabel="Open shared photo" onPress={() => onView(encoded)}><Image source={{ uri: encoded }} style={{ width: 200, maxWidth:'100%', aspectRatio: Math.max(.6, Math.min(1.7, message.photo_width / message.photo_height || 1)), borderRadius: 9 }} resizeMode="cover" /></Pressable>
    : <Pressable accessibilityRole="button" accessibilityLabel="View shared photo" onPress={load} disabled={busy} style={[styles.photo, mine && { backgroundColor:'#FFFFFF24' }]}>
      <Icon name="image" size={25} color={mine ? palette.white : palette.blue} /><Text style={[styles.small, mine && styles.onBlue]}>{busy ? 'Loading…' : 'View photo'}</Text>
    </Pressable>;
}
function Voice({ message, fail, player, status, playingId, play, mine }) {
  const [busy, setBusy] = useState(false);
  const active = playingId === message.id && status.playing;
  async function toggle() {
    if (active) return player.pause();
    setBusy(true);
    try { await play(message.id); } catch (e) { fail(e); }
    finally { setBusy(false); }
  }
  const progress = playingId === message.id && status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;
  return <View style={[ui.row, { maxWidth: '100%' }]}>
    <IconButton active icon={active ? 'pause' : 'play'} label={busy ? 'Loading voice message' : active ? 'Pause voice message' : 'Play voice message'} disabled={busy} size={36} tint={mine ? '#FFFFFF35' : undefined} onPress={toggle} />
    <View accessible={false} style={{ gap:4 }}>
      <View style={styles.wave}>{Array.from({length:14}, (_, i) => <View key={i} style={{ width:3, height:5+(i*7)%11,borderRadius:4,backgroundColor:mine ? '#C2DBF5' : '#527DA2' }} />)}</View>
      <View style={{height:2,backgroundColor:mine ? '#FFFFFF44' : palette.faint}}><View style={{width:(progress*100)+'%',height:2,backgroundColor:mine ? palette.white : palette.blue}} /></View>
    </View>
    <Text style={[styles.meta, mine && styles.onBlue]}>{duration(message.audio_duration)}</Text>
  </View>;
}

export function Chat({ room, me, title, peer, onBack, onSettings, onExpired, suspended = false }) {
  const [data, setData] = useState(EMPTY);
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
  const [viewer, setViewer] = useState(null);
  const [emojis, setEmojis] = useState(false);
  const [away, setAway] = useState(false);
  const [recording, setRecording] = useState(false);
  const [draft, setDraft] = useState(null);
  const [playingId, setPlayingId] = useState(null);
  const [now, setNow] = useState(Date.now);
  const recorder = useAudioRecorder(AUDIO);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const playbackFile = useRef(null), startAt = useRef(0), lastRead = useRef(0), lastTyping = useRef(0), active = useRef(true), version = useRef(0), busyRef = useRef(false), localRecordRef = useRef(false), draftRef = useRef(null);
  const list = useRef(null), input = useRef(null), nearLatest = useRef(true), pendingJump = useRef(null);
  const messages = useMemo(() => [...data.messages].reverse(), [data.messages]);

  const fail = useCallback(error => {
    if (error.status === 401) onExpired(); else setError(error.message || 'Something went wrong.');
  }, [onExpired]);
  const refresh = useCallback(async (manual = false) => {
    if (suspended) return;
    const requestVersion = ++version.current;
    try {
      const result = await api('/api/messages?roomId=' + room.id);
      if (!active.current || requestVersion !== version.current) return;
      setData(result);setReady(true);setStale(false);
      const latest = result.messages.at(-1);
      if (latest && latest.id !== lastRead.current && nearLatest.current && AppState.currentState === 'active') {
        lastRead.current = latest.id;
        void post('/api/messages/read', { roomId: room.id }).catch(() => { if (lastRead.current === latest.id) lastRead.current = 0; });
      }
    } catch (error) {
      if (!active.current || requestVersion !== version.current) return;
      if (error.status === 401) onExpired();
      else if (manual || error.status === 403) {setReady(true);fail(error);}
      else setStale(true);
    }
  }, [room.id, suspended, onExpired, fail]);

  useEffect(() => {
    if (suspended) return;
    let stopped = false, timer;
    async function poll(first = false) {
      if (AppState.currentState === 'active' || first) await refresh(first);
      if (!stopped) timer = setTimeout(poll, 1500);
    }
    void poll(true);
    return () => {stopped = true;version.current++;clearTimeout(timer);};
  }, [refresh, suspended]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (localRecordRef.current) {
        void recorder.stop().finally(() => {
          try { if (recorder.uri) discard(new File(recorder.uri)); } catch {}
          void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        }).catch(() => {});
      }
      discard(playbackFile.current);discard(draftRef.current?.file);
    };
  }, [recorder]);
  useEffect(() => {
    if (!recording && !date) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [recording, date]);
  useEffect(() => {
    if (!recording) return;
    const timer = setTimeout(() => finishRecording(true), 175_000);
    return () => clearTimeout(timer);
  }, [recording]);

  function changeText(next) {
    setBody(next);
    if (next && !edit && Date.now() - lastTyping.current >= 3000) {
      lastTyping.current = Date.now();void post('/api/typing', { roomId:room.id }).catch(() => {});
    }
  }
  async function operation(task) {
    if (busyRef.current) return;
    busyRef.current = true;setBusy(true);setError('');
    try { await task(); } catch (error) { fail(error); }
    finally {busyRef.current = false;setBusy(false);}
  }
  function scrollLatest() {
    nearLatest.current = true;setAway(false);list.current?.scrollToOffset({ offset:0,animated:true });
  }
  function send() {
    return operation(async () => {
      const text = body.trim();
      if (!text) return;
      if (edit) {
        await api('/api/messages', { method:'PATCH', body:{ id:edit.id,body:text } });
        setEdit(null);
      } else {
        await post('/api/messages', { roomId:room.id,body:text,replyToId:reply?.id });
        setReply(null);scrollLatest();
      }
      setBody('');setEmojis(false);
      await refresh(true);
    });
  }
  function photo() {
    return operation(async () => {
      setEmojis(false);Keyboard.dismiss();
      const image = await choosePhoto(1200, 2_000_000);
      if (!image) return;
      await post('/api/messages', { roomId:room.id,kind:'photo',photoBase64:image.base64,photoWidth:image.width,photoHeight:image.height,replyToId:reply?.id });
      setReply(null);scrollLatest();await refresh(true);
    });
  }
  async function play(id) {
    if (playingId === id) {
      if (status.didJustFinish || status.currentTime >= status.duration) await player.seekTo(0);
      player.play();return;
    }
    const voice = await api('/api/audio?id=' + id);
    if (!active.current) return;
    const old = playbackFile.current;
    playbackFile.current = tempAudio(voice.audioBase64, voice.audioMime);
    player.replace(playbackFile.current.uri);
    discard(old);player.play();setPlayingId(id);
  }
  async function startRecording() {
    await operation(async () => {
      const result = await AudioModule.requestRecordingPermissionsAsync();
      if (!result.granted) throw new Error('Enable microphone permission to record a voice message.');
      player.pause();setEmojis(false);Keyboard.dismiss();
      await setAudioModeAsync({ allowsRecording:true,playsInSilentMode:true });
      try {
        await recorder.prepareToRecordAsync();recorder.record();
        startAt.current = Date.now();setNow(startAt.current);localRecordRef.current = true;setRecording(true);
      } catch (error) {
        await setAudioModeAsync({ allowsRecording:false }).catch(() => {});
        throw error;
      }
    });
  }
  async function finishRecording(keep) {
    if (!localRecordRef.current || busyRef.current) return;
    localRecordRef.current = false;setRecording(false);
    await operation(async () => {
      let file;
      try {
        const seconds = Math.min(180, Math.round((Date.now() - startAt.current) / 1000));
        await recorder.stop();
        if (recorder.uri) file = new File(recorder.uri);
        if (!keep) return;
        if (!file) throw new Error('Recording was not saved.');
        if (seconds < 1) throw new Error('Record for at least one second.');
        if ((file.size || 0) > 1_499_000) throw new Error('The recording is too large. Record a shorter message.');
        draftRef.current = { file, seconds };setDraft(draftRef.current);file = null;
      } finally {
        discard(file);await setAudioModeAsync({ allowsRecording:false }).catch(() => {});
      }
    });
  }
  function cancelDraft() {
    if (playingId === 'draft') { player.pause();player.replace(null);setPlayingId(null); }
    discard(draftRef.current?.file);draftRef.current = null;setDraft(null);
  }
  async function playDraft() {
    if (!draft) return;
    if (playingId === 'draft') {
      if (status.playing) return player.pause();
      if (status.didJustFinish || status.currentTime >= status.duration) await player.seekTo(0);
    } else {player.replace(draft.file.uri);setPlayingId('draft');}
    player.play();
  }
  function sendVoice() {
    return operation(async () => {
      if (!draft) return;
      await post('/api/messages', { roomId:room.id,kind:'voice',audioBase64:await draft.file.base64(),audioDuration:draft.seconds,audioMime:'audio/mp4',replyToId:reply?.id });
      cancelDraft();setReply(null);scrollLatest();await refresh(true);
    });
  }

  function command(item, kind) {
    setActions(null);
    if (kind === 'reply') {setEdit(null);setReply(item);setEmojis(false);requestAnimationFrame(() => input.current?.focus());return;}
    if (kind === 'edit') {setReply(null);setEdit(item);setBody(item.body);setEmojis(false);requestAnimationFrame(() => input.current?.focus());return;}
    void operation(async () => {await post('/api/reactions', { messageId:item.id,emoji:kind }); await refresh(true);});
  }
  function jump(id) {
    const index = messages.findIndex(item => item.id === id);
    if (index < 0) return;
    pendingJump.current = id;list.current?.scrollToIndex({ index,animated:true,viewPosition:.5 });
  }
  function missedJump({ averageItemLength,index }) {
    list.current?.scrollToOffset({ offset:averageItemLength*index,animated:true });
    pendingJump.current = null;
  }

  const group = room.type === 'group';
  const other = !group && room.memberIds?.find(id => id !== me.id);
  const user = data.users.find(item => item.id === other) || peer;
  const lastSeen = other && data.presence?.[other];
  const isOnline = !!lastSeen && Date.now()-Date.parse(lastSeen)<20_000;
  const typing = data.typing?.sender && data.typing.sender !== me.id && Date.now()-Date.parse(data.typing.updated_at)<5000;
  const typingName = typing && (data.users.find(item => item.id === data.typing.sender)?.name || title);
  const subtitle = typing ? typingName+' is typing…' : group ? (room.memberIds?.length || data.users.length)+' members'
    : isOnline ? 'Online' : lastSeen ? 'Last seen '+time(lastSeen) : stale ? 'Offline · reconnecting…' : 'Chatting with '+title;

  function render({ item, index }) {
    const mine = item.sender === me.id;
    const sender = data.users.find(person => person.id === item.sender);
    const previous = messages[index+1];
    const showDay = !previous || dayKey(previous.created_at) !== dayKey(item.created_at);
    const showName = !mine && (!previous || previous.sender !== item.sender || showDay);
    return <View>
      {showDay && <Text style={styles.day}>{labelDay(item.created_at, now)}</Text>}
      <View style={[styles.messageRow, mine && { alignSelf:'flex-end' }]}>
        <Pressable accessibilityLabel={`${mine ? 'You' : sender?.name || 'Friend'}: ${quote(item)}. Long press for message actions.`} onLongPress={() => {setEmojis(false);Keyboard.dismiss();setActions(item);}} style={[styles.bubble, mine && styles.mine]}>
          {!!item.reply_to && <Pressable accessibilityRole="button" accessibilityLabel="Jump to replied message" onPress={() => jump(item.reply_to.id)} style={[styles.reply, mine && styles.myReply]}>
            <Text numberOfLines={1} style={[styles.small, mine && styles.onBlue]}>{item.reply_to.sender === me.id ? 'You' : data.users.find(person => person.id === item.reply_to.sender)?.name || 'Reply'}</Text>
            <Text numberOfLines={1} style={[styles.meta, mine && styles.onBlue]}>{item.reply_to.body}</Text>
          </Pressable>}
          {showName && <Text style={styles.sender} numberOfLines={1}>{sender?.name || title}</Text>}
          {item.has_photo ? <Photo message={item} fail={fail} mine={mine} onView={setViewer} />
            : item.has_audio ? <Voice message={item} fail={fail} player={player} status={status} playingId={playingId} play={play} mine={mine} />
            : <Text style={[styles.text, mine && {color:palette.white}]}>{item.body}</Text>}
          <View style={styles.metaRow}><Text style={[styles.meta, mine && styles.onBlue]}>{item.edited_at ? 'edited · ' : ''}{time(item.created_at)}</Text>{mine && <Icon name={item.read_at ? 'check2' : 'check'} color="#D4E8FF" size={14} />}</View>
          {!!item.reactions?.length && <View style={styles.reactions}>{item.reactions.map(reaction => <Pressable key={reaction.emoji} accessibilityRole="button" accessibilityLabel={'React '+reaction.emoji} onPress={() => command(item,reaction.emoji)} style={[styles.pill, mine && { backgroundColor:'#FFFFFF30' }]}>
            <Text style={mine && {color:palette.white}}>{reaction.emoji} {reaction.senders.length}</Text></Pressable>)}</View>}
        </Pressable>
      </View>
    </View>;
  }

  return <View style={ui.fill}>
    <View style={ui.header}>
      <IconButton icon="arrow" label="Back to chats" onPress={onBack} disabled={recording || busy} size={42} />
      <Avatar name={title} group={group} photo={user?.photo} image={user?.image} online={other ? isOnline : undefined} size={44} />
      <View style={ui.fill}>
        <Text numberOfLines={1} accessibilityRole="header" style={ui.subtitle}>{title}</Text>
        <Hint numberOfLines={1} style={{fontSize:12,color:typing ? palette.blue : isOnline ? palette.green : palette.muted}}>{subtitle}</Hint>
        {!!date && <Pressable accessibilityRole="button" accessibilityLabel="Change together date" disabled={recording || busy} onPress={() => {Keyboard.dismiss();setDateEntry(date);setDateEdit(true);}} style={[ui.row,{gap:4}]}>
          <Icon name="heart" size={12} /><Text style={styles.small} numberOfLines={1}>Together {togetherLabel(date,now)}</Text>
        </Pressable>}
      </View>
      <IconButton icon="more" label="Chat settings" onPress={onSettings} disabled={recording||busy} size={40} />
    </View>
    <View style={ui.fill}>
      {!ready ? <View style={ui.stack}><Skeleton count={4} /></View> : <FlatList
        ref={list} inverted={messages.length>0} data={messages} renderItem={render} keyExtractor={item => String(item.id)}
        contentContainerStyle={{paddingHorizontal:16,paddingVertical:12,gap:6,flexGrow:messages.length ? 0 : 1}}
        keyboardShouldPersistTaps="handled" onScrollToIndexFailed={missedJump}
        onScroll={event => {const next = event.nativeEvent.contentOffset.y < 160;nearLatest.current = next;setAway(!next);}} scrollEventThrottle={65}
        ListEmptyComponent={<Empty title="Hello" text="No messages yet. Send the first hello." />}
      />}
      {away && <IconButton icon="down" label="Scroll to latest message" white onPress={scrollLatest} style={styles.scrollDown} />}
    </View>
    {stale && <Text style={[ui.note,styles.banner]}>Reconnecting…</Text>}
    {!!error && <Pressable onPress={() => {setError('');void refresh(true);}}><Text accessibilityRole="alert" style={[ui.error,styles.banner]}>{error} · Tap to retry</Text></Pressable>}
    <View style={styles.composer}>
      {(reply || edit) && <View style={[ui.row,styles.composeReply,edit && {borderLeftColor:'#A66114'}]}>
        <View style={ui.fill}><Text style={styles.small}>{edit ? 'Editing message' : 'Replying to '+(reply.sender === me.id ? 'yourself' : data.users.find(item => item.id === reply.sender)?.name || title)}</Text><Hint numberOfLines={1}>{quote(edit || reply)}</Hint></View>
        <IconButton icon="cross" label={edit ? 'Cancel edit' : 'Cancel reply'} size={36} onPress={() => {if(edit)setBody('');setEdit(null);setReply(null);}} />
      </View>}
      {emojis && <View style={styles.emojiTray}>{EMOJIS.map(emoji => <Pressable accessibilityRole="button" accessibilityLabel={'Insert '+emoji} key={emoji} style={styles.emojiButton} onPress={() => {if(body.length+emoji.length <= 2000) changeText(body+emoji);}}><Text style={{fontSize:23}}>{emoji}</Text></Pressable>)}</View>}
      {recording ? <View style={ui.row}><View style={styles.recordDot} /><Text style={[ui.subtitle,ui.fill]}>Recording {duration((now-startAt.current)/1000)}</Text>
        <Button ghost title="Cancel" onPress={() => finishRecording(false)} /><IconButton icon="stop" label="Stop recording and preview" tint={palette.error} onPress={() => finishRecording(true)} />
      </View> : draft ? <View style={ui.row}>
        <IconButton active icon={playingId==='draft' && status.playing ? 'pause':'play'} label="Preview recorded message" onPress={() => void playDraft().catch(fail)} />
        <Text style={[ui.subtitle,ui.fill]}>Voice message {duration(draft.seconds)}</Text><IconButton icon="cross" label="Discard recording" disabled={busy} onPress={cancelDraft} />
        <IconButton active icon="send" label="Send voice message" disabled={busy} onPress={sendVoice} />
      </View> : <View style={[ui.row,{gap:5,alignItems:'flex-end'}]}>
        {!edit && <IconButton icon="camera" label="Send photo" disabled={busy} onPress={photo} />}
        {!edit && <IconButton icon="smile" label={emojis ? 'Hide emoji picker':'Show emoji picker'} disabled={busy} active={emojis} onPress={() => {Keyboard.dismiss();setEmojis(!emojis);}} />}
        <Field inputRef={input} placeholder="Message…" style={[ui.fill,styles.composerField]} multiline maxLength={2000} value={body} onFocus={() => setEmojis(false)} onChangeText={changeText} />
        {edit || body.trim() ? <IconButton active icon={edit?'check':'send'} label={edit?'Save edited message':'Send message'} disabled={busy || !body.trim()} onPress={send} />
          : <IconButton active icon="mic" label="Record voice message" disabled={busy} onPress={startRecording} />}
      </View>}
    </View>
    <Sheet visible={!!actions} onClose={() => setActions(null)}>
      {actions && <>
        <Hint style={{textAlign:'center'}} numberOfLines={1}>{quote(actions)}</Hint>
        <View style={[styles.reactions,{justifyContent:'space-around'}]}>{REACTIONS.map(emoji => <Pressable accessibilityRole="button" accessibilityLabel={'React '+emoji} key={emoji} style={styles.reactionAction} onPress={() => command(actions,emoji)}><Text style={{fontSize:23}}>{emoji}</Text></Pressable>)}</View>
        <Button quiet icon="reply" title="Reply to this message" onPress={() => command(actions,'reply')} />
        {actions.sender===me.id && actions.kind==='text' && <Button quiet icon="edit" title="Edit message" onPress={() => command(actions,'edit')} />}
        <Button ghost title="Cancel" onPress={() => setActions(null)} />
      </>}
    </Sheet>
    <Sheet visible={dateEdit} onClose={() => setDateEdit(false)}>
      <Text style={ui.subtitle}>Together since</Text><Field placeholder="YYYY-MM-DD" maxLength={10} value={dateEntry} onChangeText={setDateEntry} />
      <Button title="Save" disabled={busy} onPress={() => {
        const next = dateEntry.trim();
        const save = () => operation(async () => {
          if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next)) throw new Error('Use YYYY-MM-DD.');
          await post('/api/together', { roomId:room.id,date:next||null });setDate(next);setDateEdit(false);
        });
        if (next) return save();
        Alert.alert('Clear Together date?', 'The counter will disappear and you will not be able to set it again in this chat.', [
          {text:'Cancel',style:'cancel'}, {text:'Clear date',style:'destructive',onPress:save},
        ]);
      }} />
    </Sheet>
    <Modal transparent visible={!!viewer} animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
      <View style={styles.viewer}>
        {!!viewer && <Image accessibilityLabel="Shared photo" source={{uri:viewer}} resizeMode="contain" style={{width:'100%',height:'100%'}} />}
        <IconButton icon="cross" label="Close photo" tint="#425269" onPress={() => setViewer(null)} style={{position:'absolute',top:38,right:18}} />
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  messageRow: { alignSelf:'flex-start', maxWidth:'84%' },
  bubble: { borderRadius:17,borderBottomLeftRadius:5,backgroundColor:palette.white,paddingHorizontal:12,paddingVertical:7,gap:3,elevation:1 },
  mine: { backgroundColor:palette.blue,borderBottomLeftRadius:17,borderBottomRightRadius:5 },
  text: { color:palette.ink,fontSize:15,lineHeight:21 },
  small: { color:palette.blue,fontWeight:'800',fontSize:12 },
  sender: { color:'#366D9B',fontWeight:'800',fontSize:12 },
  onBlue: { color:'#D4E8FF' },
  metaRow: { flexDirection:'row',justifyContent:'flex-end',alignItems:'center',gap:3 },
  meta: { color:palette.muted,fontSize:10,lineHeight:14 },
  reply: { borderLeftWidth:3,borderColor:palette.blue,paddingHorizontal:7,paddingVertical:3,borderRadius:6,backgroundColor:palette.background },
  myReply: { backgroundColor:'#FFFFFF28',borderColor:'#BEDAFF' },
  reactions: { flexDirection:'row',gap:4,flexWrap:'wrap' },
  reactionAction: { minWidth:34,minHeight:42,alignItems:'center',justifyContent:'center' },
  pill: { paddingHorizontal:6,paddingVertical:3,borderRadius:11,backgroundColor:palette.faint },
  wave: { flexDirection:'row',gap:2,height:16,alignItems:'center' },
  photo: { width:177,minHeight:62,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:palette.background,borderRadius:10 },
  day: { alignSelf:'center',backgroundColor:palette.faint,color:palette.muted,fontSize:11,fontWeight:'800',paddingHorizontal:12,paddingVertical:4,borderRadius:15,marginTop:5,marginBottom:9 },
  scrollDown: { position:'absolute',right:20,bottom:9,zIndex:3,elevation:4 },
  banner: { marginHorizontal:16,marginBottom:4 },
  composer: { marginHorizontal:14,marginBottom:8,marginTop:5,backgroundColor:palette.white,borderRadius:24,padding:8,gap:7,elevation:4 },
  composerField: { backgroundColor:palette.background,minHeight:44, maxHeight:110,paddingTop:9,paddingBottom:8,fontSize:15 },
  composeReply: { padding:6,paddingLeft:10,backgroundColor:palette.background,borderLeftWidth:4,borderLeftColor:palette.blue,borderRadius:10 },
  recordDot: { width:16,height:16,borderRadius:8,backgroundColor:palette.error,marginLeft:7 },
  emojiTray: { flexDirection:'row',flexWrap:'wrap',justifyContent:'center',backgroundColor:palette.background,borderRadius:13,paddingVertical:4 },
  emojiButton: { width:'12%',minHeight:34,alignItems:'center',justifyContent:'center' },
  viewer: { flex:1,justifyContent:'center',alignItems:'center',padding:14,backgroundColor:'rgba(0,0,0,.92)' },
});
