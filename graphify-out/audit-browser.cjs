const {chromium}=require('@playwright/test');
const fs=require('fs');
(async()=>{
 const browser=await chromium.launch({headless:true}); const results=[];
 for(const width of [1440,1024,393]){
 const context=await browser.newContext({viewport:{width,height:900}});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='127.0.0.1')return route.continue();
  let data=[];
  if(u.pathname==='/auth/v1/user')data={id:'audit',email:'audit@example.invalid'};
  if(u.pathname.includes('/profiles'))data=[{id:'audit',username:'audit',display_name:'Audit user',role:'super_admin',warehouse_names:[]}];
  if(u.pathname.includes('/warehouses'))data=[{id:'w1',name:'Audit warehouse'}];
  return route.fulfill({json:data,headers:{'content-range':'0-0/0'}});
 });
 await context.addInitScript(()=>localStorage.setItem('wms-auth-session',JSON.stringify({access_token:'audit.eyJzdWIiOiJhdWRpdCJ9.audit',refresh_token:'audit',user:{email:'audit@example.invalid'}})));
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5173');await page.waitForTimeout(1200);
 for(const section of ['Home','Inventory','Information','Accounts','Settings','Racks']){
  try{
   if(width<700){await page.getByRole('button',{name:'More',exact:true}).click();}
   const nav=page.locator('.sidebar');
   await nav.getByRole('button',{name:section,exact:true}).click();await page.waitForTimeout(500);
   await page.screenshot({path:`graphify-out/audit-${width}-${section}.png`});
   results.push({width,section,...await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,unnamedButtons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0&&!e.innerText.trim()&&!e.getAttribute('aria-label')&&!e.getAttribute('title')).length}))});
   if(section==='Information'){
    results.push({width,heading:await page.locator('h1').evaluate(e=>({color:getComputedStyle(e).color,background:getComputedStyle(e.parentElement).backgroundImage}))});
    await page.getByRole('button',{name:'Add / Deduct Inventory',exact:true}).click();
    await page.screenshot({path:`graphify-out/audit-${width}-adjustment.png`});
    await page.getByRole('button',{name:'Close inventory adjustment'}).click();
    await page.getByRole('button',{name:'Switch to dark mode'}).click();
    await page.screenshot({path:`graphify-out/audit-${width}-Information-dark.png`});
    await page.getByRole('button',{name:'Switch to light mode'}).click();
   }
  }catch(e){results.push({width,section,error:e.message});}
 }
 results.push({width,errors});await context.close();
 }
 fs.writeFileSync('graphify-out/audit-browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
