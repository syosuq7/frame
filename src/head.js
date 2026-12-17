import {FilesetResolver,ImageSegmenter} from '@mediapipe/tasks-vision'

let loading
async function load(){
  const files=await FilesetResolver.forVisionTasks('/vision')
  return ImageSegmenter.createFromOptions(files,{
    baseOptions:{modelAssetPath:'/vision/selfie.tflite'},
    outputCategoryMask:true,outputConfidenceMasks:false
  })
}
async function segment(canvas){
  loading??=load().catch(err=>{loading=null;throw err})
  const model=await loading
  const result=model.segment(canvas)
  try{return result.categoryMask.getAsUint8Array().slice()}
  finally{result.close()}
}

// Selfie Multiclass labels: 1 hair, 3 face. Ignore isolated hair and background.
function largestFace(labels,w,h){
  let best=[],faceCount=0
  const seen=new Uint8Array(labels.length)
  for(let i=0;i<labels.length;i++){
    if(labels[i]!==3||seen[i])continue
    const pixels=[i];seen[i]=1
    let count=0
    for(let j=0;j<pixels.length;j++){
      const k=pixels[j],x=k%w
      if(labels[k]===3)count++
      for(const n of [x?k-1:k,x<w-1?k+1:k,k-w,k+w]){
        if(!seen[n]&&(labels[n]===1||labels[n]===3)){seen[n]=1;pixels.push(n)}
      }
    }
    if(count>faceCount){best=pixels;faceCount=count}
  }
  if(faceCount<Math.max(60,w*h*.003))return null
  const face=best.filter(i=>labels[i]===3).sort((a,b)=>a-b)
  const chin=face.slice(Math.floor(face.length*.95))
  const x=chin.reduce((sum,i)=>sum+i%w,0)/chin.length
  const y=Math.floor(face[Math.floor(face.length*.995)]/w)+1
  return outline(best,w,h,x,y)
}

// Sample the outer silhouette in angular sectors. Keep the result small enough to edit by touch.
function outline(pixels,w,h,x,y){
  let left=w,right=0,top=h,bottom=0
  for(const i of pixels){
    const u=i%w,v=Math.floor(i/w)
    left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
  }
  const cx=(left+right)/2,cy=(top+bottom)/2,rx=(right-left+1)/2,ry=(bottom-top+1)/2
  const bins=Array(24).fill(null)
  for(const i of pixels){
    const u=i%w,v=Math.floor(i/w),dx=(u-cx)/rx,dy=(v-cy)/ry
    const angle=Math.atan2(dy,dx)*12/Math.PI,index=Math.round(angle+24)%24
    const r=(dx*dx+dy*dy)*(1-.65*(angle-Math.round(angle))**2)
    if(!bins[index]||bins[index].r<r)bins[index]={u,v,r}
  }
  const points=[]
  for(let i=0;i<24;i+=2){
    const a=bins[i],m=bins[i+1],b=bins[(i+2)%24]
    if(!a)continue
    const dx=m&&b?(m.u-(a.u+b.u)/2)/w:0,dy=m&&b?(m.v-(a.v+b.v)/2)/h:0
    points.push({x:(a.u+.5)/w,y:(a.v+.5)/h,dx,dy})
  }
  if(points.length<6)return null
  return {points,pivot:x/w,neck:y/h}
}

// Transparent character stickers often have no recognizable human face.
function silhouette(data,w,h){
  if(data[3]===255&&data[4*w-1]===255&&data[data.length-1]===255&&data[data.length-4*w+3]===255)return null
  const rows=[]
  for(let y=0;y<h;y++){
    const row=[]
    for(let x=0;x<w;x++)if(data[4*(y*w+x)+3]>128)row.push(y*w+x)
    if(row.length)rows.push(row)
  }
  if(rows.length<40)return null
  const widths=rows.map(row=>row.length)
  let cut=-1,ratio=.63
  for(let i=Math.floor(rows.length*.25);i<rows.length*.73;i++){
    const width=Math.min(Math.max(...widths.slice(0,i)),Math.max(...widths.slice(i)))
    const score=Math.max(...widths.slice(i-2,i+3))/width
    if(score<ratio){ratio=score;cut=i}
  }
  if(cut<0)return null
  const neck=rows[cut]
  return outline(rows.slice(0,cut).flat(),w,h,neck[Math.floor(neck.length/2)]%w,Math.floor(neck[0]/w))
}

export async function findHead(image){
  const scale=384/Math.max(image.width,image.height),canvas=document.createElement('canvas')
  const w=canvas.width=Math.max(1,Math.round(image.width*scale)),h=canvas.height=Math.max(1,Math.round(image.height*scale))
  const g=canvas.getContext('2d');g.drawImage(image,0,0,w,h)
  const sticker=silhouette(g.getImageData(0,0,w,h).data,w,h)
  if(sticker)return sticker
  return largestFace(await segment(canvas),w,h)
}
