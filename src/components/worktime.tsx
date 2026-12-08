import { router } from 'expo-router';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { Button, Card, EmptyState, IconButton, Ionicons, Pill, RowBetween, SectionHeader, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { addDays, formatDate, formatShortDate, isoWeek, startOfWeek, today, weekday } from '@/lib/dates';
import { SHIFT_COLORS } from '@/lib/labels';
import { firstName } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { Shift } from '@/lib/types';
import {
  accountSummary,
  availabilityOf,
  availabilityLabel,
  contractLabel,
  employmentOf,
  formatHours,
  plannedWeekHours,
  shiftHours,
  usedVacation,
  vacationEntitlement,
  WEEKDAY_SHORT,
} from '@/lib/worktime';

/** Gelbe Hinweisbox mit Planungswarnungen. */
export function WarningList({ warnings, title }: { warnings: string[]; title?: string }) {
  const c = useColors();
  if (warnings.length === 0) return null;
  return (
    <View style={{ backgroundColor: c.warningSoft, borderRadius: 10, padding: 10, gap: 4 }}>
      {title && <T style={{ fontWeight: '700' }}>{title}</T>}
      {warnings.map((w) => (
        <View key={w} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Ionicons name="warning" size={14} color={c.warning} style={{ marginTop: 2 }} />
          <T variant="small" style={{ flex: 1, color: c.text }}>
            {w}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Kompakte Darstellung einer Schicht: „Di, 15. Dez · 12:30–19:00 · Spät · Zimmer 2“ */
export function ShiftLine({ shift }: { shift?: Shift }) {
  if (!shift) return <T variant="muted">Schicht wurde gelöscht</T>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <Ionicons name="ellipse" size={10} color={SHIFT_COLORS[shift.kind]} />
      <T style={{ fontWeight: '600' }}>
        {weekday(shift.date)}, {formatShortDate(shift.date)}
      </T>
      <T variant="muted">
        {shift.start_time}–{shift.end_time} · {shift.kind} · {shift.area}
      </T>
    </View>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <RowBetween>
      <T variant={strong ? 'body' : 'muted'} style={strong ? { fontWeight: '700' } : undefined}>
        {label}
      </T>
      <T style={{ fontWeight: strong ? '800' : '600' }}>{value}</T>
    </RowBetween>
  );
}

/** Arbeitszeitkonto, Urlaub und Verfügbarkeit einer Person. */
export function AccountDetail({ userId }: { userId: string }) {
  const { db, remove } = useStore();
  const me = useMe();
  const c = useColors();
  const emp = employmentOf(db, userId);
  const person = db.profiles.find((p) => p.id === userId);
  const isMe = userId === me.id;
  const t = today();
  const year = t.slice(0, 4);

  if (!emp) {
    return (
      <>
        <EmptyState
          icon="time-outline"
          title="Noch kein Arbeitsvertrag hinterlegt"
          text={
            me.is_admin
              ? 'Hinterlege Wochenstunden und Arbeitstage, dann rechnet die App Soll, Ist und Urlaub automatisch.'
              : 'Die Praxisleitung muss zuerst deine Wochenstunden und Arbeitstage eintragen.'
          }
        />
        {me.is_admin && (
          <Button icon="create-outline" title="Vertrag anlegen" onPress={() => router.push({ pathname: '/hours/contract', params: { userId } })} />
        )}
        <Button variant="secondary" icon="hand-left-outline" title="Verfügbarkeit" onPress={() => router.push({ pathname: '/availability', params: { userId } })} />
      </>
    );
  }

  const acc = accountSummary(db, userId)!;
  const balanceColor = acc.balance > 0.01 ? c.success : acc.balance < -0.01 ? c.danger : c.text;

  // Letzte 6 Wochen (nur ab Kontobeginn)
  const thisWeek = startOfWeek(t);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(thisWeek, -7 * i))
    .filter((mo) => addDays(mo, 6) >= emp.account_start)
    .map((mo) => {
      const until = addDays(mo, 6) < t ? addDays(mo, 6) : t;
      const s = accountSummary(db, userId, mo, until)!;
      return { mo, target: s.target, actual: s.worked + s.credited + s.adjustments, diff: s.balance - s.opening };
    });

  const plannedNow = plannedWeekHours(db, userId, t);
  const entitlement = vacationEntitlement(emp);
  const used = usedVacation(db, userId, year);
  const adjustments = db.time_adjustments
    .filter((a) => a.user_id === userId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const avails = [0, 1, 2, 3, 4, 5].map((d) => availabilityOf(db, userId, d));

  return (
    <>
      <Card style={{ alignItems: 'center', gap: 4 }}>
        <T variant="label">Arbeitszeitkonto</T>
        <T style={{ fontSize: 34, fontWeight: '800', color: balanceColor }}>{formatHours(acc.balance, true)}</T>
        <T variant="small">Stand heute · gezählt ab {formatDate(emp.account_start)}</T>
        <Pill label={contractLabel(emp)} color={c.info} icon="document-text-outline" />
      </Card>

      <Card>
        {acc.opening !== 0 && <Line label="Übertrag" value={formatHours(acc.opening, true)} />}
        <Line label="Gearbeitet laut Dienstplan" value={formatHours(acc.worked)} />
        <Line label="Urlaub, Krankheit, Fortbildung" value={formatHours(acc.credited)} />
        {acc.adjustments !== 0 && <Line label="Korrekturen" value={formatHours(acc.adjustments, true)} />}
        <Line label="Soll (Vertrag)" value={`− ${formatHours(acc.target)}`} />
        <View style={{ height: 1, backgroundColor: c.border }} />
        <Line label="Saldo" value={formatHours(acc.balance, true)} strong />
        <T variant="small">
          Gezählt werden die Dienste aus dem Dienstplan nach Abzug der Pausen. Weicht ein Tag davon ab (Feiertag, länger
          geblieben, früher gegangen), bucht die Praxisleitung eine Korrektur.
        </T>
      </Card>

      <Card>
        <RowBetween>
          <T variant="heading">Diese Woche</T>
          <T style={{ fontWeight: '700' }}>
            {formatHours(plannedNow)} von {formatHours(emp.weekly_hours)} geplant
          </T>
        </RowBetween>
        {weeks.length > 0 && (
          <View style={{ gap: 6, marginTop: 4 }}>
            <RowBetween>
              <T variant="label" style={{ flex: 1 }}>Woche</T>
              <T variant="label" style={{ width: 64, textAlign: 'right' }}>Soll</T>
              <T variant="label" style={{ width: 64, textAlign: 'right' }}>Ist</T>
              <T variant="label" style={{ width: 70, textAlign: 'right' }}>+/−</T>
            </RowBetween>
            {weeks.map((w) => (
              <RowBetween key={w.mo}>
                <T style={{ flex: 1 }}>
                  KW {isoWeek(w.mo)}
                  {w.mo === thisWeek ? ' (bis heute)' : ''}
                </T>
                <T variant="muted" style={{ width: 64, textAlign: 'right' }}>{formatHours(w.target)}</T>
                <T variant="muted" style={{ width: 64, textAlign: 'right' }}>{formatHours(w.actual)}</T>
                <T
                  style={{ width: 70, textAlign: 'right', fontWeight: '700', color: w.diff > 0.01 ? c.success : w.diff < -0.01 ? c.danger : c.text }}>
                  {formatHours(w.diff, true)}
                </T>
              </RowBetween>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <T variant="heading">Urlaub {year}</T>
        <Line label="Anspruch" value={`${entitlement} Tage${emp.vacation_days == null ? ' (anteilig)' : ''}`} />
        <Line label="Genommen oder beantragt" value={`${used} Tage`} />
        <Line label="Resturlaub" value={`${entitlement - used} Tage`} strong />
        {emp.vacation_days == null && emp.work_days.length !== 5 && (
          <T variant="small">
            Bei {emp.work_days.length} Arbeitstagen pro Woche zählt ein Urlaubstag nur an diesen Tagen. Der Anspruch ist
            entsprechend umgerechnet.
          </T>
        )}
      </Card>

      <SectionHeader
        title="Verfügbarkeit"
        action={
          isMe || me.is_admin ? (
            <Button small variant="ghost" icon="create-outline" title="Ändern" onPress={() => router.push({ pathname: '/availability', params: { userId } })} />
          ) : undefined
        }
      />
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {avails.map((a, d) => (
          <Pill
            key={d}
            label={`${WEEKDAY_SHORT[d]} ${availabilityLabel(a)}`}
            color={!a ? c.success : a.start_time ? c.warning : c.textSecondary}
          />
        ))}
      </Card>

      <SectionHeader
        title="Korrekturen"
        action={
          me.is_admin ? (
            <Button small variant="ghost" icon="add" title="Buchen" onPress={() => router.push({ pathname: '/hours/adjust', params: { userId } })} />
          ) : undefined
        }
      />
      {adjustments.length === 0 && <T variant="muted">Keine Korrekturen gebucht.</T>}
      {adjustments.map((a) => (
        <Card key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '600' }}>{a.note || 'Korrektur'}</T>
            <T variant="small">
              {formatDate(a.date)} · gebucht von {db.profiles.find((p) => p.id === a.created_by)?.name ?? '?'}
            </T>
          </View>
          <T style={{ fontWeight: '800', color: a.hours >= 0 ? c.success : c.danger }}>{formatHours(a.hours, true)}</T>
          {me.is_admin && (
            <IconButton
              icon="trash-outline"
              label="Korrektur löschen"
              color={c.textSecondary}
              onPress={() => confirm('Korrektur löschen?', `${a.note} (${formatHours(a.hours, true)})`, () => remove('time_adjustments', a.id), 'Löschen')}
            />
          )}
        </Card>
      ))}

      {me.is_admin && (
        <Button
          variant="secondary"
          icon="document-text-outline"
          title={person ? `Vertrag von ${firstName(person.name)} bearbeiten` : 'Vertrag bearbeiten'}
          onPress={() => router.push({ pathname: '/hours/contract', params: { userId } })}
        />
      )}
    </>
  );
}

export const shiftNet = (s: Shift) => formatHours(shiftHours(s));
