// Reuse web-travel's isolated browser, synthetic contacts and local server.
// No credentials, production URLs, map providers or messaging apps are needed.
const assert = require('node:assert/strict');

async function checkSos(page, btn) {
  await page.getByRole('heading',{name:'Trusted Contacts'}).first().waitFor();
  await page.getByRole('heading',{name:'Emergency Support'}).first().waitFor();
  await page.locator('a[href="tel:112"]').first().waitFor();
  await page.locator('a[href="tel:108"]').first().waitFor();
  await page.getByText(/^(Police|Hospital)$/).first().waitFor();
  assert.ok(await btn('Share Location via WhatsApp').isEnabled());
  const [started] = await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/share') && r.request().method()==='POST'),
    btn('Start practice').click()
  ]);
  assert.equal(started.status(),201);
  const payload=started.request().postDataJSON();
  assert.equal(payload.drill,true);
  assert.deepEqual(payload.contactIds,[]);
  await page.getByText('Practice only · No messages',{exact:true}).waitFor();
  assert.equal(await page.locator('a[href^="https://wa.me/"]').count(),0);
  assert.equal(await btn('Share with All').isEnabled(),false);
  const [stopped] = await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/stop') && r.request().method()==='POST'),
    btn('End practice').click()
  ]);
  assert.ok(stopped.ok());
  await page.getByText('Practice ended.',{exact:true}).first().waitFor();
  console.log('Emergency controls and practice without messages passed');
}
module.exports=checkSos;
if (require.main === module) require('./web-travel.cjs');
