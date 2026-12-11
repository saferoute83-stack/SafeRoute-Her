import { expect } from 'chai';
import { buildDriver, findWebviewContext } from '../helpers/driver.mjs';
import { ELEMENTS, moduleName } from '../data/test-catalog.mjs';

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

// Group the 286 frontend elements by screen/module so the report reads cleanly.
const byModule = {};
for (const el of ELEMENTS) {
  const m = moduleName(el.screen);
  (byModule[m] = byModule[m] || []).push(el);
}

for (const [module, els] of Object.entries(byModule)) {
  describe(`SafeHer App :: ${module} — UI elements render in WebView`, () => {
    for (const el of els) {
      it(`renders #${el.id} (${el.tag})`, async () => {
        const node = await driver.$(`#${el.id}`);
        expect(await node.isExisting(), `#${el.id} missing in WebView`).to.equal(true);
      });
    }
  });
}
