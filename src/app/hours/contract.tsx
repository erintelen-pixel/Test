import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DateField } from '@/components/fields';
import { Button, Card, Input, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { now, startOfWeek, today } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { DEFAULT_WORK_DAYS, employmentOf, formatHours, vacationEntitlement, WEEKDAY_SHORT } from '@/lib/worktime';

const parseNum = (s: string) => {
  const n = Number(s.replace(',', '.').replace('+', '').trim());
  return s.trim() === '' || Number.isNaN(n) ? null : n;
};
const fmtNum = (n: number) => String(n).replace('.', ',');

/** Arbeitsvertrag einer Person bearbeiten (nur Admins). */
export default function EditContract() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { db, upsert } = useStore();
  const me = useMe();
  const c = useColors();
  const person = db.profiles.find((p) => p.id === userId);
  const existing = userId ? employmentOf(db, userId) : undefined;

  const [hours, setHours] = useState(existing ? fmtNum(existing.weekly_hours) : '40');
  const [days, setDays] = useState<number[]>(existing?.work_days ?? DEFAULT_WORK_DAYS);
  const [vacation, setVacation] = useState(existing?.vacation_days != null ? String(existing.vacation_days) : '');
  const [start, setStart] = useState<string | null>(existing?.account_start ?? startOfWeek(today()));
  const [opening, setOpening] = useState(existing ? fmtNum(existing.opening_balance) : '0');

  if (!me.is_admin || !person) {
    return (
      <Screen>
        <T variant="muted">Verträge können nur von der Praxisleitung bearbeitet werden.</T>
      </Screen>
    );
  }

  const h = parseNum(hours);
  const vac = parseNum(vacation);
  const open = parseNum(opening) ?? 0;
  const valid = h != null && h >= 0 && h <= 60 && days.length > 0 && !!start && (vacation.trim() === '' || (vac != null && vac >= 0));
  const perDay = h != null && days.length ? h / days.length : 0;

  const save = () => {
    if (!valid || !start) return;
    upsert('employments', {
      id: person.id,
      user_id: person.id,
      weekly_hours: h!,
      work_days: [...days].sort((a, b) => a - b),
      vacation_days: vacation.trim() === '' ? null : Math.round(vac!),
      account_start: start,
      opening_balance: open,
      updated_at: now(),
    });
    router.back();
  };

  return (
    <Screen>
      <T variant="heading">{person.name}</T>
      <Input label="Wochenstunden" value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder="z. B. 20" />
      <View style={{ gap: 6 }}>
        <T variant="label">Arbeitstage</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {WEEKDAY_SHORT.map((label, d) => {
            const active = days.includes(d);
            return (
              <Pressable
                key={label}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                onPress={() => setDays((cur) => (active ? cur.filter((x) => x !== d) : [...cur, d]))}
                style={{
                  width: 46,
                  height: 40,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: active ? c.primary : c.border,
                  backgroundColor: active ? c.primarySoft : c.card,
                }}>
                <Text style={{ color: active ? c.primary : c.text, fontWeight: '700' }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {h != null && days.length > 0 && (
          <T variant="small">
            Soll pro Arbeitstag: {formatHours(perDay)} · {h < 40 ? 'Teilzeit' : 'Vollzeit'}
          </T>
        )}
      </View>
      <Input
        label="Urlaubstage pro Jahr (optional)"
        value={vacation}
        onChangeText={setVacation}
        keyboardType="number-pad"
        placeholder={`leer = anteilig: ${vacationEntitlement({ work_days: days, vacation_days: null })} Tage`}
      />
      <DateField label="Arbeitszeitkonto zählt ab" value={start} onChange={setStart} />
      <Input
        label="Übertrag in Stunden (+/−)"
        value={opening}
        onChangeText={setOpening}
        keyboardType="numbers-and-punctuation"
        placeholder="z. B. 12,5 oder -4"
      />
      <Card>
        <T variant="small">
          Ein Urlaubstag zählt nur an vertraglichen Arbeitstagen. Wer 3 Tage pro Woche arbeitet, bekommt anteilig 3/5 des
          Vollzeit-Urlaubs, braucht für eine freie Woche aber auch nur 3 Urlaubstage.
        </T>
      </Card>
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={!valid} />
    </Screen>
  );
}
