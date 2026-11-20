import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { confirm } from '@/components/fields';
import { Avatar, EmptyState, IconButton, Ionicons, T } from '@/components/ui';
import { MaxContentWidth, Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-colors';
import { formatDate, formatTime, now, toISODate, uid } from '@/lib/dates';
import { channelTitle, firstName, lastReadAt, useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { Message } from '@/lib/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, upsert, remove } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);

  const channel = db.channels.find((x) => x.id === id);
  const messages = useMemo(
    () => db.messages.filter((m) => m.channel_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [db.messages, id],
  );

  // Als gelesen markieren, sobald neue Nachrichten da sind.
  const newest = messages[0]?.created_at ?? '';
  const read = channel ? lastReadAt(db, channel.id, me.id) : '';
  useEffect(() => {
    if (!channel || !newest || newest <= read) return;
    upsert('channel_reads', { id: `${channel.id}:${me.id}`, channel_id: channel.id, user_id: me.id, last_read_at: now() });
  }, [channel, newest, read, me.id, upsert]);

  if (!channel) return <EmptyState icon="alert-circle-outline" title="Chat nicht gefunden" />;

  const send = () => {
    const t = text.trim();
    if (!t) return;
    upsert('messages', { id: uid(), channel_id: channel.id, author_id: me.id, text: t, urgent, created_at: now() });
    setText('');
    setUrgent(false);
  };

  const onLongPress = (m: Message) => {
    if (m.author_id !== me.id && !me.is_admin) return;
    confirm('Nachricht löschen?', m.text, () => remove('messages', m.id), 'Löschen');
  };

  const members = channel.member_ids.map((mid) => profiles.get(mid)?.name).filter(Boolean).join(', ');

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen
        options={{
          title: channelTitle(channel, me.id, profiles),
          headerRight: () =>
            channel.kind === 'group' ? (
              <IconButton
                icon="information-circle-outline"
                label="Mitglieder"
                onPress={() => confirm(channel.name, `${channel.description ? channel.description + '\n\n' : ''}Mitglieder: ${members}`, () => {})}
              />
            ) : null,
        }}
      />
      <FlatList
        inverted
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          const mine = item.author_id === me.id;
          const author = profiles.get(item.author_id);
          const older = messages[index + 1];
          const showDay = !older || toISODate(new Date(older.created_at)) !== toISODate(new Date(item.created_at));
          const showAuthor = !mine && channel.kind === 'group' && (!older || older.author_id !== item.author_id || showDay);
          return (
            <View>
              {showDay && (
                <View style={styles.day}>
                  <T variant="small" style={{ fontWeight: '700' }}>
                    {formatDate(toISODate(new Date(item.created_at)))}
                  </T>
                </View>
              )}
              <View style={[styles.row, mine && { justifyContent: 'flex-end' }]}>
                {!mine && channel.kind === 'group' && (
                  <View style={{ width: 30 }}>{showAuthor && author && <Avatar name={author.name} color={author.color} size={28} />}</View>
                )}
                <Pressable
                  onLongPress={() => onLongPress(item)}
                  style={[
                    styles.bubble,
                    mine
                      ? { backgroundColor: c.bubbleMine, borderBottomRightRadius: 4 }
                      : { backgroundColor: c.bubbleOther, borderBottomLeftRadius: 4, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth },
                    item.urgent && { borderColor: c.danger, borderWidth: 2 },
                  ]}>
                  {showAuthor && author && <Text style={{ color: author.color, fontWeight: '700', fontSize: 12, marginBottom: 2 }}>{firstName(author.name)}</Text>}
                  {item.urgent && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                      <Ionicons name="alert-circle" size={14} color={mine ? '#fff' : c.danger} />
                      <Text style={{ color: mine ? '#fff' : c.danger, fontWeight: '800', fontSize: 12 }}>DRINGEND</Text>
                    </View>
                  )}
                  <Text style={{ color: mine ? c.bubbleMineText : c.text, fontSize: 15, lineHeight: 20 }}>{item.text}</Text>
                  <Text style={{ color: mine ? 'rgba(255,255,255,0.75)' : c.textSecondary, fontSize: 11, alignSelf: 'flex-end', marginTop: 2 }}>
                    {formatTime(item.created_at)}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ transform: [{ scaleY: -1 }] }}>
            <EmptyState icon="chatbubble-ellipses-outline" title="Noch keine Nachrichten" text="Schreib die erste Nachricht!" />
          </View>
        }
      />
      <View style={[styles.composer, { backgroundColor: c.card, borderTopColor: c.border, paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.composerInner}>
          <IconButton
            icon={urgent ? 'alert-circle' : 'alert-circle-outline'}
            color={urgent ? c.danger : c.textSecondary}
            label="Als dringend markieren"
            onPress={() => setUrgent((u) => !u)}
          />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={urgent ? 'Dringende Nachricht…' : 'Nachricht schreiben…'}
            placeholderTextColor={c.textSecondary}
            multiline
            onKeyPress={(e) => {
              // Web: Enter sendet, Shift+Enter = Zeilenumbruch
              const ne = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
              if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
                (e as unknown as { preventDefault: () => void }).preventDefault();
                send();
              }
            }}
            style={[styles.input, { backgroundColor: c.input, borderColor: urgent ? c.danger : c.border, color: c.text }]}
          />
          <Pressable
            accessibilityLabel="Senden"
            onPress={send}
            disabled={!text.trim()}
            style={[styles.send, { backgroundColor: text.trim() ? (urgent ? c.danger : c.primary) : c.border }]}>
            <Ionicons name="send" size={18} color="#fff" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 4, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginVertical: 2 },
  bubble: { maxWidth: '78%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.lg },
  day: { alignSelf: 'center', paddingVertical: 10 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingHorizontal: 10 },
  composerInner: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15, maxHeight: 120, ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null) },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
