let recorder,timer,source;
function release(){
 clearInterval(timer);if(source)source.getTracks().forEach(t=>t.stop());source=null;recorder=null;
 $('rec').textContent='●　开始录音';$('rec').className='';lock(false)
}
$('rec').onclick=async()=>{
 if(recorder){if(recorder.state==='recording'){recorder.stop();$('rec').disabled=true}return}
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
   return notice('浏览器未开放麦克风，请在 HTTPS 或 localhost 环境使用，或直接导入系统录音。')
 }
 lock(true);notice('请允许使用麦克风。录音最多 8 秒，可随时停止。');
 try{
   source=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   const parts=[],m=new MediaRecorder(source);recorder=m;
   m.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
   m.onerror=()=>{m.onstop=null;release();notice('录音中断，请检查麦克风占用情况或导入文件。')};
   m.onstop=()=>{
     const type=m.mimeType||parts[0]?.type||'audio/webm';
     release();analyze(new Blob(parts,{type}),'meow-'+Date.now()+(type.includes('mp4')?'.m4a':type.includes('ogg')?'.ogg':'.webm'))
   };
   m.start();const start=performance.now();$('rec').disabled=false;$('rec').className='live';
   const tick=()=>{let s=(performance.now()-start)/1000;$('rec').textContent='■　停止 '+s.toFixed(1)+'s';if(s>=8&&m.state==='recording')m.stop()};
   tick();timer=setInterval(tick,100);notice('正在录音 · 再点一次停止，8 秒后自动停止。')
 }catch(e){release();notice(e.name==='NotAllowedError'?'麦克风权限未开启。请在地址栏的站点设置和系统隐私设置中允许录音，或导入音频。':'麦克风不可用，请检查设备、占用和权限，或导入音频。')}
};
window.addEventListener('pagehide',()=>{if(recorder){recorder.onstop=null;if(recorder.state==='recording')recorder.stop();release()}});
function b64(blob){return new Promise((ok,no)=>{const rd=new FileReader();rd.onload=()=>ok(rd.result.split(',')[1]);rd.onerror=no;rd.readAsDataURL(blob)})}
$('export').onclick=async()=>{
 lock(true);notice('正在打包原音与反馈…');
 try{
   const parts=[JSON.stringify({format:dbName,cats}).slice(0,-1)+',"records":['];
   for(const {blob,...t} of records){
      if(parts.length>1)parts.push(',');
      parts.push(JSON.stringify({...t,mime:blob.type,data:await b64(blob)}))
   }
   parts.push(']}');download(new Blob(parts,{type:'application/json'}),dbName+'-'+Date.now()+'.json');
   notice('已请求下载 '+records.length+' 条原始录音和档案，请核对下载文件。')
 }catch(e){notice('备份失败，原记录未变，请检查存储空间。')}
 finally{lock(false)}
};
$('restore').onclick=()=>$('backup').click();
$('backup').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(!confirm('只导入本人可信备份。相同音频保留当前记录，同名异档自动改名。继续？'))return;
 lock(true);notice('正在校验备份…');
 try{
  const obj=JSON.parse(await f.text());if(obj.format!==dbName||!Array.isArray(obj.records)||!Array.isArray(obj.cats))throw Error();
  const empty=!records.length&&cats.length===1&&cats[0].name==='我家猫咪'&&obj.cats.length;const c=empty?[]:cats.slice(),r=records.slice(),map=new Map();
  for(const t of obj.cats){
    if(typeof t.id!=='string'||typeof t.name!=='string'||!t.name.trim()||map.has(t.id))throw Error();
    const existing=c.find(x=>x.id===t.id&&(x.name===t.name||x.originalName===t.name));
    if(existing){map.set(t.id,t.id);continue}
    let id=c.some(x=>x.id===t.id)?uid():t.id,name=t.name;
    while(c.some(x=>x.name===name))name+='·';
    map.set(t.id,id);c.push({id,name,originalName:t.name})
  }
  for(const t of obj.records){
    const blob=new Blob([bytes(t.data)],{type:t.mime||'application/octet-stream'});
    if(!map.has(t.cat)||blob.size>12582912||!blob.size||await digest(blob)!==t.id||typeof t.name!=='string'||!Number.isFinite(t.time)||!Object.hasOwn(names,t.r.status)||![t.r.seconds,t.r.score,t.r.v,t.r.rms,t.r.start].every(Number.isFinite)||(t.label!==null&&!labels.includes(t.label))||(t.r.status==='cat'&&(!Array.isArray(t.r.e)||t.r.e.length!==1024||!t.r.e.every(Number.isFinite))))throw Error();
    if(!r.some(x=>x.id===t.id))r.push({blob,id:t.id,name:t.name,cat:map.get(t.cat),time:t.time,label:t.label,r:t.r})
  }
  const n=r.length-records.length;await change(c,r,empty?c[0].id:active);if(records===r)notice('已合并 '+n+' 条原音，重复项已跳过。')
 }catch(e){notice('备份格式不兼容或校验未通过，原记录未改动。')}
 finally{lock(false)}
};
