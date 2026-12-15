import type { SQLiteDatabase } from 'expo-sqlite';

import type { AppSettingKey, AppSettings, RouteType, VoiceMode } from '@/types/app-settings';

type SettingsRow = {
  voice_mode: string;
  voice_speed: number;
  avoid_highways: number;
  avoid_tolls: number;
  avoid_unpaved: number;
  route_type: string;
  welcome_completed: number;
};

const settingColumns: Record<AppSettingKey, string> = {
  voiceMode: 'voice_mode',
  voiceSpeed: 'voice_speed',
  avoidHighways: 'avoid_highways',
  avoidTolls: 'avoid_tolls',
  avoidUnpaved: 'avoid_unpaved',
  routeType: 'route_type',
  welcomeCompleted: 'welcome_completed',
};

function isVoiceMode(value: string): value is VoiceMode {
  return value === 'disabled' || value === 'essential' || value === 'complete';
}

function isRouteType(value: string): value is RouteType {
  return value === 'fastest' || value === 'shortest';
}

function fromSqliteBoolean(value: number, columnName: string): boolean {
  if (value !== 0 && value !== 1) {
    throw new Error(`El ajuste ${columnName} contiene un valor inválido.`);
  }
  return value === 1;
}

export async function readAppSettings(database: SQLiteDatabase): Promise<AppSettings> {
  const row = await database.getFirstAsync<SettingsRow>(
    `SELECT
      voice_mode,
      voice_speed,
      avoid_highways,
      avoid_tolls,
      avoid_unpaved,
      route_type,
      welcome_completed
    FROM settings
    WHERE id = 1`,
  );

  if (!row) {
    throw new Error('No se encontró la fila de ajustes en la base de datos.');
  }
  if (!isVoiceMode(row.voice_mode)) {
    throw new Error('El modo de voz guardado no es válido.');
  }
  if (!isRouteType(row.route_type)) {
    throw new Error('El tipo de ruta guardado no es válido.');
  }
  if (!Number.isFinite(row.voice_speed) || row.voice_speed < 0.5 || row.voice_speed > 2) {
    throw new Error('La velocidad de voz guardada no es válida.');
  }

  return {
    voiceMode: row.voice_mode,
    voiceSpeed: row.voice_speed,
    avoidHighways: fromSqliteBoolean(row.avoid_highways, 'evitar autopistas'),
    avoidTolls: fromSqliteBoolean(row.avoid_tolls, 'evitar peajes'),
    avoidUnpaved: fromSqliteBoolean(row.avoid_unpaved, 'evitar vías sin pavimentar'),
    routeType: row.route_type,
    welcomeCompleted: fromSqliteBoolean(row.welcome_completed, 'bienvenida'),
  };
}

function toSqliteValue(value: AppSettings[AppSettingKey]): string | number {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return value;
}

export async function writeAppSetting<K extends AppSettingKey>(
  database: SQLiteDatabase,
  key: K,
  value: AppSettings[K],
): Promise<void> {
  const result = await database.runAsync(
    `UPDATE settings SET ${settingColumns[key]} = ? WHERE id = 1`,
    toSqliteValue(value),
  );

  if (result.changes !== 1) {
    throw new Error('No se pudo guardar el ajuste solicitado.');
  }
}
