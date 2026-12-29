'use strict';
const $=id=>document.getElementById(id),notice=s=>$('notice').textContent=s;
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const run=makeEngine(params,s=>new Int8Array(bytes(s).buffer));
const dbName=HEAD?'meow-lab-1':'meow-beta-1';
const names={silent:'声音太轻',speech:'人声可能占主导',unknown:'没有足够猫声证据',cat:'听到了疑似猫叫'};
const labels=['等食','梳毛','陌生处独处','玩耍','求关注','其他','非猫声'];
let revision=0;
let current=null,cats=[{id:'home',name:'我家猫咪'}],active='home',records=[],db,playing,limit=5,busy=false;
function uid(){return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
function el(tag,text,cl=''){let e=document.createElement(tag);e.textContent=text;e.className=cl;return e}
function button(text,fn,cl=''){let e=el('button',text,cl);e.onclick=fn;return e}
function lock(value){busy=value;document.querySelectorAll('button,select').forEach(b=>b.disabled=value)}
function reset(){if(playing)URL.revokeObjectURL(playing);playing=null;current=null;$('result').hidden=true;$('result').replaceChildren();notice('')}
function updateNet(){$('online').textContent=(navigator.onLine?'离线可用':'当前离线')+' · 只在本机分析'}
onoffline=ononline=updateNet;updateNet()
function download(blob,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function render(){
 $('cat').replaceChildren(...cats.map(c=>new Option(c.name,c.id)));$('cat').value=active;
 const list=records.filter(t=>t.cat===active).sort((a,b)=>b.time-a.time);
 $('count').textContent=list.length+' 条';$('history').replaceChildren();
 if(!list.length)$('history').append(el('p','还没有记录。保存一次自然叫声，再标记当时在做什么。','quiet'));
 for(const t of list.slice(0,limit)){
   const row=el('div',''),name=el('section',t.label||names[t.r.status]);
   name.append(el('div',new Date(t.time).toLocaleString('zh-CN')+' · '+t.r.seconds.toFixed(1)+' 秒','quiet'));
   row.append(name,button('查看',()=>{reset();current=t;show();$('result').scrollIntoView({block:'center'})},'txt'));
   $('history').append(row)
 }
 $('more').hidden=list.length<=limit;
 $('state').textContent=db?'本机保存已启用 · '+cats.length+' 只猫 · 共 '+records.length+' 条':'存储不可用，当前只在内存中保留，请在关页前导出。';
}
function show(){
 const t=current,r=t.r,root=$('result');root.hidden=false;root.replaceChildren();
 const saved=records.some(a=>a.id===t.id),hist=records.filter(a=>a.cat===active&&a.id!==t.id);
 const ctx=context(r,t.demo?[]:hist,HEAD);
 root.append(el('span',t.demo?'CC0 示例 · 不入档':cats.find(c=>c.id===active).name,'chip'),el('h2',names[r.status]));
 if(r.status!=='silent'){
  root.append(el('div','猫声得分 '+r.score.toFixed(2)+'　人声 '+r.v.toFixed(2)+'　·　不是概率','quiet'));
  const meter=el('div','','meter'),bar=el('div','');bar.style.width=r.score*100+'%';meter.append(bar);root.append(meter)
 }
 if(ctx){
   if(ctx.n)root.append(el('p','与「'+ctx.name+'」记录相似','hint'),el('p','最接近的 '+ctx.total+' 条相似记录中，'+ctx.n+' 条由你标记为这个场景。最高相似度 '+ctx.similarity.toFixed(2)+'。','quiet'));
   else if(ctx.score!=null)root.append(el('p',ctx.name?'可能与「'+ctx.name+'」录音相似':'情境不确定，暂不判断','hint'),el('p','非商业研究模型 · 三场景最高分 '+ctx.score.toFixed(2)+'，低于 0.50 放弃猜测。等食样本尤其容易判错，不据此喂食。','quiet'));
   else root.append(el('p','情境不确定','hint'),el('p',t.demo?'这段样本没有可验证的行为标签。试试记录自家猫当时的行为。':'至少要有 3 条经你标记的猫叫，并且相近记录中有 2 条场景一致，才提示相似情境。','quiet'));
   root.append(el('p','看看它是否靠近食盆、正在被梳毛，或刚到陌生处。声音不能确定情绪或健康情况。','quiet'))
 }else root.append(el('p',r.status==='speech'?'请避开说话声再录，建议丢弃这段。':'请靠近一点，等自然叫唤再试。没有检出也可能是漏听。','hint'));
 const why=el('details','');why.append(el('summary','为什么这样判断？'),el('p','全长 '+r.seconds.toFixed(2)+' 秒，截取从 '+r.start.toFixed(2)+' 秒开始的最响 0.975 秒，不足补零。均方根 '+r.rms.toFixed(4)+'，低于 0.002 视为过轻。猫或喵叫得分取较高值，至少 0.15 且高于人声才通过。分数未经校准，狗叫、电视和混响都可能干扰。','quiet'));root.append(why);
 if(playing)URL.revokeObjectURL(playing);playing=URL.createObjectURL(t.blob);
 const audio=el('audio','');audio.controls=true;audio.src=playing;root.append(audio);
 if(t.demo){root.append(button('关闭示例',reset,'txt'));return}
 const actions=el('div','','actions');
 if(!saved)actions.append(button('保存到本机',()=>save(null),'chosen'));
 actions.append(button('下载原音',()=>download(t.blob,t.name)),button(saved?'删除记录':'丢弃',async()=>{if(!saved)return reset();if(confirm('删除此条原音和反馈？'))await change(cats,records.filter(x=>x.id!==t.id),active,null)},'danger'));root.append(actions);
 root.append(el('h3',saved?'当时在做什么？':'也可标记场景并保存'),el('p','仅标记亲眼所见。修改或撤销会即时更新本猫的相似记录。未检出猫声的条目只作日记。','quiet'));
 const opts=el('div','','actions');for(const s of labels)opts.append(button(s,()=>save(s),t.label===s?'chosen':''));root.append(opts);
 if(t.label)root.append(button('撤销标记',()=>save(null),'txt'));
}
function save(label){const t={...current,label};return change(cats,[...records.filter(r=>r.id!==t.id),t],active,t)}
async function change(c,r,a,showAfter=null){
 lock(true);
 try{
   if(db)await new Promise((ok,no)=>{
     const tx=db.transaction('state','readwrite'),store=tx.objectStore('state'),read=store.get('all');
     let conflict=false;
     read.onsuccess=()=>{
       if((read.result?.revision||0)!==revision){conflict=true;tx.abort();return}
       store.put({cats:c,records:r,active:a,revision:revision+1},'all')
     };
     tx.oncomplete=()=>{revision++;ok()};tx.onabort=()=>no(conflict?Error('changed'):tx.error)
   });
   reset();cats=c;records=r;active=a;limit=5;render();if(showAfter){current=showAfter;show()}
   if(!db)notice('当前仅在内存暂存，请及时导出备份。')
 }catch(e){notice(e?.message==='changed'?'其他窗口已更新档案，本次未覆盖。请先下载未保存原音，再刷新页面。':'未能保存，可能存储空间不足。请先下载原音和导出备份。');render()}
 finally{lock(false)}
}
async function digest(blob){
 if(!crypto.subtle)throw Error('需要安全环境，请在本地浏览器或 localhost 打开。');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
}
async function analyze(blob,name,demo=false){
 lock(true);reset();notice('正在本机分析…');
 let ac;
 try{
  if(!blob.size||blob.size>12*1024*1024)throw Error('文件为空或超过 12 MB，请截取一段再试。');
  const id=await digest(blob),old=records.find(x=>x.id===id);
  if(!demo&&old){
    if(active===old.cat){current=old;show();notice('这段原音已保存，已打开原记录。')}
    else notice('相同原音已保存在「'+cats.find(c=>c.id===old.cat).name+'」，未重复保存。');
    return
  }
  ac=new (window.AudioContext||window.webkitAudioContext)();
  const audio=await ac.decodeAudioData(await blob.arrayBuffer());
  if(audio.duration>30)throw Error('请截取 30 秒以内的一段叫声。');
  const x=new Float32Array(audio.length);
  for(let c=0;c<audio.numberOfChannels;c++){const y=audio.getChannelData(c);for(let i=0;i<x.length;i++)x[i]+=y[i]/audio.numberOfChannels}
  await new Promise(ok=>setTimeout(ok,15));
  current={id,name,cat:active,time:Date.now(),label:null,blob,r:run(x,audio.sampleRate),demo};
  notice('');show();
 }catch(e){notice(e.name==='Error'?e.message:'无法解码音频，请用 WAV 或 MP3 重试。')}
 finally{if(ac)ac.close().catch(()=>{});lock(false)}
}
$('sample').onclick=()=>analyze(new Blob([bytes(DEMO)],{type:'audio/mpeg'}),'sample.mp3',true);
$('import').onclick=()=>$('file').click();
$('file').onchange=e=>{let f=e.target.files[0];if(f)analyze(f,f.name);e.target.value=''};
$('more').onclick=()=>{limit+=10;render()};
$('cat').onchange=e=>change(cats,records,e.target.value);
function profile(isNew){
 const old=cats.find(c=>c.id===active),s=prompt('猫咪名字（最多 16 字）',isNew?'':old.name)?.trim();
 if(!s)return;
 if(s.length>16||cats.some(c=>c.name===s&&(isNew||c.id!==active)))return notice('名字太长或重复，请换一个名字。');
 const id=isNew?uid():active;change(isNew?[...cats,{id,name:s}]:cats.map(c=>c.id===id?{id,name:s}:c),records,id)
}
$('add').onclick=()=>profile(true);$('rename').onclick=()=>profile(false);
function erase(all){
 if(!confirm(all?'永久清空本版本所有档案、声音和反馈？':'永久删除当前猫档及其所有声音和反馈？'))return;
 let c=all?[]:cats.filter(c=>c.id!==active);if(!c.length)c=[{id:uid(),name:'我家猫咪'}];change(c,all?[]:records.filter(t=>t.cat!==active),c[0].id)
}
$('remove').onclick=()=>erase(false);$('clear').onclick=()=>erase(true);
{{EXTRA}}
async function init(){
 lock(true);
 try{
  const open=indexedDB.open(dbName,1);open.onupgradeneeded=()=>open.result.createObjectStore('state');
  db=await new Promise((ok,no)=>{open.onsuccess=()=>ok(open.result);open.onerror=no;open.onblocked=no});
  const req=db.transaction('state').objectStore('state').get('all');
  const state=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=no});
  if(state){revision=state.revision||0;({cats,records,active}=state)}
 }catch(e){db=null;notice('当前环境无法持久保存，关闭前请导出。')}
 render();lock(false)
}
function discardOK(){return !current||current.demo||records.some(x=>x.id===current.id)||confirm('本次原音还没保存，继续将丢弃。要继续吗？')}
for(const id of ['sample','rec','add','rename','remove','clear','restore','import']){
 const action=$(id).onclick;
 $(id).onclick=evt=>{if(recorder||discardOK())return action(evt)}
}
$('cat').onchange=e=>{if(discardOK())change(cats,records,e.target.value);else render()};
$('history').addEventListener('click',e=>{if(e.target.tagName==='BUTTON'&&!discardOK())e.stopImmediatePropagation()},true);
init();
