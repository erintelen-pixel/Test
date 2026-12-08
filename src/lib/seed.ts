import { addDays, startOfWeek, today } from './dates';
import { SHIFT_BREAKS } from './labels';
import type { Availability, DB, Employment, Profile, Shift } from './types';

/** Demo-Daten (relativ zum heutigen Datum), damit die App sofort ausprobiert werden kann. */
export function createSeed(): DB {
  const t = today();
  const ts = (daysAgo: number, h: number, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const profiles: Profile[] = [
    { id: 'u-berger', name: 'Dr. Anna Berger', role_title: 'Zahnärztin/Zahnarzt', is_admin: true, color: '#0E9F9A', phone: '0171 1234567', status: 'Praxisinhaberin', created_at: ts(400, 8) },
    { id: 'u-weber', name: 'Dr. Jonas Weber', role_title: 'Zahnärztin/Zahnarzt', is_admin: false, color: '#3B82F6', status: 'Implantologie', created_at: ts(300, 8) },
    { id: 'u-krueger', name: 'Sabine Krüger', role_title: 'Praxismanagement', is_admin: true, color: '#8B5CF6', phone: '0172 7654321', status: 'QM-Beauftragte', created_at: ts(380, 8) },
    { id: 'u-hoffmann', name: 'Lena Hoffmann', role_title: 'ZFA', is_admin: false, color: '#F59E0B', status: 'Hygienebeauftragte', created_at: ts(200, 8) },
    { id: 'u-yilmaz', name: 'Mehmet Yılmaz', role_title: 'ZMP / Prophylaxe', is_admin: false, color: '#10B981', created_at: ts(150, 8) },
    { id: 'u-schneider', name: 'Julia Schneider', role_title: 'Rezeption', is_admin: false, color: '#EC4899', created_at: ts(120, 8) },
    { id: 'u-becker', name: 'Tim Becker', role_title: 'Auszubildende/r', is_admin: false, color: '#EF4444', status: '2. Lehrjahr', created_at: ts(90, 8) },
    { id: 'u-wolf', name: 'Katrin Wolf', role_title: 'ZMV / Verwaltung', is_admin: false, color: '#6366F1', status: 'Abrechnung', created_at: ts(250, 8) },
  ];
  const all = profiles.map((p) => p.id);

  const shifts: Shift[] = [];
  const week = startOfWeek(t);
  const plan: Record<string, { kind: Shift['kind']; area: string }> = {
    'u-berger': { kind: 'Ganztags', area: 'Behandlungszimmer 1' },
    'u-weber': { kind: 'Spät', area: 'Behandlungszimmer 2' },
    'u-hoffmann': { kind: 'Früh', area: 'Behandlungszimmer 1' },
    'u-yilmaz': { kind: 'Ganztags', area: 'Prophylaxe' },
    'u-schneider': { kind: 'Früh', area: 'Rezeption' },
    'u-becker': { kind: 'Spät', area: 'Steri / Aufbereitung' },
    'u-wolf': { kind: 'Früh', area: 'Verwaltung' },
    'u-krueger': { kind: 'Ganztags', area: 'Verwaltung' },
  };
  const times: Record<Shift['kind'], [string, string]> = {
    Früh: ['07:30', '13:30'],
    Spät: ['12:30', '19:00'],
    Ganztags: ['08:00', '17:00'],
    Notdienst: ['09:00', '12:00'],
    Berufsschule: ['08:00', '15:00'],
  };
  for (let w = 0; w < 2; w++) {
    for (let d = 0; d < 5; d++) {
      const date = addDays(week, w * 7 + d);
      for (const [user_id, p] of Object.entries(plan)) {
        let kind = p.kind;
        // Tim hat mittwochs Berufsschule, Früh/Spät wechseln wöchentlich
        // Julia und Katrin arbeiten wegen der Kinderbetreuung nur vormittags.
        const morningsOnly = user_id === 'u-schneider' || user_id === 'u-wolf';
        if (user_id === 'u-becker' && d === 2) kind = 'Berufsschule';
        else if (!morningsOnly && w === 1 && kind === 'Früh') kind = 'Spät';
        else if (!morningsOnly && w === 1 && kind === 'Spät') kind = 'Früh';
        if (user_id === 'u-weber' && d === 4) continue; // Freitag frei
        if (user_id === 'u-schneider' && d === 4) continue; // 4-Tage-Woche
        shifts.push({
          id: `s-${w}-${d}-${user_id}`,
          user_id,
          date,
          kind,
          start_time: times[kind][0],
          end_time: times[kind][1],
          break_minutes: SHIFT_BREAKS[kind],
          area: kind === 'Berufsschule' ? 'Berufsschule' : p.area,
          created_at: ts(10, 9),
        });
      }
    }
  }

  // Arbeitsverträge: Vollzeit 40 h, Teilzeit mit weniger Stunden bzw. Tagen
  const contract = (user_id: string, weekly_hours: number, work_days: number[], opening_balance = 0): Employment => ({
    id: user_id,
    user_id,
    weekly_hours,
    work_days,
    vacation_days: null,
    account_start: week,
    opening_balance,
    updated_at: ts(30, 9),
  });
  const employments: Employment[] = [
    contract('u-berger', 40, [0, 1, 2, 3, 4]),
    contract('u-weber', 24, [0, 1, 2, 3], 2),
    contract('u-krueger', 40, [0, 1, 2, 3, 4], 6.5),
    contract('u-hoffmann', 30, [0, 1, 2, 3, 4], 11.5),
    contract('u-yilmaz', 40, [0, 1, 2, 3, 4], -3),
    contract('u-schneider', 24, [0, 1, 2, 3], 1),
    contract('u-becker', 30, [0, 1, 2, 3, 4]),
    contract('u-wolf', 30, [0, 1, 2, 3, 4], -1.5),
  ];

  const avail = (user_id: string, weekday: number, start: string | null, end: string | null, note?: string): Availability => ({
    id: `${user_id}:${weekday}`,
    user_id,
    weekday,
    start_time: start,
    end_time: end,
    note: note ?? null,
    updated_at: ts(30, 9),
  });
  const availabilities: Availability[] = [
    ...[0, 1, 2, 3].map((d) => avail('u-schneider', d, '07:30', '13:30', 'Kita bis 14 Uhr')),
    avail('u-schneider', 4, null, null, 'Freitag frei'),
    ...[0, 1, 2, 3, 4].map((d) => avail('u-wolf', d, '07:30', '13:30', 'Schulkind, nachmittags Betreuung')),
    avail('u-weber', 4, null, null),
  ];

  return {
    profiles,
    employments,
    availabilities,
    time_adjustments: [
      { id: 'ta1', user_id: 'u-hoffmann', date: addDays(t, -1), hours: 1.5, note: 'Mehrarbeit: Schmerzpatient nach Feierabend', created_by: 'u-krueger', created_at: ts(1, 19) },
    ],
    shift_swaps: [
      { id: 'sw1', shift_id: 's-1-1-u-becker', requester_id: 'u-becker', target_id: null, taker_id: null, counter_shift_id: null, note: 'Arzttermin am Nachmittag', status: 'offen', created_at: ts(0, 8) },
      { id: 'sw2', shift_id: 's-1-3-u-weber', requester_id: 'u-weber', target_id: 'u-hoffmann', taker_id: 'u-hoffmann', counter_shift_id: 's-1-3-u-hoffmann', note: 'Elternabend', status: 'angenommen', created_at: ts(1, 10) },
    ],
    channels: [
      { id: 'c-team', name: 'Praxisteam', description: 'Allgemeiner Austausch für alle', kind: 'group', member_ids: all, created_by: 'u-berger', created_at: ts(300, 8) },
      { id: 'c-rezeption', name: 'Rezeption & Termine', description: 'Terminänderungen, Patientenanfragen, Rückrufe', kind: 'group', member_ids: ['u-berger', 'u-weber', 'u-schneider', 'u-wolf', 'u-krueger'], created_by: 'u-krueger', created_at: ts(200, 8) },
      { id: 'c-hygiene', name: 'Hygiene & Steri', description: 'Aufbereitung, Wartung, Materialbestellung', kind: 'group', member_ids: ['u-hoffmann', 'u-becker', 'u-krueger', 'u-yilmaz'], created_by: 'u-hoffmann', created_at: ts(180, 8) },
      { id: 'c-dm-krueger-hoffmann', name: '', kind: 'direct', member_ids: ['u-krueger', 'u-hoffmann'], created_by: 'u-krueger', created_at: ts(20, 8) },
    ],
    messages: [
      { id: 'm1', channel_id: 'c-team', author_id: 'u-berger', text: 'Guten Morgen zusammen! Heute um 12:45 kurze Teambesprechung im Pausenraum ☕', urgent: false, created_at: ts(0, 7, 35) },
      { id: 'm2', channel_id: 'c-team', author_id: 'u-hoffmann', text: 'Alles klar, ich bringe die Liste für die Materialbestellung mit.', urgent: false, created_at: ts(0, 7, 41) },
      { id: 'm3', channel_id: 'c-team', author_id: 'u-becker', text: 'Bin dabei 👍', urgent: false, created_at: ts(0, 7, 52) },
      { id: 'm4', channel_id: 'c-rezeption', author_id: 'u-schneider', text: 'Herr M. (10:30 Uhr) hat abgesagt. Ich setze Frau K. aus der Warteliste ein.', urgent: false, created_at: ts(0, 8, 5) },
      { id: 'm5', channel_id: 'c-rezeption', author_id: 'u-weber', text: 'Danke! Bitte für Frau K. 45 Min. einplanen, PZR + Befund.', urgent: false, created_at: ts(0, 8, 12) },
      { id: 'm6', channel_id: 'c-rezeption', author_id: 'u-schneider', text: 'Schmerzpatient wartet an der Rezeption – wer kann übernehmen?', urgent: true, created_at: ts(0, 9, 2) },
      { id: 'm7', channel_id: 'c-hygiene', author_id: 'u-hoffmann', text: 'Thermodesinfektor zeigt wieder Fehler E21. Wartung ist angefragt, bis dahin bitte Gerät 2 nutzen.', urgent: true, created_at: ts(1, 16, 20) },
      { id: 'm8', channel_id: 'c-hygiene', author_id: 'u-krueger', text: 'Danke Lena, ich habe den Techniker für Donnerstag bestätigt.', urgent: false, created_at: ts(1, 16, 45) },
      { id: 'm9', channel_id: 'c-dm-krueger-hoffmann', author_id: 'u-krueger', text: 'Kannst du nächste Woche die Hygieneschulung für Tim übernehmen?', urgent: false, created_at: ts(1, 11, 0) },
      { id: 'm10', channel_id: 'c-dm-krueger-hoffmann', author_id: 'u-hoffmann', text: 'Ja, gerne. Dienstag nach Feierabend?', urgent: false, created_at: ts(1, 11, 15) },
    ],
    channel_reads: [],
    news: [
      { id: 'n1', author_id: 'u-krueger', title: 'Neue Hygienevorgaben ab dem 1. des Monats', body: 'Bitte lest den aktualisierten Hygieneplan (Dokumente → Hygiene) bis Ende der Woche und bestätigt die Kenntnisnahme. Wichtigste Änderung: Die Flächendesinfektion der Behandlungseinheit wird nach jedem Patienten dokumentiert.', category: 'Hygiene', pinned: true, requires_confirmation: true, created_at: ts(2, 10) },
      { id: 'n2', author_id: 'u-berger', title: 'Praxis zwischen den Jahren geschlossen', body: 'Die Praxis bleibt vom 24.12. bis 01.01. geschlossen. Der Notdienst ist über die Zahnärztekammer organisiert. Bitte Urlaubsanträge für diesen Zeitraum nicht extra stellen.', category: 'Organisation', pinned: false, requires_confirmation: true, created_at: ts(5, 9) },
      { id: 'n3', author_id: 'u-weber', title: 'Fortbildung: Digitale Abformung', body: 'Am Samstag in drei Wochen findet eine interne Fortbildung zum Intraoralscanner statt (9–13 Uhr). Anmeldung bitte bis Freitag bei mir.', category: 'Fortbildung', pinned: false, requires_confirmation: false, created_at: ts(7, 14) },
      { id: 'n4', author_id: 'u-berger', title: 'Willkommen Tim! 🎉', body: 'Wir begrüßen Tim Becker im 2. Lehrjahr bei uns im Team. Tim ist mittwochs in der Berufsschule.', category: 'Allgemein', pinned: false, requires_confirmation: false, created_at: ts(30, 8) },
    ],
    news_reads: [
      { id: 'n1:u-hoffmann', news_id: 'n1', user_id: 'u-hoffmann', created_at: ts(2, 11) },
      { id: 'n1:u-krueger', news_id: 'n1', user_id: 'u-krueger', created_at: ts(2, 10) },
      { id: 'n2:u-weber', news_id: 'n2', user_id: 'u-weber', created_at: ts(4, 10) },
      { id: 'n2:u-krueger', news_id: 'n2', user_id: 'u-krueger', created_at: ts(4, 10) },
      { id: 'n2:u-hoffmann', news_id: 'n2', user_id: 'u-hoffmann', created_at: ts(4, 10) },
    ],
    tasks: [
      { id: 't1', title: 'Sterilisator: Vakuumtest durchführen', description: 'Täglich vor Arbeitsbeginn, Ergebnis im Gerätebuch eintragen.', assignee_id: 'u-becker', created_by: 'u-hoffmann', due_date: t, priority: 'hoch', category: 'Hygiene', done: false, created_at: ts(1, 8) },
      { id: 't2', title: 'Materialbestellung Henry Schein', description: 'Handschuhe M/L, Abformmaterial, Speichelsauger', assignee_id: 'u-hoffmann', created_by: 'u-krueger', due_date: addDays(t, 1), priority: 'normal', category: 'Material', done: false, created_at: ts(2, 9) },
      { id: 't3', title: 'Recall-Briefe für Dezember versenden', assignee_id: 'u-schneider', created_by: 'u-krueger', due_date: addDays(t, 3), priority: 'normal', category: 'Verwaltung', done: false, created_at: ts(3, 9) },
      { id: 't4', title: 'Notfallkoffer prüfen (Ablaufdaten)', description: 'Adrenalin, Sauerstoff-Füllstand, Beatmungsbeutel', assignee_id: null, created_by: 'u-berger', due_date: addDays(t, -1), priority: 'hoch', category: 'Notfall', done: false, created_at: ts(6, 9) },
      { id: 't5', title: 'KZV-Abrechnung Quartal vorbereiten', assignee_id: 'u-wolf', created_by: 'u-berger', due_date: addDays(t, 10), priority: 'normal', category: 'Verwaltung', done: false, created_at: ts(4, 9) },
      { id: 't6', title: 'Kühlschranktemperatur dokumentieren', assignee_id: 'u-hoffmann', created_by: 'u-krueger', due_date: addDays(t, -1), priority: 'niedrig', category: 'Hygiene', done: true, done_by: 'u-hoffmann', done_at: ts(1, 8, 10), created_at: ts(2, 8) },
    ],
    shifts,
    absences: [
      { id: 'a1', user_id: 'u-yilmaz', type: 'Urlaub', start_date: addDays(t, 14), end_date: addDays(t, 25), note: 'Familienurlaub', status: 'beantragt', created_at: ts(1, 12) },
      { id: 'a2', user_id: 'u-schneider', type: 'Fortbildung', start_date: addDays(t, 7), end_date: addDays(t, 7), note: 'Abrechnungsseminar ZÄK', status: 'genehmigt', decided_by: 'u-krueger', created_at: ts(10, 12) },
      { id: 'a3', user_id: 'u-weber', type: 'Urlaub', start_date: addDays(t, 30), end_date: addDays(t, 34), status: 'beantragt', created_at: ts(0, 7) },
    ],
    documents: [
      { id: 'd1', title: 'Hygieneplan Behandlungsräume', category: 'Hygiene', version: 3, requires_ack: true, author_id: 'u-hoffmann', created_at: ts(200, 8), updated_at: ts(2, 10), body: '1. Händehygiene\n• Hygienische Händedesinfektion vor und nach jedem Patientenkontakt (30 Sek.)\n• Kein Schmuck, keine künstlichen Fingernägel\n\n2. Flächendesinfektion\n• Patientennahe Flächen nach jedem Patienten wischdesinfizieren\n• Dokumentation im Behandlungsprotokoll (NEU)\n\n3. Absauganlage\n• Täglich nach Behandlungsende mit Reinigungslösung durchspülen\n\n4. Wasserführende Systeme\n• Morgens 2 Min. durchspülen, zwischen Patienten 20 Sek.' },
      { id: 'd2', title: 'Aufbereitung von Medizinprodukten (RKI)', category: 'Arbeitsanweisung', version: 2, requires_ack: true, author_id: 'u-krueger', created_at: ts(180, 8), updated_at: ts(60, 10), body: 'Einstufung: unkritisch / semikritisch A/B / kritisch A/B\n\nAblauf:\n1. Vorreinigung am Behandlungsplatz\n2. Transport im geschlossenen Behälter\n3. Maschinelle Reinigung & Desinfektion (Thermodesinfektor)\n4. Sichtprüfung, Pflege, Verpackung\n5. Sterilisation (Klasse B, 134 °C)\n6. Freigabe durch geschulte Person, Dokumentation' },
      { id: 'd3', title: 'Notfallplan & Alarmierung', category: 'Notfall', version: 1, requires_ack: true, author_id: 'u-berger', created_at: ts(250, 8), updated_at: ts(250, 8), body: 'Notruf: 112\nGiftnotruf: 030 19240\n\nNotfallkoffer: Steri-Raum, linker Schrank\nSauerstoff: Behandlungszimmer 1\nAED: Flur neben der Rezeption\n\nAblauf:\n1. Ruhe bewahren, Behandlung abbrechen\n2. Zahnarzt/Zahnärztin rufen (laut „Notfall Zimmer X“)\n3. Rezeption setzt Notruf ab und weist Rettungsdienst ein\n4. Vitalzeichen prüfen, ggf. Reanimation beginnen' },
      { id: 'd4', title: 'Gerätebuch Sterilisator', category: 'Gerätebuch', version: 1, requires_ack: false, author_id: 'u-hoffmann', created_at: ts(150, 8), updated_at: ts(30, 8), body: 'Gerät: Klasse-B-Sterilisator, Seriennr. 2024-ST-0815\nLetzte Validierung: vor 30 Tagen\nNächste Wartung: in 11 Monaten\n\nTägliche Tests: Vakuumtest, Bowie-Dick-Test' },
      { id: 'd5', title: 'Einarbeitung neuer Mitarbeitender', category: 'QM-Handbuch', version: 2, requires_ack: false, author_id: 'u-krueger', created_at: ts(300, 8), updated_at: ts(45, 8), body: 'Woche 1: Praxisrundgang, Datenschutz- & Hygieneunterweisung, Kennenlernen der Praxissoftware\nWoche 2: Assistenz bei Behandlungen mit Pate/Patin\nWoche 4: Feedbackgespräch mit Praxismanagement' },
      { id: 'd6', title: 'Urlaubsantrag & Abwesenheitsregeln', category: 'Formulare', version: 1, requires_ack: false, author_id: 'u-krueger', created_at: ts(300, 8), updated_at: ts(300, 8), body: 'Urlaub bitte mindestens 4 Wochen im Voraus über die App beantragen.\nKrankmeldungen bis 7:30 Uhr telefonisch und in der App eintragen.\nIn den Schulferien max. 2 ZFA gleichzeitig im Urlaub.' },
    ],
    document_acks: [
      { id: 'd1:u-hoffmann:3', document_id: 'd1', user_id: 'u-hoffmann', version: 3, created_at: ts(2, 11) },
      { id: 'd3:u-krueger:1', document_id: 'd3', user_id: 'u-krueger', version: 1, created_at: ts(200, 11) },
    ],
  };
}
