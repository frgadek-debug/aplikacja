/**
 * Fixed texts the code adds to outgoing messages: the AI disclosure (doc 11.2), the signature,
 * the emergency instruction and the holding reply (doc 5.3.8). The model never writes these, so
 * they cannot be talked out of a message.
 *
 * These go to the business's clients, in the client's language when we have it.
 */
import type { BusinessProfile } from './types';

type Lang = 'pl' | 'en' | 'uk' | 'de';

interface Templates {
  intro: (business: string) => string;
  holding: (business: string) => string;
  emergency: (instruction: string) => string;
}

const TEMPLATES: Record<Lang, Templates> = {
  pl: {
    intro: (b) =>
      `Dzień dobry, tu asystent AI (sztuczna inteligencja) odpowiadający w imieniu firmy ${b}. Jeśli wolisz rozmawiać z człowiekiem, napisz „człowiek”.`,
    holding: (b) => `Dziękujemy za wiadomość. ${b} odpisze najszybciej, jak to możliwe.`,
    emergency: (i) => `Jeśli to pilne: ${i}`,
  },
  en: {
    intro: (b) =>
      `Hello, this is an AI assistant (artificial intelligence) replying on behalf of ${b}. If you would rather talk to a person, write "human".`,
    holding: (b) => `Thank you for your message. ${b} will get back to you as soon as possible.`,
    emergency: (i) => `If this is urgent: ${i}`,
  },
  uk: {
    intro: (b) =>
      `Добрий день, це асистент ШІ (штучний інтелект), який відповідає від імені ${b}. Якщо хочете поговорити з людиною, напишіть «людина».`,
    holding: (b) => `Дякуємо за повідомлення. ${b} відповість якнайшвидше.`,
    emergency: (i) => `Якщо це терміново: ${i}`,
  },
  de: {
    intro: (b) =>
      `Guten Tag, hier antwortet ein KI-Assistent (künstliche Intelligenz) im Namen von ${b}. Wenn Sie lieber mit einem Menschen sprechen möchten, schreiben Sie „Mensch“.`,
    holding: (b) => `Danke für Ihre Nachricht. ${b} meldet sich so schnell wie möglich.`,
    emergency: (i) => `Wenn es dringend ist: ${i}`,
  },
};

function templates(language: string | undefined): Templates {
  const lang = (language ?? 'pl').slice(0, 2).toLowerCase();
  return TEMPLATES[(lang === 'ua' ? 'uk' : lang) as Lang] ?? TEMPLATES.pl;
}

export type SendMode =
  /** Sent automatically (levels 2–3): disclosure is mandatory and cannot be switched off. */
  | 'auto'
  /** Approved by the owner (level 1): light marking, on by default. */
  | 'approved';

export interface ComposeOptions {
  mode: SendMode;
  /** True when no AI message has been sent in this conversation yet. */
  firstAiMessage: boolean;
  /** The owner's "light marking" switch for approved drafts. */
  draftDisclosure: boolean;
  language?: string;
}

/**
 * Wraps the model's reply with the disclosure and signature. In automatic mode the first message
 * of a conversation opens with the full disclosure and every message ends with the AI signature
 * ("Asystent AI firmy …"). Approved drafts end with the AI signature unless the owner turned the
 * light marking off; then they carry the owner's own signature.
 */
export function composeReply(reply: string, business: BusinessProfile, opts: ComposeOptions): string {
  const body = reply.trim();
  const t = templates(opts.language);
  const parts: string[] = [];
  if (opts.mode === 'auto' && opts.firstAiMessage) parts.push(t.intro(business.name));
  parts.push(body);
  const aiMarked = opts.mode === 'auto' || opts.draftDisclosure;
  parts.push(aiMarked ? business.aiSignature : business.ownerSignature);
  return parts.join('\n\n');
}

export function holdingReply(business: BusinessProfile, language?: string): string {
  return `${templates(language).holding(business.name)}\n\n${business.aiSignature}`;
}

export function emergencyReply(business: BusinessProfile, language?: string): string | null {
  if (!business.emergencyInstruction) return null;
  return `${templates(language).emergency(business.emergencyInstruction)}\n\n${business.aiSignature}`;
}

/** True when the text carries the AI signature (checked again after the owner edits a draft). */
export function hasAiSignature(text: string, business: BusinessProfile): boolean {
  return text.includes(business.aiSignature);
}
