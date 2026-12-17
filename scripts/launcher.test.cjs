const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {verifyRelease}=require('../WarehouseLauncher/electron/release.cjs');

test('publisher signature binds version, URL, hash and notes',()=>{
  const data=JSON.parse(fs.readFileSync('latest.json','utf8'));
  assert.equal(verifyRelease(data).version,data.version);
  for(const change of [{signature:undefined},{sha256:'0'.repeat(64)},{releaseNotes:'changed'},
    {installerUrl:'https://example.invalid/other.exe'},
    {version:'9.9.9',installerUrl:data.installerUrl.replaceAll(data.version,'9.9.9')}]) {
    assert.throws(()=>verifyRelease({...data,...change}));
  }
});

test('launcher offers the signed release to 1.1.4 and skips the current version',async()=>{
  const manifest=require('../latest.json');
  let local='1.1.4';
  const handlers={};
  const electron={app:{isPackaged:true,getPath:()=>'.',whenReady:()=>({then(){}}),on(){}},
    ipcMain:{handle:(name,fn)=>{handlers[name]=fn}}};
  const files={existsSync:()=>true,readFileSync:file=>file.endsWith('launcher.json')?'{}':JSON.stringify({version:local})};
  vm.runInNewContext(fs.readFileSync('WarehouseLauncher/electron/main.cjs','utf8'),{
    require:name=>name==='electron'?electron:name==='fs'?files:name==='./release.cjs'?{verifyRelease}:require(name),
    process:{resourcesPath:'.',argv:[],env:{}},setTimeout,clearTimeout,AbortController,
    fetch:async()=>({ok:true,json:async()=>manifest}),
  });
  assert.equal((await handlers['launcher:check']()).updateAvailable,true);
  local=manifest.version;
  assert.equal((await handlers['launcher:check']()).updateAvailable,false);
});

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
