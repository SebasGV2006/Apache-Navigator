import type { SQLiteDatabase } from 'expo-sqlite';

import type { AppSettingKey, AppSettings } from '@/types/app-settings';
import { useSettingsStore } from '@/store/settings-store';
import { writeAppSetting } from './settings-repository';

export async function persistAppSetting<K extends AppSettingKey>(
  database: SQLiteDatabase,
  key: K,
  value: AppSettings[K],
): Promise<void> {
  await writeAppSetting(database, key, value);
  useSettingsStore.getState().updateSetting(key, value);
}
