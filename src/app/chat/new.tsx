import { router } from 'expo-router';
import { useState } from 'react';

import { PeoplePicker } from '@/components/fields';
import { Button, Input, Screen, Segmented, T } from '@/components/ui';
import { now, uid } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';

export default function NewChat() {
  const { db, upsert } = useStore();
  const me = useMe();
  const [kind, setKind] = useState<'direct' | 'group'>('direct');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const others = db.profiles.filter((p) => p.id !== me.id);

  const toggle = (id: string) => {
    if (kind === 'direct') setMembers([id]);
    else setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  };

  const create = () => {
    if (kind === 'direct') {
      const otherId = members[0];
      const existing = db.channels.find(
        (c) => c.kind === 'direct' && c.member_ids.includes(me.id) && c.member_ids.includes(otherId),
      );
      if (existing) {
        router.replace(`/chat/${existing.id}`);
        return;
      }
    }
    const id = uid();
    upsert('channels', {
      id,
      name: kind === 'group' ? name.trim() : '',
      description: description.trim() || null,
      kind,
      member_ids: [me.id, ...members],
      created_by: me.id,
      created_at: now(),
    });
    router.replace(`/chat/${id}`);
  };

  const valid = kind === 'direct' ? members.length === 1 : name.trim().length > 0 && members.length > 0;

  return (
    <Screen>
      <Segmented
        options={[
          { value: 'direct', label: 'Direktnachricht' },
          { value: 'group', label: 'Gruppe' },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setMembers([]);
        }}
      />
      {kind === 'group' && (
        <>
          <Input label="Gruppenname" value={name} onChangeText={setName} placeholder="z. B. Prophylaxe-Team" />
          <Input label="Beschreibung (optional)" value={description} onChangeText={setDescription} />
          <Button
            small
            variant="secondary"
            title="Ganzes Team auswählen"
            icon="people"
            onPress={() => setMembers(others.map((p) => p.id))}
            style={{ alignSelf: 'flex-start' }}
          />
        </>
      )}
      <PeoplePicker
        label={kind === 'direct' ? 'Mit wem möchtest du schreiben?' : 'Mitglieder'}
        people={others}
        selected={members}
        onToggle={toggle}
      />
      {kind === 'group' && <T variant="small">Du wirst automatisch Mitglied der Gruppe.</T>}
      <Button title={kind === 'direct' ? 'Chat öffnen' : 'Gruppe erstellen'} onPress={create} disabled={!valid} />
    </Screen>
  );
}
