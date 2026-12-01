const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('antiSleep', {
  call:(channel,...args)=> {
    if(!['state','apps','permission','settings','running','pulse','hide','accessibility'].includes(channel)) throw new Error('Invalid channel');
    return ipcRenderer.invoke(channel,...args);
  },
  onState:callback=>{const listener=(_,value)=>callback(value);ipcRenderer.on('state',listener);return ()=>ipcRenderer.removeListener('state',listener);}
});
