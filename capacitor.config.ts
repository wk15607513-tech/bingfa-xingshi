/**
 * TapTap 手游混合端封装配置 (Capacitor Android/iOS Ready)
 * 配合 `npm run build && npx cap sync` 可直接生成 Android Studio / Xcode 工程，
 * 并接入 TapSDK (登录 / 防沉迷 / 成就 / 云存档) 上线 TapTap。
 */
const config = {
  appId: 'com.bingfa.xingjun.taptap',
  appName: '兵法·兴师',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0e0c0a',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#0e0c0a',
    contentInset: 'never',
    preferredContentMode: 'mobile',
  },
};

export default config;
