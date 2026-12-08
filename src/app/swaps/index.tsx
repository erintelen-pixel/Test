import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { ShiftLine, WarningList } from '@/components/worktime';
import { Avatar, Button, Card, EmptyState, Ionicons, Pill, RowBetween, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatDate, formatRelative, now, today, uid } from '@/lib/dates';
import { SWAP_COLORS } from '@/lib/labels';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { ShiftSwap } from '@/lib/types';
import { checkShift } from '@/lib/worktime';

type Tab = 'open' | 'mine' | 'approve';

export default function Swaps() {
  const { db, update, upsert } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const t = today();
  const shiftOf = (id?: string | null) => db.shifts.find((s) => s.id === id);

  // Angebote zu gelöschten oder vergangenen Schichten ausblenden
  const live = db.shift_swaps.filter((w) => {
    const s = shiftOf(w.shift_id);
    return s && s.date >= t;
  });
  const lists: Record<Tab, ShiftSwap[]> = {
    open: live.filter((w) => w.status === 'offen' && w.requester_id !== me.id && (!w.target_id || w.target_id === me.id)),
    mine: db.shift_swaps
      .filter((w) => w.requester_id === me.id || w.taker_id === me.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    approve: live.filter((w) => w.status === 'angenommen'),
  };
  const [tab, setTab] = useState<Tab>(me.is_admin && lists.approve.length > 0 ? 'approve' : 'open');

  const approve = (w: ShiftSwap) => {
    const shift = shiftOf(w.shift_id);
    if (!shift || !w.taker_id) return;
    update('shifts', shift.id, { user_id: w.taker_id });
    const counter = shiftOf(w.counter_shift_id);
    if (counter) update('shifts', counter.id, { user_id: w.requester_id });
    update('shift_swaps', w.id, { status: 'genehmigt', decided_by: me.id });
    // Team im allgemeinen Gruppenchat informieren (wie bei Krankmeldungen), damit alle den aktuellen Stand kennen
    const teamChannel = db.channels
      .filter((x) => x.kind === 'group' && x.member_ids.includes(me.id))
      .sort((a, b) => b.member_ids.length - a.member_ids.length)[0];
    if (teamChannel) {
      upsert('messages', {
        id: uid(),
        channel_id: teamChannel.id,
        author_id: me.id,
        text: `🔁 Schichttausch bestätigt: ${profiles.get(w.taker_id)?.name} übernimmt am ${formatDate(shift.date)} (${shift.start_time}–${shift.end_time}) von ${profiles.get(w.requester_id)?.name}.${counter ? ` Im Gegenzug arbeitet ${profiles.get(w.requester_id)?.name} am ${formatDate(counter.date)} (${counter.start_time}–${counter.end_time}).` : ''}`,
        urgent: false,
        created_at: now(),
      });
    }
  };

  return (
    <Screen>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: 'Angebote', badge: lists.open.length },
          { value: 'mine', label: 'Meine' },
          ...(me.is_admin ? [{ value: 'approve' as const, label: 'Bestätigen', badge: lists.approve.length }] : []),
        ]}
      />
      {tab === 'mine' && !me.is_admin && (
        <Button variant="secondary" icon="calendar-outline" title="Eigene Schicht anbieten (im Dienstplan antippen)" onPress={() => router.push('/plan')} />
      )}
      {lists[tab].length === 0 && (
        <EmptyState
          icon="swap-horizontal"
          title={tab === 'approve' ? 'Nichts zu bestätigen' : tab === 'open' ? 'Keine offenen Angebote' : 'Noch keine Tauschanfragen'}
          text={tab === 'mine' ? 'Tippe im Dienstplan auf eine eigene Schicht, um sie zum Tausch anzubieten.' : undefined}
        />
      )}
      {lists[tab].map((w) => {
        const shift = shiftOf(w.shift_id);
        const counter = shiftOf(w.counter_shift_id);
        const from = profiles.get(w.requester_id);
        const taker = w.taker_id ? profiles.get(w.taker_id) : undefined;
        const target = w.target_id ? profiles.get(w.target_id) : undefined;
        const warnTaker =
          tab === 'approve' && shift && w.taker_id
            ? checkShift(db, { ...shift, user_id: w.taker_id, ignore: counter ? [counter.id] : [] })
            : [];
        const warnRequester =
          tab === 'approve' && counter ? checkShift(db, { ...counter, user_id: w.requester_id, ignore: shift ? [shift.id] : [] }) : [];
        return (
          <Card key={w.id} accent={SWAP_COLORS[w.status]}>
            <RowBetween>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                {from && <Avatar name={from.name} color={from.color} size={28} />}
                <T style={{ fontWeight: '700', flex: 1 }}>
                  {from?.name}
                  {target ? ` → ${target.name}` : ''}
                </T>
              </View>
              <Pill label={w.status} color={SWAP_COLORS[w.status]} />
            </RowBetween>
            <ShiftLine shift={shift} />
            {w.note && <T variant="small">„{w.note}“</T>}
            {taker && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="swap-horizontal" size={16} color={c.textSecondary} />
                <T variant="muted">
                  {taker.name} {counter ? 'tauscht gegen:' : 'übernimmt'}
                </T>
              </View>
            )}
            {counter && <ShiftLine shift={counter} />}
            <WarningList title={taker ? `Hinweis für ${taker.name}` : undefined} warnings={warnTaker} />
            <WarningList title={from ? `Hinweis für ${from.name}` : undefined} warnings={warnRequester} />
            <T variant="small">{formatRelative(w.created_at)}</T>

            {tab === 'open' && (
              <Button small icon="hand-right-outline" title="Übernehmen oder tauschen" onPress={() => router.push({ pathname: '/swaps/accept', params: { id: w.id } })} />
            )}
            {tab === 'mine' && w.requester_id === me.id && (w.status === 'offen' || w.status === 'angenommen') && (
              <Button
                small
                variant="ghost"
                icon="close"
                title="Angebot zurückziehen"
                style={{ alignSelf: 'flex-start' }}
                onPress={() => confirm('Angebot zurückziehen?', '', () => update('shift_swaps', w.id, { status: 'zurückgezogen' }), 'Zurückziehen')}
              />
            )}
            {tab === 'mine' && w.taker_id === me.id && w.status === 'angenommen' && (
              <Button
                small
                variant="ghost"
                icon="arrow-undo"
                title="Doch nicht übernehmen"
                style={{ alignSelf: 'flex-start' }}
                onPress={() => update('shift_swaps', w.id, { status: 'offen', taker_id: null, counter_shift_id: null })}
              />
            )}
            {tab === 'approve' && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button small icon="checkmark" title="Bestätigen" style={{ flex: 1 }} onPress={() => approve(w)} />
                <Button
                  small
                  variant="danger"
                  icon="close"
                  title="Ablehnen"
                  style={{ flex: 1 }}
                  onPress={() => update('shift_swaps', w.id, { status: 'abgelehnt', decided_by: me.id })}
                />
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
