const {execFileSync} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
if (process.platform === 'darwin') {
  const source = path.join(__dirname, '../native/macos.m');
  const output = path.join(__dirname, '../native/anti-sleep-native.node');
  const includes = [process.env.NODE_INCLUDE_DIR,
    path.resolve(path.dirname(process.execPath), '../include/node'),
    path.join(os.homedir(), 'Library/Caches/node-gyp', process.versions.node, 'include/node'),
    path.join(os.homedir(), '.cache/node-gyp', process.versions.node, 'include/node')];
  const include = includes.find(p => p && fs.existsSync(path.join(p, 'node_api.h')));
  if (!include) throw new Error('Thiếu Node-API headers. Chạy npx node-gyp install, hoặc đặt NODE_INCLUDE_DIR tới thư mục chứa node_api.h.');
  if (!fs.existsSync(output) || fs.statSync(output).mtimeMs < Math.max(fs.statSync(source).mtimeMs,fs.statSync(__filename).mtimeMs)) {
    execFileSync('clang', ['-fobjc-arc','-O2','-bundle','-undefined','dynamic_lookup',
      '-mmacosx-version-min=13.0','-DNAPI_VERSION=8','-I',include,
      '-framework','Cocoa','-framework','ApplicationServices',source,'-o',output],{stdio:'inherit'});
  }
}
