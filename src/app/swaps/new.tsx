import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PeoplePicker } from '@/components/fields';
import { ShiftLine, WarningList } from '@/components/worktime';
import { Button, Card, Input, Screen, T, ToggleRow } from '@/components/ui';
import { now, today, uid } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { checkShift } from '@/lib/worktime';

/** Eigene Schicht zum Tausch anbieten – an alle oder an eine bestimmte Kollegin. */
export default function NewSwap() {
  const { shiftId } = useLocalSearchParams<{ shiftId: string }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const shift = db.shifts.find((s) => s.id === shiftId);
  const [toAll, setToAll] = useState(true);
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState('');

  if (!shift || shift.user_id !== me.id || shift.date < today()) {
    return (
      <Screen>
        <T variant="muted">Nur eigene, zukünftige Schichten können zum Tausch angeboten werden.</T>
      </Screen>
    );
  }

  const colleagues = db.profiles.filter((p) => p.id !== me.id);
  const targetWarnings = target ? checkShift(db, { ...shift, user_id: target, ignore: [] }) : [];

  const save = () => {
    upsert('shift_swaps', {
      id: uid(),
      shift_id: shift.id,
      requester_id: me.id,
      target_id: toAll ? null : target,
      taker_id: null,
      counter_shift_id: null,
      note: note.trim() || null,
      status: 'offen',
      decided_by: null,
      created_at: now(),
    });
    router.back();
  };

  return (
    <Screen>
      <Card>
        <T variant="label">Deine Schicht</T>
        <ShiftLine shift={shift} />
      </Card>
      <ToggleRow
        label="An das ganze Team"
        hint="Alle sehen das Angebot und können übernehmen oder tauschen."
        value={toAll}
        onChange={setToAll}
      />
      {!toAll && (
        <PeoplePicker label="An wen?" people={colleagues} selected={target ? [target] : []} onToggle={(id) => setTarget(id === target ? null : id)} />
      )}
      {!toAll && target && <WarningList title="Hinweis für diese Person" warnings={targetWarnings} />}
      <Input label="Grund (optional)" value={note} onChangeText={setNote} placeholder="z. B. Arzttermin, Elternabend" />
      <Card>
        <T variant="small">
          So läuft es: Eine Kollegin übernimmt die Schicht oder bietet eine eigene im Tausch an. Danach bestätigt die
          Praxisleitung, erst dann ändert sich der Dienstplan.
        </T>
      </Card>
      <Button title="Tausch anbieten" icon="swap-horizontal" onPress={save} disabled={!toAll && !target} />
    </Screen>
  );
}
