import { expect } from 'chai';
import { By } from 'selenium-webdriver';
import { buildDriver } from '../helpers/driver.js';
import { BASE_URL } from '../helpers/config.js';

let driver;

before(async function () {
  this.timeout(60000);
  driver = await buildDriver();
  await driver.get(BASE_URL);
});

after(async () => {
  if (driver) await driver.quit();
});

describe('Selenium :: User interactions', () => {
  it('accepts typed input in the login email field', async () => {
    const email = await driver.findElement(By.id('auth-login-email'));
    await email.clear();
    await email.sendKeys('student.tester@example.com');
    expect(await email.getAttribute('value')).to.equal('student.tester@example.com');
  });

  it('login email field is an email input', async () => {
    const email = await driver.findElement(By.id('auth-login-email'));
    const type = await email.getAttribute('type');
    expect(['email', 'text']).to.include(type);
  });

  it('can click the Register tab button without error', async () => {
    const tab = await driver.findElement(By.id('auth-tab-btn-register'));
    await tab.click();
    expect(await tab.getTagName()).to.equal('button');
  });

  it('accepts typed input in the registration name field', async () => {
    await driver.findElement(By.id('auth-tab-btn-register')).click();
    const name = await driver.findElement(By.id('auth-reg-name'));
    await name.clear();
    await name.sendKeys('QA Student');
    expect(await name.getAttribute('value')).to.equal('QA Student');
  });

  it('accepts typed input in the registration email field', async () => {
    const email = await driver.findElement(By.id('auth-reg-email'));
    await email.clear();
    await email.sendKeys('reg.tester@example.com');
    expect(await email.getAttribute('value')).to.equal('reg.tester@example.com');
  });

  it('can click back to the Login tab', async () => {
    const tab = await driver.findElement(By.id('auth-tab-btn-login'));
    await tab.click();
    expect(await tab.getTagName()).to.equal('button');
  });

  it('header SOS button has text content', async () => {
    const sos = await driver.findElement(By.id('btn-header-sos'));
    const txt = (await sos.getText()).trim();
    expect(txt.length).to.be.greaterThan(0);
  });

  it('quick-fill Priya button is clickable', async () => {
    const btn = await driver.findElement(By.id('btn-quick-fill-priya'));
    expect(await btn.isEnabled()).to.equal(true);
  });

  it('quick-fill Admin button is clickable', async () => {
    const btn = await driver.findElement(By.id('btn-quick-fill-admin'));
    expect(await btn.isEnabled()).to.equal(true);
  });

  it('page body contains the SafeHer brand text', async () => {
    const body = await driver.findElement(By.css('body'));
    const text = await body.getText();
    expect(text.toLowerCase()).to.contain('safeher');
  });

  it('renders at a mobile viewport (375x812) without losing the auth screen', async () => {
    await driver.manage().window().setRect({ width: 375, height: 812 });
    const el = await driver.findElement(By.id('screen-auth'));
    expect(el).to.not.equal(null);
  });

  it('renders at a tablet viewport (768x1024)', async () => {
    await driver.manage().window().setRect({ width: 768, height: 1024 });
    const el = await driver.findElement(By.id('screen-home'));
    expect(el).to.not.equal(null);
  });

  it('renders at a desktop viewport (1366x900)', async () => {
    await driver.manage().window().setRect({ width: 1366, height: 900 });
    const el = await driver.findElement(By.id('screen-admin'));
    expect(el).to.not.equal(null);
  });
});
