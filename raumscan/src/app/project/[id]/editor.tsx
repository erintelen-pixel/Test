import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import Editor from '@/components/editor/Editor';
import type { ExportFile } from '@/components/editor/exporters';
import type { Mode, PlanImage } from '@/components/editor/types';
import { useColors } from '@/hooks/use-colors';
import { useLatest } from '@/hooks/use-latest';
import { notify } from '@/lib/dialogs';
import { pickPlanImage, shareFile } from '@/lib/files';
import type { Project } from '@/lib/model';
import { useStore } from '@/lib/store';

export default function EditorScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: Mode }>();
  const store = useStore();
  const c = useColors();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [title, setTitle] = useState('Editor');

  const saveRef = useLatest(store.save);

  useEffect(() => {
    store.load(id).then((p) => {
      setProject(p);
      if (p) setTitle(p.name);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Stabile Callbacks: Der Editor ist eine DOM-Komponente (WebView auf dem iPhone).
  // Jede neue Prop wird über eine Brücke geschickt, deshalb das Element unten memoisieren.
  const onChange = useCallback(async (p: Project) => {
    await saveRef.current(p);
  }, [saveRef]);
  const onExport = useCallback(async (file: ExportFile) => {
    try {
      await shareFile(file);
    } catch (e) {
      notify('Export fehlgeschlagen', (e as Error).message);
    }
  }, []);
  const onImportPlan = useCallback(async (): Promise<PlanImage | null> => {
    try {
      return await pickPlanImage();
    } catch (e) {
      notify('Grundriss konnte nicht geladen werden', (e as Error).message);
      return null;
    }
  }, []);

  const editor = useMemo(
    () =>
      project ? (
        <Editor
          project={project}
          initialMode={mode ?? 'plan'}
          onChange={onChange}
          onExport={onExport}
          onImportPlan={onImportPlan}
          dom={{ style: { flex: 1 }, containerStyle: { flex: 1 }, scrollEnabled: false, bounces: false, overScrollMode: 'never' }}
        />
      ) : null,
    // nur beim Laden eines anderen Projekts neu erzeugen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project?.id],
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title }} />
      {project === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={c.primary} />
        </View>
      ) : project === null ? null : (
        <View style={{ flex: 1 }}>{editor}</View>
      )}
    </View>
  );
}
