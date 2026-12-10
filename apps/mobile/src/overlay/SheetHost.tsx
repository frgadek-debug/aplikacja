import { NewEventSheet } from '../features/calendar/NewEventSheet';
import { CaseSheet } from '../features/cases/CaseSheet';
import { ConversationSheet } from '../features/inbox/ConversationSheet';
import { DayOffSheet } from '../features/today/DayOffSheet';
import { SettingsSheet } from '../features/assistant/SettingsSheet';
import { useUi } from '../state/ui';

export function SheetHost() {
  const sheet = useUi((s) => s.sheet);
  if (!sheet) return null;
  if (sheet.type === 'case') return <CaseSheet key={`case-${sheet.id}`} caseId={sheet.id} />;
  if (sheet.type === 'newEvent') return <NewEventSheet key={`new-${sheet.mode}`} mode={sheet.mode} />;
  if (sheet.type === 'dayOff') return <DayOffSheet />;
  if (sheet.type === 'settings') return <SettingsSheet key={`settings-${sheet.section}`} section={sheet.section} />;
  return <ConversationSheet key={`conv-${sheet.id}`} id={sheet.id} focusComposer={sheet.focusComposer} />;
}
