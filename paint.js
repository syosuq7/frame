import {cache} from './media.js'
import {clamp,end,sourceTime,pose,envelope} from './timeline.js'
export const colors=['Brightness','Contrast','Saturation','Exposure','Temperature','Tint','Highlights','Shadows']
export const effects=['Cinematic','Vintage','Monochrome','VHS','Glitch','RGB split','Motion blur','Gaussian blur','Sharpen','Denoise','Film grain','Chromatic aberration','Light leak','Vignette','Pixelate','Low resolution','Compression','Digital noise','Color shift']
const surface=(w,h)=>new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
function pass(g,type,v,time){
  if(!v)return
  const {width:w,height:h}=g.canvas,u=w/960
  const filters={Brightness:'brightness('+(1+v)+')',Contrast:'contrast('+(1+v)+')',Saturation:'saturate('+(1+v)+')',Exposure:'brightness('+2**(v*2)+')',
    Cinematic:'contrast('+(1+.35*v)+') saturate('+(1-.4*v)+') hue-rotate('+(v*12)+'deg)',Vintage:'sepia('+v+') contrast('+(1-.3*v)+')',Monochrome:'grayscale('+v+')',
    'Gaussian blur':'blur('+u*v*16+'px)','Color shift':'hue-rotate('+180*v+'deg)'}
  if(filters[type]){
    const temp=surface(w,h);temp.filter=filters[type];temp.drawImage(g.canvas,0,0)
    g.clearRect(0,0,w,h);g.drawImage(temp.canvas,0,0);return
  }
  if(type==='Vignette'||type==='Light leak'){
    const leak=type==='Light leak',x=leak?w*(.1+.15*Math.sin(time)):w/2
    const grad=g.createRadialGradient(x,h/2,0,x,h/2,Math.hypot(w,h)/2)
    grad.addColorStop(0,leak?'rgba(255,115,45,'+v+')':'transparent');grad.addColorStop(1,leak?'transparent':'rgba(0,0,0,'+v+')')
    g.save();g.globalCompositeOperation='source-atop';g.fillStyle=grad;g.fillRect(0,0,w,h);g.restore();return
  }
  if(type==='Pixelate'||type==='Low resolution'){
    const s=1+v*36*u,temp=surface(Math.max(1,w/s),Math.max(1,h/s))
    temp.drawImage(g.canvas,0,0,temp.canvas.width,temp.canvas.height);g.clearRect(0,0,w,h)
    g.imageSmoothingEnabled=type!=='Pixelate';g.drawImage(temp.canvas,0,0,w,h);g.imageSmoothingEnabled=true;return
  }
  const pixels=g.getImageData(0,0,w,h),d=pixels.data,src=d.slice()
  let seed=1+Math.floor(time*30)
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)
  for(let y=0;y<h;y++){
    const jump=type==='Glitch'&&Math.sin(Math.floor(y/(14*u))*23+Math.floor(time*12))>.72?Math.round(rnd()*w*.24*v):0
    for(let x=0;x<w;x++){
      const i=4*(y*w+x),r=src[i],b=src[i+2]
      const pos=dx=>4*(y*w+clamp(x+dx,0,w-1))
      if(type==='RGB split'||type==='Chromatic aberration'||type==='VHS'||type==='Glitch'){
        const dx=Math.round(v*18*u*(type==='Chromatic aberration'?2*x/w-1:type==='VHS'?.25*Math.sin(time*8+y*.04):1))
        const a=type==='VHS'&&y%3===0?1-v*.5:1
        d[i]=a*src[pos(dx+jump)];d[i+1]=a*src[pos(jump)+1];d[i+2]=a*src[pos(jump-dx)+2]
      }else if(type==='Temperature'){d[i]=r+50*v;d[i+2]=b-50*v}
      else if(type==='Tint'){d[i+1]+=50*v}
      else if(type==='Motion blur'){
        for(let k=0;k<3;k++){
          let sum=0;for(let j=-4;j<=4;j++)sum+=src[pos(Math.round(j*v*6*u))+k]
          d[i+k]=sum/9
        }
      }else if(type==='Sharpen'||type==='Denoise'){
        for(let k=0;k<3;k++){
          const n=i+k,avg=(src[pos(-1)+k]+src[pos(1)+k]+src[y?n-4*w:n]+src[y<h-1?n+4*w:n])/4
          d[n]+=(avg-src[n])*v*(type==='Sharpen'?-2:.8)
        }
      }else if(type==='Compression'){
        const block=4*((y-y%8)*w+x-x%8),step=1+v*48
        for(let k=0;k<3;k++)d[i+k]=Math.round((src[i+k]*(1-v*.55)+src[block+k]*v*.55)/step)*step
      }else{
        const l=(r+src[i+1]+b)/765
        const delta=type==='Highlights'?l*l*90*v:type==='Shadows'?(1-l)**2*90*v:rnd()*100*v
        for(let k=0;k<3;k++)d[i+k]+=type==='Digital noise'?rnd()*190*v:delta
      }
    }
  }
  g.putImageData(pixels,0,0)
}
function title(g,c,t,w,h){
  const size=c.size*w/960,lines=c.text.split('\n')
  g.font=c.weight+' '+size+'px '+c.font;g.textBaseline='middle';g.textAlign=c.align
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
      for(const k of colors)if(c[k])pass(g,k,c[k]/100,t)
      for(const fx of c.effects)pass(g,fx.type,fx.amount/100,t)
      frame.globalAlpha=a.opacity/100*envelope(c,t);frame.globalCompositeOperation=c.blend
      frame.drawImage(g.canvas,0,0)
    }
  }
  canvas.getContext('2d').drawImage(frame.canvas,0,0)
}