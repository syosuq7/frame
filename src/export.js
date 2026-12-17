import {Output,BufferTarget,StreamTarget,Mp4OutputFormat,MovOutputFormat,WebMOutputFormat,CanvasSource,AudioBufferSource,canEncodeVideo,canEncodeAudio} from 'mediabunny'
import {mix} from './media.js'
import {paint} from './paint.js'
import {duration} from './timeline.js'
import {android,createDownload} from './downloads.js'
const $=s=>document.querySelector(s)
const dialog=$('#render'),form=$('#output'),fields=form.elements,progress=$('#progress')
const options=(el,items)=>el.innerHTML=items.map(x=>'<option>'+x+'</option>').join('')
const formats={MP4:Mp4OutputFormat,MOV:MovOutputFormat,WebM:WebMOutputFormat}
options(fields.size,[144,240,360,480,720,1080,1440,2160].map(n=>n+'p'))
options(fields.fps,[15,24,30,50,60,120]);fields.fps.value='30';fields.size.value='1080p'
if(android){fields.destination.options[0].text='Android Downloads';fields.size.value='720p'}
else if(window.showSaveFilePicker)fields.destination.add(new Option('Choose file…'))
let project,cancelled=false
function settings(){
  const s=Object.fromEntries(new FormData(form)),height=parseInt(s.size),width=Math.max(2,Math.round(height*project.w/project.h/2)*2)
  const fps=Number(s.fps),bitrate=s.quality==='Custom'?Number(s.rate):Math.max(100,Math.round(width*height*fps*({High:.16,Medium:.09,Low:.04}[s.quality])/1000))
  const audioRate=s.audio==='None'?0:+s.kbps,mb=(bitrate+audioRate)*duration(project)/8000
  return {...s,width,height,fps,bitrate,audioRate,mb}
}
function update(reset){
  if(reset){
    const web=fields.format.value==='WebM'
    options(fields.video,web?['vp9','vp8','av1']:['avc','hevc','av1'])
    options(fields.audio,web?['opus','None']:['aac','opus','None'])
  }
  const s=settings();fields.rate.readOnly=s.quality!=='Custom'
  if(fields.rate.readOnly)fields.rate.value=s.bitrate
  $('#estimate').textContent=s.width+' × '+s.height+'  •  Estimated '+s.mb.toFixed(1)+' MB'
}
export function openExport(p){
  if(!duration(p))throw Error('Add a clip before exporting.')
  project=p;fields.filename.value=p.name;update(true);dialog.showModal()
}
form.oninput=form.onchange=e=>update(e.target===fields.format)
$('#close').onclick=()=>dialog.close()
$('#cancel').onclick=()=>{cancelled=true;$('#progress p').textContent='Stopping…'}
dialog.oncancel=e=>{if(!progress.hidden){e.preventDefault();if(!$('#cancel').disabled)cancelled=true}}
form.onsubmit=async e=>{
  e.preventDefault();cancelled=false
  const s=settings(),name=s.filename+'.'+s.format.toLowerCase(),length=duration(project)
  let output,writer,software,done=false
  form.hidden=true;progress.hidden=false;$('#cancel').disabled=false;$('progress').value=0;$('#progress p').textContent='Checking codecs…'
  try{
    const format=new formats[s.format]()
    if(android)writer=await createDownload(name,format.mimeType)
    else if(fields.destination.selectedIndex)writer=await (await showSaveFilePicker({suggestedName:name})).createWritable()
    else if(s.mb>400)throw Error('Large export: choose a file destination or lower the bitrate.')
    const bitrate=s.bitrate*1000,frameRate=s.fps
    const canvas=new OffscreenCanvas(s.width,s.height)
    if(!await canEncodeVideo(s.video,{width:s.width,height:s.height,bitrate,frameRate})){
      if(s.video!=='avc')throw Error('Unsupported video settings. Try MP4 / AVC, 720p at 30 fps.')
      software=await (await import('./software-avc.js')).softwareAvc(canvas,s)
    }
    if(s.audio==='aac'&&!await canEncodeAudio('aac'))(await import('@mediabunny/aac-encoder')).registerAacEncoder()
    if(s.audioRate&&!await canEncodeAudio(s.audio,{sampleRate:48000,numberOfChannels:2,bitrate:s.audioRate*1000}))throw Error('Audio codec unavailable. Try Opus.')
    const target=writer?new StreamTarget(new WritableStream({write:chunk=>writer.write(chunk)}),{chunked:true}):new BufferTarget()
    output=new Output({format,target})
    const video=software?.source??new CanvasSource(canvas,{codec:s.video,bitrate})
    output.addVideoTrack(video,{frameRate})
    const audio=s.audioRate?new AudioBufferSource({codec:s.audio,bitrate:s.audioRate*1000}):null
    if(audio)output.addAudioTrack(audio)
    await output.start()
    const count=Math.ceil(length*frameRate)
    for(let i=0;i<count;i++){
      if(cancelled)return
      const t=i/frameRate
      if(audio&&i%frameRate===0){
        const seconds=Math.min(1,length-t),ctx=new OfflineAudioContext(2,Math.max(1,Math.round(seconds*48000)),48000)
        mix(ctx,project,t,seconds,ctx.destination);await audio.add(await ctx.startRendering())
      }
      await paint(canvas,project,t)
      if(software)await software.add(i===count-1)
      else await video.add(t,1/frameRate)
      $('progress').value=(i+1)/count;$('#progress p').textContent='Frame '+(i+1)+' of '+count
      if(i%6===0)await new Promise(r=>setTimeout(r,0))
    }
    if(cancelled)return
    $('#cancel').disabled=true;await output.finalize();done=true
    if(writer){await writer.close();writer=null}
    else{
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([target.buffer],{type:output.format.mimeType}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    }
    dialog.close();$('#toast').textContent=(android?'Saved to Downloads: ':'Export complete: ')+name;setTimeout(()=>$('#toast').textContent='',5000)
  }catch(err){if(err.name!=='AbortError')$('#estimate').textContent=err.message}
  finally{
    software?.dispose()
    if(output&&!done)await output.cancel().catch(console.error)
    if(writer)await writer.abort().catch(console.error)
    form.hidden=false;progress.hidden=true
  }
}
