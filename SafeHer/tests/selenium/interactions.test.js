import { expect } from 'chai';
import { By, Key } from 'selenium-webdriver';
import { buildDriver } from '../helpers/driver.js';
import { BASE_URL } from '../helpers/config.js';
import { button, click, see } from './web.js';

describe('Selenium :: Account interactions', function () {
  this.timeout(30000);
  let driver;
  before(async () => { driver = await buildDriver(); });
  after(async () => { if (driver) await driver.quit(); });
  beforeEach(async () => {
    await driver.get(BASE_URL);
    await click(driver, '.intro-actions .primary-action');
    await see(driver,'#password');
  });
  it('accepts typed input in the email field and masks passwords', async () => {
    const email = await see(driver,'form input[type=email]');
    await email.sendKeys('student.tester@example.invalid');
    expect(await email.getAttribute('value')).to.equal('student.tester@example.invalid');
    const password = await see(driver,'#password');
    expect(await password.getAttribute('type')).to.equal('password');
    await click(driver,'button[aria-label="Show password"]');
    expect(await password.getAttribute('type')).to.equal('text');
    await click(driver,'button[aria-label="Hide password"]');
    expect(await password.getAttribute('type')).to.equal('password');
  });
  it('does not expose the old demo or admin quick-fill shortcuts', async () => {
    expect(await driver.findElements(By.css('[id^="btn-quick-fill"],[data-demo-user]'))).to.have.length(0);
    expect((await driver.findElement(By.css('body')).getText()).toLowerCase()).not.to.include('quick-fill');
  });
  it('supports registration fields, password checks and returning to login', async () => {
    await click(driver,button('Create Account'));
    for (const [field,value] of [['full_name','QA Student'],['email','student@example.invalid'],['phone','+12025550121']]) {
      const input = await see(driver,'input[name='+field+']');
      await input.sendKeys(value);
      expect(await input.getAttribute('value')).to.equal(value);
    }
    for (const field of ['date_of_birth','gender']) {
      expect(await (await see(driver,'[name='+field+']')).getAttribute('required')).to.equal('true');
    }
    const submit=await see(driver,'form button[type=submit]');
    expect(await submit.isEnabled()).to.equal(false);
    await (await see(driver,'#password')).sendKeys('Example9!');
    const confirm = await see(driver,'#confirm-password');
    await confirm.sendKeys('Example9');
    expect(await submit.isEnabled()).to.equal(false);
    await confirm.sendKeys('!');
    expect(await submit.isEnabled()).to.equal(true);
    await confirm.sendKeys(Key.BACK_SPACE);
    expect(await submit.isEnabled()).to.equal(false);
    await click(driver,button('Sign In'));
    await see(driver,'input[autocomplete=current-password]');
  });
  for (const [width,height] of [[375,812],[768,1024],[1366,900]]) {
    it('keeps the sign-in form usable at '+width+' × '+height, async () => {
      await driver.manage().window().setRect({width,height});
      await see(driver,'input[type=email]');
      await see(driver,'button[type=submit]');
      expect(await driver.executeScript('return document.documentElement.scrollWidth <= innerWidth + 1')).to.equal(true);
      expect(await driver.getTitle()).to.contain('SafeHer Route');
    });
  }
});
