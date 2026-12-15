import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { SafeAreaView } from 'react-native-safe-area-context';

import { initializeAppDatabase } from '@/services/database/app-database';
import { useSettingsStore } from '@/store/settings-store';
import { colors } from '@/theme/colors';

type DatabaseState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; database: SQLiteDatabase };

const DatabaseContext = createContext<SQLiteDatabase | null>(null);

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error desconocido al abrir la base de datos.';
}

export function AppDatabaseProvider({ children }: PropsWithChildren) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<DatabaseState>({ status: 'loading' });
  const replaceSettings = useSettingsStore((store) => store.replaceSettings);

  useEffect(() => {
    let active = true;

    void initializeAppDatabase().then(
      ({ database, settings }) => {
        if (active) {
          replaceSettings(settings);
          setState({ status: 'ready', database });
        }
      },
      (error: unknown) => {
        if (active) {
          setState({ status: 'error', message: getErrorMessage(error) });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [attempt, replaceSettings]);

  if (state.status === 'loading') {
    return (
      <DatabaseStatusScreen
        title="Abriendo Apache Navigator"
        message="Preparando los ajustes guardados…"
      />
    );
  }

  if (state.status === 'error') {
    return (
      <DatabaseStatusScreen
        title="No se pudo abrir la base de datos"
        message={state.message}
        onRetry={() => {
          setState({ status: 'loading' });
          setAttempt((current) => current + 1);
        }}
      />
    );
  }

  return <DatabaseContext.Provider value={state.database}>{children}</DatabaseContext.Provider>;
}

export function useAppDatabase(): SQLiteDatabase {
  const database = useContext(DatabaseContext);
  if (!database) {
    throw new Error('La base de datos solo está disponible dentro de AppDatabaseProvider.');
  }
  return database;
}

type DatabaseStatusScreenProps = {
  title: string;
  message: string;
  onRetry?: () => void;
};

function DatabaseStatusScreen({ title, message, onRetry }: DatabaseStatusScreenProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
        {onRetry ? (
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
            <Text style={styles.buttonLabel}>Reintentar</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    color: colors.secondary,
    fontSize: 16,
    textAlign: 'center',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    minWidth: 180,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
});
