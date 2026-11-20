import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Card, ChipSelect, Input, Screen, ToggleRow } from '@/components/ui';
import { now, uid } from '@/lib/dates';
import { DOC_CATEGORIES } from '@/lib/labels';
import { useMe, useStore } from '@/lib/store';
import type { DocumentCategory } from '@/lib/types';

export default function EditDocument() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const existing = db.documents.find((d) => d.id === id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [category, setCategory] = useState<DocumentCategory>(existing?.category ?? 'QM-Handbuch');
  const [requiresAck, setRequiresAck] = useState(existing?.requires_ack ?? true);
  const [newVersion, setNewVersion] = useState(true);

  const save = () => {
    const contentChanged = !existing || existing.body !== body.trim() || existing.title !== title.trim();
    upsert('documents', {
      id: existing?.id ?? uid(),
      created_at: existing?.created_at ?? now(),
      author_id: me.id,
      title: title.trim(),
      body: body.trim(),
      category,
      requires_ack: requiresAck,
      version: existing ? existing.version + (newVersion && contentChanged ? 1 : 0) : 1,
      updated_at: now(),
    });
    router.back();
  };

  return (
    <Screen>
      <Input label="Titel" value={title} onChangeText={setTitle} placeholder="z. B. Hygieneplan Steri" />
      <ChipSelect label="Kategorie" options={DOC_CATEGORIES} value={category} onChange={setCategory} />
      <Input label="Inhalt" value={body} onChangeText={setBody} multiline style={{ minHeight: 260 }} />
      <Card>
        <ToggleRow label="Kenntnisnahme erforderlich" hint="Alle Mitarbeitenden müssen das Dokument bestätigen" value={requiresAck} onChange={setRequiresAck} />
        {existing && (
          <ToggleRow
            label="Als neue Version speichern"
            hint="Bestehende Bestätigungen verfallen, alle müssen neu bestätigen"
            value={newVersion}
            onChange={setNewVersion}
          />
        )}
      </Card>
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={!title.trim() || !body.trim()} />
    </Screen>
  );
}
