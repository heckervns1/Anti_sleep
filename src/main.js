const {app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, powerSaveBlocker, powerMonitor, shell} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {Scheduler, validateSettings} = require('./scheduler');
const {createBackend} = require('./backend');
let window, tray, blocker, settings, backend, scheduler, timer;
let running = false, quitting = false, locked = false, suspended = false;
const logs = [];
const defaults = {preventSleep:true, keepDisplay:false, targets:[]};
const smoke = process.argv.includes('--smoke-test');
const file = () => path.join(app.getPath('userData'), 'settings.json');
function addLog(name, message, error=false) {
  logs.unshift({at:Date.now(), name, message, error}); logs.splice(100); emit();
}
function state() {
  return {settings, running, paused:locked || suspended, platform:process.platform, logs,
    sleepBlocked: blocker !== undefined && powerSaveBlocker.isStarted(blocker), jobs:scheduler?.jobs || []};
}
function emit() { if (window && !window.isDestroyed()) window.webContents.send('state', state()); }
function save(value) {
  const validated = validateSettings(value);
  fs.mkdirSync(path.dirname(file()), {recursive:true});
  fs.writeFileSync(file()+'.tmp', JSON.stringify(validated, null, 2));
  fs.renameSync(file()+'.tmp', file()); settings = validated;
}
function releasePower() {
  if (blocker !== undefined) { powerSaveBlocker.stop(blocker); blocker = undefined; }
}
function updatePower() {
  releasePower();
  if (running && !locked && !suspended && settings.preventSleep) blocker = powerSaveBlocker.start(settings.keepDisplay ? 'prevent-display-sleep' : 'prevent-app-suspension');
}
function setRunning(value) {
  if (value && !settings.preventSleep && !settings.targets.some(t=>t.enabled)) throw new Error('Hãy bật chống máy ngủ hoặc chọn ít nhất một ứng dụng.');
  running = value;
  if (value) scheduler.start(settings.targets); else scheduler.stop();
  updatePower(); updateTray(); emit();
}
function showWindow() { window.show(); window.focus(); }
function updateTray() {
  tray.setToolTip(`Anti Sleep · ${running ? 'Đang chạy' : 'Đã dừng'}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Mở Anti Sleep', click:showWindow},
    {label:running ? 'Dừng' : 'Bắt đầu', click:()=>{try {setRunning(!running);} catch(e) {addLog('Cấu hình',e.message,true); showWindow();}}},
    {type:'separator'}, {label:'Thoát hoàn toàn', click:()=>app.quit()}
  ]));
}
function bind(channel, fn) {
  ipcMain.handle(channel, async(event, ...args)=> {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('Không được phép.');
    try { return {ok:true, data:await fn(...args)}; } catch(e) { return {ok:false,error:e.message}; }
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(window) showWindow();});
  app.whenReady().then(async()=> {
    try {settings=validateSettings(JSON.parse(fs.readFileSync(file(),'utf8')));} catch {settings=structuredClone(defaults);}
    backend=createBackend(app.isPackaged ? path.join(process.resourcesPath,'native') : path.join(__dirname,'../native'));
    async function checkPermission() {
      const result=await backend('permission');
      if(process.argv.includes('--permission-report')) {
        fs.mkdirSync(app.getPath('userData'),{recursive:true});
        fs.writeFileSync(path.join(app.getPath('userData'),'permission-report.json'),JSON.stringify({version:app.getVersion(),pid:process.pid,executable:app.getPath('exe'),...result},null,2));
      }
      return result;
    }
    scheduler = new Scheduler({pulse:id=>backend('pulse',id), onResult:(job,result)=>addLog(job.name,result.error || 'Đã gửi F20 · chưa xác minh ứng dụng có tính là hoạt động.', !!result.error)});
    window = new BrowserWindow({width:1140,height:820,minWidth:860,minHeight:660,backgroundColor:'#f5f6f8', title:'Anti Sleep',
      webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    window.webContents.on('will-navigate',event=>event.preventDefault());
    window.on('close',event=>{if(!quitting) {event.preventDefault();window.hide();}});
    tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'../assets/tray.png')));
    tray.on('double-click',showWindow); updateTray();
    bind('state',()=>state());
    bind('apps',async()=>{const apps=await backend('list');return [...new Map(apps.filter(a=>a.id!=='local.antisleep.desktop' && !/^Electron$|^Anti Sleep$/i.test(a.name)).map(a=>[a.id,a])).values()];});
    bind('permission',checkPermission);
    bind('settings',value=>{save(value);if(running){scheduler.start(settings.targets);updatePower();}emit();return state();});
    bind('running',value=>{if(typeof value!=='boolean') throw new Error('Lệnh không hợp lệ.');setRunning(value);return state();});
    bind('pulse',async id=>{
      if(locked || suspended) throw new Error('Tạm dừng khi máy khóa hoặc đang ngủ.');
      const target=settings.targets.find(t=>t.id===id);if(!target) throw new Error('Hãy lưu ứng dụng trước.');
      try {const result=await backend('pulse',id);addLog(target.name,'Đã gửi F20 · hãy kiểm tra hiệu quả thực tế.');return result;}
      catch(e){addLog(target.name,e.message,true);throw e;}
    });
    bind('hide',()=>window.hide());
    bind('accessibility',async()=>{
      if(process.platform==='darwin') {
        const permission=await backend('request-permission');
        if(!permission.granted) await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility');
        return permission;
      }
    });
    powerMonitor.on('lock-screen',()=>{locked=true;updatePower();emit();});
    powerMonitor.on('unlock-screen',()=>{locked=false;scheduler.defer();updatePower();emit();});
    powerMonitor.on('suspend',()=>{suspended=true;updatePower();emit();});
    powerMonitor.on('resume',()=>{suspended=false;scheduler.defer();updatePower();emit();});
    timer=setInterval(()=>{if(!locked && !suspended) scheduler.tick().catch(e=>addLog('Lỗi',e.message,true));},1000);
    await window.loadFile(path.join(__dirname,'index.html'));
    if(smoke) {
      try {
        const apps=await backend('list'); const permission=await backend('permission');
        setRunning(true); if(!state().sleepBlocked) throw new Error('Power blocker failed');
        setRunning(false);
        await new Promise(resolve=>setTimeout(resolve,800));
        await window.webContents.executeJavaScript("if (!document.querySelector('#toggle') || !document.querySelector('#app-list')) throw new Error('UI missing'); true");
        const shot=await window.webContents.capturePage(); fs.writeFileSync(path.resolve('smoke-test.png'),shot.toPNG());
        console.log(JSON.stringify({smoke:'passed',apps:apps.length,permission,blockerReleased:!state().sleepBlocked}));app.quit();
      } catch(e) {console.error(e);app.exit(1);}
    }
  });
}
app.on('activate',()=>{if(window) showWindow();});
app.on('window-all-closed',()=>{});
app.on('before-quit',()=>{quitting=true;running=false;clearInterval(timer);scheduler?.stop();releasePower();});
