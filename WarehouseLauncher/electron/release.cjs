const { X509Certificate, verify } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const publisher = new X509Certificate(fs.readFileSync(path.join(__dirname,'publisher.cer')));

function verifyRelease(data) {
  const { version, installerUrl, sha256, signature, releaseNotes } = data;
  if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[a-f0-9]{64}$/i.test(sha256) ||
      installerUrl !== `https://github.com/crosser800/3D-Warehouse-Software/releases/download/v${version}/3D-Web-Warehouse_${version}_x64-setup.exe` ||
      typeof releaseNotes !== 'string' || typeof signature !== 'string') {
    throw new Error('Missing or invalid signed Warehouse release.');
  }
  const message = Buffer.from([version,installerUrl,sha256,releaseNotes].join('\n'));
  if (!verify('sha256',message,publisher.publicKey,Buffer.from(signature,'base64'))) {
    throw new Error('Warehouse publisher signature verification failed.');
  }
  return Object.freeze(data);
}
module.exports = { verifyRelease };
