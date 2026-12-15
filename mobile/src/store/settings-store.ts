import { create } from 'zustand';

import { defaultAppSettings } from '@/types/app-settings';
import type { AppSettingKey, AppSettings } from '@/types/app-settings';

type SettingsStore = {
  settings: AppSettings;
  replaceSettings: (settings: AppSettings) => void;
  updateSetting: <K extends AppSettingKey>(key: K, value: AppSettings[K]) => void;
};

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: { ...defaultAppSettings },
  replaceSettings: (settings) => set({ settings }),
  updateSetting: (key, value) =>
    set((state) => ({
      settings: { ...state.settings, [key]: value },
    })),
}));
