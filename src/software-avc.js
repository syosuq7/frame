import {BufferSource,EncodedPacketSink,EncodedVideoPacketSource,Input,MP4} from 'mediabunny'
import scriptUrl from 'h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js?url'

export async function softwareAvc(canvas,{width,height,fps,bitrate}){
  if(width*height>1920*1080||fps>30)throw Error('Software H.264 supports up to 1080p at 30 fps. Try 720p.')
  if(!window.HME)await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src=scriptUrl;script.onload=resolve;script.onerror=()=>reject(Error('Cannot load software encoder.'))
    document.head.append(script)
  })
  const source=new EncodedVideoPacketSource('avc'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  let encoder,index=0
  // Reuse the project's muxer and audio track. Only hold one second of video in WASM.
  async function add(last){
    if(!encoder){
      encoder=await window.HME.createH264MP4Encoder()
      Object.assign(encoder,{width,height,frameRate:fps,kbps:bitrate,speed:8})
      encoder.initialize()
    }
    encoder.addFrameRgba(ctx.getImageData(0,0,width,height).data)
    if(++index%fps&&!last)return
    encoder.finalize()
    const bytes=encoder.FS.readFile(encoder.outputFilename)
    encoder.FS.unlink(encoder.outputFilename);encoder.delete();encoder=null
    const input=new Input({source:new BufferSource(bytes),formats:[MP4]})
    try{
      const track=await input.getPrimaryVideoTrack(),decoderConfig=await track.getDecoderConfig()
      let frame=Math.floor((index-1)/fps)*fps
      for await(const packet of new EncodedPacketSink(track).packets()){
        await source.add(packet.clone({timestamp:frame++/fps,duration:1/fps}),{decoderConfig})
      }
      if(frame!==index)throw Error('Software encoder dropped frames.')
    }finally{input.dispose()}
  }
  return {source,add,dispose:()=>encoder?.delete()}
}
