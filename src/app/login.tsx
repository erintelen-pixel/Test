import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { notifyError, useStore } from '@/lib/store';
import { PRACTICE_NAME } from '@/lib/config';
import type { RoleTitle } from '@/lib/types';
import { Avatar, Button, Card, ChipSelect, Gap, Input, Ionicons, T } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useColors } from '@/hooks/use-colors';

const ROLES: RoleTitle[] = [
  'Zahnärztin/Zahnarzt',
  'Praxismanagement',
  'ZFA',
  'ZMP / Prophylaxe',
  'ZMV / Verwaltung',
  'Rezeption',
  'Auszubildende/r',
  'Zahntechnik',
];

export default function Login() {
  const { backend } = useStore();
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={[styles.logo, { backgroundColor: c.primary }]}>
              <Ionicons name="happy-outline" size={34} color="#fff" />
            </View>
            <T variant="title">PraxisFunk</T>
            <T variant="muted" style={{ textAlign: 'center' }}>
              Die Team-App für {PRACTICE_NAME}
            </T>
          </View>
          {backend.mode === 'demo' ? <DemoLogin /> : <EmailLogin />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function DemoLogin() {
  const { db, signIn } = useStore();
  const c = useColors();
  return (
    <Card>
      <T variant="heading">Demo-Modus</T>
      <T variant="muted">
        Wähle ein Teammitglied, um die App aus dessen Sicht zu testen. Tipp: Öffne im Browser einen zweiten Tab mit einer
        anderen Person, um den Chat live auszuprobieren.
      </T>
      <Gap size={Space.sm} />
      {db.profiles.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => signIn(p.id).catch((e: Error) => notifyError(e.message))}
          style={({ pressed }) => [styles.person, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
          <Avatar name={p.name} color={p.color} />
          <View style={{ flex: 1 }}>
            <T variant="heading" style={{ fontSize: 15 }}>
              {p.name}
            </T>
            <T variant="small">
              {p.role_title}
              {p.is_admin ? ' · Admin' : ''}
            </T>
          </View>
          <Ionicons name="log-in-outline" size={20} color={c.primary} />
        </Pressable>
      ))}
    </Card>
  );
}

function EmailLogin() {
  const { signIn, signUp } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<RoleTitle>('ZFA');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setInfo(null);
    try {
      if (mode === 'login') await signIn(email.trim(), password);
      else {
        if (!name.trim()) throw new Error('Bitte gib deinen Namen ein.');
        const loggedIn = await signUp({ name: name.trim(), email: email.trim(), password, role_title: role });
        if (!loggedIn) setInfo('Fast geschafft! Bitte bestätige die E-Mail, die wir dir geschickt haben, und melde dich dann an.');
      }
    } catch (e) {
      notifyError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: Space.md }}>
      <T variant="heading">{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</T>
      {mode === 'register' && <Input label="Name" value={name} onChangeText={setName} placeholder="Vorname Nachname" />}
      <Input
        label="E-Mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        placeholder="name@praxis.de"
      />
      <Input
        label="Passwort"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        onSubmitEditing={submit}
      />
      {mode === 'register' && <ChipSelect label="Funktion in der Praxis" options={ROLES} value={role} onChange={setRole} />}
      {info && <T variant="muted">{info}</T>}
      <Button title={mode === 'login' ? 'Anmelden' : 'Registrieren'} onPress={submit} loading={busy} />
      <Button
        variant="ghost"
        title={mode === 'login' ? 'Neu im Team? Konto erstellen' : 'Ich habe schon ein Konto'}
        onPress={() => setMode(mode === 'login' ? 'register' : 'login')}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: Space.lg, gap: Space.xl, width: '100%', maxWidth: 520, alignSelf: 'center', paddingVertical: 48 },
  brand: { alignItems: 'center', gap: Space.sm },
  logo: { width: 72, height: 72, borderRadius: Radius.xl, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: Radius.md, borderWidth: 1 },
});
