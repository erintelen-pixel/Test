import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar, Button, Card, Input, Screen, T } from '@/components/ui';
import { useStore, useMe } from '@/lib/store';

const COLORS = ['#0E9F9A', '#3B82F6', '#8B5CF6', '#F59E0B', '#10B981', '#EC4899', '#EF4444', '#6366F1', '#64748B', '#14B8A6'];

export default function ProfileScreen() {
  const { update, backend, signOut } = useStore();
  const me = useMe();
  const [name, setName] = useState(me.name);
  const [status, setStatus] = useState(me.status ?? '');
  const [phone, setPhone] = useState(me.phone ?? '');
  const [color, setColor] = useState(me.color);

  const save = () => {
    update('profiles', me.id, { name: name.trim(), status: status.trim() || null, phone: phone.trim() || null, color });
    router.back();
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 6, marginVertical: 8 }}>
        <Avatar name={name || me.name} color={color} size={84} />
        <T variant="muted">
          {me.role_title}
          {me.is_admin ? ' · Admin' : ''}
        </T>
      </View>
      <Input label="Name" value={name} onChangeText={setName} />
      <Input label="Status / Zusatzfunktion" value={status} onChangeText={setStatus} placeholder="z. B. Hygienebeauftragte" />
      <Input label="Telefon (für Notfälle)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <T variant="label">Farbe</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {COLORS.map((col) => (
          <Pressable
            key={col}
            onPress={() => setColor(col)}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: col, borderWidth: color === col ? 3 : 0, borderColor: '#fff', outlineColor: col, outlineWidth: color === col ? 2 : 0 }}
          />
        ))}
      </View>
      <Button title="Speichern" icon="checkmark" onPress={save} disabled={!name.trim()} />
      <Card>
        <T variant="small">
          Modus: {backend.mode === 'demo' ? 'Demo (lokale Daten)' : 'Praxis-Server (Supabase)'}
        </T>
      </Card>
      <Button variant="ghost" icon="log-out-outline" title="Abmelden" onPress={() => void signOut()} />
    </Screen>
  );
}
