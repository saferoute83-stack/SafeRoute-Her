import { expect } from 'chai';
import { buildDriver, APP_PACKAGE, findWebviewContext } from '../helpers/driver.mjs';

let driver;
let webview;

before(async function () {
  this.timeout(180000);
  driver = await buildDriver();
});

after(async () => {
  if (driver) await driver.deleteSession();
});

describe('SafeHer App :: Native / Device behaviour', () => {
  it('TC-APP-001 launches the app and creates an Appium session', async () => {
    expect(driver.sessionId).to.be.a('string').and.not.empty;
  });

  it('TC-APP-002 launches the correct package (org.safeher.route)', async () => {
    expect(await driver.getCurrentPackage()).to.equal(APP_PACKAGE);
  });

  it('TC-APP-003 opens the MainActivity', async () => {
    expect(await driver.getCurrentActivity()).to.contain('MainActivity');
  });

  it('TC-APP-004 reports the app as installed', async () => {
    expect(await driver.isAppInstalled(APP_PACKAGE)).to.equal(true);
  });

  it('TC-APP-005 exposes a non-zero screen size', async () => {
    const s = await driver.getWindowSize();
    expect(s.width).to.be.greaterThan(0);
    expect(s.height).to.be.greaterThan(0);
  });

  it('TC-APP-006 starts in a valid orientation', async () => {
    expect(['PORTRAIT', 'LANDSCAPE']).to.include(await driver.getOrientation());
  });

  it('TC-APP-007 exposes the Capacitor WebView context', async () => {
    webview = await findWebviewContext(driver);
    expect(webview).to.be.a('string');
  });

  it('TC-APP-008 survives background + resume without crashing', async () => {
    await driver.background(2);
    expect(await driver.getCurrentPackage()).to.equal(APP_PACKAGE);
  });

  it('TC-APP-009 can switch to the WebView context', async () => {
    if (!webview) webview = await findWebviewContext(driver);
    await driver.switchContext(webview);
    expect(await driver.getContext()).to.contain('WEBVIEW');
  });

  it('TC-APP-010 can switch back to the NATIVE_APP context', async () => {
    await driver.switchContext('NATIVE_APP');
    expect(await driver.getContext()).to.equal('NATIVE_APP');
  });

  it('TC-APP-011 loads the SafeHer document title in the WebView', async () => {
    await driver.switchContext(webview);
    expect(await driver.getTitle()).to.contain('SafeHer Route');
    await driver.switchContext('NATIVE_APP');
  });

  it('TC-APP-012 keeps the session alive after an idle wait', async () => {
    await driver.pause(500);
    expect(driver.sessionId).to.be.a('string');
  });

  it('TC-APP-013 can be rotated to landscape', async () => {
    await driver.setOrientation('LANDSCAPE');
    expect(await driver.getOrientation()).to.equal('LANDSCAPE');
  });

  it('TC-APP-014 can be rotated back to portrait', async () => {
    await driver.setOrientation('PORTRAIT');
    expect(await driver.getOrientation()).to.equal('PORTRAIT');
  });
});
