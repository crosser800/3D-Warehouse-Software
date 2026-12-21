import { expect, test } from '@playwright/test';
import { openSection } from './openSection';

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

test('inventory guard protects other warehouse drafts and settings on navigation and logout', async ({page}) => {
  await page.setViewportSize({width:1024,height:1366});
  await openSection(page,'Information');
  const stock = page.getByLabel('Stocks',{exact:true});
  await expect(stock).toHaveValue('10');
  await stock.fill('77');
  const warehouse = page.getByRole('combobox',{name:'Warehouse',exact:true});
  await warehouse.selectOption('Warehouse B');
  const home = page.locator('.sidebar').getByRole('button',{name:'Home'});
  await home.click();
  await page.getByRole('button',{name:'Stay here'}).click();
  await warehouse.selectOption('Warehouse A');
  await expect(stock).toHaveValue('77');
  await stock.fill('10');
  const threshold = page.getByLabel('Low Stock Threshold');
  await threshold.fill('19');
  await page.getByRole('button',{name:'Open account menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('alertdialog')).toContainText('Unsaved inventory changes');
  await page.keyboard.press('Escape');
  await expect(threshold).toHaveValue('19');
  await home.click();
  await page.getByRole('button',{name:'Discard and continue'}).click();
  await expect(page.locator('.stock-chart-total')).toBeVisible();
});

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
    let attempted = false;
    Storage.prototype.setItem = function(key,value){
      if(key.includes('wms-stock-additions-v2')){
        attempted = true;
        throw new DOMException('Quota exceeded','QuotaExceededError');
      }
      original.call(this,key,value);
    };
    try {
      const token = JSON.parse(localStorage.getItem('wms-auth-session')!).access_token;
      await module.adjustWarehouseInventory([{warehouse_id:'w1',item_code:'SKU',amount:2}],token,'test-request');
      return attempted ? 'committed' : 'skipped';
    } finally { Storage.prototype.setItem = original; }
  });
  expect(result).toBe('committed');
});

test('stock history expires from storage on startup, while idle and on resume', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const cutoff = Date.now() - 7 * 86400000;
    const row = (offset:number) => ({at:new Date(cutoff+offset).toISOString(),units:3});
    localStorage.setItem('wms-stock-additions',JSON.stringify([row(-1000)]));
    localStorage.setItem('["wms-stock-additions-v2","project","inactive","w1"]',JSON.stringify([row(-1000),row(60000)]));
    localStorage.setItem('unrelated','preserve');
  });
  await page.goto('/');
  await page.locator('.app-shell').waitFor();
  const key = '["wms-stock-additions-v2","project","inactive","w1"]';
  expect(await page.evaluate(() => localStorage.getItem('wms-stock-additions'))).toBeNull();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!),key)).toHaveLength(1);
  await page.clock.fastForward(61000);
  expect(await page.evaluate(k => localStorage.getItem(k),key)).toBeNull();
  await page.evaluate(k => {
    localStorage.setItem(k,JSON.stringify([{at:'2020-01-01',units:2}]));
    document.dispatchEvent(new Event('visibilitychange'));
  },key);
  expect(await page.evaluate(k => localStorage.getItem(k),key)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe('preserve');
});

test('stock totals exclude other accounts, inaccessible warehouses, legacy rows and retries', async ({page}) => {
  await page.route('**/rpc/apply_inventory_adjustments',route=>route.fulfill({status:204,body:''}));
  await page.goto('/');
  const totals = await page.evaluate(async () => {
    const inventory = await import('/src/data/inventorySettings.ts' as string);
    const session = JSON.parse(localStorage.getItem('wms-auth-session')!);
    localStorage.setItem('wms-stock-additions', JSON.stringify([{at:new Date().toISOString(),units:999}]));
    const rows = [{warehouse_id:'w1',item_code:'SKU',amount:2},{warehouse_id:'w2',item_code:'SKU',amount:8}];
    for (let i=0; i<2; i++) await inventory.adjustWarehouseInventory(rows,session.access_token,'same-request');
    const read = (id:string, warehouses:string[]) => inventory.loadRecordedStockAdditions(id,warehouses).map((r:{units:number})=>r.units);
    return [read(session.user.id,['w1']),read(session.user.id,['w2']),read('other',['w1','w2']),read(session.user.id,[])];
  });
  expect(totals).toEqual([[2],[8],[],[]]);
});

async function prepareAdjustment(page: import('@playwright/test').Page) {
  await openSection(page,'Information');
  const open = page.getByRole('button',{name:'Add / Deduct Inventory'});
  await open.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('Search item code or name').fill('SKU');
  await dialog.getByRole('button',{name:/SKU/}).click();
  await dialog.getByPlaceholder('6 or -6').fill('100');
  return {open,dialog};
}

test('inventory retry storage failure stops submission before stock changes', async ({page}) => {
  let sent = false;
  await page.route('**/rpc/apply_inventory_adjustments', route => {
    sent = true;
    return route.fulfill({status:204,body:''});
  });
  const {dialog} = await prepareAdjustment(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (key.startsWith('wms-pending-adjustment:')) throw new Error('quota');
      original.call(this,key,value);
    };
  });
  await dialog.getByText('Apply adjustments').click();
  await expect(dialog.getByRole('alert')).toContainText('Nothing sent');
  expect(sent).toBe(false);
});

test('inventory retry survives reload and uses the original receipt', async ({page}) => {
  const requests: unknown[] = [];
  await page.route('**/rpc/apply_inventory_adjustments', route => {
    requests.push(route.request().postDataJSON());
    return requests.length === 1 ? route.abort() : route.fulfill({status:204,body:''});
  });
  const {open,dialog} = await prepareAdjustment(page);
  await dialog.getByText('Apply adjustments').click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await openSection(page,'Information');
  await open.click();
  await expect(dialog).toContainText('+100');
  await dialog.getByText('Retry adjustment').click();
  await expect(dialog).toBeHidden();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
  await open.click();
  await expect(dialog.getByText('Apply adjustments')).toBeEnabled();
});

test('inventory color save cannot overwrite the global threshold', async ({page}) => {
  await openSection(page,'Settings');
  const save = page.getByRole('button',{name:'Save colors',exact:true});
  const write = page.waitForRequest(r => r.url().includes('/inventory_global_settings?') && r.method()==='POST');
  await save.click();
  const payload = (await write).postDataJSON();
  expect(payload).toHaveProperty('empty_slot_color');
  expect(payload).not.toHaveProperty('new_item_day_threshold');
});

test('inventory dashboard pages both stock tables in unique key order', async ({page}) => {
  await page.goto('/');
  await page.route(/\/(warehouse_item_quantities|item_inventory_settings)\?/, route => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get('offset'));
    const order = url.pathname.endsWith('quantities') ? 'id.asc' : 'item_code.asc';
    const size = Math.min(1000,1001-offset);
    return route.fulfill({json:Array.from({length:size},(_,i)=>({
      item_code:String(offset+i), bad_stock_quantity:0, quantity:url.searchParams.get('order') === order ? 1 : 0,
    }))});
  });
  const totals = await page.evaluate(async () => {
    const api = await import('/src/data/inventorySettings.ts' as string);
    const data = await api.loadDashboardInventoryData('mock');
    return [data.quantities,data.settings].map(rows => new Set(rows.filter(
      (r:{quantity:number}) => r.quantity === 1).map((r:{item_code:string})=>r.item_code)).size);
  });
  expect(totals).toEqual([1001,1001]);
});
