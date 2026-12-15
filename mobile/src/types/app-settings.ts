export type VoiceMode = 'disabled' | 'essential' | 'complete';
export type RouteType = 'fastest' | 'shortest';

export type AppSettings = {
  voiceMode: VoiceMode;
  voiceSpeed: number;
  avoidHighways: boolean;
  avoidTolls: boolean;
  avoidUnpaved: boolean;
  routeType: RouteType;
  welcomeCompleted: boolean;
};

export type AppSettingKey = keyof AppSettings;

export const defaultAppSettings: AppSettings = {
  voiceMode: 'disabled',
  voiceSpeed: 1,
  avoidHighways: false,
  avoidTolls: false,
  avoidUnpaved: false,
  routeType: 'fastest',
  welcomeCompleted: false,
};
