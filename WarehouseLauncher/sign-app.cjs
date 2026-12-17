const path = require('node:path');
const { execFileSync } = require('node:child_process');
function sign(file) {
  execFileSync('powershell.exe', ['-NoProfile','-ExecutionPolicy','Bypass','-File',
    path.resolve(__dirname,'../scripts/sign-windows.ps1'),'-File',file], {stdio:'inherit',windowsHide:true});
}
module.exports = async ({appOutDir, packager}) => {
  if (process.platform === 'win32') sign(path.join(appOutDir,packager.appInfo.productFilename+'.exe'));
};
module.exports.sign = sign;
