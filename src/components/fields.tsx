import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { addDays, formatDate, parseGermanDate, today } from '@/lib/dates';
import type { Profile } from '@/lib/types';
import { useColors } from '@/hooks/use-colors';

import { Avatar, Input, T } from './ui';

/** Datumseingabe im Format TT.MM.JJJJ mit Schnellauswahl. */
export function DateField({
  label,
  value,
  onChange,
  optional,
}: {
  label: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  optional?: boolean;
}) {
  const c = useColors();
  const [text, setText] = useState(value ? formatDate(value) : '');
  const [invalid, setInvalid] = useState(false);
  const quick: { label: string; iso: string | null }[] = [
    { label: 'Heute', iso: today() },
    { label: 'Morgen', iso: addDays(today(), 1) },
    { label: '+1 Woche', iso: addDays(today(), 7) },
    { label: '+4 Wochen', iso: addDays(today(), 28) },
    ...(optional ? [{ label: 'Kein Datum', iso: null }] : []),
  ];
  const set = (iso: string | null) => {
    onChange(iso);
    setText(iso ? formatDate(iso) : '');
    setInvalid(false);
  };
  return (
    <View style={{ gap: 6 }}>
      <Input
        label={label}
        value={text}
        placeholder="TT.MM.JJJJ"
        keyboardType="numbers-and-punctuation"
        onChangeText={(t) => {
          setText(t);
          if (!t.trim() && optional) {
            onChange(null);
            setInvalid(false);
            return;
          }
          const iso = parseGermanDate(t);
          setInvalid(!iso);
          if (iso) onChange(iso);
        }}
        style={invalid ? { borderColor: c.danger } : undefined}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {quick.map((q) => (
          <Pressable
            key={q.label}
            onPress={() => set(q.iso)}
            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.primarySoft }}>
            <Text style={{ color: c.primary, fontSize: 12, fontWeight: '700' }}>{q.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Auswahl von Teammitgliedern (einzeln oder mehrfach). */
export function PeoplePicker({
  label,
  people,
  selected,
  onToggle,
}: {
  label: string;
  people: Profile[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{label}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {people.map((p) => {
          const active = selected.includes(p.id);
          return (
            <Pressable
              key={p.id}
              onPress={() => onToggle(p.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingLeft: 4,
                paddingRight: 10,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: active ? c.primary : c.border,
                backgroundColor: active ? c.primarySoft : c.card,
              }}>
              <Avatar name={p.name} color={p.color} size={24} />
              <Text style={{ color: active ? c.primary : c.text, fontWeight: active ? '700' : '500', fontSize: 13 }}>
                {p.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function confirm(title: string, message: string, onOk: () => void, okLabel = 'OK') {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}
