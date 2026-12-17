import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project,clip,split,trim,key,pose,sourceTime,end,audible,envelope,duration,tweenPulse} from './timeline.js'

function sample(){
  const p=project('Cut')
  const c=clip({id:'reel',kind:'video',duration:6},p.tracks[1].id,3)
  c.offset=2;c.speed=2;p.clips.push(c)
  return {p,c}
}

test('a split maps the same source range at double speed',()=>{
  const {p,c}=sample()
  const [a,b]=split(c,4.25)
  assert.equal(end(a),b.start)
  assert.equal(sourceTime(b,0),4.5)
  assert.equal(sourceTime(b,4.75),14)
  assert.notEqual(a.id,b.id)
  assert.equal(duration(p),9)
  assert.equal(c.duration,6)
  assert.throws(()=>split(c,3));assert.throws(()=>split(c,9))
})

test('reverse trims preserve the correct end of the source',()=>{
  const {c}=sample();c.reverse=true
  const [a,b]=split(c,4.25)
  assert.equal(sourceTime(a,0),14)
  assert.equal(sourceTime(b,0),11.5)
  assert.equal(sourceTime(b,b.duration),2)
  const part=trim(c,1,4)
  assert.equal(sourceTime(part,0),12)
  assert.equal(sourceTime(part,3),6)
  c.freeze=0;assert.equal(sourceTime(trim(c,1,4),2),0)
})

test('both sides interpolate through an animated split',()=>{
  const {c}=sample();key(c,0,c);key(c,6,{...c,x:60,opacity:40})
  const [a,b]=split(c,5)
  assert.equal(pose(a,2).x,20);assert.equal(pose(b,0).x,20)
  assert.equal(pose(b,2).opacity,60)
  assert.equal(pose(c,6).opacity,40)
})

test('solo, mute, separation and fades affect the mix',()=>{
  const {p,c}=sample();p.tracks[2].solo=true
  assert.equal(audible(p,c),false)
  p.tracks[1].solo=true;assert.equal(audible(p,c),true)
  p.tracks[1].mute=true;assert.equal(audible(p,c),false)
  p.tracks[1].mute=false;c.silent=true;assert.equal(audible(p,c),false)
  c.fadeIn=2;c.fadeOut=1
  assert.equal(envelope(c,.5),.25);assert.equal(envelope(c,5.5),.5)
})


test('Tweenslop peaks then eases back on each beat, including across cuts',()=>{
  const {c}=sample()
  const fx={type:'Tweenslop',bpm:120,phase:0,attack:10}
  c.effects.push(fx)
  assert.equal(tweenPulse(fx,0),0)
  assert.equal(tweenPulse(fx,.05),1)
  assert.ok(Math.abs(tweenPulse(fx,.275)-.5)<1e-9)
  assert.equal(tweenPulse(fx,.5),0)
  const [,right]=split(c,c.start+.25)
  assert.ok(Math.abs(tweenPulse(right.effects[0],.025)-.5)<1e-9)
  assert.equal(tweenPulse({...fx,phase:10},0),1)
})
