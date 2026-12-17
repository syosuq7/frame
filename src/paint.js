import {cutout,clipMask} from './mask.js'
import {cache} from './media.js'
import {end,sourceTime,pose,envelope,tweenPulse} from './timeline.js'
export const colors=['Brightness','Contrast','Saturation','Exposure','Temperature','Tint','Highlights','Shadows']
export const effects=['Tweenslop','Cinematic','Vintage','Monochrome','VHS','Glitch','RGB split','Motion blur','Gaussian blur','Sharpen','Denoise','Film grain','Chromatic aberration','Light leak','Vignette','Pixelate','Low resolution','Compression','Digital noise','Color shift']
const surface=(w,h)=>new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
let worker
const pending=new Set()
function filtered(canvas,stack,t){
  if(!worker){
    worker=new Worker(new URL('./filters.js',import.meta.url),{type:'module'})
    worker.onerror=e=>{
      for(const reject of pending)reject(Error(e.message||'Effects worker unavailable'))
      pending.clear();worker.terminate();worker=null
    }
  }
  const {port1,port2}=new MessageChannel(),bitmap=canvas.transferToImageBitmap()
  return new Promise((resolve,reject)=>{
    pending.add(reject)
    port1.onmessage=({data})=>{
      port1.close();pending.delete(reject)
      if(data.error)reject(Error(data.error));else resolve(data.result)
    }
    worker.postMessage({bitmap,stack,t,port:port2},[bitmap,port2])
  })
}
function title(g,c,t,w,h){
  const size=c.size*w/960,lines=c.text.split('\n')
  g.font=c.weight+' '+size+'px '+c.font+(c.font==='Georgia'?', serif':'');g.textBaseline='middle';g.textAlign=c.align
  if(c.animation==='Slide')g.translate(0,h*.2*(1-Math.min(1,t/.6))**3)
  if(c.animation==='Pop'){const z=Math.min(1,.5+t*2);g.scale(z,z)}
  const width=Math.max(...lines.map(s=>g.measureText(s).width))
  const x=c.align==='center'?0:c.align==='left'?-width/2:width/2
  if(c.background){g.fillStyle=c.bg;g.fillRect(-width/2-size*.2,-lines.length*size*.6,width+size*.4,lines.length*size*1.2)}
  if(c.shadow){g.shadowColor='#000b';g.shadowBlur=size/8;g.shadowOffsetY=size/20}
  lines.forEach((s,i)=>{
    const y=(i-(lines.length-1)/2)*1.15*size
    if(c.animation==='Typewriter')s=s.slice(0,Math.floor(t*18))
    if(c.outline){g.lineWidth=c.outline*w/960;g.strokeStyle=c.stroke;g.strokeText(s,x,y)}
    g.fillStyle=c.color;g.fillText(s,x,y)
  })
}
function tweenImage(g,image,x,y,dw,dh,s,fx,pulse){
  const w=dw*s,h=dh*s,stretch=1+(fx.scale-100)*pulse/100
  // Anchor the squash at the feet and keep the area constant.
  g.translate(0,h/2)
  g.transform(stretch,0,Math.tan(fx.skew*pulse*Math.PI/180),1/stretch,0,0)
  g.translate(0,-h/2)
  const cut=dh*fx.neck/100,neck=(cut-dh/2)*s,pivot=w*(fx.pivot/100-.5)
  if(!fx.angle||!pulse||!cut){
    g.drawImage(image,x,y,dw,dh,-w/2,-h/2,w,h);return
  }
  if(cut<dh)g.drawImage(image,x,y+cut,dw,dh-cut,-w/2,neck,w,(dh-cut)*s)
  g.save()
  const rotate=()=>{
    g.translate(pivot,neck);g.rotate(fx.angle*pulse*Math.PI/180);g.translate(-pivot,-neck)
  }
  // Extend only the last row of the neck, never a second copy of the shoulders.
  if(cut<dh){
    g.save()
    g.beginPath();g.rect(-w,-h,2*w,h+neck+.5);g.clip()
    rotate()
    const row=Math.min(1,cut)
    g.drawImage(image,x,y+cut-row,dw,row,-w/2,neck-.5,w,w+1)
    g.restore()
  }
  rotate()
  g.drawImage(image,x,y,dw,cut,-w/2,-h/2,w,cut*s)
  g.restore()
}
export async function sourceFrame(c,t){
  const item=cache.get(c.asset)
  if(!item?.sink)return item?.image
  const stamp=Math.max(item.first,item.origin+Math.max(0,sourceTime(c,t)-(c.reverse?.00001:0)))
  return (await item.sink.getCanvas(stamp))?.canvas
}
export async function paint(canvas,p,time){
  const {width:w,height:h}=canvas,frame=surface(w,h)
  let zoom=1
  frame.fillRect(0,0,w,h)
  for(const lane of [...p.tracks].reverse()){
    if(lane.hidden||lane.kind==='audio')continue
    for(const c of p.clips){
      if(c.lane!==lane.id||time<c.start||time>=end(c))continue
      const t=time-c.start,a=pose(c,t)
      const image=await sourceFrame(c,t)
      const g=surface(w,h);g.save();g.translate(w*(.5+a.x/100),h*(.5+a.y/100));g.rotate(a.rotation*Math.PI/180)
      g.scale(a.scale/100*(c.flipX?-1:1),a.scale/100*(c.flipY?-1:1))
      if(c.kind==='text')title(g,c,t,w,h)
      else if(image){
        const iw=image.width,ih=image.height,s=(c.fill?Math.max:Math.min)(w/iw,h/ih)
        const x=iw*c.cropX/100,y=ih*c.cropY/100,dw=iw-2*x,dh=ih-2*y
        const fx=c.effects.find(f=>f.type==='Tweenslop')
        if(fx){
          const pulse=tweenPulse(fx,t)
          zoom=Math.max(zoom,1+fx.zoom*pulse/100)
          tweenImage(g,c.mask?cutout(image,c.mask):image,x,y,dw,dh,s,fx,pulse)
        }else{
          g.scale(s,s);g.translate(-iw/2,-ih/2)
          if(c.mask)clipMask(g,c.mask,iw,ih)
          g.drawImage(image,x,y,dw,dh,x,y,dw,dh)
        }
      }
      g.restore()
      const stack=colors.filter(k=>c[k]).map(type=>({type,amount:c[type]})).concat(c.effects.filter(f=>f.type!=='Tweenslop'))
      const layer=stack.length?await filtered(g.canvas,stack,t):g.canvas
      frame.globalAlpha=a.opacity/100*envelope(c,t);frame.globalCompositeOperation=c.blend
      frame.drawImage(layer,0,0);layer.close?.()
    }
  }
  canvas.getContext('2d').drawImage(frame.canvas,w*(1-zoom)/2,h*(1-zoom)/2,w*zoom,h*zoom)
}