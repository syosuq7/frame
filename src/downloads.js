import {Capacitor,registerPlugin} from '@capacitor/core'

export const android=Capacitor.getPlatform()==='android'
const downloads=registerPlugin('FrameDownloads')

export async function createDownload(name,mime){
  await downloads.begin({name,mime})
  return {
    async write({position,data}){
      // Keep each message small enough for the WebView bridge.
      for(let i=0;i<data.length;i+=32768){
        const bytes=data.subarray(i,i+32768)
        await downloads.write({position:position+i,data:btoa(String.fromCharCode(...bytes))})
      }
    },
    close:()=>downloads.publish(),
    abort:()=>downloads.abort()
  }
}
