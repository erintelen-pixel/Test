import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Screen, Segmented, T } from '@/components/ui';
import { now } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { availabilityOf, WEEKDAY_NAMES } from '@/lib/worktime';

type Mode = 'all' | 'limited' | 'none';
type DayState = { mode: Mode; start: string; end: string; note: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Verfügbarkeit je Wochentag, z. B. „nur 7:30–13:30, weil das Kind in der Kita ist“.
 * Jede:r pflegt die eigene, Admins können sie für alle anpassen. Beim Planen warnt die App.
 */
export default function AvailabilityScreen() {
  const params = useLocalSearchParams<{ userId?: string }>();
  const { db, upsert, remove } = useStore();
  const me = useMe();
  const userId = params.userId && me.is_admin ? params.userId : me.id;
  const person = db.profiles.find((p) => p.id === userId);

  const [days, setDays] = useState<DayState[]>(() =>
    WEEKDAY_NAMES.map((_, d) => {
      const a = availabilityOf(db, userId, d);
      if (!a) return { mode: 'all', start: '07:30', end: '13:30', note: '' };
      if (!a.start_time || !a.end_time) return { mode: 'none', start: '07:30', end: '13:30', note: a.note ?? '' };
      return { mode: 'limited', start: a.start_time, end: a.end_time, note: a.note ?? '' };
    }),
  );

  const set = (d: number, patch: Partial<DayState>) => setDays((cur) => cur.map((x, i) => (i === d ? { ...x, ...patch } : x)));
  const invalid = days.some((x) => x.mode === 'limited' && (!TIME.test(x.start) || !TIME.test(x.end) || x.start >= x.end));

  const save = () => {
    days.forEach((x, d) => {
      const id = `${userId}:${d}`;
      if (x.mode === 'all') {
        if (availabilityOf(db, userId, d)) remove('availabilities', id);
        return;
      }
      upsert('availabilities', {
        id,
        user_id: userId,
        weekday: d,
        start_time: x.mode === 'limited' ? x.start : null,
        end_time: x.mode === 'limited' ? x.end : null,
        note: x.note.trim() || null,
        updated_at: now(),
      });
    });
    router.back();
  };

  return (
    <Screen>
      <Card>
        <T variant="heading">{userId === me.id ? 'Wann kannst du arbeiten?' : `Verfügbarkeit von ${person?.name ?? ''}`}</T>
        <T variant="muted">
          Zum Beispiel nur vormittags, solange das Kind in der Kita ist. Die Praxisleitung sieht das beim Planen und bekommt
          einen Hinweis, wenn ein Dienst nicht dazu passt.
        </T>
      </Card>
      {WEEKDAY_NAMES.map((name, d) => {
        const x = days[d];
        return (
          <Card key={name}>
            <T variant="heading">{name}</T>
            <Segmented
              value={x.mode}
              onChange={(mode) => set(d, { mode })}
              options={[
                { value: 'all', label: 'Ganztags' },
                { value: 'limited', label: 'Nur von–bis' },
                { value: 'none', label: 'Nicht' },
              ]}
            />
            {x.mode === 'limited' && (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Input label="Von" value={x.start} onChangeText={(start) => set(d, { start })} placeholder="07:30" />
                </View>
                <View style={{ flex: 1 }}>
                  <Input label="Bis" value={x.end} onChangeText={(end) => set(d, { end })} placeholder="13:30" />
                </View>
              </View>
            )}
            {x.mode !== 'all' && (
              <Input label="Grund (optional)" value={x.note} onChangeText={(note) => set(d, { note })} placeholder="z. B. Kita bis 14 Uhr" />
            )}
          </Card>
        );
      })}
      {invalid && <T color="#E5484D">Bitte Uhrzeiten im Format HH:MM eingeben, „von“ vor „bis“.</T>}
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={invalid} />
    </Screen>
  );
}
