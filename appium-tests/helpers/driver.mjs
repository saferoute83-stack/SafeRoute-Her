import { remote } from 'webdriverio';

// Appium capabilities for the SafeHer Capacitor Android app.
export function capabilities() {
  return {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': process.env.ANDROID_DEVICE || 'Android Emulator',
    'appium:app': process.env.APK_PATH,
    'appium:appPackage': 'org.safeher.route',
    'appium:appActivity': '.MainActivity',
    'appium:autoGrantPermissions': true,
    'appium:chromedriverAutodownload': true,
    'appium:newCommandTimeout': 300,
    'appium:autoWebviewTimeout': 20000,
    'appium:ensureWebviewsHavePages': true,
    'appium:nativeWebScreenshot': true
  };
}

export async function buildDriver() {
  return await remote({
    hostname: process.env.APPIUM_HOST || '127.0.0.1',
    port: Number(process.env.APPIUM_PORT || 4723),
    path: '/',
    logLevel: 'error',
    capabilities: capabilities()
  });
}

export const APP_PACKAGE = 'org.safeher.route';

export async function findWebviewContext(driver) {
  for (let i = 0; i < 12; i++) {
    const contexts = await driver.getContexts();
    const wv = contexts.find((c) => String(c).includes('WEBVIEW'));
    if (wv) return String(wv);
    await driver.pause(1500);
  }
  return null;
}
