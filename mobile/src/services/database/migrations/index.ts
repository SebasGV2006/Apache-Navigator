import { initialSettingsMigration } from './001_initial_settings';

export const databaseMigrations = [initialSettingsMigration] as const;
