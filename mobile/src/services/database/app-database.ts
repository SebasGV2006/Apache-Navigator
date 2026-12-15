import * as SQLite from 'expo-sqlite';

import type { AppSettings } from '@/types/app-settings';
import { migrateDatabase } from './migrate';
import { readAppSettings } from './settings-repository';

const databaseName = 'apache-navigator.db';

type InitializedDatabase = {
  database: SQLite.SQLiteDatabase;
  settings: AppSettings;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initializationPromise: Promise<InitializedDatabase> | null = null;

function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync(databaseName).catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export function initializeAppDatabase(): Promise<InitializedDatabase> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      const database = await openDatabase();
      await migrateDatabase(database);
      const settings = await readAppSettings(database);
      return { database, settings };
    })().catch((error: unknown) => {
      initializationPromise = null;
      throw error;
    });
  }
  return initializationPromise;
}
