import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Body, Button, Card, Field, Row, Screen, Stat, Title } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { confirm, notify } from '@/lib/dialogs';
import { shareFile, shareUri } from '@/lib/files';
import { fmtM, fmtM2, polygonArea, projectArea, wallLength } from '@/lib/geometry';
import type { Project } from '@/lib/model';
import { addScanToProject } from '@/lib/roomplan';
import { useStore } from '@/lib/store';

import { RoomScanner } from '../../../../modules/room-scanner';

function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const c = useColors();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [scanning, setScanning] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');

  // Beim Zurückkommen aus dem Editor neu laden
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      store.load(id).then((p) => alive && setProject(p));
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]),
  );

  if (project === undefined)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  if (project === null)
    return (
      <Screen>
        <Body>Projekt nicht gefunden.</Body>
        <Button title="Zur Übersicht" onPress={() => router.replace('/')} />
      </Screen>
    );

  const update = async (p: Project) => {
    setProject(p);
    await store.save(p);
  };

  const scan = async () => {
    setScanning(true);
    try {
      const result = await RoomScanner.startCapture({ multiRoom: true });
      if (!result) return;
      const next = addScanToProject(project, result);
      await update(next);
      const added = next.walls.length - project.walls.length;
      if (project.walls.length && added) {
        notify(
          'Scan hinzugefügt',
          'Der neue Scan hat ein eigenes Koordinatensystem. Im Editor kannst du ihn unter „Scans“ auswählen und an die übrigen Räume anlegen.',
        );
      }
      router.push({ pathname: '/project/[id]/editor', params: { id: project.id, mode: 'plan' } });
    } catch (e) {
      notify('Scan fehlgeschlagen', (e as Error).message);
    } finally {
      setScanning(false);
    }
  };

  const scanState = RoomScanner.available
    ? RoomScanner.isSupported()
      ? 'ok'
      : 'nolidar'
    : Platform.OS === 'web'
      ? 'web'
      : 'nomodule';

  const openEditor = (mode: 'plan' | '3d' | 'compare') => router.push({ pathname: '/project/[id]/editor', params: { id: project.id, mode } });

  return (
    <Screen>
      <Stack.Screen options={{ title: project.name }} />

      <Card>
        {renaming ? (
          <View style={{ gap: 8 }}>
            <Field label="Projektname" value={name} onChangeText={setName} autoFocus />
            <Row>
              <Button
                title="Speichern"
                onPress={async () => {
                  await update({ ...project, name: name.trim() || project.name, updatedAt: new Date().toISOString() });
                  setRenaming(false);
                }}
              />
              <Button title="Abbrechen" variant="secondary" onPress={() => setRenaming(false)} />
            </Row>
          </View>
        ) : (
          <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <Text style={{ fontSize: 22, fontWeight: '700', color: c.text, flex: 1 }} numberOfLines={2}>
              {project.name}
            </Text>
            <Button
              title="Umbenennen"
              variant="secondary"
              onPress={() => {
                setName(project.name);
                setRenaming(true);
              }}
            />
          </Row>
        )}
        <Row style={{ marginTop: 8 }}>
          <Stat label="Räume" value={String(project.rooms.length)} />
          <Stat label="Fläche" value={fmtM2(projectArea(project))} />
          <Stat label="Wände" value={`${project.walls.length} · ${fmtM(project.walls.reduce((s, w) => s + wallLength(w), 0))}`} />
          <Stat label="Türen / Fenster" value={`${project.openings.filter((o) => o.type === 'door').length} / ${project.openings.filter((o) => o.type === 'window').length}`} />
        </Row>
      </Card>

      <Card>
        <Title>Vermessen</Title>
        {scanState === 'ok' && (
          <>
            <Body secondary>
              Langsam durch den Raum gehen und Wände, Ecken, Türen, Fenster und Möbel abfilmen. Nach jedem Raum „Raum abschließen“, dann „Weiterer Raum“ oder
              „Übernehmen“. Mehrere Räume eines Durchgangs werden automatisch zu einem Grundriss zusammengesetzt.
            </Body>
            <Button title={project.walls.length ? 'Weitere Räume scannen' : 'Räume scannen (LiDAR)'} icon="scan-outline" onPress={scan} busy={scanning} />
          </>
        )}
        {scanState === 'web' && <Body secondary>Gescannt wird in der iPhone-App. Hier kannst du das Projekt bearbeiten, vergleichen und exportieren.</Body>}
        {scanState === 'nomodule' && (
          <Body secondary>
            Der LiDAR-Scan braucht den eigenen iOS-Build der App (nicht Expo Go). Anleitung: README, Abschnitt „Auf das iPhone bringen“.
          </Body>
        )}
        {scanState === 'nolidar' && <Body secondary>Dieses Gerät hat keinen LiDAR-Sensor (nötig: iPhone Pro ab 12 oder iPad Pro).</Body>}
        <Button title="Grundriss von Hand zeichnen" icon="create-outline" variant="secondary" onPress={() => openEditor('plan')} />
      </Card>

      <Card>
        <Title>Bearbeiten & vergleichen</Title>
        <Row>
          <Button title="2D-Plan" icon="grid-outline" onPress={() => openEditor('plan')} style={{ flexGrow: 1 }} />
          <Button title="3D" icon="cube-outline" onPress={() => openEditor('3d')} style={{ flexGrow: 1 }} />
          <Button title="Mit Grundriss vergleichen" icon="git-compare-outline" onPress={() => openEditor('compare')} style={{ flexGrow: 1 }} />
        </Row>
        {project.plan && (
          <Body secondary>
            Grundriss: {project.plan.name} {project.plan.calibrated ? '(kalibriert)' : '(noch nicht kalibriert)'} · {project.plan.refLines.length} Soll-Wände
          </Body>
        )}
      </Card>

      {project.rooms.length > 0 && (
        <Card>
          <Title>Räume</Title>
          {project.rooms.map((r) => (
            <Row key={r.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
              <Text style={{ color: c.text, fontSize: 15 }}>{r.name}</Text>
              <Text style={{ color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{fmtM2(polygonArea(r.polygon))}</Text>
            </Row>
          ))}
        </Card>
      )}

      <Card>
        <Title>Exportieren & teilen</Title>
        <Body secondary>Weitere Formate (GLB, OBJ, SVG-Grundriss) im Editor über das Download-Symbol.</Body>
        <Row>
          <Button
            title="Projektdatei (JSON)"
            icon="share-outline"
            variant="secondary"
            onPress={() =>
              shareFile({ name: `${project.name.replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim() || 'raumscan'}.raumscan.json`, mime: 'application/json', base64: toBase64(JSON.stringify(project)) }).catch((e) =>
                notify('Teilen fehlgeschlagen', (e as Error).message),
              )
            }
          />
          {Platform.OS !== 'web' &&
            project.scans
              .filter((s) => s.usdzUri)
              .map((s) => (
                <Button
                  key={s.id}
                  title={`${s.name} (USDZ)`}
                  icon="cube-outline"
                  variant="secondary"
                  onPress={() => shareUri(s.usdzUri!, 'model/vnd.usdz+zip').catch((e) => notify('Teilen fehlgeschlagen', (e as Error).message))}
                />
              ))}
        </Row>
      </Card>

      <Row>
        <Button
          title="Duplizieren"
          icon="copy-outline"
          variant="secondary"
          onPress={async () => {
            const copy = await store.duplicate(project.id);
            if (copy) router.replace({ pathname: '/project/[id]', params: { id: copy.id } });
          }}
        />
        <Button
          title="Projekt löschen"
          icon="trash-outline"
          variant="danger"
          onPress={async () => {
            if (await confirm('Projekt löschen?', `„${project.name}“ wird ${store.cloud.user ? 'auf allen Geräten ' : ''}gelöscht.`, 'Löschen', true)) {
              await store.remove(project.id);
              router.replace('/');
            }
          }}
        />
      </Row>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="time-outline" size={14} color={c.textSecondary} />
        <Text style={{ color: c.textSecondary, fontSize: 12 }}>Zuletzt geändert: {new Date(project.updatedAt).toLocaleString('de-DE')}</Text>
      </View>
    </Screen>
  );
}
