import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { Avatar, Button, Card, EmptyState, Fab, Ionicons, Pill, RowBetween, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatDate, today } from '@/lib/dates';
import { ABSENCE_ICONS, STATUS_COLORS } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { Absence } from '@/lib/types';
import { employmentOf, usedVacation, vacationDaysIn, vacationEntitlement } from '@/lib/worktime';

type Tab = 'mine' | 'team' | 'requests';

export default function Absences() {
  const { db, update, remove } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const [tab, setTab] = useState<Tab>(me.is_admin && db.absences.some((a) => a.status === 'beantragt') ? 'requests' : 'mine');
  const t = today();
  const year = t.slice(0, 4);

  // Urlaubsanspruch anteilig nach Arbeitstagen (Teilzeit), gezählt werden nur vertragliche Arbeitstage
  const myEntitlement = vacationEntitlement(employmentOf(db, me.id));
  const myUsed = usedVacation(db, me.id, year);
  const daysOf = (a: Absence) => vacationDaysIn(employmentOf(db, a.user_id), a.start_date, a.end_date);
  const restAfter = (a: Absence) =>
    vacationEntitlement(employmentOf(db, a.user_id)) - usedVacation(db, a.user_id, a.start_date.slice(0, 4));

  const lists: Record<Tab, Absence[]> = {
    mine: db.absences.filter((a) => a.user_id === me.id).sort((a, b) => b.start_date.localeCompare(a.start_date)),
    team: db.absences.filter((a) => a.status === 'genehmigt' && a.end_date >= t).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    requests: db.absences.filter((a) => a.status === 'beantragt').sort((a, b) => a.start_date.localeCompare(b.start_date)),
  };

  // Überschneidungen anzeigen, damit die Praxis nicht unterbesetzt ist
  const overlaps = (a: Absence) =>
    db.absences.filter(
      (o) => o.id !== a.id && o.status === 'genehmigt' && o.start_date <= a.end_date && o.end_date >= a.start_date,
    );

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sunny" size={22} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="heading">
              Resturlaub {year}: {myEntitlement - myUsed} von {myEntitlement} Tagen
            </T>
            <T variant="small">{myUsed} Tage genehmigt oder beantragt</T>
          </View>
        </Card>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'mine', label: 'Meine' },
            { value: 'team', label: 'Team' },
            ...(me.is_admin ? [{ value: 'requests' as const, label: 'Anträge', badge: lists.requests.length }] : []),
          ]}
        />
        {lists[tab].length === 0 && (
          <EmptyState
            icon="airplane-outline"
            title={tab === 'requests' ? 'Keine offenen Anträge' : 'Keine Einträge'}
            text={tab === 'mine' ? 'Beantrage Urlaub oder melde dich krank über den Button unten.' : undefined}
          />
        )}
        {lists[tab].map((a) => {
          const p = profiles.get(a.user_id);
          const ov = tab === 'requests' ? overlaps(a) : [];
          return (
            <Card key={a.id} accent={STATUS_COLORS[a.status]}>
              <RowBetween>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  {p && tab !== 'mine' && <Avatar name={p.name} color={p.color} size={30} />}
                  <View style={{ flex: 1 }}>
                    {tab !== 'mine' && <T style={{ fontWeight: '700' }}>{p?.name}</T>}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name={ABSENCE_ICONS[a.type]} size={16} color={c.textSecondary} />
                      <T>{a.type}</T>
                    </View>
                  </View>
                </View>
                <Pill label={a.status} color={STATUS_COLORS[a.status]} />
              </RowBetween>
              <T variant="muted">
                {formatDate(a.start_date)}
                {a.end_date !== a.start_date ? ` – ${formatDate(a.end_date)}` : ''} · {daysOf(a)} Arbeitstag(e)
              </T>
              {tab === 'requests' && a.type === 'Urlaub' && (
                <T variant="small">Resturlaub {a.start_date.slice(0, 4)} nach diesem Antrag: {restAfter(a)} Tage</T>
              )}
              {a.note && <T variant="small">„{a.note}“</T>}
              {ov.length > 0 && (
                <Pill
                  icon="warning"
                  color={c.warning}
                  label={`Überschneidung mit: ${ov.map((o) => profiles.get(o.user_id)?.name).join(', ')}`}
                />
              )}
              {tab === 'requests' && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button small icon="checkmark" title="Genehmigen" style={{ flex: 1 }} onPress={() => update('absences', a.id, { status: 'genehmigt', decided_by: me.id })} />
                  <Button small variant="danger" icon="close" title="Ablehnen" style={{ flex: 1 }} onPress={() => update('absences', a.id, { status: 'abgelehnt', decided_by: me.id })} />
                </View>
              )}
              {tab === 'mine' && a.status === 'beantragt' && (
                <Button
                  small
                  variant="ghost"
                  icon="trash-outline"
                  title="Antrag zurückziehen"
                  style={{ alignSelf: 'flex-start' }}
                  onPress={() => confirm('Antrag zurückziehen?', '', () => remove('absences', a.id), 'Zurückziehen')}
                />
              )}
            </Card>
          );
        })}
      </Screen>
      <Fab label="Eintragen" icon="add" onPress={() => router.push('/absences/new')} />
    </View>
  );
}
