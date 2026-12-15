import { StyleSheet, Text, View } from 'react-native';

import type { GpsStatus } from '@/services/location/gps-status';
import { colors } from '@/theme/colors';

const statusLabels: Record<GpsStatus, string> = {
  'no-permission': 'Sin permiso',
  searching: 'Buscando',
  precise: 'Preciso',
  weak: 'Débil',
  ready: 'Listo',
};

const statusColors: Record<GpsStatus, string> = {
  'no-permission': colors.accent,
  searching: colors.warning,
  precise: colors.success,
  weak: colors.warning,
  ready: colors.success,
};

type GpsStatusCardProps = {
  status: GpsStatus;
  detail: string;
  speed?: string;
  errorMessage?: string | null;
};

export function GpsStatusCard({
  status,
  detail,
  speed,
  errorMessage,
}: GpsStatusCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Estado GPS</Text>
      <View style={styles.statusRow}>
        <View style={[styles.indicator, { backgroundColor: statusColors[status] }]} />
        <Text style={[styles.status, { color: statusColors[status] }]}>
          {statusLabels[status]}
        </Text>
      </View>
      <Text style={styles.detail}>{detail}</Text>
      {speed !== undefined ? (
        <View style={styles.speedRow}>
          <Text style={styles.speedLabel}>Velocidad GPS (estimada)</Text>
          <Text style={styles.speed}>{speed}</Text>
        </View>
      ) : null}
      {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
  },
  indicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  status: {
    fontSize: 16,
    fontWeight: '700',
  },
  detail: {
    color: colors.secondary,
    fontSize: 14,
    lineHeight: 20,
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
  },
  speedLabel: {
    flex: 1,
    color: colors.secondary,
    fontSize: 14,
  },
  speed: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  error: {
    color: colors.accent,
    fontSize: 14,
    lineHeight: 20,
  },
});
