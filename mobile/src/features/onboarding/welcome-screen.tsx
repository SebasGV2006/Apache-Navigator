import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppDatabase } from '@/components/app-database-provider';
import { persistAppSetting } from '@/services/database/persist-setting';
import { colors } from '@/theme/colors';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

export function WelcomeScreen() {
  const database = useAppDatabase();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const completeWelcome = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await persistAppSetting(database, 'welcomeCompleted', true);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const requestLocationAndContinue = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await Location.requestForegroundPermissionsAsync();
      await persistAppSetting(database, 'welcomeCompleted', true);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Bienvenido a Apache Navigator</Text>
        <Text style={styles.intro}>
          Una app de navegación pensada para acompañarte en tus recorridos en motocicleta.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Antes de continuar</Text>
          <Text style={styles.item}>
            • El GPS se usa para las funciones de ubicación cuando estás usando la app.
          </Text>
          <Text style={styles.item}>
            • La conexión con la TVS Apache RTR 160 es una simulación, no una conexión real.
          </Text>
          <Text style={styles.item}>
            • No manipules el teléfono mientras conduces.
          </Text>
        </View>

        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void requestLocationAndContinue()}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && !busy ? styles.buttonPressed : null,
            busy ? styles.buttonDisabled : null,
          ]}>
          <Text style={styles.buttonLabel}>Permitir ubicación y continuar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void completeWelcome()}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && !busy ? styles.buttonPressed : null,
            busy ? styles.buttonDisabled : null,
          ]}>
          <Text style={styles.secondaryButtonLabel}>Continuar sin ubicación</Text>
        </Pressable>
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
    justifyContent: 'center',
    gap: 20,
    padding: 24,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  intro: {
    color: colors.secondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  card: {
    gap: 14,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  item: {
    color: colors.secondary,
    fontSize: 15,
    lineHeight: 22,
  },
  error: {
    color: colors.accent,
    fontSize: 14,
  },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.secondary,
    borderRadius: 12,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryButtonLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
