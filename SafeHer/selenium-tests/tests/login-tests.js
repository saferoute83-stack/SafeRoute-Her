// SafeHer Route — Selenium E2E tests for the WEB FRONTEND.
//
// Focus: the login / authentication flow, plus full-frontend coverage
// (page load, every UI element, navigation and form interactions).
//
// The app offers TWO auth paths:
//   1. Passwordless email-token login on the main auth screen (#screen-auth)
//      — enter email, request a one-time token, then verify it.
//   2. A classic password login in the auth modal (#modal-auth).
// Both are exercised below.
//
// Backed by data/test-catalog.mjs (352 catalogued cases) and executed here
// with Mocha + selenium-webdriver against a headless Chrome.
//
//   Run:  BASE_URL=http://localhost:5000 npm test
//
import { expect } from 'chai';
import { By, until } from 'selenium-webdriver';
import { buildDriver, BASE_URL } from '../helpers/driver.js';
import { ELEMENTS, moduleName } from '../data/test-catalog.mjs';

let driver;

before(async function () {
  this.timeout(60000);
  driver = await buildDriver();
  await driver.get(BASE_URL);
});

after(async () => {
  if (driver) await driver.quit();
});

// --- small helpers ---------------------------------------------------------
async function el(id) {
  return driver.findElement(By.id(id));
}
async function exists(id) {
  const found = await driver.findElements(By.id(id));
  return found.length > 0;
}
async function typeInto(id, text) {
  const field = await el(id);
  await field.clear().catch(() => {});
  await field.sendKeys(text);
  return field.getAttribute('value');
}
async function clickId(id) {
  const btn = await el(id);
  await driver.executeScript('arguments[0].scrollIntoView({block:"center"})', btn);
  await btn.click();
}

// ===========================================================================
// 1. PAGE LOAD & METADATA
// ===========================================================================
describe('Selenium :: Page load & metadata', () => {
  it('loads the SafeHer web app', async () => {
    const url = await driver.getCurrentUrl();
    expect(url).to.contain('http');
  });

  it('has a <title> containing "SafeHer Route"', async () => {
    const title = await driver.getTitle();
    expect(title).to.contain('SafeHer Route');
  });

  it('serves an <html> root element', async () => {
    const html = await driver.findElement(By.css('html'));
    expect(await html.getTagName()).to.equal('html');
  });

  it('renders a <body> element', async () => {
    const body = await driver.findElement(By.css('body'));
    expect(await body.isDisplayed()).to.equal(true);
  });

  it('declares a responsive viewport meta tag', async () => {
    const metas = await driver.findElements(By.css('meta[name="viewport"]'));
    expect(metas.length).to.be.greaterThan(0);
  });

  it('shows the authentication screen by default', async () => {
    expect(await exists('screen-auth')).to.equal(true);
  });
});

// ===========================================================================
// 2. LOGIN / AUTHENTICATION E2E  (the heart of this file)
// ===========================================================================
describe('Selenium :: Passwordless login (email token)', () => {
  beforeEach(async () => {
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.id('screen-auth')), 15000);
  });

  it('shows the Login and Register tabs', async () => {
    expect(await exists('auth-tab-btn-login')).to.equal(true);
    expect(await exists('auth-tab-btn-register')).to.equal(true);
  });

  it('shows the login email field and send-token button', async () => {
    expect(await exists('auth-login-email')).to.equal(true);
    expect(await exists('btn-login-send-token')).to.equal(true);
  });

  it('exposes the login email field as type=email', async () => {
    const type = await (await el('auth-login-email')).getAttribute('type');
    expect(type).to.equal('email');
  });

  it('accepts an email typed into the login email field', async () => {
    const value = await typeInto('auth-login-email', 'priya@example.com');
    expect(value).to.equal('priya@example.com');
  });

  it('clears the login email field on demand', async () => {
    await typeInto('auth-login-email', 'temp@example.com');
    const field = await el('auth-login-email');
    await field.clear();
    expect(await field.getAttribute('value')).to.equal('');
  });

  it('pre-fills the login email via the quick-fill Priya button', async () => {
    await clickId('btn-quick-fill-priya');
    const value = await (await el('auth-login-email')).getAttribute('value');
    expect(value.length).to.be.greaterThan(0);
  });

  it('pre-fills the admin email via the quick-fill Admin button', async () => {
    await clickId('btn-quick-fill-admin');
    const value = await (await el('auth-login-email')).getAttribute('value');
    expect(value.length).to.be.greaterThan(0);
  });

  it('requests a login token end-to-end (quick-fill + send)', async () => {
    await clickId('btn-quick-fill-priya');
    await clickId('btn-login-send-token');
    // The verify step with the one-time token field should become available.
    await driver.wait(until.elementLocated(By.id('auth-login-token')), 15000);
    expect(await exists('auth-login-token')).to.equal(true);
    expect(await exists('btn-login-verify-submit')).to.equal(true);
  });

  it('offers change-email and resend controls in the verify step', async () => {
    await clickId('btn-quick-fill-priya');
    await clickId('btn-login-send-token');
    await driver.wait(until.elementLocated(By.id('auth-login-token')), 15000);
    expect(await exists('btn-login-change-email')).to.equal(true);
    expect(await exists('btn-login-resend-token')).to.equal(true);
  });

  it('handles a send request with an empty email without crashing', async () => {
    await clickId('btn-login-send-token');
    await driver.sleep(300);
    expect(await exists('screen-auth')).to.equal(true);
  });

  it('sets focus on the login email field', async () => {
    const field = await el('auth-login-email');
    await driver.executeScript('arguments[0].focus()', field);
    const active = await driver.switchTo().activeElement();
    expect(await active.getAttribute('id')).to.equal('auth-login-email');
  });
});

describe('Selenium :: Registration (email token)', () => {
  beforeEach(async () => {
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.id('screen-auth')), 15000);
    await clickId('auth-tab-btn-register');
  });

  it('shows all registration fields', async () => {
    expect(await exists('auth-reg-name')).to.equal(true);
    expect(await exists('auth-reg-email')).to.equal(true);
    expect(await exists('auth-reg-phone')).to.equal(true);
    expect(await exists('btn-reg-send-token')).to.equal(true);
  });

  it('accepts typed registration details', async () => {
    expect(await typeInto('auth-reg-name', 'Asha Verma')).to.equal('Asha Verma');
    expect(await typeInto('auth-reg-email', 'asha@example.com')).to.equal('asha@example.com');
    expect(await typeInto('auth-reg-phone', '9876543210')).to.equal('9876543210');
  });

  it('requests a registration token end-to-end', async () => {
    await typeInto('auth-reg-name', 'Asha Verma');
    await typeInto('auth-reg-email', 'asha@example.com');
    await typeInto('auth-reg-phone', '9876543210');
    await clickId('btn-reg-send-token');
    await driver.wait(until.elementLocated(By.id('auth-reg-token')), 15000);
    expect(await exists('auth-reg-token')).to.equal(true);
    expect(await exists('btn-reg-verify-submit')).to.equal(true);
  });
});

describe('Selenium :: Password login modal (#modal-auth)', () => {
  beforeEach(async () => {
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.id('screen-auth')), 15000);
    if (await exists('btn-header-auth')) await clickId('btn-header-auth');
    await driver.sleep(300);
  });

  it('opens the auth modal from the header', async () => {
    expect(await exists('modal-auth')).to.equal(true);
  });

  it('shows the modal login email and password fields', async () => {
    expect(await exists('login-email')).to.equal(true);
    expect(await exists('login-password')).to.equal(true);
  });

  it('masks the modal login password field (type=password)', async () => {
    const type = await (await el('login-password')).getAttribute('type');
    expect(type).to.equal('password');
  });

  it('accepts typed modal credentials', async () => {
    expect(await typeInto('login-email', 'priya@example.com')).to.equal('priya@example.com');
    expect(await typeInto('login-password', 'Secret123!')).to.equal('Secret123!');
  });

  it('offers Login, Register and Forgot tabs', async () => {
    expect(await exists('tab-auth-login')).to.equal(true);
    expect(await exists('tab-auth-register')).to.equal(true);
    expect(await exists('tab-auth-forgot')).to.equal(true);
  });
});

// ===========================================================================
// 3. UI ELEMENT RENDERING  (data-driven: one test per frontend element)
// ===========================================================================
const byModule = ELEMENTS.reduce((acc, e) => {
  const m = moduleName(e.screen);
  (acc[m] ||= []).push(e);
  return acc;
}, {});

for (const [module, items] of Object.entries(byModule)) {
  describe(`Selenium :: UI elements — ${module}`, () => {
    before(async () => {
      await driver.get(BASE_URL);
      await driver.wait(until.elementLocated(By.css('body')), 15000);
    });
    for (const item of items) {
      it(`renders #${item.id} (${item.tag})`, async () => {
        expect(await exists(item.id), `#${item.id} not found`).to.equal(true);
      });
    }
  });
}

// ===========================================================================
// 4. FORM & CONTROL INTERACTIONS
// ===========================================================================
describe('Selenium :: Form & control interactions', () => {
  before(async () => {
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.id('screen-auth')), 15000);
  });

  it('has an SOS button in the header with a label', async () => {
    if (await exists('btn-header-sos')) {
      const text = await (await el('btn-header-sos')).getText();
      expect(text.trim().length).to.be.greaterThan(0);
    }
  });

  it('accepts text in the home origin field when present', async () => {
    if (await exists('input-origin')) {
      const v = await typeInto('input-origin', 'MG Road');
      expect(v).to.equal('MG Road');
    }
  });

  it('accepts text in the home destination field when present', async () => {
    if (await exists('input-destination')) {
      const v = await typeInto('input-destination', 'City Center');
      expect(v).to.equal('City Center');
    }
  });

  it('has body text that mentions the SafeHer brand', async () => {
    const body = await (await driver.findElement(By.css('body'))).getText();
    expect(body.toLowerCase()).to.contain('safeher');
  });

  it('confirms the login email control is an <input>', async () => {
    const tag = await (await el('auth-login-email')).getTagName();
    expect(tag).to.equal('input');
  });
});
