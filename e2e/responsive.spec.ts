import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const id = '10000000-0000-4000-8000-000000000001';
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub:id, exp:expires })).toString('base64url')}.test`;
  await page.addInitScript(({ id, expires, token }) => {
    localStorage.setItem('wms-auth-session', JSON.stringify({ access_token: token, refresh_token: 'test', expires_at: expires, expires_in: 3600, token_type:'bearer', user:{ id, email:'test@example.invalid' } }));
  }, { id, expires, token });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    let data: unknown = [];
    if (url.pathname.endsWith('/rpc/load_warehouse_layout')) data = {revision:'test',racks:[],objects:[]};
    if (url.pathname.includes('/auth/v1/user')) data = { id, email:'test@example.invalid' };
    if (url.pathname.includes('/profiles')) {
      const profile = { id, username:'tester', display_name:'Test user', role:'super_admin', warehouse_names:[] };
      data = route.request().headers().accept?.includes('object') ? profile : [profile];
    }
    if (url.pathname.endsWith('/products')) data = [{id:1,product_name:'Test product',category_id:1,availability:'Available',status:'Active'}];
    if (url.pathname.endsWith('/product_variations')) data = [{id:1,product_id:1,sku_code:'SKU',variation_group_id:1,availability:'Available',variation_name:'Test'}];
    if (url.pathname.endsWith('/warehouses')) data = [{id:'w1',name:'Warehouse A'},{id:'w2',name:'Warehouse B'}];
    if (url.pathname.endsWith('/warehouse_item_quantities')) data = [{warehouse_id:'w1',quantity:10},{warehouse_id:'w2',quantity:20}];
    await route.fulfill({ json:data, headers:{'content-range':'0-0/1'} });
  });
});

async function openSection(page: import('@playwright/test').Page, name: string) {
  await page.goto('/');
  if (page.viewportSize()!.width < 700) await page.getByRole('button',{name:'More',exact:true}).click();
  if (page.viewportSize()!.width >= 700 && page.viewportSize()!.width <= 900) await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();
}


const sizes = [[320,740],[375,812],[412,915],[640,800],[768,1024],[900,540],[1024,427],[1280,800],[1440,900],[1920,1080]];
test('responsive sections and warehouse controls fit across breakpoints', async ({ page }) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(8000);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    for (const name of ['Home','Inventory','Information','History','Accounts','Settings','Racks']) {
      console.log('checking',width,name);
      await openSection(page,name);
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => [...document.querySelectorAll('main *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0 && b.right>innerWidth+1}).slice(0,8).map(e=>({tag:e.tagName,cls:e.className})));
      if(overflow.length) console.log(width,name,JSON.stringify(overflow));
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} page overflow at ${width}`).toBe(true);
    }
    const search = page.getByPlaceholder('Search item code');
    await expect(search).toBeVisible();
    for (const fullscreen of [false,true]) {
      if (fullscreen) await page.getByRole('button',{name:'Enter full screen overview',exact:true}).click();
      const controls = [page.locator('[class*="itemSearchField"]').first(),page.getByLabel('Warehouse layout'),page.getByRole('button',{name:'Edit layout',exact:true}),page.locator('[class*="addRackButton"]').first(),page.getByRole('button',{name:fullscreen?'Exit full screen overview':'Enter full screen overview',exact:true})];
      const boxes = [];
      for (const control of controls) {
        const b = await control.boundingBox();
        expect(b).not.toBeNull();
        expect(b!.x).toBeGreaterThanOrEqual(0);
        expect(b!.x+b!.width).toBeLessThanOrEqual(width+1);
        boxes.push(b!);
      }
      for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
        const a=boxes[i],b=boxes[j];
        expect(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1, `overlapping header at ${width}`).toBe(false);
      }
      const scene = await page.locator('[class*=\"canvas\"]').first().boundingBox();
      expect(scene!.height, `visible scene at ${width}, fullscreen=${fullscreen}`).toBeGreaterThanOrEqual(fullscreen ? 150 : 280);
      const toolbar = await page.getByLabel('Rack overview tools',{exact:true}).boundingBox();
      const cube = await page.locator('[class*="viewCube"]').first().boundingBox();
      expect(toolbar!.y+toolbar!.height).toBeLessThanOrEqual(cube!.y+1);
      await page.screenshot({path:`graphify-out/responsive-${width}-${fullscreen?'full':'app'}.png`});
    }
  }
});
