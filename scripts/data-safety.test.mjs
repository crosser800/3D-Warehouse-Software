import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('fresh schema replay, permissions, atomic saves, conflicts and retry safety', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
      grant usage on schema auth, public to authenticated;
      grant execute on function auth.uid() to authenticated;`);
    await db.exec(await readFile('supabase/baseline.sql', 'utf8'));
    for (const file of (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort()) {
      try { await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8')); }
      catch (error) { throw new Error(`Migration ${file}: ${error.message}`); }
    }
    const admin = '10000000-0000-4000-8000-000000000001';
    const member = '10000000-0000-4000-8000-000000000002';
    const warehouse = '20000000-0000-4000-8000-000000000001';
    const request = n => `30000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
    await db.query(`insert into auth.users(id,email) values ($1,'admin@test.invalid'),($2,'member@test.invalid')`, [admin, member]);
    await db.query(`update public.profiles set role='super_admin' where id=$1`,[admin]);
    await db.query(`insert into public.warehouses(id,name,created_by,updated_by) values($1,'Test warehouse',$2,$2)`,[warehouse,admin]);
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${admin}',false);`);
    const scalar = async (sql,args=[]) => (await db.query(sql,args)).rows[0].value;
    const snapshot = () => scalar('select public.load_warehouse_layout($1) as value',[warehouse]);
    const layout = async (revision,racks,objects,id) => scalar('select public.save_warehouse_layout($1,$2,$3,$4,$5) as value',[warehouse,revision,JSON.stringify(racks),JSON.stringify(objects),id]);
    const rack = { rack_name:'A', position_x:0,position_y:0,position_z:0,rotation_y:0,length:4,width:2,height:3,separators:0,configuration:{} };
    const object = { id:request(90),object_name:'Wall',object_type:'wall',position_x:0,position_y:0,position_z:0,rotation_y:0,configuration:{} };
    const initial = await snapshot();
    const first = await layout(initial.revision,[rack],[object],request(1));
    assert.equal(first.racks.length,1);
    assert.deepEqual(await layout(initial.revision,[rack],[object],request(1)),first,'lost-response retry returns same saved result');
    await assert.rejects(layout(initial.revision,[],[],request(2)),/Layout changed/);
    assert.equal((await snapshot()).objects.length,1,'stale save cannot delete unseen objects');
    await assert.rejects(layout(first.revision,[{...first.racks[0],rack_name:'Changed'},{...rack,rack_name:'Invalid',length:-1}],[],request(3)),/check constraint/);
    assert.equal((await snapshot()).racks[0].rack_name,'A','failure rolls back earlier rack writes');
    const replaced = await layout(first.revision,[rack],[{...object,id:request(91)}],request(10));
    assert.notEqual(replaced.racks[0].id,first.racks[0].id,'a deleted rack name can be reused atomically');
    assert.equal(replaced.objects[0].id,request(91));
    const adjust = (rows,id) => db.query('select public.apply_inventory_adjustments($1,$2)',[JSON.stringify(rows),id]);
    const delta = [{warehouse_id:warehouse,item_code:'SKU',amount:10}];
    await adjust(delta,request(4)); await adjust(delta,request(4));
    assert.equal(await scalar("select quantity as value from warehouse_item_quantities where item_code='SKU'"),10);
    await assert.rejects(adjust([{...delta[0],amount:20}],request(4)),/reused/);
    await assert.rejects(adjust([{...delta[0],amount:1},{...delta[0],item_code:'MISSING',amount:-2}],request(5)),/Insufficient/);
    assert.equal(await scalar("select quantity as value from warehouse_item_quantities where item_code='SKU'"),10,'adjustments roll back together');
    const settings = {low_stock_threshold:2,bad_stock_quantity:0,status:'Active'};
    const defaults = {low_stock_threshold:0,bad_stock_quantity:0,status:'New'};
    const global = {new_item_day_threshold:30};
    const product = (expected,id) => db.query('select public.save_product_inventory($1,$2,$3,$4,$5,$6,$7)', ['SKU',JSON.stringify(settings),JSON.stringify(global),JSON.stringify({warehouse_id:warehouse,quantity:12,expected_quantity:expected}),JSON.stringify(defaults),JSON.stringify(global),id]);
    await assert.rejects(product(9,request(6)),/Stock changed/);
    assert.equal(await scalar("select count(*)::int as value from item_inventory_settings where item_code='SKU'"),0);
    await product(10,request(7)); await product(10,request(7));
    assert.equal(await scalar("select quantity as value from warehouse_item_quantities where item_code='SKU'"),12);
    await db.query('select public.save_account_profile($1,$2,$3,$4,$5,$6)',[member,'viewer','Viewer','viewer',['Test warehouse'],['Home']]);
    await db.exec(`select set_config('request.jwt.claim.sub','${member}',false)`);
    await assert.rejects(adjust(delta,request(8)),/policy|permission|access|admin/i);
    assert.equal((await snapshot()).racks.length,1,'assigned viewers can still read layouts');
    await assert.rejects(layout(first.revision,[],[],request(9)),/Viewers cannot/i);
    await assert.rejects(db.query(`insert into warehouse_racks(warehouse_id,rack_name,length,width,height,created_by,updated_by) values($1,'Forbidden',1,1,1,$2,$2)`,[warehouse,member]),/policy/i);
    await assert.rejects(db.query('select public.save_account_profile($1,$2,$3,$4,$5,$6)',[member,'viewer','Viewer','super_admin',[],['Accounts']]),/Super administrator/);
    await db.exec(`reset role; delete from auth.users where id='${admin}';`);
    assert.equal(await scalar('select count(*)::int as value from warehouses'),1,'deleting an account preserves warehouses');
  } finally { await db.close(); }
});
