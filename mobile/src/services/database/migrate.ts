import type { SQLiteDatabase } from 'expo-sqlite';

import { databaseMigrations } from './migrations';

export async function migrateDatabase(database: SQLiteDatabase): Promise<void> {
  const versionRow = await database.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  let currentVersion = versionRow?.user_version ?? 0;
  const latestVersion = databaseMigrations.at(-1)?.version ?? 0;

  if (currentVersion > latestVersion) {
    throw new Error(
      `La base de datos está en la versión ${currentVersion}, superior a la compatible (${latestVersion}).`,
    );
  }

  for (const migration of databaseMigrations) {
    if (migration.version <= currentVersion) {
      continue;
    }
    if (migration.version !== currentVersion + 1) {
      throw new Error(`Falta la migración de base de datos ${currentVersion + 1}.`);
    }

    await database.withTransactionAsync(async () => {
      await migration.up(database);
      await database.execAsync(`PRAGMA user_version = ${migration.version};`);
    });
    currentVersion = migration.version;
  }
}
