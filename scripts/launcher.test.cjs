const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('initial failed update check opens installed app offline instead of installing',async()=>{
  const nodes=new Map();
  const element=()=>({textContent:'',classList:{add(){},remove(){}},style:{},addEventListener(name,fn){this[name]=fn;}});
  const document={querySelector(){return element()},getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)},documentElement:{style:{setProperty(){}}}};
  let opened=0,installed=0;
  const launcher={config:async()=>({installPath:'test',title:'Warehouse'}),check:async()=>({ok:false,installed:true,installedVersion:'1',error:'offline'}),open:async()=>{opened++;return{ok:true}},install:async()=>{installed++;return{ok:false}},onProgress(){}};
  const source=fs.readFileSync('WarehouseLauncher/src/main.js','utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInNewContext(source,{document,window:{launcher},startBinaryBackground(){},console});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('action').textContent,'OPEN WAREHOUSE OFFLINE');
  await nodes.get('action').click();
  assert.equal(opened,1);assert.equal(installed,0);
});
