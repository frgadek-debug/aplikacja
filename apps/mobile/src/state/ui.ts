import { create } from 'zustand';

export type Sheet =
  | { type: 'case'; id: string }
  | { type: 'conversation'; id: string; focusComposer?: boolean }
  | { type: 'newEvent'; mode: 'visit' | 'block' }
  | { type: 'dayOff' }
  | { type: 'settings'; section: SettingsSection }
  | null;

export type SettingsSection = 'business' | 'prices' | 'knowledge' | 'channels' | 'booking' | 'reminders' | 'quickReplies' | 'rules' | 'style';

interface Toast {
  id: number;
  message: string;
  undoable: boolean;
}

interface UiState {
  sheet: Sheet;
  toast: Toast | null;
  fabOpen: boolean;
  openSheet(sheet: Exclude<Sheet, null>): void;
  closeSheet(): void;
  showToast(message: string, undoable?: boolean): void;
  hideToast(): void;
  setFab(open: boolean): void;
}

let toastSeq = 0;

export const useUi = create<UiState>()((set) => ({
  sheet: null,
  toast: null,
  fabOpen: false,
  openSheet: (sheet) => set({ sheet, fabOpen: false }),
  closeSheet: () => set({ sheet: null }),
  showToast: (message, undoable = false) => set({ toast: { id: ++toastSeq, message, undoable } }),
  hideToast: () => set({ toast: null }),
  setFab: (fabOpen) => set({ fabOpen }),
}));
