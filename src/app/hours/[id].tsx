import { Stack, useLocalSearchParams } from 'expo-router';

import { AccountDetail } from '@/components/worktime';
import { Screen } from '@/components/ui';
import { useMe, useStore } from '@/lib/store';

export default function PersonHours() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useStore();
  const me = useMe();
  const person = db.profiles.find((p) => p.id === id);
  // Fremde Konten sehen nur Admins
  const userId = me.is_admin && id ? id : me.id;
  return (
    <Screen>
      <Stack.Screen options={{ title: person && userId === id ? person.name : 'Arbeitszeitkonto' }} />
      <AccountDetail userId={userId} />
    </Screen>
  );
}
