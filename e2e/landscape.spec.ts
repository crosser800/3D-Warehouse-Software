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
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();
}




test('landscape pages fit and rack fullscreen remains reachable', async ({page}) => {
  test.setTimeout(150000);
  for (const [width,height] of [[568,320],[844,390],[1024,600],[1280,800]]) {
    await page.setViewportSize({width,height});
    for(const name of ['Home','Inventory','Information','History','Accounts','Settings','Racks']) {
      await openSection(page,name);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${name} overflow at ${width}`).toBe(true);
    }
    const scene=page.locator('[class*="canvas"]').first();
    const box=await scene.boundingBox();
    expect(box!.height).toBeGreaterThan(100);
    expect(box!.y+box!.height).toBeLessThanOrEqual(height+1);
    await page.screenshot({path:`graphify-out/landscape-${width}.png`});
    await page.getByRole('button',{name:'Enter full screen overview',exact:true}).click();
    await expect(page.locator('.phone-navigation')).toBeHidden();
    await expect(page.locator('.tablet-navigation')).toBeHidden();
    await expect(page.locator('.topbar')).toBeHidden();
    await expect(page.getByRole('button',{name:'Exit full screen overview',exact:true})).toBeInViewport();
    await page.getByRole('button',{name:'Exit full screen overview',exact:true}).click();
    await expect(page.locator('.topbar')).toBeVisible();
  }
});
