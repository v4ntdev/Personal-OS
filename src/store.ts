import { create } from 'zustand';

type ToastTone = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

interface UiState {
  sidebarOpen: boolean;
  paletteOpen: boolean;
  toast: ToastItem | null;
  tourOpen: boolean;
  setSidebar: (open: boolean) => void;
  setPalette: (open: boolean) => void;
  notify: (message: string, tone?: ToastTone, opts?: { actionLabel?: string; onAction?: () => void }) => void;
  clearToast: () => void;
  openTour: () => void;
  closeTour: () => void;
}

let toastId = 0;

export const useUi = create<UiState>((set) => ({
  sidebarOpen: false,
  paletteOpen: false,
  toast: null,
  tourOpen: false,
  setSidebar: (open) => set({ sidebarOpen: open }),
  setPalette: (open) => set({ paletteOpen: open }),
  notify: (message, tone = 'info', opts) => set({ toast: { id: ++toastId, message, tone, actionLabel: opts?.actionLabel, onAction: opts?.onAction } }),
  clearToast: () => set({ toast: null }),
  openTour: () => set({ tourOpen: true, paletteOpen: false }),
  closeTour: () => set({ tourOpen: false }),
}));
