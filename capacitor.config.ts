import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.frame.videoeditor',
  appName: 'FRAME',
  webDir: 'dist',
  backgroundColor: '#0d0e10',
  android: { minWebViewVersion: 120 }
};

export default config;
