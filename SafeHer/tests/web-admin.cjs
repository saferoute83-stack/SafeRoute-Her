// Browser-only fixture. Never use an admin account, real service or real record.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const app=new URL(process.env.APP || 'http://127.0.0.1:5221');
assert.equal(app.hostname,'127.0.0.1');

async function exercise(browser,width) {
  const page=await browser.newPage({viewport:{width,height:835},colorScheme:width<600?'dark':'light'});
  const requests=[], errors=[];
  let outage=true;
  page.on('pageerror',e=>errors.push(e.name));
  await page.addInitScript(()=>{
    localStorage.setItem('safeher_user_session',JSON.stringify({id:'fixture',role:'admin'}));
    localStorage.setItem('safeher_token','fixture');
    Object.defineProperty(navigator,'geolocation',{value:undefined});
  });
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url());
    if (origin!==app.origin || pathname.startsWith('/socket.io')) return route.abort();
    if (!pathname.startsWith('/api/')) return route.continue();
    if (pathname.startsWith('/api/admin/')) {
      requests.push(pathname.slice('/api/admin/'.length));
      assert.equal(route.request().method(),'GET');
      if (outage && pathname.endsWith('/users')) return route.fulfill({status:503,json:{success:false}});
    }
    return route.fulfill({json:{success:true,profile:{id:'fixture',full_name:'Test Admin'},contacts:[],notifications:[],
      users:[],metrics:{admins:1,total_users:1},facilities:[],announcements:[],logs:[],auditLogs:[],health:{status:'DEGRADED'}}});
  });
  const button=name=>page.getByRole('button',{name,exact:true}).first();
  await page.goto(app.href,{waitUntil:'domcontentloaded'});
  await button('Admin').click();
  await page.getByText(/Could not load this section/).waitFor();
  assert.deepEqual(requests.sort(),['metrics','users']);
  assert.equal(await page.getByText('No registered users.').count(),0);
  outage=false;
  await button('Refresh').click();
  await page.getByText('No registered users.').waitFor();
  for (const [tab,text] of [['Announcements','No announcements yet.'],['Facilities','No facilities in this category.'],
    ['System Health','Degraded'],['Activity Logs','No activity logs.'],['Audit Trail','No audit records yet.'],['User Management','No registered users.']]) {
    await button(tab).click();
    await page.getByText(text,{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,tab);
    if (process.env.AXE) {
      if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      const violations=await page.evaluate(async()=>{
        const report=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
        return report.violations.map(v=>[v.id,v.nodes.map(n=>n.target.join(' '))]);
      });
      if (violations.length) errors.push([tab,violations]);
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'admin tabs, request isolation, error, recovery and empty states passed');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try { for (const width of [1366,390]) await exercise(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
