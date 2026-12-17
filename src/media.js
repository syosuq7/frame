import {Input,BlobSource,ALL_FORMATS,CanvasSink,AudioBufferSink} from 'mediabunny'
import {audible,sourceTime,end,envelope} from './timeline.js'
export const cache=new Map()
const limit=512*1024*1024
// Some WebViews can play a file through Android's media stack but not WebCodecs.
async function playbackSink(file,origin){
  const video=document.createElement('video'),url=URL.createObjectURL(file)
  video.muted=true;video.playsInline=true
  const wait=event=>new Promise((resolve,reject)=>{
    video['on'+event]=resolve
    video.onerror=()=>reject(Error('Unsupported video codec. Try H.264 or VP9.'))
  })
  try{
    const ready=wait('loadeddata');video.src=url;await ready
  }finally{URL.revokeObjectURL(url)}
  video.width=video.videoWidth;video.height=video.videoHeight
  let queue=Promise.resolve()
  return {getCanvas(stamp){
    queue=queue.then(async()=>{
      const time=Math.min(video.duration,Math.max(0,stamp-origin))
      if(time!==video.currentTime){
        const ready=wait('seeked');video.currentTime=time;await ready
      }
      return {canvas:video}
    })
    return queue
  }}
}
function waveform(buffer){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./wave.js',import.meta.url),{type:'module'})
    worker.onmessage=e=>{worker.terminate();resolve(e.data)}
    worker.onerror=e=>{worker.terminate();reject(Error(e.message))}
    const samples=buffer.getChannelData(0).slice()
    worker.postMessage(samples,[samples.buffer])
  })
}
export async function load(a,file){
  if(cache.has(a.id))return cache.get(a.id)
  const item={file}
  let image
  if(file.type.startsWith('image/')){
    image=item.image=await createImageBitmap(file)
    a.kind='image';a.duration=5
  }else{
    const input=item.input=new Input({source:new BlobSource(file),formats:ALL_FORMATS})
    const video=await input.getPrimaryVideoTrack(), audio=await input.getPrimaryAudioTrack()
    if(!video&&!audio)throw Error('No usable media tracks')
    item.origin=await input.getFirstTimestamp()
    a.duration=await input.computeDuration()-item.origin
    if(!(a.duration>0&&Number.isFinite(a.duration)))throw Error('Invalid duration')
    a.kind=video?'video':'audio'
    if(video){
      item.sink=await video.canDecode()?new CanvasSink(video,{poolSize:2}):await playbackSink(file,item.origin)
      item.first=await video.getFirstTimestamp()
      image=(await item.sink.getCanvas(item.first))?.canvas
      if(!image)throw Error('Unable to read video frame')
    }
    if(audio){
      const sampleRate=await audio.getSampleRate(), numberOfChannels=await audio.getNumberOfChannels()
      const length=Math.ceil(a.duration*sampleRate)
      const used=[...cache.values()].reduce((n,x)=>n+(x.audio?x.audio.length*x.audio.numberOfChannels*4:0),0)
      if(used+length*numberOfChannels*4>limit)throw Error('Decoded audio exceeds 512 MiB. Use shorter sources.')
      if(await audio.canDecode()){
        const out=item.audio=new AudioBuffer({sampleRate,length,numberOfChannels})
        for await(const {buffer,timestamp} of new AudioBufferSink(audio).buffers()){
          const at=Math.round((timestamp-item.origin)*sampleRate)
          if(at>=length)break
          for(let i=0;i<numberOfChannels;i++)out.copyToChannel(buffer.getChannelData(i).subarray(Math.max(0,-at)),i,Math.max(0,at))
        }
      }else{
        const ctx=new OfflineAudioContext(numberOfChannels,1,sampleRate)
        item.audio=await ctx.decodeAudioData(await file.arrayBuffer())
      }
      item.wave=await waveform(item.audio)
    }
  }
  if(image){
    const thumb=document.createElement('canvas');thumb.width=256;thumb.height=Math.round(256*image.height/image.width)
    thumb.getContext('2d').drawImage(image,0,0,thumb.width,thumb.height)
    item.thumb=thumb.toDataURL('image/jpeg',.84)
  }
  cache.set(a.id,item)
  return item
}
export function mix(ctx,p,from,length,destination,when=0){
  const sources=[]
  for(const c of p.clips){
    const item=cache.get(c.asset)
    if(!item?.audio||!audible(p,c)||end(c)<=from||c.start>=from+length)continue
    const node=ctx.createBufferSource();sources.push(node)
    let buffer=item.audio
    if(c.reverse){
      if(!item.reversed){
        const {length,numberOfChannels,sampleRate}=buffer
        item.reversed=new AudioBuffer({length,numberOfChannels,sampleRate})
        for(let i=0;i<numberOfChannels;i++)item.reversed.copyToChannel(buffer.getChannelData(i).slice().reverse(),i)
      }
      buffer=item.reversed
    }
    node.buffer=buffer;node.playbackRate.value=c.speed
    const t=Math.max(0,from-c.start), start=when+Math.max(0,c.start-from)
    const stop=Math.min(c.duration,from+length-c.start)
    let tail=node
    for(const [type,frequency,value] of [['highpass',100,c.reduce],['lowshelf',250,c.bass],['highshelf',4000,c.treble]]){
      if(!value)continue
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.gain.value=Number(value);tail.connect(f);tail=f
    }
    const level=c.audioFadeOut?{...c,fadeOut:c.audioFadeOut}:c
    const gain=ctx.createGain();tail.connect(gain);gain.connect(destination)
    gain.gain.setValueAtTime(c.volume/100*envelope(level,t),start)
    const peak=c.duration*c.fadeIn/(c.fadeIn+level.fadeOut)
    for(const time of [c.fadeIn,c.duration-level.fadeOut,peak,stop].filter(v=>v>t&&v<=stop).sort((a,b)=>a-b))
      gain.gain.linearRampToValueAtTime(c.volume/100*envelope(level,time),start+time-t)
    const offset=sourceTime(c,t)
    node.start(start,Math.max(0,c.reverse?buffer.duration-offset:offset));node.stop(start+stop-t)
  }
  return ()=>sources.forEach(n=>n.stop())
}
export function soundtrack(){
  const rate=24000,n=rate*24,bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes)
  const str=(at,s)=>[...s].forEach((ch,i)=>v.setUint8(at+i,ch.charCodeAt(0)))
  str(0,'RIFF');str(8,'WAVEfmt ');str(36,'data')
  for(const [at,x] of [[4,36+n*2],[16,16],[24,rate],[28,rate*2],[40,n*2]])v.setUint32(at,x,true)
  for(const [at,x] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(at,x,true)
  for(let i=0;i<n;i++){
    const t=i/rate,beat=t%.375,root=[146.83,110,130.81,98][Math.floor(t/3)%4]
    const note=[2,3,4,6,4,3,5,3][Math.floor(t/.375)%8]
    const pad=Math.sin(2*Math.PI*root*(t%3))*Math.sin(Math.PI*(t%3)/3)
    const bell=Math.sin(2*Math.PI*root*note*beat)*Math.exp(-8*beat)*Math.min(1,beat*100)
    v.setInt16(44+i*2,6500*(pad*.55+bell),true)
  }
  return new File([bytes],'Drift.wav',{type:'audio/wav'})
}
