import {icons,createElement} from 'lucide'
import {colors} from './paint.js'
import {pose,transforms,clamp,key,tweenPulse} from './timeline.js'
export const $=s=>document.querySelector(s)
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const icon=(name,size=16)=>createElement(icons[name],{width:size,height:size,'stroke-width':1.8}).outerHTML
export const btn=(action,img,label,show=false,active=false)=>'<button data-do="'+action+'" title="'+esc(label)+'" class="'+(active?'active':'')+'">'+(img?icon(img):'')+(show?esc(label):'')+'</button>'
export const timecode=n=>[Math.floor(n/60),Math.floor(n%60),Math.floor(n*30+.0001)%30].map(x=>String(x).padStart(2,'0')).join(':')
export function inspector(p,c,tab,time,save,refresh,preview){
  const panel=$('#panel'),tabs=$('#tabs')
  const audio=c?.kind==='audio',text=c?.kind==='text'
  const names=audio?['Audio','Clip']:[text?'Text':'Video','Color','Effects','Clip']
  if(!names.includes(tab))tab=names[0]
  tabs.innerHTML=names.map(n=>btn('tab:'+n,null,n,true,tab===n)).join('')
  if(!c){panel.innerHTML='<div class="empty">Выберите клип в разделе «Монтаж», чтобы изменить его настройки.</div>';return}
  const t=clamp(time-c.start,0,c.duration),at=pose(c,t)
  const effectField=k=>{
    const [index,field='amount']=k.slice(2).split(':')
    return [c.effects[index],field]
  }
  const get=k=>{
    if(k.startsWith('fx')){const [fx,field]=effectField(k);return fx[field]}
    return transforms.includes(k)?at[k]:c[k]??0
  }
  const control=(k,label,html)=>'<label><span>'+esc(label)+'</span>'+html.replaceAll('@field','data-key="'+k+'"')+'</label>'
  const range=(k,label,min,max,step=1)=>{
    const attrs=' @field min="'+min+'" max="'+max+'" step="'+step+'" value="'+Number(get(k).toFixed(3))+'"'
    return control(k,label,'<input type="range"'+attrs+'><input type="number"'+attrs+'>')
  }
  const check=(k,label)=>control(k,label,'<input @field type="checkbox" '+(c[k]?'checked':'')+'>')
  const color=(k,label)=>control(k,label,'<input @field type="color" value="'+c[k]+'">')
  const select=(k,label,options)=>control(k,label,'<select @field>'+options.map(x=>'<option '+(x===c[k]?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>')
  const group=(img,name,html,open=true)=>'<details '+(open?'open':'')+'><summary>'+icon(img)+name+'</summary>'+html+'</details>'
  const button=(action,title,img)=>btn(action,img,title,true)
  function tweenControls(fx,i){
    const slider=(field,label,min,max)=>range('fx'+i+':'+field,label,min,max)
    const points=Array.from({length:401},(_,x)=>x+','+(39-36*tweenPulse(fx,x*.6/fx.bpm)).toFixed(2))
    return '<svg viewBox="0 0 400 42" width="100%" aria-label="Четыре удара"><polyline fill="none" stroke="var(--accent)" stroke-width="2" points="'+points.join(' ')+'"/></svg>'+
      button('peak:'+i,'Показать пик движения','StepForward')+
      slider('bpm','Темп BPM',30,240)+slider('angle','Поворот °',-35,35)+slider('scale','Ширина %',75,160)+
      slider('skew','Скос °',-25,25)+slider('zoom','Зум %',0,35)+
      group('Move','Точка поворота',button('autoPivot:'+i,'Найти голову','ScanFace')+slider('neck','Шея Y %',0,100)+slider('pivot','Ось X %',0,100)+'<p>Для PNG без фона. Укажите высоту шеи от верхнего края и ось от левого. Для целой картинки поставьте поворот 0°.</p>',false)+
      group('Timer','Ритм',slider('phase','Фаза %',0,99)+slider('attack','Атака %',1,90),false)
  }
  const fades=range('fadeIn','Fade in',0,c.duration,.01)+range('fadeOut','Fade out',0,c.duration,.01)
  const volume=range('volume','Volume',0,300)+range('bass','Bass dB',-24,24)+range('treble','Treble dB',-24,24)+check('reduce','Reduce rumble')+check('silent','Mute clip')
  let html=''
  if(tab==='Clip'){
    const field=(k,label,min)=>control(k,label,'<input type="number" @field min="'+min+'" step="any" value="'+get(k).toFixed(4)+'">')
    html=group('Timer','Timing',field('start','Start (s)',0)+field('duration','Duration (s)',.01)+(['audio','video'].includes(c.kind)&&c.freeze==null?range('speed','Speed ×',.25,4,.05)+check('reverse','Reverse'):'')+fades+button('transition','Crossfade into next','Blend'))
    if(c.kind==='video')html+=group('Film','Source',button('freeze','Freeze at playhead','Snowflake')+button('detach','Separate audio','Music2')+volume)
  }else if(tab==='Audio')html=group('AudioLines','Mix',volume+fades)
  else if(tab==='Effects')html=c.effects.map((fx,i)=>group('Sparkles',fx.type,(fx.type==='Tweenslop'?tweenControls(fx,i):range('fx'+i,'Amount',0,100))+button('removefx:'+i,'Убрать эффект','Trash2'))).join('')||'<p>Choose an effect from the Effects library.</p>'
  else if(tab==='Color')html=group('Sun','Light & color',colors.map(n=>range(n,n,-100,100)).join('')+button('resetColor','Reset color','RotateCcw'))
  else{
    if(text)html=group('Type','Title','<textarea data-key="text">'+esc(c.text)+'</textarea>'+select('font','Font',['Arial','Georgia','serif','monospace','cursive',...p.fonts.map(f=>f.family)])+button('font','Load font','Plus')+range('size','Size',8,350)+select('weight','Style',['normal','bold','italic','italic bold'])+select('align','Align',['left','center','right'])+color('color','Color')+check('background','Background')+color('bg','Fill')+range('outline','Outline',0,12)+color('stroke','Stroke')+check('shadow','Shadow')+select('animation','Animation',['None','Slide','Pop','Typewriter']))
    html+=group('Scan','Transform',range('scale','Scale %',1,400)+range('x','X %',-150,150)+range('y','Y %',-150,150)+range('rotation','Rotate °',-360,360)+
      '<div class="row wrap">'+btn('flipX','FlipHorizontal2','Flip horizontal',false,c.flipX)+btn('flipY','FlipVertical2','Flip vertical',false,c.flipY)+btn('key','DiamondPlus','Set keyframe',true)+btn('reset','RotateCcw','Reset transform and animation')+'</div>'+c.keys.map((k,i)=>'<div class="row">'+button('goto:'+i,timecode(k.t),'Diamond')+btn('delkey:'+i,'X','Remove keyframe')+'</div>').join(''))
    html+=group('Layers','Compositing',range('opacity','Opacity',0,100)+select('blend','Blend',['source-over','multiply','screen','overlay','lighten','darken','difference','color','soft-light']))
    if(!text)html+=group('Crop','Crop',check('fill','Fill frame')+range('cropX','Sides %',0,49)+range('cropY','Top & base %',0,49),false)
    html+=group('Blend','Fades',fades,false)
  }
  if(tab==='Video'&&!text&&!audio)html=button('mask',c.mask?'Изменить вырезку':'Векторная вырезка','PenTool')+html
  const expanded=new Set([...panel.querySelectorAll('details details[open] summary')].map(el=>el.textContent))
  panel.innerHTML=html
  for(const el of panel.querySelectorAll('details details'))el.open=expanded.has(el.querySelector('summary').textContent)
  let dirty=false
  panel.oninput=e=>{
    const el=e.target,k=el.dataset.key
    if(!k||el.value===''&&el.type==='number')return
    const v=['range','number'].includes(el.type)?clamp(+el.value,+el.min,el.max?+el.max:Infinity):el.type==='checkbox'?el.checked:el.value
    if(!dirty){save();dirty=true}
    if(k.startsWith('fx')){const [fx,field]=effectField(k);fx[field]=v}
    else if(transforms.includes(k)&&c.keys.length)key(c,clamp(current()-c.start,0,c.duration),{...pose(c,current()-c.start),[k]:v})
    else if(k==='speed'){
      const ratio=c.speed/v;c.duration*=ratio;c.keys.forEach(a=>a.t*=ratio);c.speed=v
    }else if(k==='duration'&&['audio','video'].includes(c.kind)&&c.freeze==null)c.duration=Math.min(v,(p.assets.find(a=>a.id===c.asset).duration-c.offset)/c.speed)
    else c[k]=v
    panel.querySelectorAll('[data-key="'+k+'"]').forEach(other=>{if(other!==el)other.value=v})
    preview()
  }
  function current(){return Number($('#now').dataset.time)}
  panel.onchange=()=>{if(dirty){dirty=false;refresh()}}
}