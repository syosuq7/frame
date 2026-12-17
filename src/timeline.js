export const id = () => crypto.randomUUID()
export const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
export const track = (kind,name) => ({id:id(),kind,name})
export function project(name){
  return {id:id(),name,w:16,h:9,assets:[],fonts:[],clips:[],tracks:[
    track('video','Titles'),track('video','Video 1'),track('audio','Audio 1'),track('audio','Audio 2')
  ]}
}
export function clip(a,lane,start){
  return {id:id(),asset:a.id,kind:a.kind,lane,start,duration:a.duration,offset:0,speed:1,
    x:0,y:0,scale:100,rotation:0,opacity:100,cropX:0,cropY:0,blend:'source-over',
    volume:100,bass:0,treble:0,fadeIn:0,fadeOut:0,keys:[],effects:[]}
}
export function tweenPulse(fx,t){
  const beats=(t+(fx.elapsed||0))*fx.bpm/60+fx.phase/100
  const phase=beats-Math.floor(beats),peak=fx.attack/100
  const x=phase<peak?phase/peak:(1-phase)/(1-peak)
  return x*x*(3-2*x)
}
export const end = c => c.start+c.duration
export const duration = p => Math.max(0,...p.clips.map(end))
export const sourceTime = (c,t) => c.freeze ?? c.offset+(c.reverse?c.duration-t:t)*c.speed
export const envelope = (c,t) => clamp(Math.min(c.fadeIn?t/c.fadeIn:1,c.fadeOut?(c.duration-t)/c.fadeOut:1),0,1)
export const transforms = ['x','y','scale','rotation','opacity']
export function pose(c,t){
  if(!c.keys.length)return c
  const a=c.keys.findLast(k=>k.t<=t) || c.keys[0]
  const b=c.keys.find(k=>k.t>t) || a
  const f=a===b?0:(t-a.t)/(b.t-a.t)
  return Object.fromEntries(transforms.map(k=>[k,a[k]+(b[k]-a[k])*f]))
}
export function key(c,t,values){
  c.keys=c.keys.filter(k=>Math.abs(k.t-t)>.0001)
  c.keys.push({t,...Object.fromEntries(transforms.map(k=>[k,values[k]]))})
  c.keys.sort((a,b)=>a.t-b.t)
}
export function trim(c,left,right){
  const result=structuredClone(c)
  for(const fx of result.effects)if(fx.type==='Tweenslop')fx.elapsed=(fx.elapsed||0)+left
  result.start+=left
  result.duration=right-left
  if(!c.freeze)result.offset=Math.max(0,c.offset+(c.reverse?c.duration-right:left)*c.speed)
  if(c.keys.length){
    key(result,left,pose(c,left));key(result,right,pose(c,right))
    result.keys=result.keys.filter(k=>k.t>=left&&k.t<=right).map(k=>({...k,t:k.t-left}))
  }
  return result
}
export function split(c,t){
  const cut=t-c.start
  if(cut<.01||c.duration-cut<.01)throw Error('Place the playhead inside the selected clip.')
  const a=trim(c,0,cut), b=trim(c,cut,c.duration)
  a.fadeOut=b.fadeIn=0
  b.id=id()
  return [a,b]
}
export function audible(p,c){
  const lane=p.tracks.find(l=>l.id===c.lane)
  return !c.silent && c.freeze==null && !lane.mute && (lane.solo||!p.tracks.some(l=>l.solo))
}