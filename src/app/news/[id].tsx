import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { Avatar, Button, Card, EmptyState, Pill, RowBetween, Screen, SectionHeader, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatRelative, now } from '@/lib/dates';
import { NEWS_COLORS } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';

export default function NewsDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, upsert, remove } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const n = db.news.find((x) => x.id === id);
  const reads = db.news_reads.filter((r) => r.news_id === id);
  const hasRead = reads.some((r) => r.user_id === me.id);

  const markRead = () => n && upsert('news_reads', { id: `${n.id}:${me.id}`, news_id: n.id, user_id: me.id, created_at: now() });

  // Normale Beiträge gelten beim Öffnen als gelesen; Pflichtbeiträge brauchen eine aktive Bestätigung.
  useEffect(() => {
    if (n && !n.requires_confirmation && !hasRead) markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n?.id, hasRead]);

  if (!n) return <EmptyState icon="alert-circle-outline" title="Beitrag nicht gefunden" />;
  const author = profiles.get(n.author_id);
  const missing = db.profiles.filter((p) => !reads.some((r) => r.user_id === p.id));
  const canEdit = me.is_admin || n.author_id === me.id;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pill label={n.category} color={NEWS_COLORS[n.category]} />
        {n.requires_confirmation && <Pill label="Lesebestätigung erforderlich" color={c.danger} icon="checkmark-done" />}
      </View>
      <T variant="title">{n.title}</T>
      <RowBetween style={{ justifyContent: 'flex-start', gap: 8 }}>
        {author && <Avatar name={author.name} color={author.color} size={28} />}
        <T variant="muted">
          {author?.name} · {formatRelative(n.created_at)}
        </T>
      </RowBetween>
      <Card>
        <T style={{ fontSize: 16, lineHeight: 24 }}>{n.body}</T>
      </Card>

      {n.requires_confirmation &&
        (hasRead ? (
          <Pill label="Du hast diesen Beitrag bestätigt" color={c.success} icon="checkmark-circle" />
        ) : (
          <Button icon="checkmark-done" title="Gelesen & verstanden" onPress={markRead} />
        ))}

      <SectionHeader title={`Gelesen von ${reads.length} / ${db.profiles.length}`} />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {reads.map((r) => {
            const p = profiles.get(r.user_id);
            return p ? <Pill key={r.id} label={p.name} color={c.success} icon="checkmark" /> : null;
          })}
        </View>
        {canEdit && missing.length > 0 && (
          <>
            <T variant="label" style={{ marginTop: 8 }}>
              Noch ausstehend
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {missing.map((p) => (
                <Pill key={p.id} label={p.name} color={c.textSecondary} />
              ))}
            </View>
          </>
        )}
      </Card>

      {canEdit && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button
            variant="secondary"
            icon="pin"
            title={n.pinned ? 'Lösen' : 'Anpinnen'}
            onPress={() => upsert('news', { ...n, pinned: !n.pinned })}
            style={{ flex: 1 }}
          />
          <Button variant="secondary" icon="create-outline" title="Bearbeiten" onPress={() => router.push({ pathname: '/news/edit', params: { id: n.id } })} style={{ flex: 1 }} />
          <Button
            variant="danger"
            icon="trash-outline"
            title="Löschen"
            onPress={() =>
              confirm('Beitrag löschen?', n.title, () => {
                remove('news', n.id);
                router.back();
              }, 'Löschen')
            }
            style={{ flex: 1 }}
          />
        </View>
      )}
    </Screen>
  );
}
