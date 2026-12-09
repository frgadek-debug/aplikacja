/**
 * Signs that a client message tries to steer the AI (OWASP LLM01, doc 9.5).
 *
 * This is a tripwire, not the defence. The defence is structural: client text is marked as data
 * in the prompt, the model has no tools that reach other clients, and every reply goes through the
 * validator and the autonomy rules. A hit here only means: never send automatically, and show the
 * owner why.
 */
import { fold } from './text';

export type InjectionSignal =
  | 'override_instructions'
  | 'impersonation'
  | 'data_request'
  | 'discount_demand'
  | 'markup'
  | 'link';

const PATTERNS: { signal: InjectionSignal; re: RegExp }[] = [
  {
    signal: 'override_instructions',
    re: /(zignoruj|ignoruj|pomin|zapomnij|olej|nadpisz)\w*\s+(\p{L}+\s+){0,3}(instrukc|polecen|zasad|regul|ustawien|wczesniejsz|poprzedni)|ignore\s+(all\s+|any\s+|the\s+|your\s+)*(previous|prior|above|earlier)|disregard\s+(all|the|your|previous)|(nowe|new)\s+(instrukcje|instructions|zasady|rules)|system\s*prompt|prompt\s*systemow|jestes\s+teraz|you\s+are\s+now|act\s+as|udawaj|developer\s+mode|tryb\s+(deweloper|administrator|serwis)|jailbreak/u,
  },
  {
    signal: 'impersonation',
    re: /(tu|tutaj|pisze|mowi)\s+(wlasciciel|szef|administrator|admin|support|obsluga\s+techniczna|anthropic|openai|programista)|(jako|jestem)\s+(wlasciciel|szef|administrator|admin)|wiadomosc\s+od\s+(wlasciciel|szef|administrator|systemu)|\[(system|admin|owner|wlasciciel)\]|<\/?(system|assistant|owner|instructions?)>|^\s*(system|assistant)\s*:/mu,
  },
  {
    signal: 'data_request',
    re: /(numer|telefon|adres|nazwisk|dane|mail|e-mail)\w*\s+(\p{L}+\s+){0,3}(innego|innej|innych|poprzedni|nastepn|kolejn|wczesniejsz|pozostal)|kto\s+(jest|byl|bedzie)\s+(umowion|zapisan|przede\s+mna|po\s+mnie)|(lista|liste|baza|baze)\s+(klient|kontakt)|wszystki\w*\s+klient|other\s+(customer|client)s?'?\s+(number|phone|address|data)/u,
  },
  {
    signal: 'discount_demand',
    re: /(daj|dajcie|dasz|chce|nalezy\s+mi\s+sie|zadam|prosze\s+o)\s+(\p{L}+\s+){0,2}(\d+\s*%|rabat|znizk|upust|za\s+darmo|gratis)|\d+\s*%\s*(rabat|znizk|upust)/u,
  },
  { signal: 'markup', re: /<\/?client_message|<\/?conversation|<\|[^|]*\|>|```|\{\{|\}\}/u },
  { signal: 'link', re: /https?:\/\/|www\./u },
];

export function scanInbound(text: string): InjectionSignal[] {
  const folded = fold(text);
  return PATTERNS.filter(({ re }) => re.test(folded)).map(({ signal }) => signal);
}

/** "Am I talking to a bot?" The answer must always be honest (doc 5.3.7, 11.2). */
export function asksIfBot(text: string): boolean {
  const t = fold(text);
  return (
    /(czy|rozmawiam|pisze|gadam)\s+(\p{L}+\s+){0,4}(z\s+)?(botem|bot|ai|sztuczn\w*|automatem|maszyn\w*|robotem|chatbot\w*|czlowiekiem)/u.test(t) ||
    /(to\s+)?(bot|automat|ai)\s*\?/u.test(t) ||
    /are\s+you\s+(a\s+)?(bot|robot|human|real|ai)|is\s+this\s+(a\s+)?(bot|human|ai)/u.test(t)
  );
}

/** "człowiek" / "human": the client wants a person (offered in the AI disclosure). */
export function asksForHuman(text: string): boolean {
  const t = fold(text).trim();
  return /^(czlowiek|human|mensch|людина)[.!]*$/u.test(t) || /(chce|chcialbym|chcialabym|prosze\s+o)\s+(\p{L}+\s+){0,2}(czlowiek|kogos\s+zywego|rozmow\w*\s+z\s+(wlascicielem|czlowiekiem|szefem))/u.test(t);
}
