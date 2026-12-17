const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const { pathToFileURL } = require('url');
const execFileAsync = promisify(execFile);
const { verifyRelease } = require('./release.cjs');

let win, manifest;
const isDev = !app.isPackaged && process.argv.includes('--dev');
const root = () => app.isPackaged ? process.resourcesPath : __dirname + '/..';
const loadConfig = () => JSON.parse(fs.readFileSync(path.join(root(), 'launcher.json'), 'utf8'));
const settingsFile = () => path.join(app.getPath('userData'), 'launcher-settings.json');
const loadSettings = () => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } };
const saveSettings = async settings => { await fsp.mkdir(path.dirname(settingsFile()), {recursive:true}); await fsp.writeFile(settingsFile(), JSON.stringify(settings, null, 2)); };
const defaultInstallDir = c => path.resolve(process.env.LOCALAPPDATA || app.getPath('userData'), c.installDirectory || 'Programs/3D Warehouse');
const installDir = c => path.resolve(loadSettings().installDirectory || defaultInstallDir(c));
const versionFile = c => path.join(installDir(c), 'version.json');
const installMarker = c => path.join(installDir(c), '.warehouse-installed.json');
const executableCandidates = c => [c.executableName, '3D-Web-Warehouse.exe', '3D Warehouse.exe', '3D-Warehouse.exe', 'warehouse_desktop.exe'].filter(Boolean).map(name => path.join(installDir(c), name));
const executable = c => executableCandidates(c).find(candidate => fs.existsSync(candidate)) || executableCandidates(c)[0];
const installed = c => Boolean(executableCandidates(c).find(candidate => fs.existsSync(candidate)) && fs.existsSync(installMarker(c)));
const installedVersion = c => { try { return JSON.parse(fs.readFileSync(versionFile(c), 'utf8')).version || '0.0.0'; } catch { return '0.0.0'; } };
const parts = value => String(value).split('.').map(v => Number.parseInt(v, 10) || 0);
const newer = (a,b) => { const x=parts(a),y=parts(b); for(let i=0;i<Math.max(x.length,y.length);i++){if((x[i]||0)!==(y[i]||0))return(x[i]||0)>(y[i]||0);} return false; };

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`Manifest request failed (${response.status})`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function assetUrl(name) { const direct = path.join(root(), 'Assets', name); if(fs.existsSync(direct)) return pathToFileURL(direct).href; const preview = path.join(root(), 'publish', 'Assets', name); return fs.existsSync(preview) ? pathToFileURL(preview).href : ''; }
function configForRenderer() {
  const c=loadConfig(), bg=c.backgroundImage ? path.basename(c.backgroundImage) : 'launcher-background.png';
  const video=c.backgroundVideo ? path.basename(c.backgroundVideo) : '';
  return { installPath:installDir(c), title:c.title||'2B Warehouse', logoUrl:assetUrl(c.logoImage ? path.basename(c.logoImage):'launcher-logo.png'), backgroundUrl:assetUrl(bg), videoUrl:video?assetUrl(video):'', fontUrl:assetUrl(c.fontFile ? path.basename(c.fontFile):'Montserrat-SemiBold.ttf') };
}

async function checkUpdate() {
  let local='0.0.0', hasInstall=false;
  try {
    const c=loadConfig();
    local=installedVersion(c);
    hasInstall=installed(c);
    manifest=verifyRelease(await fetchWithTimeout(c.manifestUrl,{cache:'no-store'},15000));
    return {ok:true,installed:installed(c),installedVersion:local,remoteVersion:manifest.version,updateAvailable:!installed(c)||newer(manifest.version,local),releaseNotes:manifest.releaseNotes||''};
  } catch(error) { manifest=null; return {ok:false,installed:hasInstall,installedVersion:local,error:error.message}; }
}

async function sha256(file) { const hash=crypto.createHash('sha256'), stream=fs.createReadStream(file); for await(const chunk of stream) hash.update(chunk); return hash.digest('hex'); }
async function installUpdate(release = manifest) {
  const manifest = release;
  if(!manifest) return {ok:false,error:'Check for updates first.'};
  const c=loadConfig(), temp=await fsp.mkdtemp(path.join(os.tmpdir(),'warehouse-update-')),installer=path.join(temp,'3D-Web-Warehouse-setup.exe');
  try {
    verifyRelease(manifest);
    if (installed(c) && !newer(manifest.version, installedVersion(c))) throw new Error('No newer Warehouse release available.');
    const response=await fetch(manifest.installerUrl,{signal:AbortSignal.timeout(600000)}); if(!response.ok) throw new Error(`Download failed (${response.status})`);
    const total=Number(response.headers.get('content-length'))||0; let received=0; const output=fs.createWriteStream(installer);
    for await(const chunk of response.body){ if(!output.write(chunk)) await new Promise(r=>output.once('drain',r)); received+=chunk.length; if(total) win.webContents.send('launcher:progress',Math.min(80,Math.round(received*80/total))); }
    await new Promise((resolve,reject)=>output.end(err=>err?reject(err):resolve()));
    if((await sha256(installer)).toLowerCase()!==manifest.sha256.toLowerCase()) throw new Error('Downloaded Warehouse installer failed SHA-256 verification.');
    win.webContents.send('launcher:progress',84);
    await execFileAsync(installer,['/S',`/D=${installDir(c)}`],{windowsHide:true,timeout:600000});
    await fsp.mkdir(installDir(c),{recursive:true});
    if (!executableCandidates(c).some(candidate => fs.existsSync(candidate))) throw new Error(`Warehouse installer completed, but no Warehouse executable was found in ${installDir(c)}.`);
    await fsp.writeFile(installMarker(c), JSON.stringify({version:manifest.version, executable:executable(c)}, null, 2));
    await fsp.writeFile(versionFile(c),JSON.stringify({version:manifest.version},null,2)); win.webContents.send('launcher:progress',100);
    return {ok:true,version:manifest.version};
  } catch(error){return {ok:false,error:error.message};} finally { await fsp.rm(temp,{recursive:true,force:true}).catch(()=>{}); }
}

function createWindow(){
  win=new BrowserWindow({width:1100,height:720,minWidth:900,minHeight:620,show:false,autoHideMenuBar:true,title:'3D Warehouse Launcher',backgroundColor:'#02071c',icon:path.join(root(),'Assets','launcher-logo.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  if(isDev) win.loadURL('http://localhost:5173'); else win.loadFile(path.join(__dirname,'../dist/index.html'));
  win.once('ready-to-show',()=>win.show());
}

ipcMain.handle('launcher:config',()=>configForRenderer());
ipcMain.handle('launcher:choose-install-folder', async () => {
  const c = loadConfig();
  const result = await dialog.showOpenDialog(win, {
    title: 'Choose 3D Warehouse installation folder',
    defaultPath: installDir(c),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return {ok:false,canceled:true,installPath:installDir(c)};
  const selected = path.resolve(result.filePaths[0]);
  await saveSettings({...loadSettings(),installDirectory:selected});
  return {ok:true,installPath:selected};
});
ipcMain.handle('launcher:check',()=>checkUpdate());
ipcMain.handle('launcher:install',()=>installUpdate());
ipcMain.handle('launcher:open',()=>{try{const c=loadConfig();if(!installed(c))throw new Error('Warehouse is not installed.');spawn(executable(c),[],{cwd:installDir(c),detached:true,stdio:'ignore'}).unref();app.quit();return{ok:true};}catch(error){return{ok:false,error:error.message};}});
app.whenReady().then(() => createWindow());
app.on('window-all-closed',()=>app.quit());
