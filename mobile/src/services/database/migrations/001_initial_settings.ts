import type { SQLiteDatabase } from 'expo-sqlite';

export const initialSettingsMigration = {
  version: 1,
  async up(database: SQLiteDatabase) {
    await database.execAsync(`
      CREATE TABLE settings (
        id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
        voice_mode TEXT NOT NULL DEFAULT 'disabled'
          CHECK (voice_mode IN ('disabled', 'essential', 'complete')),
        voice_speed REAL NOT NULL DEFAULT 1
          CHECK (voice_speed >= 0.5 AND voice_speed <= 2),
        avoid_highways INTEGER NOT NULL DEFAULT 0
          CHECK (avoid_highways IN (0, 1)),
        avoid_tolls INTEGER NOT NULL DEFAULT 0
          CHECK (avoid_tolls IN (0, 1)),
        avoid_unpaved INTEGER NOT NULL DEFAULT 0
          CHECK (avoid_unpaved IN (0, 1)),
        route_type TEXT NOT NULL DEFAULT 'fastest'
          CHECK (route_type IN ('fastest', 'shortest')),
        welcome_completed INTEGER NOT NULL DEFAULT 0
          CHECK (welcome_completed IN (0, 1))
      );
      INSERT INTO settings (id) VALUES (1);
    `);
  },
};
