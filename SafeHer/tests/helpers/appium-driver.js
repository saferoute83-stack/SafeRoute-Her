import { remote } from 'webdriverio';

// Builds an Appium (webdriverio) session against the installed SafeHer Android app.
// APK_PATH must point at the built debug APK; the Appium server must be running on :4723.
export async function buildAppiumDriver() {
  const capabilities = {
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

  return await remote({
    hostname: process.env.APPIUM_HOST || '127.0.0.1',
    port: Number(process.env.APPIUM_PORT || 4723),
    path: '/',
    logLevel: 'error',
    capabilities
  });
}

export const APP_PACKAGE = 'org.safeher.route';

// Find the WebView context name exposed by the Capacitor app.
export async function findWebviewContext(driver) {
  for (let i = 0; i < 10; i++) {
    const contexts = await driver.getContexts();
    const wv = contexts.find((c) => String(c).includes('WEBVIEW'));
    if (wv) return String(wv);
    await driver.pause(1500);
  }
  return null;
}
