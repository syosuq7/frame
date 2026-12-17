import {clamp} from './timeline.js'

// Store the bend as the offset of the curve midpoint from its chord.
function pathFor(points,w,h){
  const path=new Path2D()
  path.moveTo(points[0].x*w,points[0].y*h)
  points.forEach((a,i)=>{
    const b=points[(i+1)%points.length]
    path.quadraticCurveTo(((a.x+b.x)/2+2*a.dx)*w,((a.y+b.y)/2+2*a.dy)*h,b.x*w,b.y*h)
  })
  path.closePath()
  return path
}
export function clipMask(g,mask,w,h){
  const path=pathFor(mask.points,w,h)
  if(mask.inverse)path.rect(0,0,w,h)
  g.clip(path,'evenodd')
}
export function cutout(image,mask){
  const {width:w,height:h}=image
  const canvas=new OffscreenCanvas(w,h),g=canvas.getContext('2d')
  clipMask(g,mask,w,h);g.drawImage(image,0,0,w,h)
  return canvas
}
export function editMask(image,mask,apply,icon){
  const modal=document.createElement('dialog')
  modal.className='mask-editor'
  modal.innerHTML='<div class="row heading"><h2>Векторная вырезка</h2><button title="Отмена">'+icon('X')+'</button></div>'+
    '<button class="find-head">'+icon('ScanFace')+'Найти голову</button><div class="mask-stage"><canvas></canvas></div><p></p><div class="row mask-tools">'+
    '<button title="Отменить шаг">'+icon('Undo2')+'</button><button title="Удалить точку">'+icon('Trash2')+'</button>'+
    '<button>Инверсия</button><button>Сброс</button></div><button class="wide primary">Применить</button>'
  document.body.append(modal)
  const canvas=modal.querySelector('canvas'),g=canvas.getContext('2d'),stage=canvas.parentElement
  const [cancel,find,undo,remove,invert,reset,done]=modal.querySelectorAll('button')
  const history=[]
  let draft=structuredClone(mask||{points:[],inverse:false}),selected=-1,drag
  const observer=new ResizeObserver(resize)
  modal.onclose=()=>{observer.disconnect();modal.remove()}
  cancel.onclick=()=>modal.close()
  modal.showModal();observer.observe(stage)
  function resize(){
    if(!stage.clientHeight||!stage.clientWidth)return
    const scale=Math.min(stage.clientWidth/image.width,stage.clientHeight/image.height)
    canvas.width=Math.round(image.width*scale*2);canvas.height=Math.round(image.height*scale*2)
    canvas.style.width=canvas.width/2+'px';canvas.style.height=canvas.height/2+'px'
    draw()
  }
  function handles(){
    const {points}=draft
    return points.map((a,i)=>{
      const b=points[(i+1)%points.length]
      return {x:(a.x+b.x)/2+a.dx,y:(a.y+b.y)/2+a.dy}
    })
  }
  function draw(){
    const {points,inverse}=draft,n=points.length,w=canvas.width,h=canvas.height
    g.clearRect(0,0,w,h);g.drawImage(image,0,0,w,h)
    if(n>1){
      const path=pathFor(points,w,h)
      if(n>=3){
        const shade=new Path2D(path)
        if(!inverse)shade.rect(0,0,w,h)
        g.fillStyle='#05070bd0';g.fill(shade,'evenodd')
      }
      g.strokeStyle='#c0fa75';g.lineWidth=4;g.stroke(path)
    }
    function dot(p,r,color){
      g.beginPath();g.arc(p.x*w,p.y*h,r,0,2*Math.PI);g.fillStyle=color;g.fill()
      g.lineWidth=3;g.strokeStyle='#121317';g.stroke()
    }
    if(n>=3)handles().forEach(p=>dot(p,9,'#fff'))
    points.forEach((p,i)=>dot(p,i===selected?15:12,i===selected?'#ffb45b':'#c0fa75'))
    modal.querySelector('p').textContent=n<3?'Обведите объект точками. Минимум 3. Сейчас: '+n:'Зелёные точки двигают контур, белые изгибают линии. Затемнённая часть исчезнет.'
    undo.disabled=!history.length;remove.disabled=selected<0;invert.disabled=n<3
    invert.classList.toggle('active',inverse);invert.setAttribute('aria-pressed',inverse)
    reset.disabled=!n;done.disabled=n<3&&!(mask&&!n)
    done.textContent=mask&&!n?'Снять вырезку':'Применить'
  }
  function save(){history.push(structuredClone(draft));if(history.length>60)history.shift()}
  find.onclick=async()=>{
    const message=modal.querySelector('p')
    const original=find.innerHTML
    find.textContent='Ищу голову…';find.disabled=true
    stage.inert=true;done.disabled=true;undo.parentElement.inert=true
    let error
    try{
      const {findHead}=await import('./head.js')
      const head=await findHead(image)
      if(!modal.open)return
      if(head){save();draft={points:head.points,inverse:false};selected=-1}
      else error='Голова не найдена. Попробуйте другой кадр или обведите вручную.'
    }catch(err){console.error(err);error='Поиск недоступен. Можно обвести голову вручную.'}
    finally{
      find.innerHTML=original;find.disabled=false;stage.inert=false;undo.parentElement.inert=false
      draw();if(error)message.textContent=error
    }
  }
  undo.onclick=()=>{draft=history.pop();selected=-1;draw()}
  reset.onclick=()=>{save();draft={points:[],inverse:false};selected=-1;draw()}
  remove.onclick=()=>{
    save();const p=draft.points;p.splice(selected,1)
    if(p.length){const prev=p[(selected+p.length-1)%p.length];prev.dx=prev.dy=0}
    selected=-1;draw()
  }
  invert.onclick=()=>{save();draft.inverse=!draft.inverse;draw()}
  done.onclick=()=>{modal.close();apply(draft.points.length?draft:null)}
  function position(e){
    const r=canvas.getBoundingClientRect()
    return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)}
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    const {x,y}=position(e),p=draft.points
    let distance=32,index=-1,bend=false
    function hit(list,curve){list.forEach((a,i)=>{
      const d=Math.hypot((a.x-x)*canvas.width,(a.y-y)*canvas.height)
      if(d<distance){distance=d;index=i;bend=curve}
    })}
    hit(p,false);if(p.length>=3)hit(handles(),true)
    const added=index<0
    if(added){save();index=p.push({x,y,dx:0,dy:0})-1}
    selected=bend?-1:index;drag={index,bend,saved:added,pointer:e.pointerId}
    canvas.setPointerCapture(e.pointerId);draw()
  }
  canvas.onpointermove=e=>{
    if(!drag||drag.pointer!==e.pointerId)return
    if(!drag.saved){save();drag.saved=true}
    const {x,y}=position(e),p=draft.points,a=p[drag.index],b=p[(drag.index+1)%p.length]
    if(drag.bend){a.dx=x-(a.x+b.x)/2;a.dy=y-(a.y+b.y)/2}
    else{a.x=x;a.y=y}
    draw()
  }
  canvas.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)drag=null}
}
