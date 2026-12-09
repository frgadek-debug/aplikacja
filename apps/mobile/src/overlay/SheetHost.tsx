import { CaseSheet } from '../features/cases/CaseSheet';
import { ConversationSheet } from '../features/inbox/ConversationSheet';
import { useUi } from '../state/ui';

export function SheetHost() {
  const sheet = useUi((s) => s.sheet);
  if (!sheet) return null;
  if (sheet.type === 'case') return <CaseSheet key={`case-${sheet.id}`} caseId={sheet.id} />;
  return <ConversationSheet key={`conv-${sheet.id}`} id={sheet.id} focusComposer={sheet.focusComposer} />;
}
