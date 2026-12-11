import { expect } from 'chai';
import { By } from 'selenium-webdriver';
import { buildDriver } from '../helpers/driver.js';
import { BASE_URL } from '../helpers/config.js';
import {
  SCREENS, HEADER_CONTROLS, AUTH_ELEMENTS, HOME_ELEMENTS, ROUTES_ELEMENTS,
  NAV_ELEMENTS, FACILITIES_ELEMENTS, SOS_ELEMENTS, PROFILE_ELEMENTS,
  ADMIN_ELEMENTS, MODALS, FORM_FIELDS
} from '../helpers/elements.js';

let driver;

before(async function () {
  this.timeout(60000);
  driver = await buildDriver();
  await driver.get(BASE_URL);
});

after(async () => {
  if (driver) await driver.quit();
});

async function present(id) {
  const el = await driver.findElement(By.id(id));
  return el;
}

const GROUPS = {
  'Screen containers': SCREENS,
  'Header controls': HEADER_CONTROLS,
  'Authentication screen': AUTH_ELEMENTS,
  'Home / map screen': HOME_ELEMENTS,
  'Route options screen': ROUTES_ELEMENTS,
  'Live navigation screen': NAV_ELEMENTS,
  'Nearby facilities screen': FACILITIES_ELEMENTS,
  'SOS & trusted contacts screen': SOS_ELEMENTS,
  'Profile settings screen': PROFILE_ELEMENTS,
  'Admin dashboard screen': ADMIN_ELEMENTS,
  'Modals': MODALS,
  'Form fields': FORM_FIELDS
};

describe('Selenium :: Page metadata', () => {
  it('loads with the correct page title', async () => {
    const title = await driver.getTitle();
    expect(title).to.contain('SafeHer Route');
  });

  it('serves a document with an <html> root element', async () => {
    const html = await driver.findElement(By.css('html'));
    expect(await html.getTagName()).to.equal('html');
  });
});

for (const [group, ids] of Object.entries(GROUPS)) {
  describe(`Selenium :: ${group}`, () => {
    for (const id of ids) {
      it(`renders element #${id}`, async () => {
        const el = await present(id);
        expect(el, `#${id} not found`).to.not.equal(null);
        const tag = await el.getTagName();
        expect(tag).to.be.a('string').and.not.empty;
      });
    }
  });
}
