const { chromium } = require('@playwright/test');
const crypto = require('node:crypto');
(async () => {
 const browser = await chromium.launch({headless:true});
 for (const event of ['mousemove','click','keyboard','touch','timer']) {
  const context = await browser.newContext({serviceWorkers:'block',hasTouch:event==='touch',isMobile:event==='touch',viewport:{width:390,height:844}});
  const page = await context.newPage(); const issues=[], assets=[];
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text())});page.on('pageerror',e=>issues.push(e.message));
  page.on('response',r=>{if(/\.(js|css)(\?|$)/.test(r.url())) assets.push({url:new URL(r.url()).pathname,status:r.status(),mime:r.headers()['content-type']})});
  const response=await page.goto('http://127.0.0.1:4173/dados',{waitUntil:'domcontentloaded'}); const html=await response.body();
  await page.waitForTimeout(1500);
  if(event==='mousemove')await page.mouse.move(30,30);if(event==='click')await page.mouse.click(5,5);if(event==='keyboard')await page.keyboard.press('Tab');if(event==='touch')await page.touchscreen.tap(5,5);
  await page.waitForTimeout(event==='timer'?16000:2500);
  const state=await page.evaluate(()=>({prerendered:document.querySelector('#root')?.getAttribute('data-prerendered'),hydrated:document.querySelector('#root')?.getAttribute('data-hydrated'),deferred:document.querySelectorAll('[data-deferred-stylesheet]').length,cssApplied:[...document.styleSheets].some(s=>s.href?.includes('/assets/')&&s.cssRules.length>0)}));
  console.log(JSON.stringify({event,htmlSha:crypto.createHash('sha256').update(html).digest('hex'),status:response.status(),mime:response.headers()['content-type'],state,assets,issues})); await context.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
