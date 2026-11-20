import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm, DateField, PeoplePicker } from '@/components/fields';
import { Button, ChipSelect, Input, Screen, T } from '@/components/ui';
import { formatRelative, now, uid } from '@/lib/dates';
import { PRIORITIES, TASK_CATEGORIES } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { Task, TaskPriority } from '@/lib/types';

export default function EditTask() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { db, upsert, remove } = useStore();
  const me = useMe();
  const profiles = useProfiles();
  const existing = db.tasks.find((t) => t.id === id);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [assignee, setAssignee] = useState<string | null>(existing ? existing.assignee_id ?? null : me.id);
  const [due, setDue] = useState<string | null>(existing?.due_date ?? null);
  const [priority, setPriority] = useState<TaskPriority>(existing?.priority ?? 'normal');
  const [category, setCategory] = useState(existing?.category ?? 'Allgemein');

  const save = (extra?: Partial<Task>) => {
    upsert('tasks', {
      id: existing?.id ?? uid(),
      created_by: existing?.created_by ?? me.id,
      created_at: existing?.created_at ?? now(),
      done: existing?.done ?? false,
      done_by: existing?.done_by ?? null,
      done_at: existing?.done_at ?? null,
      title: title.trim(),
      description: description.trim() || null,
      assignee_id: assignee,
      due_date: due,
      priority,
      category,
      ...extra,
    });
    router.back();
  };

  const creator = existing ? profiles.get(existing.created_by) : null;

  return (
    <Screen>
      <Input label="Aufgabe" value={title} onChangeText={setTitle} placeholder="z. B. Notfallkoffer prüfen" />
      <Input label="Details (optional)" value={description} onChangeText={setDescription} multiline />
      <PeoplePicker
        label="Zuständig"
        people={db.profiles}
        selected={assignee ? [assignee] : []}
        onToggle={(pid) => setAssignee(assignee === pid ? null : pid)}
      />
      <T variant="small">{assignee ? 'Tippe erneut, um die Aufgabe dem ganzen Team zuzuweisen.' : 'Niemand ausgewählt → Aufgabe für das ganze Team.'}</T>
      <DateField label="Fällig am" value={due} onChange={setDue} optional />
      <ChipSelect label="Priorität" options={PRIORITIES} value={priority} onChange={setPriority} renderLabel={(p) => p[0].toUpperCase() + p.slice(1)} />
      <ChipSelect label="Kategorie" options={TASK_CATEGORIES} value={category} onChange={setCategory} />
      {creator && existing && (
        <T variant="small">
          Erstellt von {creator.name} · {formatRelative(existing.created_at)}
        </T>
      )}
      <Button title={existing ? 'Speichern' : 'Aufgabe anlegen'} icon="checkmark" onPress={() => save()} disabled={!title.trim()} />
      {existing && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            variant="secondary"
            style={{ flex: 1 }}
            icon={existing.done ? 'refresh' : 'checkmark-done'}
            title={existing.done ? 'Wieder öffnen' : 'Erledigt'}
            onPress={() => save(existing.done ? { done: false, done_by: null, done_at: null } : { done: true, done_by: me.id, done_at: now() })}
          />
          <Button
            variant="danger"
            style={{ flex: 1 }}
            icon="trash-outline"
            title="Löschen"
            onPress={() =>
              confirm('Aufgabe löschen?', existing.title, () => {
                remove('tasks', existing.id);
                router.back();
              }, 'Löschen')
            }
          />
        </View>
      )}
    </Screen>
  );
}
