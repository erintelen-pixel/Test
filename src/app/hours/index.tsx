import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AccountDetail } from '@/components/worktime';
import { Avatar, Button, Card, Ionicons, Pill, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { useMe, useStore } from '@/lib/store';
import { accountSummary, availabilitySummary, contractLabel, employmentOf, formatHours } from '@/lib/worktime';

/** Arbeitszeitkonto: Mitarbeitende sehen ihr eigenes Konto, Admins zusätzlich das ganze Team. */
export default function Hours() {
  const me = useMe();
  const [tab, setTab] = useState<'team' | 'mine'>(me.is_admin ? 'team' : 'mine');

  return (
    <Screen>
      {me.is_admin && (
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'team', label: 'Team' },
            { value: 'mine', label: 'Mein Konto' },
          ]}
        />
      )}
      {tab === 'mine' ? <AccountDetail userId={me.id} /> : <TeamOverview />}
    </Screen>
  );
}

function TeamOverview() {
  const { db } = useStore();
  const c = useColors();
  const rows = [...db.profiles]
    .map((p) => ({ p, emp: employmentOf(db, p.id), acc: accountSummary(db, p.id), avail: availabilitySummary(db, p.id) }))
    .sort((a, b) => (b.acc?.balance ?? -1e9) - (a.acc?.balance ?? -1e9));
  const missing = rows.filter((r) => !r.emp).length;
  const plus = rows.reduce((n, r) => n + Math.max(0, r.acc?.balance ?? 0), 0);
  const minus = rows.reduce((n, r) => n + Math.min(0, r.acc?.balance ?? 0), 0);

  return (
    <>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <View style={{ alignItems: 'center' }}>
          <T style={{ fontSize: 22, fontWeight: '800', color: c.success }}>{formatHours(plus, true)}</T>
          <T variant="small">Plusstunden gesamt</T>
        </View>
        <View style={{ alignItems: 'center' }}>
          <T style={{ fontSize: 22, fontWeight: '800', color: c.danger }}>{formatHours(minus, true)}</T>
          <T variant="small">Minusstunden gesamt</T>
        </View>
      </Card>
      {missing > 0 && (
        <Card accent={c.warning}>
          <T>
            Für {missing} {missing === 1 ? 'Person ist' : 'Personen sind'} noch kein Vertrag hinterlegt. Ohne Wochenstunden
            kann die App kein Soll berechnen und beim Planen nicht warnen.
          </T>
        </Card>
      )}
      <Button
        variant="secondary"
        icon="flag-outline"
        title="Feiertag / Schließtag für alle buchen"
        onPress={() => router.push('/hours/adjust')}
      />
      {rows.map(({ p, emp, acc, avail }) => (
        <Card key={p.id} onPress={() => router.push(`/hours/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={p.name} color={p.color} size={40} />
          <View style={{ flex: 1, gap: 3 }}>
            <T style={{ fontWeight: '700' }}>{p.name}</T>
            <T variant="small">{contractLabel(emp)}</T>
            {avail && (
              <View style={{ flexDirection: 'row' }}>
                <Pill label={avail} color={c.warning} icon="time-outline" />
              </View>
            )}
          </View>
          {acc ? (
            <T style={{ fontWeight: '800', color: acc.balance > 0.01 ? c.success : acc.balance < -0.01 ? c.danger : c.text }}>
              {formatHours(acc.balance, true)}
            </T>
          ) : (
            <Pill label="Vertrag fehlt" color={c.warning} />
          )}
          <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
        </Card>
      ))}
    </>
  );
}
