import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm, DateField, PeoplePicker } from '@/components/fields';
import { Button, ChipSelect, Input, Screen } from '@/components/ui';
import { now, today, uid } from '@/lib/dates';
import { AREAS, SHIFT_KINDS, SHIFT_TIMES } from '@/lib/labels';
import { useStore } from '@/lib/store';
import type { ShiftKind } from '@/lib/types';

export default function EditShift() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const { db, upsert, remove } = useStore();
  const existing = db.shifts.find((s) => s.id === params.id);

  const [people, setPeople] = useState<string[]>(existing ? [existing.user_id] : []);
  const [date, setDate] = useState<string | null>(existing?.date ?? params.date ?? today());
  const [kind, setKind] = useState<ShiftKind>(existing?.kind ?? 'Ganztags');
  const [start, setStart] = useState(existing?.start_time ?? SHIFT_TIMES.Ganztags[0]);
  const [end, setEnd] = useState(existing?.end_time ?? SHIFT_TIMES.Ganztags[1]);
  const [area, setArea] = useState(existing?.area ?? AREAS[0]);

  const timeOk = /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && start < end;

  const save = () => {
    if (!date) return;
    if (existing) {
      upsert('shifts', { ...existing, user_id: people[0], date, kind, start_time: start, end_time: end, area });
    } else {
      // Mehrere Personen auf einmal einplanen
      people.forEach((user_id) =>
        upsert('shifts', { id: uid(), user_id, date, kind, start_time: start, end_time: end, area, created_at: now() }),
      );
    }
    router.back();
  };

  return (
    <Screen>
      <PeoplePicker
        label={existing ? 'Mitarbeiter:in' : 'Mitarbeiter:innen (Mehrfachauswahl)'}
        people={db.profiles}
        selected={people}
        onToggle={(id) =>
          existing ? setPeople([id]) : setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
        }
      />
      <DateField label="Datum" value={date} onChange={setDate} />
      <ChipSelect
        label="Schicht"
        options={SHIFT_KINDS}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setStart(SHIFT_TIMES[k][0]);
          setEnd(SHIFT_TIMES[k][1]);
          if (k === 'Berufsschule') setArea('Berufsschule');
        }}
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Input label="Beginn" value={start} onChangeText={setStart} placeholder="08:00" />
        </View>
        <View style={{ flex: 1 }}>
          <Input label="Ende" value={end} onChangeText={setEnd} placeholder="17:00" />
        </View>
      </View>
      <ChipSelect label="Bereich" options={AREAS} value={area} onChange={setArea} />
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={!people.length || !date || !timeOk} />
      {existing && (
        <Button
          variant="danger"
          icon="trash-outline"
          title="Schicht löschen"
          onPress={() =>
            confirm('Schicht löschen?', '', () => {
              remove('shifts', existing.id);
              router.back();
            }, 'Löschen')
          }
        />
      )}
    </Screen>
  );
}
