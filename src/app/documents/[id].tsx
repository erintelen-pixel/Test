import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { Button, Card, EmptyState, Pill, Screen, SectionHeader, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatDate, formatRelative, now, toISODate } from '@/lib/dates';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';

export default function DocumentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, upsert, remove } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const d = db.documents.find((x) => x.id === id);
  if (!d) return <EmptyState icon="alert-circle-outline" title="Dokument nicht gefunden" />;

  const acks = db.document_acks.filter((a) => a.document_id === d.id && a.version === d.version);
  const myAck = acks.find((a) => a.user_id === me.id);
  const author = profiles.get(d.author_id);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Pill label={d.category} color={c.primary} />
        <Pill label={`Version ${d.version}`} color={c.textSecondary} />
      </View>
      <T variant="title">{d.title}</T>
      <T variant="muted">
        Zuletzt geändert {formatDate(toISODate(new Date(d.updated_at)))} von {author?.name ?? 'Unbekannt'}
      </T>
      <Card>
        <T style={{ fontSize: 15, lineHeight: 23 }}>{d.body}</T>
      </Card>

      {d.requires_ack &&
        (myAck ? (
          <Pill label={`Von dir bestätigt ${formatRelative(myAck.created_at)}`} color={c.success} icon="checkmark-circle" />
        ) : (
          <Button
            icon="checkmark-done"
            title="Gelesen & verstanden"
            onPress={() =>
              upsert('document_acks', { id: `${d.id}:${me.id}:${d.version}`, document_id: d.id, user_id: me.id, version: d.version, created_at: now() })
            }
          />
        ))}

      {d.requires_ack && me.is_admin && (
        <>
          <SectionHeader title={`Kenntnisnahme v${d.version}: ${acks.length} / ${db.profiles.length}`} />
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {db.profiles.map((p) => {
                const ok = acks.some((a) => a.user_id === p.id);
                return <Pill key={p.id} label={p.name} color={ok ? c.success : c.textSecondary} icon={ok ? 'checkmark' : 'time-outline'} />;
              })}
            </View>
            <T variant="small">Nachweis für QM / Praxisbegehung – bei neuer Version muss erneut bestätigt werden.</T>
          </Card>
        </>
      )}

      {me.is_admin && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button variant="secondary" icon="create-outline" title="Bearbeiten" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/documents/edit', params: { id: d.id } })} />
          <Button
            variant="danger"
            icon="trash-outline"
            title="Löschen"
            style={{ flex: 1 }}
            onPress={() =>
              confirm('Dokument löschen?', d.title, () => {
                remove('documents', d.id);
                router.back();
              }, 'Löschen')
            }
          />
        </View>
      )}
    </Screen>
  );
}
