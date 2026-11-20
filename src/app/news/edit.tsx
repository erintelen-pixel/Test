import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Card, ChipSelect, Input, Screen, ToggleRow } from '@/components/ui';
import { now, uid } from '@/lib/dates';
import { NEWS_CATEGORIES } from '@/lib/labels';
import { useMe, useStore } from '@/lib/store';
import type { News, NewsCategory } from '@/lib/types';

export default function EditNews() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const existing = db.news.find((n) => n.id === id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [category, setCategory] = useState<NewsCategory>(existing?.category ?? 'Allgemein');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [confirmReq, setConfirmReq] = useState(existing?.requires_confirmation ?? false);

  const save = () => {
    const row: News = {
      id: existing?.id ?? uid(),
      author_id: existing?.author_id ?? me.id,
      created_at: existing?.created_at ?? now(),
      title: title.trim(),
      body: body.trim(),
      category,
      pinned,
      requires_confirmation: confirmReq,
    };
    upsert('news', row);
    if (!existing) upsert('news_reads', { id: `${row.id}:${me.id}`, news_id: row.id, user_id: me.id, created_at: now() });
    router.back();
  };

  return (
    <Screen>
      <Input label="Titel" value={title} onChangeText={setTitle} placeholder="z. B. Neue Öffnungszeiten" />
      <Input label="Text" value={body} onChangeText={setBody} multiline placeholder="Was soll das Team wissen?" />
      <ChipSelect label="Kategorie" options={NEWS_CATEGORIES} value={category} onChange={setCategory} />
      <Card>
        <ToggleRow label="Lesebestätigung anfordern" hint="Alle müssen den Beitrag aktiv bestätigen" value={confirmReq} onChange={setConfirmReq} />
        <ToggleRow label="Oben anpinnen" value={pinned} onChange={setPinned} />
      </Card>
      <Button title={existing ? 'Speichern' : 'Veröffentlichen'} icon="send" onPress={save} disabled={!title.trim() || !body.trim()} />
    </Screen>
  );
}
