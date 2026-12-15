import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppDatabase } from '@/components/app-database-provider';
import { persistAppSetting } from '@/services/database/persist-setting';
import type { AppSettingKey, AppSettings, RouteType, VoiceMode } from '@/types/app-settings';
import { useSettingsStore } from '@/store/settings-store';
import { colors } from '@/theme/colors';

type PermissionViewState =
  | { status: 'checking' }
  | { status: 'available'; label: string }
  | { status: 'error'; message: string };

const voiceOptions: { value: VoiceMode; label: string }[] = [
  { value: 'disabled', label: 'Desactivada' },
  { value: 'essential', label: 'Esencial' },
  { value: 'complete', label: 'Completa' },
];

const routeOptions: { value: RouteType; label: string }[] = [
  { value: 'fastest', label: 'Rápida' },
  { value: 'shortest', label: 'Corta' },
];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

function getPermissionLabel(permission: Location.LocationPermissionResponse): string {
  if (permission.granted) {
    return 'Permitido al usar la app';
  }
  if (permission.status === 'undetermined') {
    return 'Aún no solicitado';
  }
  return permission.canAskAgain ? 'Denegado' : 'Desactivado en los ajustes de iOS';
}

type OptionButtonProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

function OptionButton({ label, selected, onPress }: OptionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionButton,
        selected ? styles.optionButtonSelected : null,
        pressed ? styles.buttonPressed : null,
      ]}>
      <Text style={styles.optionLabel}>{label}</Text>
    </Pressable>
  );
}

type ToggleRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

function ToggleRow({ label, value, onValueChange }: ToggleRowProps) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        trackColor={{ false: colors.secondary, true: colors.accent }}
        thumbColor={colors.text}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

export function SettingsScreen() {
  const database = useAppDatabase();
  const settings = useSettingsStore((store) => store.settings);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permission, setPermission] = useState<PermissionViewState>({ status: 'checking' });
  const appVersion = Constants.expoConfig?.version;

  const refreshPermission = useCallback(async () => {
    try {
      const response = await Location.getForegroundPermissionsAsync();
      setPermission({ status: 'available', label: getPermissionLabel(response) });
    } catch (error) {
      setPermission({ status: 'error', message: getErrorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void Location.getForegroundPermissionsAsync().then(
      (response) => {
        setPermission({ status: 'available', label: getPermissionLabel(response) });
      },
      (error: unknown) => {
        setPermission({ status: 'error', message: getErrorMessage(error) });
      },
    );
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermission();
      }
    });
    return () => subscription.remove();
  }, [refreshPermission]);

  const saveSetting = async <K extends AppSettingKey>(
    key: K,
    value: AppSettings[K],
  ): Promise<void> => {
    setErrorMessage(null);
    try {
      await persistAppSetting(database, key, value);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  const openIosSettings = async () => {
    setErrorMessage(null);
    try {
      await Linking.openURL('app-settings:');
    } catch (error) {
      setErrorMessage(`No se pudieron abrir los ajustes de iOS: ${getErrorMessage(error)}`);
    }
  };

  const changeVoiceSpeed = (delta: number) => {
    const nextSpeed = Math.round((settings.voiceSpeed + delta) * 10) / 10;
    void saveSetting('voiceSpeed', Math.min(2, Math.max(0.5, nextSpeed)));
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Ajustes</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Voz</Text>
          {voiceOptions.map((option) => (
            <OptionButton
              key={option.value}
              label={option.label}
              selected={settings.voiceMode === option.value}
              onPress={() => void saveSetting('voiceMode', option.value)}
            />
          ))}
          <View style={styles.speedRow}>
            <Text style={styles.rowLabel}>Velocidad de voz</Text>
            <View style={styles.speedControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reducir velocidad de voz"
                disabled={settings.voiceSpeed <= 0.5}
                onPress={() => changeVoiceSpeed(-0.1)}
                style={({ pressed }) => [
                  styles.speedButton,
                  pressed ? styles.buttonPressed : null,
                  settings.voiceSpeed <= 0.5 ? styles.buttonDisabled : null,
                ]}>
                <Text style={styles.speedButtonLabel}>−</Text>
              </Pressable>
              <Text style={styles.speedValue}>{settings.voiceSpeed.toFixed(1)}×</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aumentar velocidad de voz"
                disabled={settings.voiceSpeed >= 2}
                onPress={() => changeVoiceSpeed(0.1)}
                style={({ pressed }) => [
                  styles.speedButton,
                  pressed ? styles.buttonPressed : null,
                  settings.voiceSpeed >= 2 ? styles.buttonDisabled : null,
                ]}>
                <Text style={styles.speedButtonLabel}>+</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferencias de ruta</Text>
          <ToggleRow
            label="Evitar autopistas"
            value={settings.avoidHighways}
            onValueChange={(value) => void saveSetting('avoidHighways', value)}
          />
          <ToggleRow
            label="Evitar peajes"
            value={settings.avoidTolls}
            onValueChange={(value) => void saveSetting('avoidTolls', value)}
          />
          <ToggleRow
            label="Evitar vías sin pavimentar"
            value={settings.avoidUnpaved}
            onValueChange={(value) => void saveSetting('avoidUnpaved', value)}
          />
          <Text style={styles.subheading}>Tipo de ruta</Text>
          {routeOptions.map((option) => (
            <OptionButton
              key={option.value}
              label={option.label}
              selected={settings.routeType === option.value}
              onPress={() => void saveSetting('routeType', option.value)}
            />
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ubicación</Text>
          <View style={styles.permissionRow}>
            <Text style={styles.rowLabel}>Permiso de ubicación</Text>
            {permission.status === 'checking' ? (
              <Text style={styles.rowValue}>Comprobando…</Text>
            ) : permission.status === 'available' ? (
              <Text style={styles.rowValue}>{permission.label}</Text>
            ) : (
              <Text style={styles.error}>{permission.message}</Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openIosSettings()}
            style={({ pressed }) => [
              styles.settingsButton,
              pressed ? styles.buttonPressed : null,
            ]}>
            <Text style={styles.settingsButtonLabel}>Abrir ajustes de iOS</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Aplicación</Text>
          <Text style={styles.rowValue}>
            Versión {appVersion ?? 'no disponible'}
          </Text>
        </View>

        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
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
    gap: 24,
    padding: 20,
    paddingBottom: 36,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  section: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  subheading: {
    color: colors.secondary,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
  },
  optionButton: {
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.secondary,
    borderRadius: 12,
  },
  optionButtonSelected: {
    borderColor: colors.accent,
    backgroundColor: '#2A171D',
  },
  optionLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  toggleRow: {
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  rowValue: {
    color: colors.secondary,
    fontSize: 15,
    lineHeight: 22,
  },
  speedRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  speedControls: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  speedButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  speedButtonLabel: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  speedValue: {
    minWidth: 44,
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionRow: {
    minHeight: 56,
    justifyContent: 'center',
    gap: 4,
  },
  settingsButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  settingsButtonLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  error: {
    color: colors.accent,
    fontSize: 14,
    lineHeight: 20,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
});
