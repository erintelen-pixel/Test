import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, IconButton, Ionicons, Pill, RowBetween, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { addDays, formatShortDate, isoWeek, now, startOfWeek, today, uid, weekday } from '@/lib/dates';
import { confirm } from '@/components/fields';
import { ABSENCE_ICONS, SHIFT_COLORS } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { checkShift, employmentOf, formatHours, shiftHours } from '@/lib/worktime';
import { useMe, useStore } from '@/lib/store';

export default function Plan() {
  const { db, upsert } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const [week, setWeek] = useState(startOfWeek(today()));
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const days = Array.from({ length: 6 }, (_, i) => addDays(week, i));
  const t = today();

  const kw = isoWeek(week);

  // Netto-Stunden (nach Pausen) im Vergleich zum Vertrag
  const myHours = db.shifts
    .filter((s) => s.user_id === me.id && s.date >= week && s.date <= addDays(week, 6))
    .reduce((sum, s) => sum + shiftHours(s), 0);
  const myContract = employmentOf(db, me.id);
  const openSwaps = new Set(db.shift_swaps.filter((w) => w.status === 'offen' || w.status === 'angenommen').map((w) => w.shift_id));
  const weekWarnings = me.is_admin
    ? db.shifts
        .filter((s) => s.date >= week && s.date <= addDays(week, 6))
        .filter((s) => checkShift(db, { ...s, ignore: [s.id] }).length > 0).length
    : 0;

  return (
    <Screen>
      <Card>
        <RowBetween>
          <IconButton icon="chevron-back" label="Vorherige Woche" onPress={() => setWeek(addDays(week, -7))} />
          <Pressable onPress={() => setWeek(startOfWeek(today()))} style={{ alignItems: 'center' }}>
            <T variant="heading">KW {kw}</T>
            <T variant="small">
              {formatShortDate(week)} – {formatShortDate(addDays(week, 5))}
            </T>
          </Pressable>
          <IconButton icon="chevron-forward" label="Nächste Woche" onPress={() => setWeek(addDays(week, 7))} />
        </RowBetween>
        <T variant="small" style={{ textAlign: 'center' }}>
          Deine geplanten Stunden diese Woche: {formatHours(myHours)}
          {myContract ? ` von ${formatHours(myContract.weekly_hours)}` : ''}
        </T>
        {weekWarnings > 0 && (
          <T variant="small" color={c.warning} style={{ textAlign: 'center', fontWeight: '700' }}>
            {weekWarnings} {weekWarnings === 1 ? 'Dienst passt' : 'Dienste passen'} nicht zu Verfügbarkeit, Vertrag oder Urlaub
          </T>
        )}
      </Card>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button small variant="secondary" icon="swap-horizontal" title="Schichttausch" onPress={() => router.push('/swaps')} />
        <Button small variant="secondary" icon="stats-chart" title="Fairness" onPress={() => router.push('/fairness')} />
        <Button small variant="secondary" icon="time-outline" title="Stundenkonto" onPress={() => router.push('/hours')} />
      </View>
      <Segmented
        value={scope}
        onChange={setScope}
        options={[
          { value: 'all', label: 'Ganzes Team' },
          { value: 'mine', label: 'Nur meine' },
        ]}
      />

      {days.map((d) => {
        const shifts = db.shifts
          .filter((s) => s.date === d && (scope === 'all' || s.user_id === me.id))
          .sort((a, b) => a.start_time.localeCompare(b.start_time));
        const absences = db.absences.filter(
          (a) => a.status !== 'abgelehnt' && a.start_date <= d && a.end_date >= d && (scope === 'all' || a.user_id === me.id),
        );
        const isToday = d === t;
        return (
          <Card key={d} style={isToday ? { borderColor: c.primary, borderWidth: 1.5 } : undefined}>
            <RowBetween>
              <T variant="heading">
                {weekday(d)}, {formatShortDate(d)} {isToday ? '· Heute' : ''}
              </T>
              {me.is_admin && (
                <IconButton icon="add-circle-outline" label="Schicht hinzufügen" onPress={() => router.push({ pathname: '/shifts/edit', params: { date: d } })} />
              )}
            </RowBetween>
            {shifts.length === 0 && absences.length === 0 && <T variant="muted">Keine Einträge</T>}
            {shifts.map((s) => {
              const p = profiles.get(s.user_id);
              if (!p) return null;
              const absent = absences.find((a) => a.user_id === s.user_id && a.status === 'genehmigt');
              const warnings = me.is_admin ? checkShift(db, { ...s, ignore: [s.id] }) : [];
              const mine = s.user_id === me.id;
              // Admins bearbeiten, alle anderen können eigene künftige Dienste zum Tausch anbieten
              const canSwap = !me.is_admin && mine && s.date >= t && !openSwaps.has(s.id);
              return (
                <Pressable
                  key={s.id}
                  disabled={!me.is_admin && !canSwap}
                  accessibilityHint={canSwap ? 'Schicht zum Tausch anbieten' : undefined}
                  onPress={() =>
                    me.is_admin
                      ? router.push({ pathname: '/shifts/edit', params: { id: s.id } })
                      : router.push({ pathname: '/swaps/new', params: { shiftId: s.id } })
                  }
                  style={[styles.shift, { borderColor: c.border, opacity: absent ? 0.45 : 1 }]}>
                  <View style={[styles.bar, { backgroundColor: SHIFT_COLORS[s.kind] }]} />
                  <Avatar name={p.name} color={p.color} size={30} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600', textDecorationLine: absent ? 'line-through' : 'none' }}>{p.name}</T>
                    <T variant="small">{s.area}</T>
                    {openSwaps.has(s.id) && <T variant="small" color={c.info} style={{ fontWeight: '700' }}>Tausch angefragt</T>}
                    {warnings.length > 0 && (
                      <T variant="small" color={c.warning} style={{ fontWeight: '700' }}>
                        ⚠ {warnings[0]}
                        {warnings.length > 1 ? ` (+${warnings.length - 1})` : ''}
                      </T>
                    )}
                    {canSwap && <T variant="small" color={c.primary}>Tippen zum Tauschen</T>}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T variant="small" style={{ fontWeight: '700' }}>
                      {s.start_time}–{s.end_time}
                    </T>
                    <T variant="small" color={SHIFT_COLORS[s.kind]} style={{ fontWeight: '700' }}>
                      {s.kind}
                    </T>
                  </View>
                </Pressable>
              );
            })}
            {absences.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {absences.map((a) => (
                  <Pill
                    key={a.id}
                    icon={ABSENCE_ICONS[a.type]}
                    color={a.status === 'genehmigt' ? c.danger : c.warning}
                    label={`${profiles.get(a.user_id)?.name ?? '?'}: ${a.type}${a.status === 'beantragt' ? ' (beantragt)' : ''}`}
                  />
                ))}
              </View>
            )}
          </Card>
        );
      })}

      {me.is_admin && (
        <Button
          variant="secondary"
          icon="copy-outline"
          title="Vorwoche in diese Woche kopieren"
          onPress={() => {
            const prev = db.shifts.filter((s) => s.date >= addDays(week, -7) && s.date < week);
            confirm(
              'Vorwoche kopieren?',
              `${prev.length} Schichten der Vorwoche werden in KW ${kw} übernommen (bestehende Einträge bleiben erhalten).`,
              () => prev.forEach((s) => upsert('shifts', { ...s, id: uid(), date: addDays(s.date, 7), created_at: now() })),
              'Kopieren',
            );
          }}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {Object.entries(SHIFT_COLORS).map(([k, col]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="ellipse" size={10} color={col} />
            <T variant="small">{k}</T>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shift: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingRight: 4, borderTopWidth: StyleSheet.hairlineWidth },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
});
