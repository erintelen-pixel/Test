import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DateField } from '@/components/fields';
import { Button, Card, ChipSelect, Input, Screen, T } from '@/components/ui';
import { formatDate, now, today, uid } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { dailyTarget, employmentOf, formatHours, isWorkDay } from '@/lib/worktime';

const REASONS = ['Mehrarbeit', 'Früher gegangen', 'Feiertag', 'Auszahlung', 'Sonstiges'] as const;
type Reason = (typeof REASONS)[number];

/**
 * Korrektur am Arbeitszeitkonto buchen (nur Admins).
 * Ohne `userId`: Feiertag bzw. Schließtag für das ganze Team – jede:r bekommt das Tages-Soll gutgeschrieben.
 */
export default function Adjust() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const person = userId ? db.profiles.find((p) => p.id === userId) : undefined;
  const team = !userId;
  const emp = userId ? employmentOf(db, userId) : undefined;

  const [date, setDate] = useState<string | null>(today());
  const [reason, setReason] = useState<Reason>(team ? 'Feiertag' : 'Mehrarbeit');
  const [hours, setHours] = useState('');
  const [note, setNote] = useState('');

  if (!me.is_admin) {
    return (
      <Screen>
        <T variant="muted">Korrekturen bucht die Praxisleitung.</T>
      </Screen>
    );
  }

  // Team-Buchung: alle mit Vertrag, für die der Tag ein Arbeitstag ist
  const teamRows = date
    ? db.employments.filter((e) => isWorkDay(e, date)).map((e) => ({ e, h: dailyTarget(e) }))
    : [];

  const raw = Number(hours.replace(',', '.').trim());
  const sign = reason === 'Früher gegangen' || reason === 'Auszahlung' ? -1 : 1;
  const value = hours.trim() === '' || Number.isNaN(raw) ? null : sign * Math.abs(raw);
  const valid = !!date && (team ? teamRows.length > 0 : value != null && value !== 0);

  const save = () => {
    if (!date) return;
    const text = note.trim() ? `${reason}: ${note.trim()}` : reason;
    if (team) {
      teamRows.forEach(({ e, h }) =>
        upsert('time_adjustments', { id: uid(), user_id: e.user_id, date, hours: h, note: text, created_by: me.id, created_at: now() }),
      );
    } else if (userId && value != null) {
      upsert('time_adjustments', { id: uid(), user_id: userId, date, hours: value, note: text, created_by: me.id, created_at: now() });
    }
    router.back();
  };

  return (
    <Screen>
      <T variant="heading">{team ? 'Feiertag / Schließtag für das Team' : person?.name}</T>
      <DateField label="Datum" value={date} onChange={setDate} />
      {!team && (
        <>
          <ChipSelect
            label="Grund"
            options={REASONS}
            value={reason}
            onChange={(r) => {
              setReason(r);
              if (r === 'Feiertag' && emp && date && isWorkDay(emp, date)) setHours(String(dailyTarget(emp)).replace('.', ','));
            }}
          />
          <Input
            label={sign < 0 ? 'Stunden (werden abgezogen)' : 'Stunden (werden gutgeschrieben)'}
            value={hours}
            onChangeText={setHours}
            keyboardType="decimal-pad"
            placeholder="z. B. 1,5"
          />
        </>
      )}
      <Input label="Notiz (optional)" value={note} onChangeText={setNote} placeholder={team ? 'z. B. Tag der Deutschen Einheit' : 'z. B. Notfallpatient'} />
      {team && date && (
        <Card>
          <T>
            {teamRows.length} {teamRows.length === 1 ? 'Person bekommt' : 'Personen bekommen'} für den {formatDate(date)} ihr
            Tages-Soll gutgeschrieben (z. B. {teamRows[0] ? formatHours(teamRows[0].h) : '–'}). Wer an diesem Tag laut Vertrag
            nicht arbeitet, bekommt nichts.
          </T>
          <T variant="small">Dienste, die an diesem Tag trotzdem im Plan stehen, bitte löschen, sonst zählen sie doppelt.</T>
        </Card>
      )}
      {!team && value != null && (
        <Card>
          <T>
            {value > 0 ? 'Gutschrift' : 'Abzug'}: {formatHours(value, true)}
          </T>
        </Card>
      )}
      <Button title="Buchen" icon="checkmark" onPress={save} disabled={!valid} />
    </Screen>
  );
}
