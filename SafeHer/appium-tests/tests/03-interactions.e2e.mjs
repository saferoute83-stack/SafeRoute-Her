import { expect } from 'chai';
import { buildDriver, findWebviewContext } from '../helpers/driver.mjs';

let driver;

before(async function () {
  this.timeout(180000);
  driver = await buildDriver();
  const webview = await findWebviewContext(driver);
  await driver.switchContext(webview);
});

after(async () => {
  if (driver) await driver.deleteSession();
});

describe('SafeHer App :: User interactions (WebView)', () => {
  it('types an email into the login email field', async () => {
    const el = await driver.$('#auth-login-email');
    await el.setValue('appium.user@example.com');
    expect(await el.getValue()).to.contain('appium.user');
  });

  it('login email field is an input element', async () => {
    const el = await driver.$('#auth-login-email');
    expect(await el.getTagName()).to.equal('input');
  });

  it('taps the Register tab button', async () => {
    const el = await driver.$('#auth-tab-btn-register');
    await el.click();
    expect(await el.isExisting()).to.equal(true);
  });

  it('types a name into the registration name field', async () => {
    const el = await driver.$('#auth-reg-name');
    await el.setValue('QA Student');
    expect(await el.getValue()).to.contain('QA');
  });

  it('types an email into the registration email field', async () => {
    const el = await driver.$('#auth-reg-email');
    await el.setValue('reg.user@example.com');
    expect(await el.getValue()).to.contain('reg.user');
  });

  it('types a phone into the registration phone field', async () => {
    const el = await driver.$('#auth-reg-phone');
    await el.setValue('9876500000');
    expect(await el.getValue()).to.contain('98765');
  });

  it('taps the Login tab button', async () => {
    const el = await driver.$('#auth-tab-btn-login');
    await el.click();
    expect(await el.isExisting()).to.equal(true);
  });

  it('quick-fill Priya button is present', async () => {
    expect(await (await driver.$('#btn-quick-fill-priya')).isExisting()).to.equal(true);
  });

  it('quick-fill Admin button is present', async () => {
    expect(await (await driver.$('#btn-quick-fill-admin')).isExisting()).to.equal(true);
  });

  it('header SOS button has a non-empty label', async () => {
    const txt = await (await driver.$('#btn-header-sos')).getText();
    expect(txt.trim().length).to.be.greaterThan(0);
  });

  it('types an origin into the home origin field', async () => {
    const el = await driver.$('#input-origin');
    await el.setValue('Anna Nagar');
    expect(await el.getValue()).to.contain('Anna');
  });

  it('types a destination into the home destination field', async () => {
    const el = await driver.$('#input-destination');
    await el.setValue('Tidel Park');
    expect(await el.getValue()).to.contain('Tidel');
  });

  it('types into the nearby-facilities search field', async () => {
    const el = await driver.$('#input-facility-search');
    await el.setValue('hospital');
    expect(await el.getValue()).to.contain('hospital');
  });

  it('body contains the SafeHer brand text', async () => {
    const txt = await (await driver.$('body')).getText();
    expect(txt.toLowerCase()).to.contain('safeher');
  });
});
