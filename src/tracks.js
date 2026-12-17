import {$,icon,esc,btn,timecode} from './ui.js'
import {duration,clamp,end,trim} from './timeline.js'
import {cache} from './media.js'
const area=$('#tracks'),scroll=$('#scroll')
let zoom=45,snap=true
const labels=()=>parseInt(getComputedStyle(document.documentElement).getPropertyValue('--labels'))
export const position=e=>Math.max(0,(e.clientX-area.getBoundingClientRect().left-labels())/zoom)
export const symbol={audio:'Music',video:'Film',image:'Image',text:'Type'}
export function clock(t){
  $('#now').textContent=timecode(t);$('#now').dataset.time=t
  if($('#head'))$('#head').style.left=labels()+t*zoom+'px'
}
export function drawTracks(p,c,t){
  $('#total').textContent=timecode(duration(p))
  const len=Math.max(30,duration(p)+5,(scroll.clientWidth-labels())/zoom)
  area.style.width=labels()+zoom*len+'px'
  const step=zoom<15?10:zoom<35?5:zoom<80?2:1
  let ruler='<div class="lane ruler" style="background:repeating-linear-gradient(90deg,#414249 0 1px,transparent 1px '+zoom*step/5+'px) left bottom/100% 5px no-repeat"><div class="track row">'+btn('newtrack','ListPlus','Add track',true)+'</div>'
  for(let i=0;i<len;i+=step)ruler+='<small style="left:'+i*zoom+'px">'+timecode(i).slice(0,5)+'</small>'
  area.innerHTML=ruler+'</div>'+p.tracks.map(l=>{
    const audio=l.kind==='audio'
    return '<div class="lane" data-lane="'+l.id+'"><div class="track row">'+icon(audio?'Music':l.name==='Titles'?'Type':'Video',15)+'<span class="truncate" title="Edit track" data-do="track:'+l.id+'">'+esc(l.name)+'</span>'+
      (audio?'':btn('hide:'+l.id,l.hidden?'EyeOff':'Eye','Toggle visibility',false,l.hidden))+btn('mute:'+l.id,l.mute?'VolumeX':'Volume2','Mute',false,l.mute)+btn('solo:'+l.id,null,'S',true,l.solo)+'</div>'+
      p.clips.filter(x=>x.lane===l.id).map(x=>{
        const asset=p.assets.find(a=>a.id===x.asset),item=cache.get(x.asset),sound=x.kind==='audio'
        let strip=''
        if(item){
          const style=sound?'background-size:'+asset.duration/x.speed*zoom+'px 100%;background-position-x:'+(-x.offset/x.speed*zoom)+'px;transform:scaleX('+(x.reverse?-1:1)+')':''
          strip='<div class="strip" style="background-image:url('+(sound?item.wave:item.thumb)+');'+style+'"></div>'
        }
        return '<div class="clip '+x.kind+(x===c?' selected':'')+'" data-id="'+x.id+'" style="left:'+zoom*x.start+'px;width:'+Math.max(3,x.duration*zoom)+'px"><div class="row">'+icon(symbol[x.kind],13)+esc(x.text??asset?.name)+'</div>'+strip+'<em class="left"></em><em class="right"></em></div>'
      }).join('')+'</div>'
  }).join('')+'<div id="head"></div>'
  clock(t)
}
export function bindTracks(state,select,seek,save,refresh,preview){
  $('#tools').innerHTML=btn('split','Scissors','Split · S')+btn('duplicate','CopyPlus','Duplicate · Ctrl D')+btn('copy','Copy','Copy')+btn('paste','ClipboardPaste','Paste')+btn('delete','Trash2','Delete')+'<i></i>'+btn('snap','Magnet','Snap to edges',false,true)+'<div class="space"></div>'+btn('fit','Minimize2','Fit timeline')+'<i></i>'+btn('out','Minus','Zoom out')+'<input aria-label="Timeline zoom" type="range" min="2" max="300" value="45">'+btn('in','Plus','Zoom in')
  const slider=$('#tools input')
  function scale(n){zoom=clamp(n,2,300);slider.value=zoom;const {p,c,t}=state();drawTracks(p,c,t);scroll.scrollLeft=Math.max(0,t*zoom-scroll.clientWidth/2)}
  slider.oninput=()=>scale(+slider.value)
  $('#tools').onclick=e=>{
    const action=e.target.closest('button')?.dataset.do
    if(action==='snap'){$('[data-do=snap]').classList.toggle('active',snap=!snap)}
    if(action==='in'||action==='out')scale(zoom*(action==='in'?1.4:1/1.4))
    if(action==='fit')scale((scroll.clientWidth-labels()-10)/(duration(state().p)||20))
  }
  const fingers=new Map()
  let pinch,finish
  function span(){
    const [a,b]=fingers.values()
    return {distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),x:(a.clientX+b.clientX)/2-labels(),y:(a.clientY+b.clientY)/2}
  }
  area.onpointerup=area.onpointercancel=e=>{
    if(!fingers.delete(e.pointerId))return
    if(!fingers.size){
      if(e.type==='pointerup'&&!pinch)finish?.()
      pinch=finish=null
    }
  }
  area.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('.track'))return
    if(e.pointerType==='touch'){
      fingers.set(e.pointerId,e);area.setPointerCapture(e.pointerId)
      if(fingers.size>=2){
        if(fingers.size===2){
          const {distance,x,y}=span()
          pinch={distance,zoom,time:(scroll.scrollLeft+x)/zoom,top:scroll.scrollTop+y}
        }
        return
      }
      if(!e.target.closest('.clip,.ruler')){
        const left=scroll.scrollLeft
        finish=()=>seek(position(e))
        area.onpointermove=ev=>{
          if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<5)return
          finish=null;scroll.scrollLeft=left+e.clientX-ev.clientX
        }
        area.onlostpointercapture=()=>{area.onpointermove=null}
        return
      }
    }
    const block=e.target.closest('.clip'),start=e.clientX,edge=e.target.closest('em')?.className
    const {p,t}=state(),c=p.clips.find(x=>x.id===block?.dataset.id)
    if(c)select(c);else seek(position(e))
    const old=structuredClone(c),asset=p.assets.find(a=>a.id===c?.asset)
    const times=[0,t,...p.clips.filter(x=>x!==c).flatMap(x=>[x.start,end(x)])]
    const nearest=v=>snap?times.find(n=>Math.abs(n-v)*zoom<6)??v:v
    let changed=false
    area.setPointerCapture(e.pointerId)
    area.onpointermove=ev=>{
      if(!c){seek(position(ev));return}
      const delta=(ev.clientX-start)/zoom
      if(!changed){if(Math.abs(delta)*zoom<3&&Math.abs(ev.clientY-e.clientY)<4)return;save();changed=true}
      const limited=['audio','video'].includes(old.kind)&&old.freeze==null
      const before=limited?old.offset/old.speed:Infinity,after=limited?(asset.duration-old.offset)/old.speed-old.duration:Infinity
      if(edge==='left')Object.assign(c,trim(old,clamp(nearest(old.start+delta)-old.start,Math.max(-old.start,-(old.reverse?after:before)),old.duration-.01),old.duration))
      else if(edge==='right')Object.assign(c,trim(old,0,clamp(nearest(end(old)+delta)-old.start,.01,old.duration+(old.reverse?before:after))))
      else{
        const n=old.start+delta;c.start=Math.max(0,nearest(n)!==n?nearest(n):nearest(n+old.duration)-old.duration)
        const lane=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.lane')?.dataset.lane
        if(p.tracks.some(l=>l.id===lane&&l.kind===(old.kind==='audio'?'audio':'video')))c.lane=lane
      }
      drawTracks(p,c,t);preview()
    }
    area.onlostpointercapture=()=>{area.onpointermove=null;if(changed){changed=false;refresh()}}
  }
  area.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId))return
    fingers.set(e.pointerId,e)
    if(!pinch)return
    e.stopImmediatePropagation()
    if(fingers.size!==2)return
    const {distance,x,y}=span()
    scale(pinch.zoom*distance/pinch.distance)
    scroll.scrollTo(pinch.time*zoom-x,pinch.top-y)
  },true)
}
