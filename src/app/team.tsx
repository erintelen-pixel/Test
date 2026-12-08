import { router } from 'expo-router';
import { Linking, Platform, View } from 'react-native';

import { Avatar, Card, IconButton, Pill, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { now, today, uid } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { availabilitySummary, contractLabel, employmentOf } from '@/lib/worktime';

export default function Team() {
  const { db, upsert } = useStore();
  const me = useMe();
  const c = useColors();
  const t = today();

  const openDirect = (otherId: string) => {
    const existing = db.channels.find((ch) => ch.kind === 'direct' && ch.member_ids.includes(me.id) && ch.member_ids.includes(otherId));
    if (existing) return router.push(`/chat/${existing.id}`);
    const id = uid();
    upsert('channels', { id, name: '', kind: 'direct', member_ids: [me.id, otherId], created_by: me.id, created_at: now() });
    router.push(`/chat/${id}`);
  };

  const people = [...db.profiles].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Screen>
      <T variant="muted">{people.length} Teammitglieder</T>
      {people.map((p) => {
        const absent = db.absences.find((a) => a.user_id === p.id && a.status === 'genehmigt' && a.start_date <= t && a.end_date >= t);
        const shift = db.shifts.find((s) => s.user_id === p.id && s.date === t);
        return (
          <Card
            key={p.id}
            onPress={me.is_admin ? () => router.push(`/hours/${p.id}`) : undefined}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={p.name} color={p.color} size={46} />
            <View style={{ flex: 1, gap: 3 }}>
              <T variant="heading" style={{ fontSize: 15 }}>
                {p.name} {p.id === me.id ? '(du)' : ''}
              </T>
              <T variant="small">
                {p.role_title}
                {p.status ? ` · ${p.status}` : ''}
              </T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {p.is_admin && <Pill label="Admin" color={c.info} />}
                {me.is_admin && employmentOf(db, p.id) && <Pill label={contractLabel(employmentOf(db, p.id))} color={c.textSecondary} />}
                {availabilitySummary(db, p.id) && <Pill label={availabilitySummary(db, p.id)!} color={c.warning} icon="time-outline" />}
                {absent ? (
                  <Pill label={absent.type} color={c.danger} />
                ) : shift ? (
                  <Pill label={`Heute ${shift.start_time}–${shift.end_time}`} color={c.success} />
                ) : (
                  <Pill label="Heute frei" color={c.textSecondary} />
                )}
              </View>
            </View>
            {p.phone && Platform.OS !== 'web' && (
              <IconButton icon="call-outline" label="Anrufen" onPress={() => Linking.openURL(`tel:${p.phone!.replace(/\s/g, '')}`)} />
            )}
            {p.id !== me.id && <IconButton icon="chatbubble-outline" label="Nachricht" onPress={() => openDirect(p.id)} />}
          </Card>
        );
      })}
    </Screen>
  );
}
