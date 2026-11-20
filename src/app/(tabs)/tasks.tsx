import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, EmptyState, Fab, Ionicons, Pill, Screen, Segmented, T } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { formatShortDate, now, today } from '@/lib/dates';
import { PRIORITY_COLORS } from '@/lib/labels';
import { firstName, useProfiles } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

type Filter = 'mine' | 'team' | 'done';

export default function Tasks() {
  const { db, update } = useStore();
  const me = useMe();
  const c = useColors();
  const profiles = useProfiles();
  const [filter, setFilter] = useState<Filter>('mine');
  const t = today();

  const isMine = (x: Task) => x.assignee_id === me.id || !x.assignee_id;
  const lists: Record<Filter, Task[]> = {
    mine: db.tasks.filter((x) => !x.done && isMine(x)),
    team: db.tasks.filter((x) => !x.done),
    done: db.tasks.filter((x) => x.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')),
  };
  const items =
    filter === 'done'
      ? lists.done.slice(0, 50)
      : lists[filter].sort(
          (a, b) =>
            (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
            ['hoch', 'normal', 'niedrig'].indexOf(a.priority) - ['hoch', 'normal', 'niedrig'].indexOf(b.priority),
        );

  const toggle = (x: Task) =>
    update('tasks', x.id, x.done ? { done: false, done_by: null, done_at: null } : { done: true, done_by: me.id, done_at: now() });

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'mine', label: 'Meine', badge: lists.mine.length },
            { value: 'team', label: 'Ganzes Team' },
            { value: 'done', label: 'Erledigt' },
          ]}
        />
        {items.length === 0 && (
          <EmptyState icon="checkmark-done-circle-outline" title={filter === 'done' ? 'Noch nichts erledigt' : 'Keine offenen Aufgaben'} />
        )}
        {items.map((x) => {
          const assignee = x.assignee_id ? profiles.get(x.assignee_id) : null;
          const overdue = !x.done && x.due_date && x.due_date < t;
          return (
            <Card key={x.id} style={styles.row} onPress={() => router.push({ pathname: '/tasks/edit', params: { id: x.id } })}>
              <Pressable hitSlop={10} onPress={() => toggle(x)} accessibilityLabel={x.done ? 'Wieder öffnen' : 'Erledigt'}>
                <Ionicons name={x.done ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={x.done ? c.success : c.textSecondary} />
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <T variant="heading" style={[{ fontSize: 15 }, x.done && { textDecorationLine: 'line-through', color: c.textSecondary }]}>
                  {x.title}
                </T>
                <View style={styles.meta}>
                  {x.priority === 'hoch' && !x.done && <Pill label="Hoch" color={PRIORITY_COLORS.hoch} icon="flag" />}
                  <Pill label={x.category} color={c.textSecondary} />
                  {x.due_date && !x.done && (
                    <Pill
                      label={overdue ? `überfällig (${formatShortDate(x.due_date)})` : x.due_date === t ? 'heute' : formatShortDate(x.due_date)}
                      color={overdue ? c.danger : c.info}
                      icon="calendar-outline"
                    />
                  )}
                  {x.done && x.done_by && (
                    <T variant="small">
                      erledigt von {firstName(profiles.get(x.done_by)?.name ?? '?')}
                    </T>
                  )}
                </View>
              </View>
              {assignee ? (
                <Avatar name={assignee.name} color={assignee.color} size={30} />
              ) : (
                <View style={[styles.team, { backgroundColor: c.primarySoft }]}>
                  <Ionicons name="people" size={16} color={c.primary} />
                </View>
              )}
            </Card>
          );
        })}
      </Screen>
      <Fab label="Aufgabe" onPress={() => router.push('/tasks/edit')} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  team: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
