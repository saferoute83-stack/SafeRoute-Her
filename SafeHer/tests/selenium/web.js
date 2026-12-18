import { By, until } from 'selenium-webdriver';
import { BASE_URL } from '../helpers/config.js';

export const button = text => By.xpath("//button[normalize-space(.)='" + text + "']");
export const nav = text => By.xpath("//aside//nav//button[normalize-space(.)='" + text + "']");
export async function see(driver, selector) {
  const by = typeof selector === 'string' ? By.css(selector) : selector;
  return driver.wait(async () => {
    for (const node of await driver.findElements(by)) {
      try { if (await node.isDisplayed()) return node; } catch { /* React replaced this element. */ }
    }
    return false;
  }, 6500, 'Expected visible ' + by, 100);
}
export async function click(driver, selector) {
  const control = await see(driver, selector);
  await driver.wait(until.elementIsEnabled(control), 5000);
  await driver.executeScript("arguments[0].scrollIntoView({block:'center',behavior:'instant'})",control);
  await control.click();
}
export async function signIn(driver, account) {
  if (!['localhost', '127.0.0.1'].includes(new URL(BASE_URL).hostname)) throw Error('Use a local fixture server for seeded accounts');
  await driver.get(BASE_URL);
  await driver.executeScript('localStorage.clear()');
  await driver.navigate().refresh();
  await click(driver,'button.primary-action');
  await (await see(driver, 'input[type=email]')).sendKeys(account.email);
  await (await see(driver, '#password')).sendKeys(account.password);
  await click(driver, 'form button[type=submit]');
  await see(driver,'section[aria-label="Plan a route"]');
}
