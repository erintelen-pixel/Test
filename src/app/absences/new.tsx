import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DateField } from '@/components/fields';
import { Button, Card, ChipSelect, Input, Screen, T } from '@/components/ui';
import { formatDate, now, today, uid } from '@/lib/dates';
import { ABSENCE_TYPES } from '@/lib/labels';
import { useMe, useStore } from '@/lib/store';
import type { AbsenceType } from '@/lib/types';
import { employmentOf, usedVacation, vacationDaysIn, vacationEntitlement } from '@/lib/worktime';

export default function NewAbsence() {
  const params = useLocalSearchParams<{ type?: AbsenceType }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const [type, setType] = useState<AbsenceType>(params.type && ABSENCE_TYPES.includes(params.type) ? params.type : 'Urlaub');
  const [start, setStart] = useState<string | null>(today());
  const [end, setEnd] = useState<string | null>(today());
  const [note, setNote] = useState('');

  const sick = type === 'Krank';
  const valid = !!start && !!end && start <= end;
  const emp = employmentOf(db, me.id);
  const days = valid ? vacationDaysIn(emp, start!, end!) : 0;
  const rest = valid ? vacationEntitlement(emp) - usedVacation(db, me.id, start!.slice(0, 4)) : 0;

  const save = () => {
    if (!start || !end) return;
    upsert('absences', {
      id: uid(),
      user_id: me.id,
      type,
      start_date: start,
      end_date: end,
      note: note.trim() || null,
      // Krankmeldungen müssen nicht genehmigt werden
      status: sick ? 'genehmigt' : 'beantragt',
      decided_by: sick ? me.id : null,
      created_at: now(),
    });
    if (sick) {
      // Team automatisch im allgemeinen Gruppenchat informieren
      const teamChannel = db.channels
        .filter((c) => c.kind === 'group' && c.member_ids.includes(me.id))
        .sort((a, b) => b.member_ids.length - a.member_ids.length)[0];
      if (teamChannel) {
        upsert('messages', {
          id: uid(),
          channel_id: teamChannel.id,
          author_id: me.id,
          text: `🤒 Ich bin krankgemeldet (${formatDate(start)}${end !== start ? ` – ${formatDate(end)}` : ''}). Bitte Termine/Vertretung prüfen.`,
          urgent: true,
          created_at: now(),
        });
      }
    }
    router.back();
  };

  return (
    <Screen>
      <ChipSelect label="Art" options={ABSENCE_TYPES} value={type} onChange={setType} />
      <DateField label="Von" value={start} onChange={(v) => { setStart(v); if (v && (!end || end < v)) setEnd(v); }} />
      <DateField label="Bis" value={end} onChange={setEnd} />
      <Input label="Notiz (optional)" value={note} onChangeText={setNote} placeholder={sick ? 'z. B. AU folgt' : 'z. B. Familienurlaub'} />
      {valid && (
        <Card>
          <T>
            {days} Arbeitstag(e) · {formatDate(start!)} – {formatDate(end!)}
          </T>
          {type === 'Urlaub' && (
            <T variant="small">
              Resturlaub danach: {rest - days} Tage{rest - days < 0 ? ' – das ist mehr als dein Anspruch' : ''}
            </T>
          )}
          <T variant="small">
            {sick
              ? 'Krankmeldungen werden sofort eingetragen und das Team per Chat informiert. Bitte zusätzlich bis 7:30 Uhr telefonisch melden.'
              : 'Dein Antrag wird an die Praxisleitung zur Genehmigung gesendet.'}
          </T>
        </Card>
      )}
      <Button title={sick ? 'Krankmeldung senden' : 'Antrag stellen'} icon="send" onPress={save} disabled={!valid} />
    </Screen>
  );
}
