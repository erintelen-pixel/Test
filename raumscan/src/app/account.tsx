import { useState } from 'react';
import { Text } from 'react-native';

import { Body, Button, Card, Field, Row, Screen, Title } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { signIn, signOut, signUp } from '@/lib/cloud';
import { useStore } from '@/lib/store';

export default function Account() {
  const { cloud } = useStore();
  const c = useColors();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!cloud.configured) {
    return (
      <Screen>
        <Card>
          <Title>Cloud-Sync ist nicht eingerichtet</Title>
          <Body secondary>
            Die App arbeitet gerade nur lokal. Projekte kannst du trotzdem zwischen iPhone und Browser austauschen: In der Projektübersicht „Projektdatei (JSON)“
            teilen (AirDrop, iCloud Drive, Mail) und im Browser über „Projektdatei öffnen“ laden.
          </Body>
          <Body secondary>
            Für automatischen Abgleich: kostenloses Supabase-Projekt anlegen, supabase/schema.sql ausführen und EXPO_PUBLIC_SUPABASE_URL sowie
            EXPO_PUBLIC_SUPABASE_ANON_KEY in die Datei .env eintragen (siehe README).
          </Body>
        </Card>
      </Screen>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (cloud.user) {
    return (
      <Screen>
        <Card>
          <Title>Angemeldet</Title>
          <Body>{cloud.user.email}</Body>
          <Body secondary>
            Änderungen werden automatisch hochgeladen. Beim Start und mit „Jetzt abgleichen“ werden neuere Fassungen von anderen Geräten geladen.
          </Body>
          {cloud.lastSync && <Body secondary>Letzter Abgleich: {new Date(cloud.lastSync).toLocaleString('de-DE')}</Body>}
          {cloud.error && <Text style={{ color: c.danger }}>{cloud.error}</Text>}
          <Row>
            <Button title="Jetzt abgleichen" icon="sync-outline" onPress={cloud.sync} busy={cloud.syncing} />
            <Button title="Abmelden" variant="secondary" onPress={() => run(signOut)} />
          </Row>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Title>Anmelden</Title>
        <Body secondary>Mit demselben Konto auf iPhone und im Browser anmelden, dann sind deine Projekte überall verfügbar.</Body>
        <Field label="E-Mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Passwort" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        {msg && <Text style={{ color: c.danger }}>{msg}</Text>}
        <Row>
          <Button title="Anmelden" onPress={() => run(() => signIn(email.trim(), password))} busy={busy} disabled={!email || !password} />
          <Button
            title="Registrieren"
            variant="secondary"
            disabled={!email || password.length < 6 || busy}
            onPress={() =>
              run(async () => {
                const r = await signUp(email.trim(), password);
                if (r.needsConfirmation) setMsg('Bitte bestätige deine E-Mail-Adresse über den Link, den Supabase dir geschickt hat, und melde dich dann an.');
              })
            }
          />
        </Row>
      </Card>
    </Screen>
  );
}
