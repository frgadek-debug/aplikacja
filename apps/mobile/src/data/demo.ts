/**
 * Demo business used until the Supabase backend is connected: Marek, a tiler in Warsaw.
 * Tuesday 8 December 2026, 7:41. Eight messages came in overnight.
 *
 * This is data (as it would come from the database and the AI), not UI copy, so it lives here
 * rather than in the translation files.
 */
import { interval, parseTime, type LocalDate, type WorkingHours } from '@terminai/core';
import type { AgentService, FaqEntry } from '@terminai/agent';
import { setupFromTemplate, TEMPLATES } from '@terminai/templates';
import type { Business, BusinessInfo, CalendarEvent, Conversation, Job, PendingCase, Place, Settings, Stamp } from '../state/types';

export const DEMO_NOW = { date: '2026-12-08', minutes: parseTime('07:41'), epochMs: Date.UTC(2026, 11, 8, 6, 41) };

const at = (date: LocalDate, hhmm: string): Stamp => ({ date, minutes: parseTime(hhmm) });
const YESTERDAY = '2026-12-07';
const TODAY = DEMO_NOW.date;

export const business: Business = {
  name: 'Wójcik Płytki',
  ownerSignature: 'Marek Wójcik, Wójcik Płytki',
  aiSignature: 'Asystent AI firmy Wójcik Płytki',
};

const day = interval('08:00', '17:00');
export const workingHours: WorkingHours = { 1: [day], 2: [day], 3: [day], 4: [day], 5: [day], 6: [interval('08:00', '13:00')] };

/** Inspections: weekdays after 15:00 or Saturday morning, so site work is not interrupted. */
const afterWork = interval('15:00', '17:00');
export const inspectionWindows: WorkingHours = { 1: [afterWork], 2: [afterWork], 3: [afterWork], 4: [afterWork], 5: [afterWork], 6: [interval('08:00', '12:00')] };

export const places: Place[] = [
  { id: 'dluga', label: 'ul. Długa 5', lat: 52.2458, lng: 21.0047 },
  { id: 'polna', label: 'ul. Polna 2', lat: 52.2132, lng: 21.0158 },
  { id: 'grojecka', label: 'ul. Grójecka 41', lat: 52.2155, lng: 20.9806 },
  { id: 'mokotowska', label: 'ul. Mokotowska 12', lat: 52.2235, lng: 21.0215 },
  { id: 'kasprzaka', label: 'ul. Kasprzaka 7', lat: 52.2296, lng: 20.9665 },
  { id: 'hurtownia', label: 'Hurtownia, ul. Kolejowa 50', lat: 52.2275, lng: 20.9862 },
  { id: 'ochota', label: 'Ochota', lat: 52.2109, lng: 20.9721 },
  { id: 'zielinska', label: 'ul. Sienna 70', lat: 52.2309, lng: 20.9934 },
];

const ev = (
  id: string,
  date: LocalDate,
  s: string,
  e: string,
  kind: CalendarEvent['kind'],
  title: string,
  detail: string,
  place: string | null,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({ id, date, start: parseTime(s), end: parseTime(e), kind, title, detail, place, ...extra });

const kowalscy: Partial<CalendarEvent> = { jobId: 'kowalscy', client: { name: 'Barbara Kowalska' } };
const dabrowscy: Partial<CalendarEvent> = { jobId: 'dabrowscy', client: { name: 'Ewa Dąbrowska' } };

export const events: CalendarEvent[] = [
  ev('e1', '2026-12-07', '08:00', '15:00', 'job', 'Łazienka Kowalskich: płytki na ścianach', 'ul. Długa 5', 'dluga', { ...kowalscy, reminder: 'confirmed' }),
  ev('e2', '2026-12-08', '08:00', '14:00', 'job', 'Fugowanie łazienki', 'ul. Długa 5, Kowalscy', 'dluga', kowalscy),
  ev('e3', '2026-12-08', '15:00', '15:45', 'visit', 'Oględziny kuchni', 'ul. Polna 2, pani Nowak', 'polna', {
    tag: 'inspection',
    client: { name: 'Anna Nowak', conversationId: 'an' },
    reminder: 'sent', // reminded yesterday at 15:00, asked about prices but did not confirm
  }),
  ev('e4', '2026-12-09', '08:00', '12:00', 'job', 'Silikonowanie i odbiór łazienki', 'ul. Długa 5, Kowalscy', 'dluga', kowalscy),
  ev('e5', '2026-12-09', '13:00', '14:00', 'block', 'Odbiór kleju z hurtowni', 'Czas zablokowany', 'hurtownia'),
  ev('e6', '2026-12-10', '08:00', '15:00', 'job', 'Kuchnia Lisów: płytki nad blatem', 'ul. Grójecka 41, Piotr Lis', 'grojecka', {
    client: { name: 'Piotr Lis', conversationId: 'pl' },
    reminder: 'confirmed',
  }),
  ev('kam', '2026-12-11', '08:00', '12:00', 'job', 'Fugowanie tarasu', 'ul. Mokotowska 12, Kamińscy', 'mokotowska', {
    client: { name: 'Tomasz Kamiński', conversationId: 'tk' },
  }),
  ev('e8', '2026-12-15', '08:00', '15:00', 'job', 'Łazienka Dąbrowskich: skuwanie', 'ul. Kasprzaka 7, dzień 1 z 6', 'kasprzaka', dabrowscy),
  ev('e9', '2026-12-16', '08:00', '15:00', 'job', 'Łazienka Dąbrowskich: hydroizolacja', 'ul. Kasprzaka 7, dzień 2 z 6', 'kasprzaka', dabrowscy),
  ev('e10', '2026-12-17', '08:00', '15:00', 'block', 'Schnięcie u Dąbrowskich', 'Przerwa technologiczna, można umawiać oględziny', 'kasprzaka', {
    transparent: true,
    jobId: 'dabrowscy',
  }),
  ev('e11', '2026-12-18', '08:00', '15:00', 'job', 'Łazienka Dąbrowskich: płytki na podłodze', 'ul. Kasprzaka 7, dzień 3 z 6', 'kasprzaka', dabrowscy),
  ev('e12', '2026-12-21', '08:00', '15:00', 'job', 'Łazienka Dąbrowskich: płytki na ścianach', 'ul. Kasprzaka 7, dzień 4 z 6', 'kasprzaka', dabrowscy),
  ev('e13', '2026-12-22', '08:00', '15:00', 'job', 'Łazienka Dąbrowskich: fugowanie i odbiór', 'ul. Kasprzaka 7, dzień 6 z 6', 'kasprzaka', dabrowscy),
];

export const jobs: Job[] = [
  {
    id: 'kowalscy',
    title: 'Łazienka Kowalskich',
    days: ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09'],
    detail: '5 dni roboczych, odbiór w środę',
    nextStep: 'Jutro silikonowanie i odbiór.',
  },
  {
    id: 'dabrowscy',
    title: 'Łazienka Dąbrowskich',
    days: ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22'],
    detail: '6 dni roboczych z dniem schnięcia',
  },
];

export const conversations: Conversation[] = [
  {
    id: 'jw',
    clientName: 'Joanna Wiśniewska',
    initials: 'JW',
    channel: 'sms',
    visits: 0,
    status: 'needs_owner',
    clientNote: 'Nowa klientka',
    intent: 'quote_request',
    messages: [
      { author: 'client', at: at(YESTERDAY, '21:14'), text: 'Dzień dobry, szukam kogoś do położenia płytek w łazience, ok. 6 m² podłogi plus ściany. Kiedy mógłby Pan przyjechać zobaczyć? Mieszkam na Ochocie.' },
    ],
  },
  {
    id: 'tk',
    clientName: 'Tomasz Kamiński',
    initials: 'TK',
    channel: 'whatsapp',
    visits: 2,
    status: 'needs_owner',
    clientNote: 'Stały klient, 2 zlecenia',
    intent: 'reschedule',
    aiNote: 'Woli krótkie wiadomości. Taras od strony ogrodu, wejście furtką.',
    messages: [
      { author: 'client', at: at(TODAY, '06:52'), text: 'Panie Marku, czy fugowanie tarasu z piątku dałoby się przesunąć na przyszły tydzień? Wyjeżdżamy niespodziewanie.' },
    ],
  },
  {
    id: 'kz',
    clientName: 'Krystyna Zielińska',
    initials: 'KZ',
    channel: 'messenger',
    visits: 1,
    status: 'needs_owner',
    clientNote: 'Łazienka z października',
    intent: 'complaint',
    messages: [
      { author: 'client', at: at(TODAY, '07:30'), text: 'Dzień dobry, przy wannie odpadła jedna płytka. Łazienkę robił Pan w październiku. Kiedy mógłby Pan zerknąć?' },
    ],
  },
  {
    id: 'an',
    clientName: 'Anna Nowak',
    initials: 'AN',
    channel: 'instagram',
    visits: 1,
    status: 'ai_replied',
    clientNote: 'Oględziny kuchni dziś o 15:00',
    intent: 'price_question',
    aiDid: 'Podało widełki z cennika. Oględzin jeszcze nie potwierdziła',
    messages: [
      {
        author: 'ai',
        at: at(YESTERDAY, '15:00'),
        text: `Dzień dobry, przypominamy o terminie: Oględziny kuchni, wtorek 8 grudnia o 15:00, ul. Polna 2. Prosimy odpisać TAK, aby potwierdzić, albo ZMIEŃ, aby przełożyć.\n\n${business.aiSignature}`,
      },
      { author: 'client', at: at(YESTERDAY, '22:58'), text: 'Dobry wieczór, ile mniej więcej kosztuje metr płytek w kuchni?' },
      {
        author: 'ai',
        at: at(YESTERDAY, '23:02'),
        text: `Dobry wieczór! Za układanie płytek nad blatem biorę od 90 do 140 zł/m², zależnie od formatu płytek. Dokładną cenę podam na miejscu. Czy jutrzejsze oględziny o 15:00 są aktualne?\n\n${business.aiSignature}`,
      },
    ],
  },
  {
    id: 'pl',
    clientName: 'Piotr Lis',
    initials: 'PL',
    channel: 'sms',
    visits: 1,
    status: 'ai_replied',
    clientNote: 'Kuchnia w czwartek',
    intent: 'confirmation',
    aiDid: 'Przyjęło potwierdzenie czwartku na 8:00',
    messages: [
      { author: 'ai', at: at(YESTERDAY, '18:00'), text: `Dzień dobry, przypominam o płytkach nad blatem w czwartek 10 grudnia o 8:00. Proszę odpisać TAK, aby potwierdzić.\n\n${business.aiSignature}` },
      { author: 'client', at: at(YESTERDAY, '20:40'), text: 'TAK, będziemy od rana' },
      { author: 'ai', at: at(YESTERDAY, '20:41'), text: `Dziękuję, do zobaczenia w czwartek o 8:00.\n\n${business.aiSignature}` },
    ],
  },
  {
    id: 'mk',
    clientName: 'Magdalena Kruk',
    initials: 'MK',
    channel: 'web_form',
    visits: 0,
    status: 'ai_replied',
    clientNote: 'Formularz ze strony',
    intent: 'quote_request',
    aiDid: 'Zebrało metraż i 3 zdjęcia kuchni do wyceny',
    messages: [
      { author: 'client', at: at(TODAY, '05:45'), text: 'Kuchnia, ściana nad blatem ok. 4 m², płytki już kupione. Termin: styczeń. Dołączam 3 zdjęcia.' },
      { author: 'ai', at: at(TODAY, '05:47'), text: `Dzień dobry, dziękuję za zgłoszenie i zdjęcia. Pan Marek przejrzy je i odezwie się z wyceną. Najbliższe wolne terminy na takie zlecenie są w drugiej połowie stycznia.\n\n${business.aiSignature}` },
    ],
  },
  {
    id: 'sp',
    clientName: 'Leasing Maszyn Budowlanych',
    initials: 'LM',
    channel: 'email',
    visits: 0,
    status: 'skipped',
    clientNote: 'Spam',
    intent: 'spam',
    aiDid: 'Rozpoznało spam, bez odpowiedzi',
    messages: [{ author: 'client', at: at(TODAY, '03:12'), text: 'Najlepsza oferta leasingu koparek tylko w grudniu!' }],
  },
  {
    id: 'mm',
    clientName: 'Mama',
    initials: 'M',
    channel: 'sms',
    visits: 0,
    status: 'skipped',
    clientNote: 'Kontakt prywatny',
    intent: 'private',
    aiDid: 'Kontakt prywatny, AI nie odpowiada',
    messages: [{ author: 'client', at: at(YESTERDAY, '22:15'), text: 'Synku, w niedzielę obiad o 14, pamiętasz?' }],
  },
];

export const cases: PendingCase[] = [
  {
    id: 'jw',
    conversationId: 'jw',
    intent: 'quote_request',
    confidence: 'sure',
    summary: 'Chce wycenę łazienki na Ochocie: ok. 6 m² podłogi plus ściany. AI proponuje bezpłatne oględziny.',
    rationale: 'Oględziny są bezpłatne według twojego cennika, więc AI nie podaje ceny, tylko zaprasza na miejsce.',
    proposal: {
      kind: 'inspection',
      service: { durationMin: 30, onSite: true, tag: 'inspection' },
      destination: 'ochota',
      title: 'Oględziny łazienki',
      detail: 'Joanna Wiśniewska, Ochota',
      inspectionWindows: true,
    },
    draftTemplate: 'Dzień dobry, dziękuję za wiadomość. Mogę przyjechać na oględziny {{slot}}. Oględziny trwają ok. 30 minut i są bezpłatne.\n\nCzy ten termin Pani pasuje? Proszę też o dokładny adres i, jeśli to możliwe, kilka zdjęć łazienki.\n\nPozdrawiam,\n{{signature}}',
    selected: 0,
    editedText: null,
  },
  {
    id: 'tk',
    conversationId: 'tk',
    intent: 'reschedule',
    confidence: 'sure',
    summary: 'Chce przełożyć piątkowe fugowanie tarasu na przyszły tydzień, bo niespodziewanie wyjeżdża.',
    rationale: 'Fugowanie trwa 4 godziny, a klient prosi o przyszły tydzień. Kamińscy to stali klienci, więc AI pisze do pana Tomasza po imieniu, ale formą Pan.',
    proposal: {
      kind: 'reschedule',
      service: { durationMin: 240, onSite: true },
      destination: 'mokotowska',
      title: 'Fugowanie tarasu',
      detail: 'ul. Mokotowska 12, Kamińscy',
      moveEventId: 'kam',
      preferences: { notBefore: '2026-12-14', timeOfDay: ['morning'] },
    },
    draftTemplate: 'Dzień dobry Panie Tomaszu, nie ma problemu. Mogę przyjść z fugowaniem tarasu {{slot}}, zajmie to ok. 4 godziny.\n\nCzy ten termin Panu pasuje? Piątkowy termin zwalniam.\n\nPozdrawiam,\n{{signature}}',
    selected: 0,
    editedText: null,
  },
  {
    id: 'kz',
    conversationId: 'kz',
    intent: 'complaint',
    confidence: 'owner_only',
    summary: 'Przy wannie odpadła jedna płytka. Łazienka robiona w październiku, jest na gwarancji.',
    rationale: 'Reklamacje zawsze trafiają do ciebie, AI nigdy nie odpowiada na nie samo. Szkic przeprasza, nie przyznaje winy i proponuje szybki przyjazd.',
    proposal: {
      kind: 'warranty_visit',
      service: { durationMin: 60, onSite: true },
      destination: 'zielinska',
      title: 'Poprawka gwarancyjna',
      detail: 'Krystyna Zielińska, ul. Sienna 70',
    },
    draftTemplate: 'Dzień dobry Pani Krystyno, bardzo przepraszam za kłopot. Oczywiście przyjadę i to poprawię w ramach gwarancji.\n\nMogę być {{slot}}. Czy będzie Pani wtedy w domu?\n\nPozdrawiam,\n{{signature}}',
    selected: 0,
    editedText: null,
  },
];

export const settings: Settings = {
  autonomy: 2,
  channelModes: { sms: 'inherit', whatsapp: 'inherit', messenger: 'inherit', instagram: 'inherit', email: 1, web_form: 'inherit' },
  rules: { quiet_hours: true, price_ranges: true, inspection_windows: true, skip_private: true, holding_reply: false, complaints_to_owner: true },
  style: { form: 'formal', length: 'normal', emoji: 'never' },
  draftDisclosure: true,
  trustAsked: false,
  bookingPage: { enabled: true, instant: false },
  reminders: { dayBefore: true, twoHours: false, afterVisit: true, reviewLink: 'g.page/r/wojcik-plytki' },
  quickReplies: [
    'Jestem na budowie, oddzwonię po 17:00.',
    'Proszę o kilka zdjęć i wymiary, przygotuję wycenę.',
    'Oględziny są bezpłatne i trwają ok. 30 minut.',
    'Dziękuję, do zobaczenia!',
  ],
};

/**
 * What the AI did in the demo's last seven days (feeds "time saved"). A real business gets these
 * numbers from the AI log (doc 7.3, item 19).
 */
export const weekStats = { replied: 23, booked: 6, outsideHours: 9 };

/** Price list and knowledge base the AI may quote from (doc 5.3.7: prices only from here). */
export const services: AgentService[] = [
  { id: 'inspection', name: 'Oględziny i wycena', durationMin: 30, onSite: true, price: { type: 'free' }, tag: 'inspection', aiNotes: 'Przy wycenach zawsze proponuj najpierw oględziny.' },
  { id: 'tiling', name: 'Układanie płytek', durationMin: 480, onSite: true, price: { type: 'range', min: 90, max: 140, unit: 'm²' } },
  { id: 'grout', name: 'Fugowanie', durationMin: 240, onSite: true, price: { type: 'range', min: 300, max: 600 } },
  { id: 'warranty', name: 'Poprawka gwarancyjna', durationMin: 60, onSite: true, price: { type: 'free' } },
];

export const faq: FaqEntry[] = [
  { question: 'Gdzie pracujesz?', answer: 'Warszawa i okolice do 30 km.' },
  { question: 'Jak można zapłacić?', answer: 'Przelewem lub gotówką po odbiorze prac.' },
  { question: 'Czy jest gwarancja?', answer: '24 miesiące gwarancji na wykonane prace.' },
];

/** Marek's business as the app sees it: the tradesperson template with his own prices and hours. */
export function demoBusiness(): BusinessInfo {
  const setup = setupFromTemplate(TEMPLATES.trades, { businessName: business.name, ownerName: 'Marek Wójcik' });
  return {
    ...setup,
    demo: true,
    profile: { ...setup.profile, aiSignature: business.aiSignature, hoursText: 'pon–pt 8–17, sob 8–13', services, faq },
    workingHours,
    booking: { ...setup.booking, minLeadMin: 120, windowsByTag: { inspection: inspectionWindows } },
  };
}

/** Recent inspection proposals: 38 approved as written, 2 edited (feeds the trust question). */
export const inspectionTrackRecord = { approved: 38, edited: 2 };
