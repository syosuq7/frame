import {cp,mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const dir='public/vision',file=dir+'/selfie.tflite'
await mkdir(dir,{recursive:true})
await cp('node_modules/@mediapipe/tasks-vision/wasm',dir,{recursive:true})
const valid=data=>createHash('sha256').update(data).digest('hex')==='c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0'
const cached=await readFile(file).catch(err=>{if(err.code!=='ENOENT')throw err})
if(!cached||!valid(cached)){
  const response=await fetch('https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite')
  if(!response.ok)throw Error('MediaPipe download: '+response.status)
  const data=new Uint8Array(await response.arrayBuffer())
  if(!valid(data))throw Error('Unexpected MediaPipe model checksum')
  await writeFile(file,data)
}
