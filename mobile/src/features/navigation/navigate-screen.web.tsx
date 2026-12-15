import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import type { NavigateScreenProps } from './navigate-screen.types';

export function NavigateScreen(_props: NavigateScreenProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.title}>Navegar</Text>
        <Text style={styles.message}>
          El mapa de Apple está disponible en Expo Go para iPhone, no en la versión web.
        </Text>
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
    padding: 24,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  message: {
    marginTop: 12,
    color: colors.secondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
});
