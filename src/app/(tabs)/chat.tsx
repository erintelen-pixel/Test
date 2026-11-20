import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Badge, EmptyState, Fab, Ionicons, ListItem, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatRelative } from '@/lib/dates';
import { channelTitle, firstName, useMyChannels, useProfiles } from '@/lib/selectors';
import { useMe } from '@/lib/store';

export default function ChatList() {
  const channels = useMyChannels();
  const profiles = useProfiles();
  const me = useMe();
  const c = useColors();

  return (
    <View style={{ flex: 1 }}>
      <Screen style={{ gap: 0 }}>
        {channels.length === 0 && <EmptyState icon="chatbubbles-outline" title="Noch keine Chats" text="Starte einen Gruppen- oder Direktchat." />}
        {channels.map(({ channel, last, unread, urgentUnread }) => {
          const title = channelTitle(channel, me.id, profiles);
          const other = channel.kind === 'direct' ? profiles.get(channel.member_ids.find((id) => id !== me.id) ?? '') : undefined;
          const author = last ? (last.author_id === me.id ? 'Du' : firstName(profiles.get(last.author_id)?.name ?? '?')) : '';
          return (
            <ListItem
              key={channel.id}
              onPress={() => router.push(`/chat/${channel.id}`)}
              left={
                other ? (
                  <Avatar name={other.name} color={other.color} size={46} />
                ) : (
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="people" size={22} color={c.primary} />
                  </View>
                )
              }
              title={title}
              subtitle={last ? `${last.urgent ? '❗ ' : ''}${channel.kind === 'group' ? `${author}: ` : last.author_id === me.id ? 'Du: ' : ''}${last.text}` : channel.description ?? `${channel.member_ids.length} Mitglieder`}
              right={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  {last && <T variant="small">{formatRelative(last.created_at)}</T>}
                  <Badge count={unread} color={urgentUnread ? c.danger : c.primary} />
                </View>
              }
            />
          );
        })}
      </Screen>
      <Fab label="Neuer Chat" icon="create-outline" onPress={() => router.push('/chat/new')} />
    </View>
  );
}
