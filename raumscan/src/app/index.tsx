import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, Stack, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Body, Button, Card, Field, IconButton, Row, Screen, Title } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { notify } from '@/lib/dialogs';
import { pickTextFile } from '@/lib/files';
import { fmtM2 } from '@/lib/geometry';
import { useStore } from '@/lib/store';

import { RoomScanner } from '../../modules/room-scanner';

export default function Projects() {
  const store = useStore();
  const c = useColors();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  const create = async () => {
    const p = await store.create(name || `Projekt ${store.projects.length + 1}`);
    setName('');
    setCreating(false);
    router.push({ pathname: '/project/[id]', params: { id: p.id } });
  };

  const importFile = async () => {
    try {
      const f = await pickTextFile();
      if (!f) return;
      const p = await store.importJson(f.text);
      router.push({ pathname: '/project/[id]', params: { id: p.id } });
    } catch (e) {
      notify('Import fehlgeschlagen', (e as Error).message);
    }
  };

  const canScan = RoomScanner.available && RoomScanner.isSupported();

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton
              icon={store.cloud.user ? 'cloud-done-outline' : 'cloud-outline'}
              label="Cloud-Sync"
              onPress={() => router.push('/account')}
            />
          ),
        }}
      />

      <Card>
        <Title>Räume vermessen, vergleichen, umplanen</Title>
        <Body secondary>
          {canScan
            ? 'Scanne Räume oder ein ganzes Haus mit dem LiDAR-Sensor, lege einen Grundriss darüber und bearbeite Wände und Einrichtung in 2D und 3D.'
            : Platform.OS === 'web'
              ? 'Web-Oberfläche: Projekte vom iPhone per Cloud-Sync oder Projektdatei öffnen, mit Grundrissen vergleichen und bearbeiten. Gescannt wird in der iPhone-App.'
              : 'Auf diesem Gerät ist kein LiDAR-Scan verfügbar. Du kannst Projekte öffnen, vergleichen und bearbeiten.'}
        </Body>
        {creating ? (
          <View style={{ gap: 10 }}>
            <Field label="Projektname" value={name} onChangeText={setName} placeholder="z. B. Wohnung Musterstraße" autoFocus onSubmitEditing={create} />
            <Row>
              <Button title="Anlegen" icon="checkmark" onPress={create} />
              <Button title="Abbrechen" variant="secondary" onPress={() => setCreating(false)} />
            </Row>
          </View>
        ) : (
          <Row>
            <Button title="Neues Projekt" icon="add" onPress={() => setCreating(true)} />
            <Button title="Projektdatei öffnen" icon="folder-open-outline" variant="secondary" onPress={importFile} />
            <Button
              title="Beispiel ansehen"
              icon="sparkles-outline"
              variant="secondary"
              onPress={async () => {
                const p = await store.openSample();
                router.push({ pathname: '/project/[id]', params: { id: p.id } });
              }}
            />
          </Row>
        )}
      </Card>

      {store.cloud.user && (
        <Row>
          <Ionicons name="cloud-done-outline" size={16} color={c.textSecondary} />
          <Text style={{ color: c.textSecondary, flex: 1 }}>
            {store.cloud.syncing ? 'Synchronisiere …' : `Angemeldet als ${store.cloud.user.email}`}
          </Text>
          <Pressable onPress={store.cloud.sync}>
            <Text style={{ color: c.primary, fontWeight: '600' }}>Jetzt abgleichen</Text>
          </Pressable>
        </Row>
      )}

      {store.projects.length === 0 ? (
        <Body secondary style={{ textAlign: 'center', marginTop: 24 } as never}>
          Noch keine Projekte.
        </Body>
      ) : (
        store.projects.map((p) => (
          <Link key={p.id} href={{ pathname: '/project/[id]', params: { id: p.id } }} asChild>
            <Pressable style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="cube-outline" size={24} color={c.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                    {p.rooms} {p.rooms === 1 ? 'Raum' : 'Räume'} · {fmtM2(p.area)} · {p.walls} Wände · {new Date(p.updatedAt).toLocaleDateString('de-DE')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
              </Card>
            </Pressable>
          </Link>
        ))
      )}
    </Screen>
  );
}
