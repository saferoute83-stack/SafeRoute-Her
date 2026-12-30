// Local browser + real auth router, isolated memory store and a simulated mail transport.
// No production database, contacts, SMTP server or external URLs are used.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire, registerHooks } = require('node:module');
const { chromium } = require('playwright');
const fromServer = createRequire(path.resolve(__dirname, '../server/package.json'));
const express = fromServer('express');
const mail = [];
const app = express();
const server = app.listen(0, '127.0.0.1');

// A transient configuration error or blocked Google script must leave a
// recovery action. Never send a credential or access a real identity service.
async function checkLoginRecovery(browser,base) {
  const page=await browser.newPage({viewport:{width:390,height:840},colorScheme:'dark'});
  let configs=0, scripts=0, writes=0;
  page.setDefaultTimeout(9000);
  await page.route('**/*',route=>{
    const request=route.request(), url=new URL(request.url());
    if (request.method()!=='GET') { writes++; return route.abort(); }
    if (url.href==='https://accounts.google.com/gsi/client') {
      if (++scripts===1) return route.abort();
      return route.fulfill({contentType:'application/javascript',body:
        "window.google={accounts:{id:{initialize(){},renderButton(host){host.innerHTML='<button>Local sign-in fixture</button>'}}}}"});
    }
    if (url.origin!==base || url.pathname.startsWith('/socket.io')) return route.abort();
    if (url.pathname==='/api/auth/config') {
      if (++configs===1) return route.fulfill({status:503,json:{success:false}});
      return route.fulfill({json:{googleEnabled:true,googleClientId:'web-fixture',emailEnabled:true}});
    }
    return route.continue();
  });
  await page.goto(base);
  const btn=name=>page.getByRole('button',{name,exact:true});
  await btn('Get Started').click();
  await btn('Retry sign-in options').click();
  await btn('Retry Google sign-in').click();
  await btn('Local sign-in fixture').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  assert.equal(writes,0);
  assert.equal(configs,3);
  assert.equal(scripts,2);
  await page.close();
  console.log('Sign-in configuration, blocked Google script recovery and system theme passed');
}

async function run() {
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const dist = path.resolve(__dirname, '../client/dist');
  Object.assign(process.env, {
    NODE_ENV:'test', APP_BASE_URL:base, SUPABASE_URL:'', SUPABASE_ANON_KEY:'', SUPABASE_SERVICE_ROLE_KEY:'',
    SMTP_HOST:'localhost', SMTP_PORT:'1', SMTP_USER:'test', SMTP_PASS:'fixture',
    REQUIRE_EMAIL_VERIFICATION:'false', GOOGLE_CLIENT_ID:'', JWT_SECRET:require('node:crypto').randomBytes(32).toString('hex')
  });
  globalThis.testInbox = mail;
  const stub = 'export default {createTransport: () => ({sendMail: async message => { globalThis.testInbox.push(message); return {accepted:[message.to]}; }})}';
  registerHooks({resolve(specifier, context, next) {
    if (specifier === 'nodemailer') return { shortCircuit:true, url:'data:text/javascript,' + encodeURIComponent(stub) };
    return next(specifier,context);
  }});
  const { default: auth } = await import('../server/src/routes/auth.js');
  const { authenticate } = await import('../server/src/auth-middleware.js');
  app.use(express.json());
  app.use('/api/auth',auth);
  app.use('/api/profile',authenticate,(await import('../server/src/routes/profile.js')).default);
  app.use('/api/personalization',authenticate,(await import('../server/src/routes/personalization.js')).default);
  app.use('/api',(_,res) => res.json({success:true,contacts:[],notifications:[],facilities:[]}));
  app.use(express.static(dist));
  app.get('*',(_,res) => res.sendFile(path.join(dist,'index.html')));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    await checkLoginRecovery(browser,base);
    const page = await browser.newPage({viewport:{width:390,height:820}});
    const errors = [];
    page.setDefaultTimeout(10000);
    page.on('dialog',async d => { errors.push(d.message()); await d.dismiss(); });
    page.on('pageerror',error => errors.push(error.message));
    await page.route('**/*',r => {
      const url = new URL(r.request().url());
      return url.origin === base && !url.pathname.startsWith('/socket.io') ? r.continue() : r.abort();
    });
    const button = name => page.getByRole('button',{ name,exact:typeof name === 'string' }).first();
    const name = 'test.auth@example.invalid';
    const updated = 'updated.auth@example.invalid';
    const link = address => {
      const message=mail.shift();
      assert.equal(message.to,address);
      const url = message.text.match(/http:\/\/[^\s]+/)[0];
      assert.equal(new URL(url).origin,base);
      return url;
    };
    const follow = async (url,title) => {
      await page.goto(url);
      await button(title).waitFor();
      assert.equal(page.url(),base+'/','remove token from the address bar');
    };
    const openSecurity = async () => {
      await page.getByRole('navigation',{name:'Main'}).getByRole('button',{name:'Profile',exact:true}).click();
      await button('Account security').click();
    };
    const session = () => page.evaluate(()=>JSON.parse(localStorage.getItem('safeher_user_session')));
    const register = async address => {
      await page.goto(base);
      await button(/Get Started/i).click();
      await button('Create Account').click();
      await page.locator('[name=full_name]').fill('Browser Test');
      await page.locator('[name=email]').fill(address);
      await page.locator('[name=phone]').fill('+12025550121');
      await page.locator('[name=date_of_birth]').fill('1996-06-04');
      await page.locator('[name=gender]').selectOption('prefer_not_to_say');
      await page.locator('#password').fill('Initial7!');
      await page.locator('#confirm-password').fill('Initial7!');
      await button('Create Account').click();
    };
    await register(name);
    await openSecurity();
    await button('Send verification link').click();
    await page.getByText('Check your inbox for a confirmation link.').waitFor();
    const verify = link(name);
    await follow(verify,'Verify email');
    await button('Verify email').click();
    await page.getByText('Your email is verified.').waitFor();
    assert.equal((await session()).email_verified,true);
    await follow(verify,'Verify email');
    await button('Verify email').click();
    await page.getByRole('alert').filter({hasText:/expired/}).waitFor();
    await page.goto(base);
    await openSecurity();
    await page.getByText('Change email address',{exact:true}).click();
    await page.getByLabel('New sign-in email').fill(updated);
    await button('Send confirmation link').click();
    await page.getByText('Check your inbox for a confirmation link.').waitFor();
    await follow(link(updated),'Confirm email change');
    await button('Confirm email change').click();
    await page.getByText(/Email updated/).waitFor();
    assert.equal((await session()).email,updated);
    await page.evaluate(()=>localStorage.clear());
    await page.goto(base);
    await button(/Get Started/i).click();
    await page.locator('input[type=email]').fill(updated);
    await page.getByText('Forgot password?').click();
    await button('Request reset link').click();
    await page.getByText(/If this email matches/).waitFor();
    await follow(link(updated),'Reset password');
    await page.locator('#password').fill('Replacement8!');
    await page.locator('#confirm-password').fill('Replacement8!');
    await button('Reset password').click();
    await page.getByText(/You can sign in with your new password/).waitFor();
    assert.equal(await session(),null);
    await page.goto(base);
    await button(/Get Started/i).click();
    await page.locator('input[type=email]').fill(updated);
    await page.locator('#password').fill('Replacement8!');
    await button('Sign In').click();
    await button('Find Routes').waitFor();
    assert.equal((await session()).email,updated);
    await openSecurity();
    await page.getByText('Delete account',{exact:true}).click();
    const remove = button('Permanently delete account');
    assert.ok(await remove.isDisabled());
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    page.removeAllListeners('dialog');
    page.once('dialog',dialog=>dialog.dismiss());
    await remove.click();
    assert.equal((await session()).email,updated);
    page.once('dialog',dialog=>dialog.accept());
    await remove.click();
    await button('Sign In').waitFor();
    assert.equal(await session(),null);
    assert.deepEqual(mail,[]);

    // Repeat with verification required. No Google, SMTP or external network calls.
    process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
    const pending = 'pending@example.invalid';
    const signedOut = async () => {
      assert.equal(await session(),null);
      assert.equal(await page.evaluate(() => localStorage.getItem('safeher_token')),null);
    };
    await page.evaluate(() => localStorage.clear());
    await register(pending);
    await page.getByText(/Check your inbox for a verification link/).waitFor();
    await signedOut();
    assert.equal(await page.locator('input[type=email]').inputValue(),pending);
    assert.equal(await page.locator('#password').inputValue(),'');
    await page.locator('#password').fill('Initial7!');
    await button('Sign In').click();
    await page.getByText(/Verify your email before signing in/).waitFor();
    await button('Resend verification link').click();
    await page.getByText(/Wait a minute before requesting/).waitFor();
    await signedOut();
    await follow(link(pending),'Verify email');
    await button('Verify email').click();
    await page.getByText('Your email is verified.').waitFor();
    await signedOut();
    await page.getByRole('link',{name:'Return to SafeHer Route'}).click();
    await button(/Get Started/i).click();
    await page.locator('input[type=email]').fill(pending);
    await page.locator('#password').fill('Initial7!');
    await button('Sign In').click();
    await button('Find Routes').waitFor();
    assert.equal((await session()).email_verified,true);
    assert.deepEqual(mail,[]);
    console.log('Required verification, protected resend, and sign-in after verification passed');
    assert.deepEqual(errors,[]);
    console.log('Local registration, verification, single-use links, email change, password recovery, login and confirmed deletion passed');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
