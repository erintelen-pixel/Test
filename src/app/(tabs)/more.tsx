import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { confirm } from '@/components/fields';
import { Avatar, Badge, Button, Card, Ionicons, ListItem, Screen, SectionHeader, T, type IconName } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { useBadges } from '@/lib/selectors';
import { useMe, useStore } from '@/lib/store';

export default function More() {
  const { backend, signOut, resetDemo } = useStore();
  const me = useMe();
  const badges = useBadges();
  const c = useColors();

  const entries: { icon: IconName; title: string; subtitle: string; href: Href; badge?: number }[] = [
    { icon: 'calendar', title: 'Dienstplan', subtitle: 'Wer arbeitet wann und wo?', href: '/plan' },
    { icon: 'swap-horizontal', title: 'Schichttausch', subtitle: me.is_admin ? 'Tausche bestätigen' : 'Dienste tauschen oder abgeben', href: '/swaps', badge: badges.swaps },
    { icon: 'time', title: 'Arbeitszeitkonto', subtitle: me.is_admin ? 'Verträge, Plus-/Minusstunden, Feiertage' : 'Soll, Ist, Plus-/Minusstunden', href: '/hours' },
    { icon: 'hand-left', title: 'Meine Verfügbarkeit', subtitle: 'Wann kannst du arbeiten?', href: '/availability' },
    { icon: 'stats-chart', title: 'Fairness im Dienstplan', subtitle: 'Wer hatte wie viele Spät- und Notdienste?', href: '/fairness' },
    { icon: 'airplane', title: 'Urlaub & Abwesenheit', subtitle: me.is_admin ? 'Anträge prüfen, Teamkalender' : 'Urlaub beantragen, krank melden', href: '/absences', badge: badges.approvals },
    { icon: 'folder-open', title: 'Dokumente & QM', subtitle: 'Hygienepläne, Arbeitsanweisungen, Notfallplan', href: '/documents', badge: badges.docs },
    { icon: 'people', title: 'Team', subtitle: 'Kontakte & Funktionen', href: '/team' },
  ];

  return (
    <Screen>
      <Card onPress={() => router.push('/profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={me.name} color={me.color} size={52} />
        <View style={{ flex: 1 }}>
          <T variant="heading">{me.name}</T>
          <T variant="muted">
            {me.role_title}
            {me.is_admin ? ' · Admin' : ''}
          </T>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
      </Card>

      <SectionHeader title="Praxis" />
      <Card style={{ paddingVertical: 0 }}>
        {entries.map((e) => (
          <ListItem
            key={e.title}
            onPress={() => router.push(e.href)}
            left={
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={e.icon} size={20} color={c.primary} />
              </View>
            }
            title={e.title}
            subtitle={e.subtitle}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Badge count={e.badge ?? 0} />
                <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
              </View>
            }
          />
        ))}
      </Card>

      <SectionHeader title="Konto" />
      <Button variant="secondary" icon="log-out-outline" title="Abmelden" onPress={() => void signOut()} />
      {backend.mode === 'demo' && (
        <>
          <Button
            variant="ghost"
            icon="refresh"
            title="Demo-Daten zurücksetzen"
            onPress={() => confirm('Demo zurücksetzen?', 'Alle lokalen Änderungen gehen verloren.', () => void resetDemo(), 'Zurücksetzen')}
          />
          <T variant="small" style={{ textAlign: 'center' }}>
            Demo-Modus: Daten werden nur lokal auf diesem Gerät gespeichert. Für den Praxisbetrieb Supabase verbinden (siehe README).
          </T>
        </>
      )}
    </Screen>
  );
}
