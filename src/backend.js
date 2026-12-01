const {execFile} = require('node:child_process');
const path = require('node:path');
function createBackend(root) {
  let mac;
  if (process.platform === 'darwin') mac = require(path.join(root, 'anti-sleep-native.node'));
  return (action, id) => new Promise((resolve, reject) => {
    let command, args;
    if (process.platform === 'darwin') {
      try {
        const result = JSON.parse(mac.run(action, id || ''));
        if (result.error) return reject(new Error(result.error));
        return resolve(result);
      } catch (e) { return reject(e); }
    } else if (process.platform === 'win32') {
      command = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'windows.ps1'), '-Action', action];
      if (id) args.push('-TargetId', id);
    } else return reject(new Error('Chỉ hỗ trợ macOS và Windows.'));
    execFile(command, args, {timeout:15000, windowsHide:true, maxBuffer:2*1024*1024}, (error, stdout) => {
      try {
        const result = JSON.parse(stdout.replace(/^\uFEFF/, '').trim());
        if (result.error) return reject(new Error(result.error));
        if (error) return reject(error);
        resolve(result);
      } catch (e) { reject(new Error(error ? 'Không chạy được bộ trợ giúp. Hãy build native và kiểm tra quyền hệ thống.' : e.message)); }
    });
  });
}
module.exports = {createBackend};
