import { openSection } from './openSection';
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

test('catalog distinguishes pending, failed, loaded and empty counts', async ({page}) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let mode = 'fail';
  await page.route('**/product_variations?**', async route => {
    await pending;
    if (mode === 'fail') return route.fulfill({status: 503, json: []});
    if (mode === 'empty') return route.fulfill({json: []});
    return route.fallback();
  });
  await page.goto('/');
  const card = page.locator('.kpi-card').filter({hasText:'Total Product Codes'});
  await expect(card).toContainText('Loading');
  await expect(card.locator('strong')).toHaveText('—');
  release();
  await expect(card).toContainText('Unavailable');
  mode = 'loaded';
  await page.getByRole('button', {name:'Retry', exact:true}).click();
  await expect(card.locator('strong')).toHaveText('1');
  mode = 'empty';
  await page.reload();
  await expect(card.locator('strong')).toHaveText('0');
});

test('Android native insets and dashboard fit after rotation', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {value: 'Android'});
    Object.assign(window, {__TAURI_INTERNALS__: {}});
  });
  await page.setViewportSize({width:390,height:780});
  await page.goto('/');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets:{top:32,bottom:42}});
  await expect(page.locator('#root')).toHaveCSS('top','32px');
  await expect(page.locator('#root')).toHaveCSS('bottom','42px');
  await expect(page.locator('.topbar')).toHaveCSS('padding-top', '0px');
  await expect(page.locator('.phone-navigation')).toHaveCSS('padding-bottom', '4px');
  await page.screenshot({path:test.info().outputPath('portrait.png'),scale:'css'});
  await page.setViewportSize({width:768,height:1024});
  await expect(page.locator('.tablet-navigation')).toBeVisible();
  await expect(page.locator('.phone-navigation')).toBeHidden();
  for (const width of [844, ...(await page.evaluate(() => navigator.maxTouchPoints) ? [1024] : [])]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets:{left:36,right:44,top:24}});
    await page.setViewportSize({width,height:390});
    await expect(page.locator('.page-wrap')).toHaveCSS('padding-bottom','8px');
    await expect(page.locator('.phone-navigation')).toBeHidden();
    await expect(page.locator('.kpi-card')).toHaveCount(6);
    expect(await page.locator('.kpi-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3);
    await page.screenshot({path:test.info().outputPath('home-'+width+'.png'),scale:'css'});
    await page.getByRole('button',{name:'Open navigation',exact:true}).click();
    await page.locator('.sidebar').getByRole('button',{name:'Racks',exact:true}).click();
    await page.getByRole('button',{name:'Enter full screen overview',exact:true}).click();
    const exit = page.getByRole('button',{name:'Exit full screen overview',exact:true});
    await expect(exit).toBeVisible();
    const box = await exit.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width - 44);
    expect(box!.y).toBeGreaterThanOrEqual(24);
    await exit.click();
    await page.goto('/');
  }
});

test('landscape pages fit and rack fullscreen remains reachable', async ({page}) => {
  test.setTimeout(150000);
  for (const [width,height] of [[568,320],[844,390],[1024,600],[1280,800]]) {
    await page.setViewportSize({width,height});
    for(const name of ['Home','Inventory','Information','History','Accounts','Settings','Racks']) {
      await openSection(page,name);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${name} overflow at ${width}`).toBe(true);
    }
    const scene=page.locator('[class*="canvas"]').first();
    if (width === 844) await page.screenshot({path:test.info().outputPath('racks.png'),scale:'css'});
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

test('object editors keep a usable canvas across resizing and rotation', async ({page}) => {
  test.setTimeout(100000);
  page.setDefaultTimeout(7000);
  await page.setViewportSize({width:390,height:820});
  await openSection(page,'Racks');
  await page.getByRole('button',{name:'Enter full screen overview'}).click();
  await page.getByRole('button',{name:'Edit layout',exact:true}).click();
  const panel = page.locator('[data-size]');
  const canvas = page.locator('[class*="canvas"] canvas').first();
  for (const name of ['Stillage container','Stairs','Wall','Rack']) {
    await page.getByRole('button',{name:/Add object/}).click();
    await page.getByRole('menuitem',{name,exact:true}).click();
    await expect(panel).toHaveAttribute('data-size','1');
    const field = panel.locator('input').first();
    await expect(field).toBeVisible();
    const changed = name === 'Rack' ? 'Test rack' : '3';
    await field.fill(changed);
    await field.blur();
    const handle = page.getByRole('button',{name:'Maximize configuration'});
    const bounds = (await handle.boundingBox())!;
    await page.mouse.move(bounds.x+60,bounds.y+15);
    await page.mouse.down();
    await page.mouse.move(bounds.x+60,bounds.y-100,{steps:5});
    await page.mouse.up();
    await expect(panel).toHaveAttribute('data-size','2');
    const scene = (await canvas.boundingBox())!;
    expect(scene.height).toBeGreaterThan(100);
    expect(scene.y+scene.height).toBeLessThanOrEqual((await panel.boundingBox())!.y+1);
    await page.screenshot({path:test.info().outputPath(name+'-portrait.png'),scale:'css'});
    if(name==='Stillage container') {
      await panel.getByRole('button',{name:'Add slot'}).click();
      await expect(panel.getByRole('button',{name:'Remove Stillage 1-S1'})).toBeVisible();
    }
    await page.getByRole('button',{name:'Collapse configuration',exact:true}).click();
    await expect(field).toBeHidden();
    if(name==='Stillage container') await expect(panel).toContainText('Stillage 1-S1');
    await page.getByRole('button',{name:'Expand configuration'}).click();
    for(const [width,height] of [[844,390],[768,1024],[1440,900]]) {
      await page.setViewportSize({width,height});
      await expect(handle).toBeHidden();
      await expect(field).toBeVisible();
      await expect(field).toHaveValue(changed);
      const view=(await canvas.boundingBox())!;
      expect(view.width).toBeGreaterThan(200);
      expect(view.x+view.width).toBeLessThanOrEqual((await panel.boundingBox())!.x+1);
      expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      const edge = panel.getByRole('separator',{name:'Resize configuration panel'});
      const initial = (await panel.boundingBox())!;
      const grip = (await edge.boundingBox())!;
      const x = grip.x + grip.width / 2;
      const y = grip.y + grip.height / 2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x-90,y,{steps:3});
      await page.mouse.up();
      await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(initial.width+60);
      await expect(field).toHaveValue(changed);
      if(width===1440) await page.screenshot({path:test.info().outputPath(name+'-desktop.png')});
      await page.mouse.move(x-90,y);
      await page.mouse.down();
      await page.mouse.move(x+120,y,{steps:3});
      await page.mouse.up();
      await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(initial.width,0);
      await edge.press('End');
      expect((await canvas.boundingBox())!.width).toBeGreaterThan(200);
      await edge.press('Home');
      if(width===844) await page.screenshot({path:test.info().outputPath(name+'-landscape.png'),scale:'css'});
    }
    await page.setViewportSize({width:390,height:820});
    if (name==='Rack') {
      await panel.getByRole('button',{name:'Rack preview',exact:true}).click();
      await expect(panel.locator('canvas').first()).toBeVisible();
      await panel.getByRole('button',{name:'Add to scene'}).click();
    } else {
      await panel.getByRole('button',{name:'Close configuration',exact:true}).click();
    }
    await expect(panel).toHaveCount(0);
  }
});

test('regular Android workspace keeps the sheet above the navigation bar', async ({page,hasTouch}) => {
  test.skip(!hasTouch, 'Android touch layout');
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'userAgent',{value:'Android'});
    Object.assign(window,{__TAURI_INTERNALS__:{}});
  });
  await page.setViewportSize({width:360,height:740});
  await openSection(page,'Racks');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:30,bottom:46}});
  await page.getByRole('button',{name:'Edit layout',exact:true}).click();
  await page.getByRole('button',{name:/Add object/}).click();
  await page.getByRole('menuitem',{name:'Wall',exact:true}).click();
  const panel=page.locator('[data-size]');
  await expect(panel).toHaveAttribute('data-size','1');
  await page.screenshot({path:test.info().outputPath('regular.png'),scale:'css'});
  const bounds=(await panel.boundingBox())!;
  const nav=(await page.locator('.phone-navigation').boundingBox())!;
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(nav.y);
  await page.getByRole('button',{name:'Maximize configuration'}).tap();
  await expect(panel).toHaveAttribute('data-size','2');
  expect((await page.locator('[class*="canvas"] canvas').first().boundingBox())!.height).toBeGreaterThan(80);
});


test('desktop object editors dock beside the regular canvas', async ({page, hasTouch}) => {
  test.skip(hasTouch, 'Desktop pointer layout');
  await page.setViewportSize({width:1280,height:800});
  await openSection(page,'Racks');
  await page.getByRole('button',{name:'Edit layout',exact:true}).click();
  const canvas = page.locator('[class*="canvas"] canvas').first();
  const original = (await canvas.boundingBox())!;
  await page.getByRole('button',{name:/Add object/}).click();
  await page.getByRole('menuitem',{name:'Rack',exact:true}).click();
  const panel = page.locator('[data-size]');
  await expect(panel).toBeVisible();
  const view = (await canvas.boundingBox())!;
  expect(view.width).toBeGreaterThan(300);
  expect(view.x + view.width).toBeLessThanOrEqual((await panel.boundingBox())!.x + 1);
  await page.screenshot({path:test.info().outputPath('regular-desktop.png')});
  await panel.getByRole('button',{name:'Close rack editor'}).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBe(original.width);
});

test('slot assignment shares the resizable dock and portrait sheet', async ({page}) => {
  const shelves = Array.from({length:4},(_,i)=>({
    id:'s'+i,name:'Shelf '+(i+1),height:0.9,slots:3,slotSplits:{},depthSplit:false,backSlots:0,backSlotSplits:{},
  }));
  await page.route('**/rpc/load_warehouse_layout', route=>route.fulfill({json:{
    revision:'test',objects:[],racks:[{
      id:'r1',warehouse_id:'w1',rack_name:'Rack A',position_x:0,position_y:0,position_z:0,
      rotation_y:0,length:3,width:1.2,height:3.6,separators:0,configuration:{shelves,assignments:{}},
    }],
  }}));
  await page.setViewportSize({width:1280,height:800});
  await openSection(page,'Racks');
  await page.getByRole('button',{name:'Enter full screen overview'}).click();
  await page.getByRole('button',{name:'Edit layout',exact:true}).click();
  const canvas = page.locator('[class*="canvas"] canvas').first();
  await canvas.click();
  const panel = page.locator('[data-size]');
  await expect(page.getByRole('group',{name:'Selected rack actions'})).toHaveCount(0);
  await expect(panel.getByRole('region',{name:'Slot assignment'})).toBeVisible();
  const hint = page.getByRole('status').filter({hasText:'Edit rack'});
  await expect(hint).toBeVisible();
  const editTool = page.getByRole('button',{name:'Edit rack',exact:true});
  await expect(editTool).toHaveCSS('animation-duration','1.65s');
  await expect(hint).toBeHidden({timeout:6500});
  await expect(editTool).toHaveCSS('animation-name','none');
  const original = (await panel.boundingBox())!;
  await panel.getByRole('separator').press('ArrowLeft');
  expect((await panel.boundingBox())!.width).toBeGreaterThan(original.width);
  const search = panel.getByPlaceholder('Search code or product name...');
  await search.fill('SKU');
  await panel.getByRole('button',{name:/^Assign SKU/}).click();
  await expect(panel.getByRole('button',{name:/^Assigned SKU/})).toBeVisible();
  await page.screenshot({path:test.info().outputPath('assignment.png')});
  const slotName = await panel.getByRole('heading').innerText();
  const scene = (await canvas.boundingBox())!;
  await canvas.click({position:{x:scene.width/2-12,y:scene.height/2-35}});
  await expect(panel.getByRole('region',{name:'Slot assignment'}).getByRole('heading')).not.toHaveText(slotName);
  await canvas.click();
  await expect(panel.getByRole('heading')).toHaveText(slotName);
  await search.fill('SKU');
  await expect(panel.getByRole('button',{name:/^Assigned SKU/})).toBeVisible();
  await page.setViewportSize({width:390,height:820});
  await panel.getByRole('button',{name:'Collapse configuration',exact:true}).click();
  await expect(panel).toContainText('SKU');
  await panel.getByRole('button',{name:'Expand configuration'}).click();
  await expect(search).toHaveValue('SKU');
  await panel.getByRole('button',{name:/Clear item from/}).click();
  await page.getByRole('button',{name:'Clear assignment',exact:true}).click();
  await expect(panel).toContainText('No item assigned');
  await panel.getByRole('button',{name:'Close slot editor'}).click();
  await expect(panel).toHaveCount(0);
  await page.setViewportSize({width:1024,height:768});
  await canvas.click();
  await panel.getByRole('separator').press('ArrowLeft');
  const expanded = (await panel.boundingBox())!.width;
  const dock = await panel.elementHandle();
  await expect(hint).toBeVisible();
  await page.getByRole('button',{name:'Edit rack',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Close rack inspector'})).toBeVisible();
  await expect(hint).toBeHidden();
  await canvas.click();
  await expect(search).toBeVisible();
  expect((await panel.boundingBox())!.width).toBeCloseTo(expanded, 1);
  expect(await dock!.evaluate(el => el.isConnected)).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('button',{name:'Edit rack',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Close rack inspector'})).toBeVisible();
  expect(await panel.evaluate(el => el.getAnimations().length)).toBe(0);
  await canvas.click({position:{x:160,y:160},timeout:3000});
  await expect(panel).toHaveCount(0);
});
