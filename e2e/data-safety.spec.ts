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
  await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();
}

test('stock drafts survive saving another warehouse; unchanged values never get stuck', async ({ page }) => {
  await openSection(page,'Information');
  const stock = page.getByLabel('Stocks',{exact:true});
  await expect(stock).toHaveValue('10');
  await stock.fill('11');
  // Simulate the SDK's cross-tab token refresh while the draft is open.
  await page.evaluate(async()=>{
    const saved = JSON.parse(localStorage.getItem('wms-auth-session')!);
    saved.access_token = saved.access_token.replace(/\.[^.]+$/,'.rotated');
    localStorage.setItem('wms-auth-session',JSON.stringify(saved));
    const channel = new BroadcastChannel('wms-auth-session');
    channel.postMessage({event:'TOKEN_REFRESHED',session:saved});
    await new Promise(resolve=>setTimeout(resolve,100));
    channel.close();
  });
  await expect(stock).toHaveValue('11');
  await page.getByRole('combobox',{name:'Warehouse',exact:true}).selectOption({label:'Warehouse B'});
  await stock.fill('21');
  const request = page.waitForRequest(r=>r.url().includes('/rpc/save_product_inventory'));
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const savedRequest = await request;
  expect(savedRequest.headers().authorization).toContain('.rotated');
  expect(savedRequest.postDataJSON().stock).toEqual({warehouse_id:'w2',quantity:21,expected_quantity:20});
  await expect(page.getByRole('button',{name:'Saving...',exact:true})).toHaveCount(0);
  await page.getByRole('combobox',{name:'Warehouse',exact:true}).selectOption({label:'Warehouse A'});
  await expect(stock).toHaveValue('11');
  await page.screenshot({path:`graphify-out/fixed-inventory-${page.viewportSize()!.width}.png`});
  await stock.fill('10');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save',exact:true})).toBeDisabled();
});

test('account saves send role and navigation permissions; failed deletion preserves the account', async ({ page }) => {
  await openSection(page,'Accounts');
  await expect(page.getByLabel('Display name',{exact:false})).toHaveValue('Test user');
  await page.getByLabel('Display name',{exact:false}).fill('Updated user');
  await page.route('**/rpc/save_account_profile',route=>route.fulfill({json:{username:'tester',display_name:'Updated user',role:'super_admin'}}));
  const request = page.waitForRequest(r=>r.url().includes('/rpc/save_account_profile'));
  await page.getByRole('button',{name:'Save account',exact:true}).click();
  expect((await request).postDataJSON()).toMatchObject({display_name:'Updated user',account_role:'super_admin',permissions:expect.arrayContaining(['Accounts'])});
  await page.route('**/functions/v1/manage-account',route=>route.fulfill({status:403,json:{error:'Denied by server'}}));
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Delete account',exact:true}).click();
  await expect(page.getByText('Denied by server',{exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Updated user',exact:true})).toBeVisible();
  await page.screenshot({path:`graphify-out/fixed-accounts-${page.viewportSize()!.width}.png`});
});

test('sign out revokes the server session before returning to login', async ({ page }) => {
  await openSection(page,'Home');
  await page.route('**/auth/v1/logout*',route=>route.fulfill({status:204,body:''}));
  await page.getByRole('button',{name:'Open account menu'}).click();
  const request = page.waitForRequest(r=>r.url().includes('/auth/v1/logout'));
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  expect((await request).url()).toContain('scope=local');
  await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible();
});

test('expired sessions refresh without returning the operator to login', async ({ page }) => {
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('wms-auth-session')!);
    saved.expires_at = Math.floor(Date.now()/1000)-60;
    localStorage.setItem('wms-auth-session',JSON.stringify(saved));
  });
  await page.route('**/auth/v1/token*',async route=>{
    expect(route.request().postDataJSON().refresh_token).toBe('test');
    const expires = Math.floor(Date.now()/1000)+3600;
    const id = '10000000-0000-4000-8000-000000000001';
    const token = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,exp:expires})).toString('base64url')}.refreshed`;
    await route.fulfill({json:{access_token:token,refresh_token:'refreshed',expires_in:3600,expires_at:expires,token_type:'bearer',user:{id,email:'test@example.invalid'}}});
  });
  const request = page.waitForRequest(r=>r.url().includes('/auth/v1/token'));
  await openSection(page,'Home');
  await request;
  await expect(page.getByRole('button',{name:'Open account menu'})).toBeVisible();
});

test('local metrics storage failure cannot turn a committed adjustment into failure',async({page})=>{
  await page.goto('/');
  await page.route('**/rpc/apply_inventory_adjustments',route=>route.fulfill({status:204,body:''}));
  const result = await page.evaluate(async()=>{
    // Exercise the real data helper through Vite, without changing a database.
    const module = await import('/src/data/inventorySettings.ts' as string);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value){
      if(key==='wms-stock-additions')throw new DOMException('Quota exceeded','QuotaExceededError');
      original.call(this,key,value);
    };
    try {
      await module.adjustWarehouseInventory([{warehouse_id:'w1',item_code:'SKU',amount:2}],'test-token','test-request');
      return 'committed';
    } finally { Storage.prototype.setItem = original; }
  });
  expect(result).toBe('committed');
});
