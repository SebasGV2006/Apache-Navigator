import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { ApiConfigurationError, ApiError } from '@/services/api/api-error';
import { getHealthCheckUrl } from '@/services/api/api-url';
import { checkServerHealth } from '@/services/api/health';
import { HomeGpsStatusCard } from './gps-status-card';

type ConnectionStatus = 'checking' | 'connected' | 'offline';
type ConnectionState = {
  status: ConnectionStatus;
  apiUrl: string | null;
  errorMessage: string | null;
};

const statusLabels: Record<ConnectionStatus, string> = {
  checking: 'Comprobando',
  connected: 'Conectado',
  offline: 'Sin conexión',
};

const statusColors: Record<ConnectionStatus, string> = {
  checking: colors.warning,
  connected: colors.success,
  offline: colors.accent,
};

function getInitialConnectionState(): ConnectionState {
  try {
    return {
      status: 'checking',
      apiUrl: getHealthCheckUrl(),
      errorMessage: null,
    };
  } catch (error) {
    if (error instanceof ApiConfigurationError) {
      return {
        status: 'offline',
        apiUrl: null,
        errorMessage: error.message,
      };
    }
    throw error;
  }
}

export function HomeScreen() {
  const [connection, setConnection] = useState<ConnectionState>(getInitialConnectionState);

  const checkConnection = useCallback(async (url: string): Promise<ConnectionState> => {
    try {
      await checkServerHealth(url);
      return { status: 'connected', apiUrl: url, errorMessage: null };
    } catch (error) {
      if (error instanceof ApiError || error instanceof ApiConfigurationError) {
        return { status: 'offline', apiUrl: url, errorMessage: error.message };
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    const url = connection.apiUrl;
    if (!url) {
      return;
    }

    let active = true;
    void checkConnection(url).then(
      (nextConnection) => {
        if (active) {
          setConnection(nextConnection);
        }
      },
      (error: unknown) => {
        if (active) {
          setConnection({
            status: 'offline',
            apiUrl: url,
            errorMessage: 'Ocurrió un error inesperado al consultar el servidor.',
          });
        }
        throw error;
      },
    );

    return () => {
      active = false;
    };
  }, [checkConnection, connection.apiUrl]);

  const retryConnection = useCallback(() => {
    try {
      const url = getHealthCheckUrl();
      setConnection({ status: 'checking', apiUrl: url, errorMessage: null });
      void checkConnection(url).then(
        setConnection,
        (error: unknown) => {
          setConnection({
            status: 'offline',
            apiUrl: url,
            errorMessage: 'Ocurrió un error inesperado al consultar el servidor.',
          });
          throw error;
        },
      );
    } catch (error) {
      if (error instanceof ApiConfigurationError) {
        setConnection({ status: 'offline', apiUrl: null, errorMessage: error.message });
        return;
      }
      throw error;
    }
  }, [checkConnection]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Apache Navigator</Text>
        <Text style={styles.subtitle}>Base lista</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Servidor</Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIndicator,
                { backgroundColor: statusColors[connection.status] },
              ]}
            />
            <Text style={[styles.statusText, { color: statusColors[connection.status] }]}>
              {statusLabels[connection.status]}
            </Text>
          </View>
          <Text selectable style={styles.url}>
            {connection.apiUrl ?? 'URL no disponible'}
          </Text>
          {connection.errorMessage ? (
            <Text style={styles.error}>{connection.errorMessage}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={connection.status === 'checking'}
            onPress={retryConnection}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && connection.status !== 'checking' ? styles.retryButtonPressed : null,
              connection.status === 'checking' ? styles.retryButtonDisabled : null,
            ]}>
            <Text style={styles.retryLabel}>Reintentar</Text>
          </Pressable>
        </View>
        <HomeGpsStatusCard />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: 24,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  heading: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: colors.secondary,
    fontSize: 16,
    textAlign: 'center',
  },
  card: {
    gap: 16,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  statusIndicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
  },
  url: {
    color: colors.secondary,
    fontSize: 14,
    textAlign: 'center',
  },
  error: {
    color: colors.secondary,
    fontSize: 14,
  },
  retryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  retryButtonPressed: {
    opacity: 0.8,
  },
  retryButtonDisabled: {
    opacity: 0.55,
  },
  retryLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
});
