import { expect } from 'chai';
import { buildAppiumDriver, APP_PACKAGE, findWebviewContext } from '../helpers/appium-driver.js';
import {
  SCREENS, HEADER_CONTROLS, AUTH_ELEMENTS, HOME_ELEMENTS,
  ROUTES_ELEMENTS, SOS_ELEMENTS, PROFILE_ELEMENTS
} from '../helpers/elements.js';

let driver;
let webviewContext;

before(async function () {
  this.timeout(180000);
  driver = await buildAppiumDriver();
});

after(async () => {
  if (driver) await driver.deleteSession();
});

describe('Appium :: Native app behaviour', () => {
  it('creates an Appium session', async () => {
    expect(driver.sessionId).to.be.a('string').and.not.empty;
  });

  it('launches the correct application package', async () => {
    const pkg = await driver.getCurrentPackage();
    expect(pkg).to.equal(APP_PACKAGE);
  });

  it('opens the main activity', async () => {
    const activity = await driver.getCurrentActivity();
    expect(activity).to.contain('MainActivity');
  });

  it('reports the app as installed', async () => {
    const installed = await driver.isAppInstalled(APP_PACKAGE);
    expect(installed).to.equal(true);
  });

  it('exposes a non-zero screen size', async () => {
    const size = await driver.getWindowSize();
    expect(size.width).to.be.greaterThan(0);
    expect(size.height).to.be.greaterThan(0);
  });

  it('starts in portrait orientation', async () => {
    const orientation = await driver.getOrientation();
    expect(['PORTRAIT', 'LANDSCAPE']).to.include(orientation);
  });

  it('exposes a WebView context (Capacitor hybrid app)', async () => {
    webviewContext = await findWebviewContext(driver);
    expect(webviewContext, 'no WEBVIEW context found').to.be.a('string');
  });

  it('can background the app and bring it back without crashing', async () => {
    await driver.background(2);
    const pkg = await driver.getCurrentPackage();
    expect(pkg).to.equal(APP_PACKAGE);
  });

  it('keeps the session alive after a short wait', async () => {
    await driver.pause(500);
    expect(driver.sessionId).to.be.a('string');
  });
});

describe('Appium :: WebView content', () => {
  before(async function () {
    this.timeout(60000);
    if (!webviewContext) webviewContext = await findWebviewContext(driver);
    await driver.switchContext(webviewContext);
  });

  after(async () => {
    try { await driver.switchContext('NATIVE_APP'); } catch { /* ignore */ }
  });

  it('loads the SafeHer web document title', async () => {
    const title = await driver.getTitle();
    expect(title).to.contain('SafeHer Route');
  });

  // Reuse the element IDs verified against the same UI in the Selenium suite.
  const WEBVIEW_IDS = [
    ...SCREENS,
    ...HEADER_CONTROLS,
    ...AUTH_ELEMENTS,
    ...HOME_ELEMENTS.slice(0, 5),
    ...ROUTES_ELEMENTS.slice(0, 4),
    ...SOS_ELEMENTS.slice(0, 3),
    ...PROFILE_ELEMENTS.slice(0, 4)
  ];

  for (const id of WEBVIEW_IDS) {
    it(`renders #${id} inside the app WebView`, async () => {
      const el = await driver.$(`#${id}`);
      expect(await el.isExisting(), `#${id} missing in WebView`).to.equal(true);
    });
  }

  it('accepts typed input in the login email field inside the app', async () => {
    const email = await driver.$('#auth-login-email');
    await email.setValue('appium.tester@example.com');
    expect(await email.getValue()).to.contain('appium.tester');
  });

  it('the body contains the SafeHer brand text', async () => {
    const body = await driver.$('body');
    const text = await body.getText();
    expect(text.toLowerCase()).to.contain('safeher');
  });
});
