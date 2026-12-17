onmessage=({data})=>{
  const canvas=new OffscreenCanvas(1600,80),g=canvas.getContext('2d')
  g.fillStyle='#62d5bc'
  for(let x=0;x<1600;x+=3){
    let peak=0
    for(let i=Math.floor(x*data.length/1600);i<(x+3)*data.length/1600;i++)peak=Math.max(peak,Math.abs(data[i]))
    const size=Math.max(1,Math.min(40,peak*130))
    g.fillRect(x,40-size,2,2*size)
  }
  canvas.convertToBlob().then(blob=>postMessage(new FileReaderSync().readAsDataURL(blob)))
}