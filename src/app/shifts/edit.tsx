import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm, DateField, PeoplePicker } from '@/components/fields';
import { WarningList } from '@/components/worktime';
import { Button, Card, ChipSelect, Input, Screen, T } from '@/components/ui';
import { now, today, uid } from '@/lib/dates';
import { AREAS, SHIFT_BREAKS, SHIFT_KINDS, SHIFT_TIMES } from '@/lib/labels';
import { useStore } from '@/lib/store';
import type { ShiftKind } from '@/lib/types';
import { breakHours, checkShift, formatHours, grossHours, shiftHours } from '@/lib/worktime';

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
  const [pause, setPause] = useState(
    existing ? (existing.break_minutes != null ? String(existing.break_minutes) : '') : String(SHIFT_BREAKS.Ganztags),
  );

  const timeOk = /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && start < end;
  const pauseNum = pause.trim() === '' ? null : Number(pause);
  const pauseOk = pauseNum === null || (Number.isInteger(pauseNum) && pauseNum >= 0);
  const break_minutes = pauseOk ? pauseNum : null;

  // Hinweise je Person: Urlaub, Verfügbarkeit, Vertrag, Arbeitszeitgesetz
  const warnings =
    date && timeOk
      ? people
          .map((user_id) => ({
            name: db.profiles.find((p) => p.id === user_id)?.name ?? '?',
            list: checkShift(db, { user_id, date, start_time: start, end_time: end, break_minutes, ignore: existing ? [existing.id] : [] }),
          }))
          .filter((w) => w.list.length > 0)
      : [];

  const save = () => {
    if (!date) return;
    if (warnings.length > 0) {
      confirm(
        'Trotz Hinweisen speichern?',
        warnings.map((w) => `${w.name}: ${w.list.join('; ')}`).join('\n'),
        persist,
        'Trotzdem speichern',
      );
      return;
    }
    persist();
  };

  const persist = () => {
    if (!date) return;
    if (existing) {
      upsert('shifts', { ...existing, user_id: people[0], date, kind, start_time: start, end_time: end, break_minutes, area });
    } else {
      // Mehrere Personen auf einmal einplanen
      people.forEach((user_id) =>
        upsert('shifts', { id: uid(), user_id, date, kind, start_time: start, end_time: end, break_minutes, area, created_at: now() }),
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
          setPause(String(SHIFT_BREAKS[k]));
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
      <Input label="Pause (Minuten)" value={pause} onChangeText={setPause} keyboardType="number-pad" placeholder="leer = gesetzliche Mindestpause" />
      {timeOk && pauseOk && (
        <T variant="small">
          Arbeitszeit: {formatHours(shiftHours({ start_time: start, end_time: end, break_minutes }))} (gesetzliche Mindestpause:{' '}
          {breakHours(grossHours(start, end)) * 60} Min.)
        </T>
      )}
      <ChipSelect label="Bereich" options={AREAS} value={area} onChange={setArea} />
      {warnings.map((w) => (
        <WarningList key={w.name} title={w.name} warnings={w.list} />
      ))}
      {people.length > 0 && date && timeOk && warnings.length === 0 && (
        <Card>
          <T variant="small">Keine Konflikte: passt zu Verfügbarkeit, Vertrag, Urlaub und Ruhezeiten.</T>
        </Card>
      )}
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={!people.length || !date || !timeOk || !pauseOk} />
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
