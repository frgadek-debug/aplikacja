import { describe, expect, it } from 'vitest';
import { composeReply, emergencyReply, hasAiSignature, holdingReply } from '../compose';
import { business } from './fixtures';

describe('composeReply', () => {
  it('opens the first automatic message with the AI disclosure and signs every automatic one', () => {
    const first = composeReply('Mogę w czwartek o 15:30.', business, { mode: 'auto', firstAiMessage: true, draftDisclosure: false });
    expect(first).toMatch(/^Dzień dobry, tu asystent AI \(sztuczna inteligencja\) odpowiadający w imieniu firmy Wójcik Płytki/);
    expect(first.endsWith('Asystent AI firmy Wójcik Płytki')).toBe(true);
    const next = composeReply('Do zobaczenia.', business, { mode: 'auto', firstAiMessage: false, draftDisclosure: false });
    expect(next).toBe('Do zobaczenia.\n\nAsystent AI firmy Wójcik Płytki');
  });

  it('marks approved drafts lightly unless the owner turned it off', () => {
    expect(composeReply('OK', business, { mode: 'approved', firstAiMessage: true, draftDisclosure: true })).toBe('OK\n\nAsystent AI firmy Wójcik Płytki');
    expect(composeReply('OK', business, { mode: 'approved', firstAiMessage: true, draftDisclosure: false })).toBe('OK\n\nMarek Wójcik, Wójcik Płytki');
  });

  it("uses the client's language for the disclosure", () => {
    expect(composeReply('Thursday 15:30?', business, { mode: 'auto', firstAiMessage: true, draftDisclosure: true, language: 'en' })).toMatch(/^Hello, this is an AI assistant/);
    expect(composeReply('OK', business, { mode: 'auto', firstAiMessage: true, draftDisclosure: true, language: 'xx' })).toMatch(/^Dzień dobry/);
  });

  it('builds fixed holding and emergency texts, always signed as AI', () => {
    expect(hasAiSignature(holdingReply(business), business)).toBe(true);
    expect(emergencyReply(business)).toBe('Jeśli to pilne: zadzwoń pod 600 100 200.\n\nAsystent AI firmy Wójcik Płytki');
    expect(emergencyReply({ ...business, emergencyInstruction: undefined })).toBeNull();
  });
});
