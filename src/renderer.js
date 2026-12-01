const $ = selector=>document.querySelector(selector);
let state, available=[], rowsKey='', working=false;
const escape = value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notify(message) {$('#toast').textContent=message;$('#toast').hidden=false;}
async function call(channel,...args) {const r=await window.antiSleep.call(channel,...args);if(!r.ok) throw new Error(r.error);return r.data;}
function run(fn) {return async(...args)=>{try {await fn(...args);} catch(e){notify(e.message);}};}
async function persist() { state=await call('settings',state.settings);render(); }
function minutesToSeconds(value) {
  const seconds=Math.round(Number(value)*60);
  if(!Number.isFinite(seconds)||seconds<10||seconds>86400) throw new Error('Chu kỳ phải từ 10 giây đến 24 giờ (1440 phút).');
  return seconds;
}
function render() {
  if(!state) return;
  $('#preventSleep').checked=state.settings.preventSleep;
  $('#keepDisplay').checked=state.settings.keepDisplay;
  $('#keepDisplay').disabled=!state.settings.preventSleep;
  $('#toggle').textContent=state.running ? 'Dừng giữ hoạt động  □' : 'Bắt đầu giữ hoạt động  ↗';
  $('#toggle').classList.toggle('running',state.running);
  $('#status-dot').classList.toggle('muted',!state.running || state.paused);
  $('#status').textContent=state.running ? (state.paused ? 'Tạm dừng · máy đang khóa / ngủ' : 'Đang chạy ở chế độ nền') : 'Sẵn sàng khi bạn cần';
  $('#session-title').textContent=state.running ? 'Bạn tập trung. Anti Sleep giữ nhịp.' : 'Một chút yên tâm cho công việc.';
  const count=state.settings.targets.filter(t=>t.enabled).length;
  $('#session-detail').textContent=state.running ? `${count} ứng dụng được lên lịch · ${state.sleepBlocked ? 'Đang chống máy ngủ' : 'Không chặn máy ngủ'}` : 'Chọn ứng dụng, đặt chu kỳ, rồi bắt đầu.';
  const key=JSON.stringify(state.settings.targets);
  if(key!==rowsKey) {
    rowsKey=key;
    $('#app-list').innerHTML=state.settings.targets.length ? state.settings.targets.map((t,index)=>`<div class="app-row" data-index="${index}"><input type="checkbox" class="enabled" ${t.enabled?'checked':''} aria-label="Bật giữ hoạt động ${escape(t.name)}"><div class="app-name">${escape(t.name)}<div class="app-meta" data-countdown="${index}">Chưa lên lịch</div></div><input type="number" class="seconds" value="${Number((t.seconds/60).toFixed(4))}" min="0.167" max="1440" step="any" aria-label="Chu kỳ ${escape(t.name)}, phút"><span class="unit">phút</span><button class="text-button try">Thử gửi</button><button class="text-button remove" aria-label="Xóa ${escape(t.name)}">✕</button></div>`).join('') : '<p class="empty">Chưa chọn ứng dụng. Thêm ứng dụng đang mở từ danh sách phía trên.</p>';
  }
  $('#logs').innerHTML=state.logs.length ? state.logs.slice(0,20).map(l=>`<div class="log ${l.error?'error':''}"><time>${new Date(l.at).toLocaleTimeString('vi-VN')}</time><b>${escape(l.name)}</b><span>${escape(l.message)}</span></div>`).join('') : '<p class="empty">Chưa có tín hiệu nào. Bạn có thể thử gửi trước khi bắt đầu.</p>';
  updateCountdown();
}
function updateCountdown() {
  if(!state) return;
  for(const node of document.querySelectorAll('[data-countdown]')) {
    const target=state.settings.targets[Number(node.dataset.countdown)];
    const job=state.jobs.find(j=>j.id===target?.id);
    let text='Chưa lên lịch';
    if(!target?.enabled) text='Đã tắt';
    else if(state.paused && state.running) text='Đang tạm dừng';
    else if(job && state.running) {
      const left=Math.max(0,Math.ceil((job.nextAt-Date.now())/1000));
      text=`Lần tới: ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;
    }
    node.textContent=text;
  }
}
async function scan() {
  $('#refresh').disabled=true;
  try {
    available=await call('apps');
    $('#app-select').innerHTML='<option value="">Chọn ứng dụng đang mở…</option>'+available.map((a,i)=>`<option value="${i}">${escape(a.name)}</option>`).join('');
    if(!available.length) $('#app-select').innerHTML='<option value="">Chưa tìm thấy ứng dụng hỗ trợ</option>';
  } finally {$('#refresh').disabled=false;}
}
async function permission() {
  if(state.platform!=='darwin') return;
  $('#permission-row').hidden=false;
  const p=await call('permission');
  $('#permission-text').textContent=p.granted ? '✓ Anti Sleep đã có quyền gửi tín hiệu nền.' : p.accessibility ? 'Đã có quyền Trợ năng, nhưng macOS chưa cho gửi tín hiệu. Bấm Mở cài đặt quyền để yêu cầu lại.' : 'macOS chưa nhận quyền của Anti Sleep. Bấm Mở cài đặt quyền rồi bật Anti Sleep trong Trợ năng.';
  $('#permission').hidden=p.granted;
}
$('#refresh').onclick=run(scan);
$('#hide').onclick=run(()=>call('hide'));
$('#permission').onclick=run(async()=>{await call('accessibility');await permission();});
$('#check-permission').onclick=run(permission);
$('#toggle').onclick=run(async()=>{
  if(working) return; working=true;$('#toggle').disabled=true;
  try {state=await call('running',!state.running);$('#toast').hidden=true;render();}
  finally {working=false;$('#toggle').disabled=false;}
});
for(const name of ['preventSleep','keepDisplay']) $('#'+name).onchange=run(async event=>{
  state.settings[name]=event.target.checked;
  try {await persist();} catch(e){state=await call('state');render();throw e;}
});
$('#add').onclick=run(async()=>{
  if($('#app-select').value==='') throw new Error('Hãy chọn một ứng dụng đang mở.');
  const selected=available[Number($('#app-select').value)];
  if(state.settings.targets.some(t=>t.id===selected.id)) throw new Error('Ứng dụng này đã được thêm.');
  const seconds=minutesToSeconds($('#default-minutes').value);
  state.settings.targets.push({...selected,seconds,enabled:true});await persist();
});
$('#app-list').addEventListener('change',run(async event=>{
  const row=event.target.closest('[data-index]');if(!row) return;
  const t=state.settings.targets[Number(row.dataset.index)];
  try {
    if(event.target.matches('.enabled')) t.enabled=event.target.checked;
    if(event.target.matches('.seconds')) t.seconds=minutesToSeconds(event.target.value);
    await persist();
  } catch(e) {state=await call('state');rowsKey='';render();throw e;}
}));
$('#app-list').addEventListener('click',run(async event=>{
  const row=event.target.closest('[data-index]');if(!row) return;
  const index=Number(row.dataset.index);
  if(event.target.matches('.remove')) {state.settings.targets.splice(index,1);await persist();}
  if(event.target.matches('.try')) {
    const button=event.target;button.disabled=true;
    try {await call('pulse',state.settings.targets[index].id);$('#toast').hidden=true;}
    finally {button.disabled=false;await permission();}
  }
}));
for(const button of document.querySelectorAll('[data-minutes]')) button.onclick=()=>{
  $('#default-minutes').value=button.dataset.minutes;
  for(const other of document.querySelectorAll('[data-minutes]')) other.classList.toggle('selected',other===button);
};
window.antiSleep.onState(value=>{state=value;render();});
window.addEventListener('focus',run(async()=>{if(state) await permission();}));
setInterval(updateCountdown,1000);
run(async()=>{state=await call('state');render();await Promise.all([scan(),permission()]);})();
