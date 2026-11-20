import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Card, ChipSelect, EmptyState, Fab, Input, Ionicons, Pill, RowBetween, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatDate, toISODate } from '@/lib/dates';
import { DOC_CATEGORIES, DOC_ICONS } from '@/lib/labels';
import { useMe, useStore } from '@/lib/store';
import type { DocumentCategory } from '@/lib/types';

export default function Documents() {
  const { db } = useStore();
  const me = useMe();
  const c = useColors();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'Alle' | DocumentCategory>('Alle');

  const acked = (docId: string, version: number) =>
    db.document_acks.some((a) => a.document_id === docId && a.user_id === me.id && a.version === version);

  const docs = db.documents
    .filter((d) => (cat === 'Alle' || d.category === cat) && (d.title + ' ' + d.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const pa = a.requires_ack && !acked(a.id, a.version) ? 0 : 1;
      const pb = b.requires_ack && !acked(b.id, b.version) ? 0 : 1;
      return pa - pb || a.title.localeCompare(b.title);
    });

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Input value={q} onChangeText={setQ} placeholder="Dokumente durchsuchen…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <ChipSelect options={['Alle', ...DOC_CATEGORIES] as const} value={cat} onChange={setCat} />
        </ScrollView>
        {docs.length === 0 && <EmptyState icon="folder-open-outline" title="Keine Dokumente gefunden" />}
        {docs.map((d) => {
          const open = d.requires_ack && !acked(d.id, d.version);
          return (
            <Card key={d.id} onPress={() => router.push(`/documents/${d.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={DOC_ICONS[d.category]} size={20} color={c.primary} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T variant="heading" style={{ fontSize: 15 }}>
                  {d.title}
                </T>
                <RowBetween style={{ justifyContent: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <T variant="small">
                    {d.category} · v{d.version} · {formatDate(toISODate(new Date(d.updated_at)))}
                  </T>
                  {open && <Pill label="Bestätigung offen" color={c.danger} icon="alert-circle" />}
                  {d.requires_ack && !open && <Pill label="Bestätigt" color={c.success} icon="checkmark" />}
                </RowBetween>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
            </Card>
          );
        })}
      </Screen>
      {me.is_admin && <Fab label="Dokument" onPress={() => router.push('/documents/edit')} />}
    </View>
  );
}
