import {editMask} from './mask.js'
import {get,set,keys} from 'idb-keyval'
import {project,track,id,clamp,clip,duration,end,sourceTime,split,key,pose} from './timeline.js'
import {cache,load,mix} from './media.js'
import {paint,colors,effects,sourceFrame} from './paint.js'
import {openExport} from './export.js'
import {$,esc,icon,btn,inspector} from './ui.js'
import {bindTracks,clock,drawTracks,position} from './tracks.js'
import {demo,shelf,title,library,mode} from './library.js'
let p,c,t=0,tab='',clipboard,undo=[],redo=[],timer,notice,busy=false
let audio,bus,started,stopNodes,muted=false,drawing=false,dirty=false
const modal=$('#modal'),canvas=$('#monitor')
function toast(s){clearTimeout(notice);$('#toast').textContent=s;notice=setTimeout(()=>$('#toast').textContent='',5000)}
function fail(e){console.error(e);toast(e.message||String(e))}
window.onunhandledrejection=e=>fail(e.reason)
window.onerror=(msg,url,line,col,error)=>fail(error||msg)
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
const modes=document.createElement('div')
modes.id='modes'
modes.setAttribute('role','group')
modes.setAttribute('aria-label','Режим редактора')
modes.innerHTML=btn('mode:media','Folder','Медиа',true)+btn('mode:timeline','Film','Монтаж',true)+btn('mode:clip','SlidersHorizontal','Клип',true)
$('footer').after(modes)
function showMode(name){
  document.body.dataset.mode=name
  for(const button of modes.children)button.setAttribute('aria-pressed',button.dataset.do==='mode:'+name)
  if(name==='timeline')drawTracks(p,c,t)
}
function snapshot(){return {p:structuredClone(p),selected:c?.id}}
function remember(){
  pause();undo.push(snapshot());if(undo.length>80)undo.shift();redo=[]
}
function history(from,to){
  if(!from.length)return
  pause();to.push(snapshot());const s=from.pop();p=s.p;c=p.clips.find(x=>x.id===s.selected);refresh()
}
async function save(){
  clearTimeout(timer);const current=p
  try{await set('project:'+p.id,{p,t,selected:c?.id});if(p===current)$('#status').textContent='Saved'}
  catch(err){$('#status').textContent='Save failed';throw err}
}
function autosave(){clearTimeout(timer);$('#status').textContent='Saving…';timer=setTimeout(save,350)}
document.onvisibilitychange=()=>{if(document.hidden&&p)save()}
async function preview(){
  dirty=true;if(drawing)return
  drawing=true
  try{
    while(dirty){
      dirty=false
      const ratio=p.w/p.h,w=Math.round(Math.min(960,960*ratio)),h=Math.round(w/ratio)
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      await paint(canvas,p,Math.min(t,Math.max(0,duration(p)-.0001)))
    }
  }catch(err){pause();fail(err)}finally{drawing=false}
}
function inspect(){inspector(p,c,tab,t,remember,refresh,()=>{preview();autosave()})}
function update(){
  $('#name').textContent=p.name;$('#ratio').innerHTML=icon('RectangleHorizontal')+p.w+':'+p.h+icon('ChevronDown',13)
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length
  t=clamp(t,0,duration(p));drawTracks(p,c,t);inspect();preview()
}
function refresh(){update();shelf(p);save()}
function select(x){pause();c=x;tab='';if(t<x.start||t>=end(x))t=x.start;update()}
function seek(time){pause();t=clamp(time,0,duration(p));clock(t);preview();inspect();autosave()}
function pause(){
  if(started==null)return
  stopNodes();started=null;$('#play').innerHTML=icon('Play');autosave()
}
async function play(){
  if(started!=null){pause();inspect();return}
  if(!duration(p))return toast('Add media to the timeline first.')
  if(!audio){audio=new AudioContext();bus=audio.createGain();bus.connect(audio.destination)}
  await audio.resume();bus.gain.value=muted?0:1
  if(t>=duration(p))t=0
  const start=audio.currentTime+.05
  stopNodes=mix(audio,p,t,duration(p)-t,bus,start);started=start-t
  $('#play').innerHTML=icon('Pause')
  function tick(){
    if(started==null)return
    t=clamp(audio.currentTime-started,0,duration(p));clock(t);preview()
    const r=$('#head').getBoundingClientRect();if(r.left>innerWidth-15||r.left<120)$('#scroll').scrollLeft+=r.left-180
    if(t>=duration(p)){pause();inspect()}else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
async function addFile(target,file){
  const a={id:id(),name:file.name};await load(a,file);await set(a.id,file);target.assets.push(a);return a
}
async function imports(files){
  if(!files.length||busy)return
  busy=true;pause();const added=[],errors=[]
  try{
    for(const file of files){
      toast('Reading '+file.name)
      try{await addFile({assets:added},file)}catch(e){errors.push(file.name+': '+e.message)}
    }
    if(added.length){remember();p.assets.push(...added);library('shelf','Media',p);refresh()}
    toast(errors.join(' • ')||'Imported '+added.length+' files')
  }finally{busy=false}
}
async function loadFont(f){
  const font=new FontFace(f.family,await (await get(f.id)).arrayBuffer());document.fonts.add(await font.load())
}
async function open(data){
  pause();busy=true
  try{
    for(const a of data.p.assets)await load(a,await get(a.id))
    for(const f of data.p.fonts)await loadFont(f)
    p=data.p;t=data.t||0;c=p.clips.find(x=>x.id===data.selected)||p.clips[0]
    for(const [k,item] of cache)if(!p.assets.some(a=>a.id===k)){item.input?.dispose();item.image?.close();cache.delete(k)}
    undo=[];redo=[];tab='';clipboard=null;modal.close();showMode(p.clips.length?'timeline':'media');library('shelf','Media',p);update();await save();await set('last',p.id)
  }finally{busy=false}
}
function dialog(name,html){
  pause();modal.innerHTML='<div class="row heading"><h2>'+esc(name)+'</h2>'+btn('close','X','Close')+'</div>'+html;modal.showModal()
}
const button=(act,label)=>'<button class="wide" data-do="'+act+'">'+esc(label)+'</button>'
function assetDialog(a){
  const url=URL.createObjectURL(cache.get(a.id).file),tag=a.kind==='image'?'img':a.kind
  dialog(a.name,'<'+tag+' controls src="'+url+'"></'+tag+'>'+button('add:'+a.id,'Add at playhead')+button('rename:'+a.id,'Rename')+button('remove:'+a.id,'Remove from library'))
  modal.addEventListener('close',()=>{URL.revokeObjectURL(url);modal.replaceChildren()},{once:true})
}
function add(a,time,lane){
  const overlay=mode()==='Overlays',sound=mode()==='Audio'&&cache.get(a.id).audio||a.kind==='audio'
  const kind=sound?'audio':'video',tracks=p.tracks.filter(l=>l.kind===kind)
  lane=lane||((overlay||sound?tracks[0]:tracks.at(-1)).id)
  if(!tracks.some(l=>l.id===lane))throw Error('Choose a '+kind+' track.')
  remember();c=clip(a,lane,time);if(sound)c.kind='audio';if(overlay)c.scale=35
  p.clips.push(c);t=time;tab='';showMode('timeline');refresh()
}
function settings(){
  dialog('Project settings','<form><label>Project name<input required value="'+esc(p.name)+'"></label><label>Aspect ratio<select>'+['16:9','9:16','1:1','4:3','21:9','Custom'].map(x=>'<option>'+x+'</option>').join('')+'</select></label><div class="pair">'+[p.w,p.h].map((n,i)=>'<label>'+(i?'Height':'Width')+'<input required type="number" min="1" max="16384" value="'+n+'"></label>').join('')+'</div><p>Space: play / pause · ← →: frame step · S: split · Delete: remove · Ctrl / ⌘ + X, C, V, D: cut, copy, paste, duplicate · Ctrl / ⌘ + Z: undo</p><button class="primary wide">Apply</button></form>')
  const [name,w,h]=$('#modal form').querySelectorAll('input'),ratio=$('#modal select')
  ratio.value=p.w+':'+p.h;if(!ratio.value)ratio.value='Custom'
  ratio.onchange=()=>{if(ratio.value!=='Custom')[w.value,h.value]=ratio.value.split(':')}
  w.oninput=h.oninput=()=>ratio.value='Custom'
  $('#modal form').onsubmit=e=>{e.preventDefault();if(w.value/h.value<.1||w.value/h.value>10)return alert('Use a ratio between 1:10 and 10:1.');remember();p.w=+w.value;p.h=+h.value;p.name=name.value;modal.close();refresh()}
}
async function action(raw){
  if(!p||busy||!raw)return
  const [act,v]=raw.split(':'),a=p.assets.find(x=>x.id===v),l=p.tracks.find(x=>x.id===v)
  switch(act){
    case 'play':return play()
    case 'prev':return seek(t-1/30)
    case 'next':return seek(t+1/30)
    case 'full':return document.fullscreenElement?document.exitFullscreen():$('#viewer').requestFullscreen()
    case 'sound':muted=!muted;if(bus)bus.gain.value=muted?0:1;$('#sound').innerHTML=icon(muted?'VolumeX':'Volume2');return
    case 'undo':return history(undo,redo)
    case 'redo':return history(redo,undo)
    case 'save':await save();return toast('Saved in this browser')
    case 'projects':{
      const data=await Promise.all((await keys()).filter(k=>String(k).startsWith('project:')).map(k=>get(k)))
      return dialog('Проекты',button('new','＋ Создать видео')+button('demo','Демопроект Highlands')+data.map(x=>button('open:'+x.p.id,x.p.name)).join(''))
    }
    case 'demo':{
      await save();busy=true
      try{await open({p:await demo(addFile),t:2.4})}finally{busy=false}
      return
    }
    case 'new':await save();return open({p:project('Без названия')})
    case 'open':await save();return open(await get('project:'+v))
    case 'close':return modal.close()
    case 'settings':case 'ratio':return settings()
    case 'export':pause();return openExport(p)
    case 'mode':return showMode(v)
    case 'shelf':return library(act,v,p)
    case 'sort':return library(act,v,p)
    case 'tab':tab=v;return inspect()
    case 'import':return $('#files').click()
    case 'asset':return assetDialog(a)
    case 'add':modal.close();return add(a,t)
    case 'rename':{const n=prompt('Asset name',a.name);if(!n)return;remember();a.name=n;modal.close();return refresh()}
    case 'remove':
      if(p.clips.some(x=>x.asset===v))return alert('Remove this asset’s timeline clips first.')
      return dialog('Убрать из медиатеки?',button('close','Отмена')+button('confirmRemove:'+v,'Убрать файл'))
    case 'confirmRemove':remember();p.assets.splice(p.assets.indexOf(a),1);modal.close();return refresh()
    case 'title':remember();c=title(p,t,v);p.clips.push(c);tab='Text';showMode('clip');return refresh()
    case 'newtrack':return dialog('Add track',button('lane:video','Video / overlay')+button('lane:audio','Audio'))
    case 'lane':{
      remember();const n=p.tracks.filter(x=>x.kind===v).length+1
      if(v==='video')p.tracks.unshift(track(v,'Video '+n));else p.tracks.push(track(v,'Audio '+n));modal.close();return refresh()
    }
    case 'track':return dialog(l.name,button('up:'+v,'Move up')+button('down:'+v,'Move down')+button('label:'+v,'Rename')+button('drop:'+v,'Delete empty track'))
    case 'label':{const n=prompt('Track name',l.name);if(!n)return;remember();l.name=n;modal.close();return refresh()}
    case 'up':case 'down':{
      const i=p.tracks.indexOf(l),j=i+(act==='up'?-1:1);if(!p.tracks[j])return alert('Already at the edge.')
      remember();p.tracks.splice(i,1);p.tracks.splice(j,0,l);modal.close();return refresh()
    }
    case 'drop':if(p.clips.some(x=>x.lane===v)||p.tracks.filter(x=>x.kind===l.kind).length===1)return alert('Keep one track of each type and remove clips first.');remember();p.tracks.splice(p.tracks.indexOf(l),1);modal.close();return refresh()
    case 'hide':case 'mute':case 'solo':{const k=act==='hide'?'hidden':act;remember();l[k]=!l[k];return refresh()}
    case 'paste':if(!clipboard)return toast('Copy a clip first.');remember();c={...structuredClone(clipboard),id:id(),start:t};if(!p.tracks.some(l=>l.id===c.lane))c.lane=p.tracks.find(l=>l.kind===(c.kind==='audio'?'audio':'video')).id;p.clips.push(c);return refresh()
    case 'fit':case 'snap':case 'out':case 'in':return
  }
  if(!c)return toast('Select a clip first.')
  const local=clamp(t-c.start,0,c.duration)
  switch(act){
    case 'mask':{
      pause();busy=true
      try{
        const image=await sourceFrame(c,Math.min(local,c.duration-.001))
        if(!image)return toast('Не удалось открыть кадр')
        editMask(image,c.mask,mask=>{
          remember();c.mask=mask;refresh()
        },icon)
      }finally{busy=false}
      return
    }
    case 'delete':return dialog('Удалить клип?', '<p>'+esc(c.text||p.assets.find(x=>x.id===c.asset)?.name||'Клип')+'</p>'+button('close','Отмена')+button('confirmDelete:'+c.id,'Удалить клип'))
    case 'copy':case 'cut':case 'confirmDelete':
      if(act==='confirmDelete'){
        if(v!==c.id)return
        modal.close()
      }else{
        clipboard=structuredClone(c);if(act==='copy')return toast('Clip copied')
      }
      remember();p.clips.splice(p.clips.indexOf(c),1);c=null;break
    case 'duplicate':remember();c={...structuredClone(c),id:id(),start:end(c)};p.clips.push(c);t=c.start;break
    case 'split':{const pair=split(c,t);remember();p.clips.splice(p.clips.indexOf(c),1,...pair);c=pair[1];break}
    case 'transition':{
      const next=p.clips.filter(x=>x.lane===c.lane&&x.start>c.start).sort((a,b)=>a.start-b.start)[0]
      if(!next)return toast('Add a following clip on this track.')
      const seconds=+prompt('Crossfade seconds',1);if(!(seconds>0&&seconds<Math.min(c.duration,next.duration)))return toast('Use less than both clip lengths.')
      remember();next.start=end(c)-seconds;next.fadeIn=seconds;c.fadeOut=c.kind==='audio'?seconds:0;c.audioFadeOut=seconds;p.clips.splice(p.clips.indexOf(next),1);p.clips.push(next);break
    }
    case 'freeze':if(t<c.start||t>=end(c))return toast('Move the playhead inside the clip.');remember();c.freeze=sourceTime(c,local);break
    case 'detach':if(!cache.get(c.asset).audio||c.silent||c.freeze!=null)return toast('No active audio to separate.');remember();p.clips.push({...structuredClone(c),kind:'audio',id:id(),lane:p.tracks.find(l=>l.kind==='audio').id});c.silent=true;break
    case 'flipX':case 'flipY':remember();c[act]=!c[act];break
    case 'key':remember();key(c,local,pose(c,local));break
    case 'goto':return seek(c.start+c.keys[v].t)
    case 'delkey':remember();c.keys.splice(v,1);break
    case 'reset':remember();Object.assign(c,{scale:100,x:0,y:0,rotation:0,keys:[],opacity:100,flipX:false,flipY:false});break
    case 'resetColor':remember();colors.forEach(k=>delete c[k]);break
    case 'fx':{
      if(c.kind==='audio')return toast('Выберите визуальный клип')
      const type=effects[v]
      if(type==='Tweenslop'){
        if(c.kind==='text')return toast('Для Tweenslop выберите фото или видео')
        if(!c.effects.some(f=>f.type===type)){
          remember();c.effects.unshift({type,bpm:120,phase:0,attack:8,angle:13,neck:58,pivot:40,scale:125,skew:0,zoom:5})
        }
      }else{remember();c.effects.push({type,amount:50})}
      clearTimeout(notice);$('#toast').textContent=''
      tab='Effects';showMode('clip');$('#panel').scrollTop=0;break
    }
    case 'autoPivot':{
      pause();busy=true;toast('Ищу голову…')
      try{
        const image=await sourceFrame(c,Math.min(local,c.duration-.001))
        if(!image)return toast('Не удалось открыть кадр')
        const {findHead}=await import('./head.js')
        const head=await findHead(image)
        if(!head)return toast('Голова не найдена. Укажите точку поворота вручную.')
        const pivot=(head.pivot*100-c.cropX)/(1-c.cropX/50)
        const neck=(head.neck*100-c.cropY)/(1-c.cropY/50)
        if(Math.min(pivot,neck)<0||Math.max(pivot,neck)>100)return toast('Голова за границей кадрирования')
        remember();Object.assign(c.effects[v],{pivot:Math.round(pivot),neck:Math.round(neck)})
        refresh();toast('Точка поворота настроена')
      }catch(err){console.error(err);toast('Не удалось определить точку поворота')}
      finally{busy=false}
      return
    }
    case 'peak':{
      const fx=c.effects[v],period=60/fx.bpm
      const first=(fx.attack-fx.phase)/100*period-(fx.elapsed||0)
      const peak=first-Math.floor(first/period)*period
      const next=peak+Math.max(0,Math.ceil((t-c.start-peak)/period))*period
      return seek(c.start+Math.min(next<c.duration?next:peak,c.duration-.001))
    }
    case 'removefx':remember();c.effects.splice(+v,1);break
    case 'font':return $('#font').click()
    default:return
  }
  refresh()
}
document.onclick=e=>{const el=e.target.closest('[data-do],button[id]');if(el&&!el.closest('#render'))action(el.dataset.do||el.id)}
document.onkeydown=e=>{
  if($('dialog[open]')||e.target.matches('input,textarea,select')||!p)return
  const k=e.key.toLowerCase(),a=e.ctrlKey||e.metaKey?{z:e.shiftKey?'redo':'undo',y:'redo',x:'cut',c:'copy',v:'paste',d:'duplicate',s:'save'}[k]:{' ':'play',arrowleft:'prev',arrowright:'next',s:'split',delete:'delete',backspace:'delete'}[k]
  if(a){e.preventDefault();action(a)}
}
$('#files').onchange=e=>{imports([...e.target.files]);e.target.value=''}
$('#font').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value=''
  const f={family:'Custom'+id().slice(0,8),id:id()};await set(f.id,file);await loadFont(f);remember();p.fonts.push(f);c.font=f.family;refresh()
}
$('#shelf').onpointerdown=e=>{
  const thumb=e.target.closest('.thumb')
  if(!thumb||e.pointerType!=='touch'||e.target.closest('button'))return
  const asset=p.assets.find(a=>a.id===thumb.closest('.asset').dataset.asset)
  thumb.setPointerCapture(e.pointerId)
  let ghost
  thumb.onpointermove=ev=>{
    if(!ghost){
      if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<8)return
      ghost=document.createElement('div');ghost.className='dragging';ghost.textContent=asset.name
      document.body.append(ghost)
    }
    ghost.style.left=ev.clientX+'px';ghost.style.top=ev.clientY+'px'
  }
  thumb.onlostpointercapture=()=>{ghost?.remove();thumb.onpointermove=null}
  thumb.onpointerup=ev=>{
    if(!ghost)return
    thumb.onclick=click=>{click.stopPropagation();thumb.onclick=null}
    setTimeout(()=>thumb.onclick=null,400)
    const lane=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-lane]')
    if(lane)try{add(asset,position(ev),lane.dataset.lane)}catch(err){fail(err)}
    ghost.remove()
  }
}
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{
  e.preventDefault();if(!p||$('dialog[open]'))return
  const a=p.assets.find(a=>a.id===e.dataTransfer.getData('text/frame'))
  if(a&&e.target.closest('#tracks'))add(a,position(e),e.target.closest('.lane')?.dataset.lane)
  else imports([...e.dataTransfer.files])
}
bindTracks(()=>({p,c,t}),select,seek,remember,refresh,preview)
async function boot(){
  try{
    const previous=await get('project:'+await get('last'))
    await open(previous||{p:project('Без названия')})
  }catch(err){fail(err);await open({p:project('Без названия')})}
}
boot()
