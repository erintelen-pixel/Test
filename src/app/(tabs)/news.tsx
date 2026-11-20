import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Card, ChipSelect, EmptyState, Fab, Ionicons, Pill, RowBetween, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatRelative, now } from '@/lib/dates';
import { NEWS_CATEGORIES, NEWS_COLORS } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { NewsCategory } from '@/lib/types';

export default function NewsBoard() {
  const { db, upsert } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const [filter, setFilter] = useState<'Alle' | NewsCategory>('Alle');

  const readBy = (newsId: string) => db.news_reads.filter((r) => r.news_id === newsId);
  const items = db.news
    .filter((n) => filter === 'Alle' || n.category === filter)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at));

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <ChipSelect options={['Alle', ...NEWS_CATEGORIES] as const} value={filter} onChange={setFilter} />
        </ScrollView>
        {items.length === 0 && <EmptyState icon="megaphone-outline" title="Keine Beiträge" text="Hier erscheinen Ankündigungen für das Team." />}
        {items.map((n) => {
          const reads = readBy(n.id);
          const hasRead = reads.some((r) => r.user_id === me.id);
          const author = profiles.get(n.author_id);
          const color = NEWS_COLORS[n.category];
          return (
            <Card key={n.id} accent={!hasRead ? color : undefined} onPress={() => router.push(`/news/${n.id}`)}>
              <RowBetween>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pill label={n.category} color={color} />
                  {n.pinned && <Pill label="Angepinnt" color={c.textSecondary} icon="pin" />}
                </View>
                {!hasRead && <Pill label="Neu" color={c.danger} />}
              </RowBetween>
              <T variant="heading">{n.title}</T>
              <T variant="muted" numberOfLines={3}>
                {n.body}
              </T>
              <RowBetween style={{ marginTop: 4 }}>
                <T variant="small">
                  {author?.name ?? 'Unbekannt'} · {formatRelative(n.created_at)}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="eye-outline" size={14} color={c.textSecondary} />
                  <T variant="small">
                    {reads.length}/{db.profiles.length}
                  </T>
                </View>
              </RowBetween>
              {n.requires_confirmation && !hasRead && (
                <Button
                  small
                  icon="checkmark-done"
                  title="Gelesen & verstanden"
                  onPress={() => upsert('news_reads', { id: `${n.id}:${me.id}`, news_id: n.id, user_id: me.id, created_at: now() })}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                />
              )}
            </Card>
          );
        })}
      </Screen>
      {me.is_admin && <Fab label="Beitrag" icon="add" onPress={() => router.push('/news/edit')} />}
    </View>
  );
}
