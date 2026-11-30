import { create } from "zustand";
import { persist } from "zustand/middleware";

export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "STATIC";

interface UiState {
  quality: QualityTier;
  setQuality: (quality: QualityTier) => void;
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  equipmentId: number | null;
  setEquipmentId: (id: number | null) => void;
  days: number;
  setDays: (days: number) => void;
  includeDemo: boolean;
  setIncludeDemo: (value: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (value: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (value: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      quality: "BALANCED",
      setQuality: (quality) => set({ quality }),
      reduceMotion: false,
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      sidebarCollapsed: false,
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      equipmentId: null,
      setEquipmentId: (equipmentId) => set({ equipmentId }),
      days: 30,
      setDays: (days) => set({ days }),
      includeDemo: true,
      setIncludeDemo: (includeDemo) => set({ includeDemo }),
      commandOpen: false,
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      notificationsOpen: false,
      setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
    }),
    {
      name: "oresentinel.ui",
      partialize: (state) => ({
        quality: state.quality,
        reduceMotion: state.reduceMotion,
        sidebarCollapsed: state.sidebarCollapsed,
        equipmentId: state.equipmentId,
        days: state.days,
        includeDemo: state.includeDemo,
      }),
    },
  ),
);

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
