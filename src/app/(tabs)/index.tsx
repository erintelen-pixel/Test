import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Ionicons, Pill, RowBetween, Screen, SectionHeader, T, type IconName } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useColors } from '@/hooks/use-colors';
import { formatRelative, fromISODate, today } from '@/lib/dates';
import { useAbsentToday, useBadges, useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import { accountSummary, formatHours } from '@/lib/worktime';

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  return 'Guten Abend';
}

export default function Dashboard() {
  const { db } = useStore();
  const me = useMe();
  const c = useColors();
  const badges = useBadges();
  const profiles = useProfiles();
  const absent = useAbsentToday();
  const t = today();

  const shiftsToday = db.shifts
    .filter((s) => s.date === t && !absent.some((a) => a.user_id === s.user_id))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const myShift = shiftsToday.find((s) => s.user_id === me.id);
  const myAccount = accountSummary(db, me.id);

  const readNews = new Set(db.news_reads.filter((r) => r.user_id === me.id).map((r) => r.news_id));
  const importantNews = db.news
    .filter((n) => n.requires_confirmation && !readNews.has(n.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 3);

  const myTasks = db.tasks
    .filter((x) => !x.done && (x.assignee_id === me.id || !x.assignee_id))
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
    .slice(0, 4);

  const dateLabel = fromISODate(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <T variant="muted">{dateLabel}</T>
        <T variant="title">
          {greeting()}, {me.name.replace(/^(Dr\.\s*)/, '').split(' ')[0]}!
        </T>
        <T variant="muted">
          {myShift
            ? `Dein Dienst heute: ${myShift.kind} · ${myShift.start_time}–${myShift.end_time} · ${myShift.area}`
            : 'Heute ist für dich kein Dienst eingetragen.'}
        </T>
        {myAccount && (
          <Pressable onPress={() => router.push('/hours')} accessibilityRole="link">
            <T variant="muted">
              Arbeitszeitkonto:{' '}
              <T
                variant="muted"
                style={{ fontWeight: '700', color: myAccount.balance > 0.01 ? c.success : myAccount.balance < -0.01 ? c.danger : c.text }}>
                {formatHours(myAccount.balance, true)}
              </T>
            </T>
          </Pressable>
        )}
      </View>

      <View style={styles.stats}>
        <Stat icon="chatbubbles" label="Ungelesen" value={badges.chat} color={c.info} onPress={() => router.navigate('/chat')} />
        <Stat icon="checkbox" label="Aufgaben fällig" value={badges.tasks} color={c.warning} onPress={() => router.navigate('/tasks')} />
        <Stat icon="megaphone" label="Neue Beiträge" value={badges.news} color={c.primary} onPress={() => router.navigate('/news')} />
        {me.is_admin ? (
          <Stat icon="airplane" label="Offene Anträge" value={badges.approvals} color={c.danger} onPress={() => router.push('/absences')} />
        ) : (
          <Stat icon="document-text" label="Zu bestätigen" value={badges.docs} color={c.danger} onPress={() => router.push('/documents')} />
        )}
      </View>

      <View style={styles.quick}>
        <Quick icon="create-outline" label="Nachricht" onPress={() => router.navigate('/chat')} />
        <Quick icon="add-circle-outline" label="Aufgabe" onPress={() => router.push('/tasks/edit')} />
        <Quick icon="medkit-outline" label="Krank melden" onPress={() => router.push({ pathname: '/absences/new', params: { type: 'Krank' } })} />
        <Quick icon="calendar-outline" label="Dienstplan" onPress={() => router.push('/plan')} />
      </View>

      {importantNews.length > 0 && (
        <>
          <SectionHeader title="Bitte lesen & bestätigen" />
          {importantNews.map((n) => (
            <Card key={n.id} accent={c.danger} onPress={() => router.push(`/news/${n.id}`)}>
              <RowBetween>
                <Pill label={n.category} color={c.danger} icon="alert-circle" />
                <T variant="small">{formatRelative(n.created_at)}</T>
              </RowBetween>
              <T variant="heading">{n.title}</T>
              <T variant="muted" numberOfLines={2}>
                {n.body}
              </T>
            </Card>
          ))}
        </>
      )}

      <SectionHeader title={`Heute im Dienst (${shiftsToday.length})`} />
      <Card style={{ gap: 0, paddingVertical: Space.sm }}>
        {shiftsToday.length === 0 && <T variant="muted">Heute ist niemand eingeplant.</T>}
        {shiftsToday.map((s) => {
          const p = profiles.get(s.user_id);
          if (!p) return null;
          return (
            <View key={s.id} style={[styles.shiftRow, { borderBottomColor: c.border }]}>
              <Avatar name={p.name} color={p.color} size={32} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '600' }}>{p.name}</T>
                <T variant="small">{s.area}</T>
              </View>
              <T variant="small" style={{ fontWeight: '700' }}>
                {s.start_time}–{s.end_time}
              </T>
            </View>
          );
        })}
        {absent.length > 0 && (
          <View style={{ paddingTop: Space.sm }}>
            <T variant="small">
              Abwesend:{' '}
              {absent.map((a) => `${profiles.get(a.user_id)?.name ?? '?'} (${a.type})`).join(', ')}
            </T>
          </View>
        )}
      </Card>

      <SectionHeader
        title="Meine nächsten Aufgaben"
        action={
          <Pressable onPress={() => router.navigate('/tasks')}>
            <T variant="small" color={c.primary} style={{ fontWeight: '700' }}>
              Alle anzeigen
            </T>
          </Pressable>
        }
      />
      <Card style={{ gap: 0, paddingVertical: Space.sm }}>
        {myTasks.length === 0 && <T variant="muted">Alles erledigt – super! 🎉</T>}
        {myTasks.map((task) => (
          <Pressable
            key={task.id}
            onPress={() => router.push({ pathname: '/tasks/edit', params: { id: task.id } })}
            style={[styles.shiftRow, { borderBottomColor: c.border }]}>
            <Ionicons
              name={task.priority === 'hoch' ? 'alert-circle' : 'ellipse-outline'}
              size={20}
              color={task.priority === 'hoch' ? c.danger : c.textSecondary}
            />
            <T style={{ flex: 1 }} numberOfLines={1}>
              {task.title}
            </T>
            {task.due_date && (
              <T variant="small" color={task.due_date < t ? c.danger : undefined} style={{ fontWeight: '700' }}>
                {task.due_date < t ? 'überfällig' : task.due_date === t ? 'heute' : fromISODate(task.due_date).toLocaleDateString('de-DE')}
              </T>
            )}
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

function Stat({ icon, label, value, color, onPress }: { icon: IconName; label: string; value: number; color: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.stat, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.statIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <T style={{ fontSize: 24, fontWeight: '800' }}>{value}</T>
      <T variant="small">{label}</T>
    </Pressable>
  );
}

function Quick({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.quickItem, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.quickIcon, { backgroundColor: c.primarySoft }]}>
        <Ionicons name={icon} size={22} color={c.primary} />
      </View>
      <T variant="small" style={{ textAlign: 'center', fontWeight: '600' }}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, marginTop: Space.sm },
  stat: { flexGrow: 1, flexBasis: 140, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: Space.md, gap: 2 },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  quick: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Space.sm },
  quickItem: { flex: 1, alignItems: 'center', gap: 6 },
  quickIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  shiftRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
