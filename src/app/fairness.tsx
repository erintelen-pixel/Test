import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Card, Pill, RowBetween, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { addDays, formatDate, startOfWeek, today } from '@/lib/dates';
import { useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import { availabilityOf, availabilitySummary, employmentOf, fairness, LATE_FROM, workDaysOf, type FairnessRow } from '@/lib/worktime';

type Period = '4w' | 'quarter' | 'year';
type Metric = 'late' | 'saturday' | 'emergency';

const PERIOD_DAYS: Record<Period, number> = { '4w': 28, quarter: 91, year: 365 };
const METRIC_LABEL: Record<Metric, string> = {
  late: `Spätdienste (Ende ab ${LATE_FROM.replace(':00', '')} Uhr)`,
  saturday: 'Samstage',
  emergency: 'Notdienste',
};

/**
 * Transparente Verteilung der unbeliebten Dienste. Für alle sichtbar, damit niemand das Gefühl hat,
 * immer die Spätdienste abzubekommen. Wer laut Verfügbarkeit gar nicht kann, wird gesondert ausgewiesen.
 */
export default function Fairness() {
  const { db } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const [period, setPeriod] = useState<Period>('quarter');
  const [metric, setMetric] = useState<Metric>('late');

  const t = today();
  const to = addDays(startOfWeek(t), 13); // inkl. der bereits geplanten nächsten Woche
  const from = addDays(t, -PERIOD_DAYS[period]);
  const rows = fairness(db, from, to);

  // Wer kann diese Art Dienst laut Verfügbarkeit grundsätzlich nicht übernehmen?
  // Betrachtet werden nur die vertraglichen Arbeitstage der Person.
  const excluded = (r: FairnessRow) => {
    const workDays = workDaysOf(employmentOf(db, r.user_id));
    if (metric === 'late')
      return workDays.every((d) => {
        const a = availabilityOf(db, r.user_id, d);
        return a && (!a.end_time || a.end_time < LATE_FROM);
      });
    if (metric === 'saturday') {
      const sa = availabilityOf(db, r.user_id, 5);
      return !workDays.includes(5) || (!!sa && !sa.start_time);
    }
    return false;
  };

  const eligible = rows.filter((r) => r.shifts > 0 && !excluded(r));
  const others = rows.filter((r) => r.shifts > 0 && excluded(r));
  const avg = eligible.length ? eligible.reduce((n, r) => n + r[metric], 0) / eligible.length : 0;
  const max = Math.max(1, ...eligible.map((r) => r[metric]));
  const sorted = [...eligible].sort((a, b) => b[metric] - a[metric] || b.shifts - a.shifts);

  return (
    <Screen>
      <Segmented
        value={metric}
        onChange={setMetric}
        options={[
          { value: 'late', label: 'Spätdienste' },
          { value: 'saturday', label: 'Samstage' },
          { value: 'emergency', label: 'Notdienste' },
        ]}
      />
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: '4w', label: '4 Wochen' },
          { value: 'quarter', label: 'Quartal' },
          { value: 'year', label: 'Jahr' },
        ]}
      />
      <Card>
        <T variant="heading">{METRIC_LABEL[metric]}</T>
        <T variant="small">
          {formatDate(from)} bis {formatDate(to)} (inkl. bereits geplanter Dienste) · Durchschnitt{' '}
          {avg.toLocaleString('de-DE', { maximumFractionDigits: 1 })} pro Person
        </T>
      </Card>

      {sorted.length === 0 && <T variant="muted">In diesem Zeitraum sind keine Dienste geplant.</T>}
      <Card style={{ gap: 12 }}>
        {sorted.map((r) => {
          const p = profiles.get(r.user_id);
          if (!p) return null;
          const v = r[metric];
          const high = eligible.length > 2 && v > avg * 1.5 && v - avg >= 2;
          return (
            <View key={r.user_id} style={{ gap: 4 }}>
              <RowBetween>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Avatar name={p.name} color={p.color} size={26} />
                  <T style={{ fontWeight: p.id === me.id ? '800' : '600', flex: 1 }} numberOfLines={1}>
                    {p.name}
                    {p.id === me.id ? ' (du)' : ''}
                  </T>
                </View>
                <T style={{ fontWeight: '800' }}>
                  {v} <T variant="small">von {r.shifts}</T>
                </T>
              </RowBetween>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.border, overflow: 'hidden' }}>
                <View style={{ width: `${(v / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: high ? c.warning : c.primary }} />
              </View>
              {high && <T variant="small" color={c.warning}>Deutlich über dem Durchschnitt</T>}
            </View>
          );
        })}
      </Card>

      {others.length > 0 && (
        <Card>
          <T variant="heading">Laut Verfügbarkeit ausgenommen</T>
          <T variant="small">
            Diese Kolleg:innen können solche Dienste laut Vertrag oder Verfügbarkeit (z. B. Kinderbetreuung) nicht übernehmen und
            zählen nicht in den Durchschnitt.
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {others.map((r) => (
              <Pill
                key={r.user_id}
                label={`${profiles.get(r.user_id)?.name ?? '?'} · ${
                  metric === 'saturday' ? 'arbeitet samstags nicht' : (availabilitySummary(db, r.user_id) ?? 'eingeschränkt')
                }`}
                color={c.textSecondary}
              />
            ))}
          </View>
        </Card>
      )}
      <T variant="small" style={{ textAlign: 'center' }}>
        Tipp: Wer mehr Spätdienste übernimmt, sollte dafür bei der Urlaubsplanung Vorrang bekommen oder einen Ausgleich
        erhalten. Das am besten im Team einmal festlegen und als Dokument in der App ablegen.
      </T>
    </Screen>
  );
}
