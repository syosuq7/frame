import {$,btn,esc,icon,timecode} from './ui.js'
import {symbol} from './tracks.js'
import {effects} from './paint.js'
import {cache,soundtrack} from './media.js'
import {clip,project,key} from './timeline.js'
const categories={Media:'Folder',Audio:'Music',Text:'Type',Effects:'Sparkles',Overlays:'Layers'}
const labels={Media:'Медиа',Audio:'Аудио',Text:'Текст',Effects:'Эффекты',Overlays:'Слои'}
let category='Media',query='',sort=false
export function shelf(p){
  $('#rail').innerHTML=Object.entries(categories).map(([name,img])=>'<button data-do="shelf:'+name+'" class="'+(category===name?'active':'')+'">'+icon(img,20)+labels[name]+'</button>').join('')
  $('#category').textContent=labels[category]
  $('#import').style.display=['Text','Effects'].includes(category)?'none':''
  const el=$('#shelf')
  if(category==='Effects'){
    el.innerHTML='<p>Stack on the selected visual clip.</p>'+effects.map((n,i)=>btn('fx:'+i,'Sparkles',n,true).replace('class=""','class="tile"')).join('');return
  }
  if(category==='Text'){
    el.innerHTML=['Title','Subtitle','Typewriter','Lower third'].map(n=>btn('title:'+n,'Type',n,true).replace('class=""','class="tile"')).join('');return
  }
  const overlay=category==='Overlays'
  el.innerHTML=(overlay?'<h3>Graphics</h3><div class="row wrap">'+['★','♥','➜','●','◆','✦','☀'].map(s=>btn('title:'+s,null,s,true)).join('')+'</div><p>Add images as picture-in-picture layers.</p>':'')+'<div class="row search">'+icon('Search')+'<input type="search" placeholder="Поиск" value="'+esc(query)+'"></div><div id="assets"></div>'
  function list(){
    let items=p.assets.filter(a=>a.name.toLowerCase().includes(query.toLowerCase())&&(category==='Media'||(overlay?a.kind==='image':!!cache.get(a.id)?.audio)))
    if(sort)items=items.toSorted((a,b)=>a.name.localeCompare(b.name))
    $('#assets').innerHTML='<div class="row sub"><span>'+(category==='Media'?'Все файлы':labels[category])+' ('+items.length+')</span>'+btn('sort','ArrowDownAZ','Sort by name',false,sort)+'</div><div class="grid">'+items.map(a=>{
      const item=cache.get(a.id),bg=item?.thumb||item?.wave
      return '<div draggable="true" class="asset" data-asset="'+a.id+'"><div class="thumb" data-do="asset:'+a.id+'" style="background-image:url('+bg+');'+(item?.thumb?'':'background-size:100% 65%;background-repeat:no-repeat')+'">'+btn('add:'+a.id,'Plus','Add at playhead')+'<small>'+timecode(a.duration).slice(0,5)+'</small></div><div class="row caption">'+icon(symbol[a.kind],13)+'<span class="truncate" title="'+esc(a.name)+'">'+esc(a.name)+'</span>'+btn('asset:'+a.id,'Ellipsis','Manage asset')+'</div></div>'
    }).join('')+'</div>'+(!items.length?'<div class="empty">'+(query?'No matching assets':'Добавьте фото или видео через «Импорт»')+'</div>':'')
  }
  list();$('#shelf input').oninput=e=>{query=e.target.value;list()}
  el.ondragstart=e=>e.dataTransfer.setData('text/frame',e.target.closest('.asset').dataset.asset)
}
export function library(action,value,p){
  if(action==='sort')sort=!sort
  if(action==='shelf'){category=value;query=''}
  shelf(p)
}
export const mode=()=>category
export function title(p,start,preset){
  const sub=['Subtitle','Lower third'].includes(preset),graphic=preset.length===1
  return {...clip({kind:'text',duration:4},p.tracks.find(l=>l.kind==='video').id,start),text:preset,font:'Arial',weight:'bold',align:'center',size:sub?34:80,color:'#ffffff',bg:'#111111',stroke:'#000000',shadow:true,outline:0,y:sub?36:0,x:preset==='Lower third'?-25:0,background:sub,animation:preset==='Typewriter'?preset:sub?'Slide':graphic?'Pop':'None'}
}
export async function demo(importFile){
  const p=project('Highlands')
  const photos=['1470071459604-3b5ec3a7fe05','1470770841072-f978cf4d019e','1464822759023-fed622ff2c3b','1470252649378-9c29740c9fa8','1470770903676-69b98201ea1c']
  const names=['Highlands','Lago di Braies','Alpine ridge','First light','Boathouse']
  const files=await Promise.all(photos.map(async (n,i)=>{
    try{
      const r=await fetch('https://images.unsplash.com/photo-'+n+'?w=1280&q=85',{signal:AbortSignal.timeout(6000)})
      if(r.ok)return new File([await r.blob()],names[i]+'.jpg',{type:'image/jpeg'})
    }catch(err){console.warn(err)}
  }))
  for(const file of files.filter(Boolean))await importFile(p,file)
  if(!p.assets.length)return project('Untitled')
  const pictures=p.assets.slice(0,4),span=24/pictures.length
  pictures.forEach((a,i)=>{
    const c={...clip(a,p.tracks[1].id,i*span),duration:span,fill:true}
    key(c,0,c);key(c,span,{...c,scale:112});p.clips.push(c)
  })
  p.clips.push({...title(p,.5,'Highlands'),duration:5,font:'Georgia',weight:'italic',size:112,fadeIn:.5,fadeOut:.6})
  const audio=await importFile(p,soundtrack());p.clips.push({...clip(audio,p.tracks[2].id,0),fadeOut:1})
  return p
}
