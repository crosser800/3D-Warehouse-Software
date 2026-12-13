import './style.css';
import { startBinaryBackground } from './binaryBackground.js';

document.querySelector('#app').innerHTML = `
  <main class="shell">
    <div id="imageBackground" class="background-image"></div>
    <video id="videoBackground" class="background-video" muted loop playsinline></video>
    <div class="shade"></div>
    <canvas id="binaryCanvas" class="binary-canvas" aria-hidden="true"></canvas>
    <div class="launcher-layout">
    <section class="card">
      <img id="logo" class="logo" alt="Warehouse logo" />
      <h1 id="title">2B Warehouse</h1>
      <p class="subtitle">WAREHOUSE MANAGEMENT SYSTEM</p>
      <div class="status-block">
        <strong id="status">CHECKING FOR UPDATES...</strong>
        <span id="detail"></span>
      </div>
      <p id="version" class="version">INSTALLED VERSION 0.0.0</p>
      <div id="progressWrap" class="progress-wrap hidden"><div id="progress"></div></div>
      <div class="actions">
        <button id="action" class="primary" disabled>CHECKING...</button>
        <button id="retry" class="secondary hidden">RETRY</button>
      </div>
      <div class="install-location">
        <span><small>INSTALL LOCATION</small><strong id="installPath">Default install folder</strong></span>
        <button id="chooseFolder" class="folder-button" type="button">CHOOSE FOLDER</button>
      </div>
    </section>
    <aside class="patch-panel">
      <div class="patch-heading"><span>PATCH NOTES</span><small>LATEST UPDATE</small></div>
      <div class="patch-content">
        <h2 id="patchVersion">Checking for updates...</h2>
        <p id="patchDescription"></p>
      </div>
    </aside>
    </div>
  </main>`;

const ui = Object.fromEntries(['imageBackground','videoBackground','logo','title','status','detail','version','progressWrap','progress','action','retry','patchVersion','patchDescription','installPath','chooseFolder'].map(id => [id, document.getElementById(id)]));
let state = null;
let installedReady = false;
startBinaryBackground(document.getElementById('binaryCanvas'), document.querySelector('.shell'));

function showResult(result) {
  state = result;
  installedReady = Boolean(result.installed && !result.updateAvailable);
  ui.version.textContent = `INSTALLED VERSION ${result.installedVersion}`;
  ui.retry.classList.add('hidden');
  ui.progressWrap.classList.add('hidden');
  ui.detail.textContent = '';
  ui.patchVersion.textContent = `Version ${result.remoteVersion}`;
  ui.patchDescription.textContent = result.releaseNotes || 'No release notes were provided for this update.';
  ui.action.disabled = false;
  if (result.updateAvailable) {
    ui.status.textContent = result.installed ? 'A NEW UPDATE IS AVAILABLE' : 'WAREHOUSE IS READY TO INSTALL';
    ui.detail.textContent = `VERSION ${result.remoteVersion}`;
    ui.action.textContent = result.installed ? 'UPDATE' : 'INSTALL';
  } else {
    ui.status.textContent = 'WAREHOUSE IS UP TO DATE';
    ui.action.textContent = 'OPEN WAREHOUSE';
  }
}

async function check() {
  try {
  ui.action.disabled = true; ui.action.textContent = 'CHECKING...'; ui.retry.classList.add('hidden');
  ui.status.textContent = 'CHECKING FOR UPDATES...'; ui.detail.textContent = '';
  const result = await window.launcher.check();
  if (result.ok) showResult(result);
  else {
    state = result; installedReady = Boolean(result.installed); ui.status.textContent = 'UPDATE CHECK FAILED'; ui.detail.textContent = result.error;
    ui.patchVersion.textContent = 'Release notes unavailable'; ui.patchDescription.textContent = 'Retry the update check to load the latest patch notes.';
    ui.retry.classList.remove('hidden');
    if (result.installed) { ui.action.disabled = false; ui.action.textContent = 'OPEN WAREHOUSE OFFLINE'; }
  }
  } catch (error) {
    state = null;
    ui.status.textContent = 'UPDATE CHECK FAILED';
    ui.detail.textContent = error.message;
    ui.patchVersion.textContent = 'Release notes unavailable'; ui.patchDescription.textContent = 'Retry the update check to load the latest patch notes.';
    ui.retry.classList.remove('hidden');
  } finally {}
}

ui.retry.addEventListener('click', check);
ui.chooseFolder.addEventListener('click', async () => {
  ui.chooseFolder.disabled = true;
  try {
    const result = await window.launcher.chooseInstallFolder();
    if (result.installPath) ui.installPath.textContent = result.installPath;
    if (result.ok) await check();
  } catch (error) {
    ui.detail.textContent = error.message;
  } finally {
    ui.chooseFolder.disabled = false;
  }
});
ui.action.addEventListener('click', async () => {
  if (installedReady) { const result = await window.launcher.open(); if (!result.ok) ui.detail.textContent = result.error; return; }
  ui.action.disabled = true; ui.chooseFolder.disabled = true; ui.retry.classList.add('hidden'); ui.progressWrap.classList.remove('hidden');
  ui.status.textContent = 'DOWNLOADING UPDATE...'; ui.detail.textContent = '';
  let result;
  try { result = await window.launcher.install(); }
  catch (error) { result = {ok:false, error:error.message}; }
  finally { ui.chooseFolder.disabled = false; }
  if (result.ok) { ui.status.textContent = 'UPDATE INSTALLED SUCCESSFULLY'; ui.action.textContent = 'OPEN WAREHOUSE'; ui.action.disabled = false; installedReady = true; state = {...state, updateAvailable:false, installed:true}; ui.version.textContent = `INSTALLED VERSION ${result.version}`; }
  else { ui.status.textContent = 'UPDATE FAILED'; ui.detail.textContent = result.error; ui.action.disabled = false; ui.retry.classList.remove('hidden'); }
});

window.launcher.onProgress(value => { ui.progress.style.width = `${value}%`; ui.status.textContent = value < 82 ? `DOWNLOADING UPDATE... ${value}%` : 'INSTALLING UPDATE...'; });

(async () => {
  const config = await window.launcher.config();
  ui.installPath.textContent = config.installPath;
  ui.title.textContent = config.title;
  if (config.fontUrl) document.documentElement.style.setProperty('--launcher-font', `url("${config.fontUrl}")`);
  if (config.logoUrl) ui.logo.src = config.logoUrl; else ui.logo.classList.add('hidden');
  if (config.videoUrl) { ui.videoBackground.src = config.videoUrl; ui.videoBackground.classList.remove('hidden'); await ui.videoBackground.play().catch(() => {}); }
  else if (config.backgroundUrl) ui.imageBackground.style.backgroundImage = `url("${config.backgroundUrl}")`;
  await check();
})().catch(error => {
  ui.status.textContent = 'LAUNCHER STARTUP FAILED';
  ui.detail.textContent = error.message;
  ui.retry.classList.remove('hidden');
});
