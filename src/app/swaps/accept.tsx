import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ShiftLine, WarningList } from '@/components/worktime';
import { Button, Card, Ionicons, Screen, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { addDays, today } from '@/lib/dates';
import { useMe, useStore } from '@/lib/store';
import { checkShift } from '@/lib/worktime';

/** Angebot annehmen: Schicht einfach übernehmen oder eine eigene im Tausch abgeben. */
export default function AcceptSwap() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, update } = useStore();
  const me = useMe();
  const c = useColors();
  const swap = db.shift_swaps.find((w) => w.id === id);
  const shift = db.shifts.find((s) => s.id === swap?.shift_id);
  const requester = db.profiles.find((p) => p.id === swap?.requester_id);
  const [counter, setCounter] = useState<string | null>(null);

  if (!swap || !shift || swap.status !== 'offen' || swap.requester_id === me.id || (swap.target_id && swap.target_id !== me.id)) {
    return (
      <Screen>
        <T variant="muted">Dieses Angebot ist nicht mehr offen.</T>
      </Screen>
    );
  }

  // Eigene Dienste der nächsten 6 Wochen, die man im Gegenzug abgeben kann
  const myShifts = db.shifts
    .filter((s) => s.user_id === me.id && s.date >= today() && s.date <= addDays(today(), 42) && s.id !== shift.id)
    .sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));

  const counterShift = myShifts.find((s) => s.id === counter);
  const warningsMe = checkShift(db, { ...shift, user_id: me.id, ignore: counter ? [counter] : [] });
  const warningsThem = counterShift
    ? checkShift(db, { ...counterShift, user_id: swap.requester_id, ignore: [shift.id] })
    : [];

  const accept = () => {
    update('shift_swaps', swap.id, { status: 'angenommen', taker_id: me.id, counter_shift_id: counter });
    router.back();
  };

  return (
    <Screen>
      <Card>
        <T variant="label">{requester?.name} bietet an</T>
        <ShiftLine shift={shift} />
        {swap.note && <T variant="small">„{swap.note}“</T>}
      </Card>
      <WarningList title="Hinweis für dich" warnings={warningsMe} />

      <T variant="label">Im Gegenzug (optional)</T>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {[null, ...myShifts.map((s) => s.id)].map((sid) => {
          const s = myShifts.find((x) => x.id === sid);
          const active = counter === sid;
          return (
            <Pressable
              key={sid ?? 'none'}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => setCounter(sid)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? c.primary : c.textSecondary} />
              <View style={{ flex: 1 }}>{s ? <ShiftLine shift={s} /> : <T>Nur übernehmen, keine Gegenschicht</T>}</View>
            </Pressable>
          );
        })}
      </Card>
      {counterShift && <WarningList title={`Hinweis für ${requester?.name ?? 'die Kollegin'}`} warnings={warningsThem} />}
      <Card>
        <T variant="small">Die Praxisleitung bestätigt den Tausch, danach steht er im Dienstplan.</T>
      </Card>
      <Button title={counter ? 'Tausch vorschlagen' : 'Schicht übernehmen'} icon="checkmark" onPress={accept} />
    </Screen>
  );
}
