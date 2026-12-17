import {cache} from './media.js'
import {end,sourceTime,pose,envelope} from './timeline.js'
export const colors=['Brightness','Contrast','Saturation','Exposure','Temperature','Tint','Highlights','Shadows']
export const effects=['Cinematic','Vintage','Monochrome','VHS','Glitch','RGB split','Motion blur','Gaussian blur','Sharpen','Denoise','Film grain','Chromatic aberration','Light leak','Vignette','Pixelate','Low resolution','Compression','Digital noise','Color shift']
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
export async function paint(canvas,p,time){
  const {width:w,height:h}=canvas,frame=surface(w,h)
  frame.fillRect(0,0,w,h)
  for(const lane of [...p.tracks].reverse()){
    if(lane.hidden||lane.kind==='audio')continue
    for(const c of p.clips){
      if(c.lane!==lane.id||time<c.start||time>=end(c))continue
      const t=time-c.start,item=cache.get(c.asset),a=pose(c,t)
      let image=item?.image
      if(item?.sink){
        const stamp=Math.max(item.first,item.origin+Math.max(0,sourceTime(c,t)-(c.reverse?.00001:0)))
        image=(await item.sink.getCanvas(stamp))?.canvas
      }
      const g=surface(w,h);g.save();g.translate(w*(.5+a.x/100),h*(.5+a.y/100));g.rotate(a.rotation*Math.PI/180)
      g.scale(a.scale/100*(c.flipX?-1:1),a.scale/100*(c.flipY?-1:1))
      if(c.kind==='text')title(g,c,t,w,h)
      else if(image){
        const iw=image.width,ih=image.height,s=(c.fill?Math.max:Math.min)(w/iw,h/ih)
        const x=iw*c.cropX/100,y=ih*c.cropY/100,dw=iw-2*x,dh=ih-2*y
        g.drawImage(image,x,y,dw,dh,-dw*s/2,-dh*s/2,dw*s,dh*s)
      }
      g.restore()
      const stack=colors.filter(k=>c[k]).map(type=>({type,amount:c[type]})).concat(c.effects)
      const layer=stack.length?await filtered(g.canvas,stack,t):g.canvas
      frame.globalAlpha=a.opacity/100*envelope(c,t);frame.globalCompositeOperation=c.blend
      frame.drawImage(layer,0,0);layer.close?.()
    }
  }
  canvas.getContext('2d').drawImage(frame.canvas,0,0)
}