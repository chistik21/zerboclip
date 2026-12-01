import test from 'node:test';
import assert from 'node:assert/strict';
import { templates,sceneSettings } from '../js/catalog.js';
import { W,H,X,Y,STEP,createWorld,advance,rotateGap,gapHalf,endingTimes,wrap } from '../js/physics.js';
import { readMidi, trackTimeline } from '../js/audio.js';
import { render } from '../js/render.js';
import { formatNumber,ringCounterText,ringProgress,resultContent } from '../js/scoreboard.js';

test('every catalog template is deterministic and finite',()=>{
  for(const {id} of templates){
    const s=sceneSettings(id), a=createWorld(s,null,true), b=createWorld(s,null,false);
    for(let t=STEP;t<=s.duration;t+=1/30){
      advance(a,t);
      for(const {x,y,r,vx,vy} of a.bodies)assert.ok([x,y,r,vx,vy].every(Number.isFinite),id);
    }
    advance(a,s.duration);advance(b,s.duration);
    assert.deepEqual(a.events,b.events,id);
    assert.ok(a.events.every((e,i)=>!i||e.t>=a.events[i-1].t),id);
  }
});
test('gap permits outward passage, the solid arc reflects it',()=>{
  for(const gapFacesBall of [true,false]){
    const s={...sceneSettings('escape'),gravity:0,spin:0,bounce:1,ballSize:11,rings:2,speed:2.4,duration:2};
    const w=createWorld(s);
    w.rings[0].a=gapFacesBall?0:Math.PI;w.rings[1].a=gapFacesBall?0:Math.PI;
    Object.assign(w.bodies[0],{x:X,y:Y,vx:975,vy:0});
    advance(w,.218);
    assert.equal(w.events.some(e=>e.kind==='gap'),gapFacesBall);
    assert.equal(w.count,0,'the approach is recorded before the ring is cleared');
    advance(w,.242);
    assert.equal(w.count,gapFacesBall?1:0);
    assert.ok(gapFacesBall?w.bodies[0].vx>0:w.bodies[0].vx<0);
    assert.ok(w.bodies[0].x>0&&w.bodies[0].x<W&&w.bodies[0].y>0&&w.bodies[0].y<H);
  }
});
test('consecutive exits increase speed and a bounce does not start a streak',()=>{
  const s={...sceneSettings('escape'),rings:3,finale:false,spin:0,gravity:0,bounce:1,passBoost:50,streakBoost:90};
  const run=angle=>{
    const w=createWorld(s), b=w.bodies[0];
    for(const ring of w.rings)ring.a=angle;
    Object.assign(b,{x:X,y:Y,vx:440,vy:0});
    const boostedExitSpeeds=[];
    for(let tick=1;tick<=240;tick++){
      const previous=w.count;
      advance(w,tick*STEP);
      if(w.count>previous){
        advance(w,++tick*STEP);
        boostedExitSpeeds.push(b.vx);
      }
    }
    return {world:w,body:b,boostedExitSpeeds};
  };
  const open=run(0);
  assert.equal(open.boostedExitSpeeds.length,3);
  const [first,second,third]=open.boostedExitSpeeds;
  assert.ok(first>650&&first<=660);
  assert.ok(third>second&&second>first);
  assert.ok(Math.abs(Math.abs(open.body.vx)-440)<.001);
  const blocked=run(Math.PI);
  assert.ok(blocked.world.events.some(e=>e.kind==='hit'));
  assert.deepEqual(blocked.boostedExitSpeeds,[]);
  assert.ok(Math.abs(Math.abs(blocked.body.vx)-440)<.001);
});
test('3000 Rings keeps thousands of collision walls beyond the rendered viewport',()=>{
  const s={...sceneSettings('mass'),finishAll:false}, w=createWorld(s,{drop:9.2});
  const frameRadius=Math.hypot(W/2,H/2);
  assert.equal(w.rings.length,3000);
  assert.ok(w.rings.filter(r=>r.r>frameRadius).length>2800);
  const expanded=createWorld({...s,dense:30000});
  assert.equal(expanded.rings.length,30000);
  assert.equal(expanded.rings[2999].r,w.rings[2999].r);
  advance(w,s.duration);
  const passes=w.events.filter(e=>e.kind==='break');
  assert.ok(passes.length>100&&passes.length<3000);
  assert.ok(passes[0].t+1<passes.at(-1).t);
  assert.ok(w.ringScroll>0&&w.ringScroll<=w.next);
  assert.ok(w.rings[w.next].r>=98);
});
test('every ring in each escape template is distinct and clears through its own opening',()=>{
  for(const id of ['escape','mass','vortex','maze','shatter','escapeRace']){
    const s={...sceneSettings(id),passable:0,balls:1,gravity:0,spin:0,speed:1,duration:120};
    const w=createWorld(s,null,false);
    for(const r of w.rings)r.a=0;
    for(let i=1;i<w.rings.length;i++)assert.ok(w.rings[i].r-w.rings[i-1].r>s.thickness,id);
    Object.assign(w.bodies[0],{x:X,y:Y,vx:1000,vy:0});
    advance(w,s.duration);
    assert.equal(w.count,w.total,id);
    const passed=w.events.filter(e=>e.kind==='break'), entered=w.events.filter(e=>e.kind==='gap');
    assert.deepEqual(passed.map(e=>e.i),w.rings.map(r=>r.i),id);
    assert.equal(passed.at(-1).p,1,id);
    assert.deepEqual(passed.filter(e=>e.allRingsPassed),[passed.at(-1)],id);
    assert.ok(entered[0].t<passed[0].t,id);
  }
});
test('the ring goal leaves all openings in place and completes once',()=>{
  for(const id of ['mass','vortex']){
    const s={...sceneSettings(id),passable:80},w=createWorld(s,{drop:9.2});
    assert.ok(w.goal<w.total);
    assert.ok(w.rings.every(r=>r.half>0));
    advance(w,s.duration);
    assert.ok(w.count>w.goal,id);
    const target=w.events.filter(e=>e.kind==='break'&&e.p===1);
    assert.equal(target.length,1,id);
    assert.equal(target[0].allRingsPassed,undefined,id);
    assert.ok(w.rings[w.goal].dead,id);
  }
});
test('dense ball has a fixed screen radius and the impact starts at the physical ring',()=>{
  const s={...sceneSettings('mass'),blur:0,trail:0,glow:0,particles:0,shock:false};
  const w=createWorld(s,{drop:9.2}), arcs=[], translations=[];
  const g=new Proxy({
    canvas:{width:600,height:1067},
    arc:(x,y,r,a,b)=>{if(a===0&&b===Math.PI*2)arcs.push(r);},
    translate:(x,y)=>translations.push([x,y]),
    createRadialGradient:()=>({addColorStop(){}})
  },{get:(o,k)=>o[k]??(()=>{})});
  for(const t of [0,4,9]){
    advance(w,t);arcs.length=0;render(g,w,{},true);
    assert.ok(arcs.includes(s.ballSize));
  }
  const hitWorld=createWorld(s);
  for(let i=0;i<240&&!hitWorld.impacts.length;i++)advance(hitWorld,(i+1)*STEP);
  const impact=hitWorld.impacts[0];
  assert.ok(impact);
  assert.ok(hitWorld.rings.some(r=>r.r===impact.r));
  translations.length=0;render(g,hitWorld,{},true);
  assert.ok(translations.some(([x,y])=>Math.hypot(x-X,y-H*.535)>80));
});
test('a finite corridor passes a real streak, then reflects the marble back into the central circle',()=>{
  const s={...sceneSettings('mass'),corridor:12,spin:0,gravity:0,bounce:1};
  const w=createWorld(s), b=w.bodies[0];
  for(const r of w.rings)r.a=r.i<12?0:Math.PI;
  Object.assign(b,{x:X,y:Y,vx:350,vy:0});
  let hit=false,returned=false,previous=b.x;
  for(let k=1;k<=360;k++){
    advance(w,k*STEP);
    assert.ok(Math.abs(b.x-previous)<3.2,'continuous movement at the mouth and rebound');
    previous=b.x;
    if(!hit&&b.vx<0){
      assert.equal(w.count,12);
      assert.ok(w.events.some(e=>e.kind==='hit'&&e.i===12));
      hit=true;
    }
    if(hit&&b.x<X+4){returned=true;break;}
  }
  assert.ok(returned);
  assert.deepEqual(w.events.filter(e=>e.kind==='break').map(e=>e.i),Array.from({length:12},(_,i)=>i));
  assert.equal(w.rings[12].dead,false);
});
test('video can match all of a long track or a trimmed fragment without changing the manual length',()=>{
  const s={...sceneSettings('mass'),matchTrack:true,music:'file',duration:9,fps:30,trim:.5,trimLength:5.23};
  assert.equal(trackTimeline(s,{duration:6}).duration,157/30);
  assert.equal(trackTimeline({...s,trimLength:0},{duration:83.487}).duration,83);
  assert.equal(trackTimeline({...s,trim:5.999,trimLength:0},{duration:6}).duration,1/30);
  assert.equal(trackTimeline({...s,matchTrack:false},{duration:6}).duration,9);
  assert.equal(trackTimeline(s,null).duration,9);
  assert.equal(s.duration,9);
});
test('dense rings retain one fixed center, distinct radii and the physical openings after bursts',()=>{
  for(const id of ['mass','vortex']){
    const w=createWorld({...sceneSettings(id),dense:3000});
    for(const frame of [0,2.05,5.6,11.7]){
      advance(w,frame);
      const arcs=[];
      const g=new Proxy({
        canvas:{width:600,height:1067},
        arc:(x,y,r,a,b)=>{if(r>80&&! (a===0&&b===Math.PI*2))arcs.push({x,y,r,a,b});},
        createRadialGradient:()=>({addColorStop(){}})
      },{get:(o,k)=>o[k]??(()=>{})});
      render(g,w,{},true);
      assert.ok(arcs.length>20,id);
      assert.ok(arcs.every(arc=>arc.x===W/2&&arc.y===H*.535),id);
      assert.equal(arcs[0].r,w.rings[w.next].r,id);
      for(const [i,arc] of arcs.entries()){
        const ring=w.rings[w.next+i], angle=rotateGap(w,ring);
        assert.equal(arc.a,angle+gapHalf(w,ring),id);
        assert.equal(arc.b,angle+Math.PI*2-gapHalf(w,ring),id);
        if(i)assert.ok(arc.r-arcs[i-1].r>=3.24,id);
      }
    }
  }
});
test('race participants keep independent stacks and Shrinking Circle keeps one physical wall',()=>{
  const race=createWorld(sceneSettings('escapeRace'));
  advance(race,8);
  assert.ok(new Set(race.bodies.map(b=>b.next)).size>1);
  assert.equal(race.rings.some(r=>r.dead),false);
  for(const b of race.bodies){
    const passed=race.events.filter(e=>e.actor===b.i&&e.kind==='break');
    assert.equal(passed.length,b.next);
  }
  const shrink=createWorld(sceneSettings('shrink'));
  advance(shrink,5);
  assert.equal(shrink.rings.length,1);
  assert.ok(shrink.rings[0].r<230);
  assert.equal(shrink.events.some(e=>e.kind==='gap'),false);
});
test('the final elimination survivor stays in the arena',()=>{
  const s=sceneSettings('elimination'), w=createWorld(s);
  advance(w,s.duration);
  assert.equal(w.count,w.total);
  assert.equal(w.bodies.filter(b=>b.on).length,1);
  assert.equal(w.bodies.find(b=>b.on).i,w.winner);
  assert.equal(w.rings[0].half,0);
});
test('Standard MIDI supports tempo and running status',()=>{
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,18,0,255,81,3,7,161,32,0,144,60,100,96,64,100,0,255,47,0]);
  const notes=readMidi(bytes.buffer);
  assert.deepEqual(notes.map(n=>[n.t,n.note]),[[0,60],[.5,64]]);
});

test('slightly staggered final openings keep a common passable lane for the last 15 seconds',()=>{
  for(const id of ['mass','vortex','escape','maze','shatter','escapeRace']){
    const s={...sceneSettings(id),duration:60};
    const w=createWorld(s), ordinary=createWorld({...s,finale:false});
    assert.deepEqual(endingTimes(s),{start:40,aligned:45});
    advance(w,39.9);advance(ordinary,39.9);
    assert.deepEqual(w.events,ordinary.events);
    advance(w,45);
    const half=gapHalf(w,w.rings[0]);
    const angles=new Set();
    const turn=rotateGap(w,w.rings[0],59)-rotateGap(w,w.rings[0]);
    assert.ok(Math.abs(turn)>0);
    for(const ring of w.rings){
      const angle=rotateGap(w,ring);
      angles.add(angle);
      assert.ok(Math.abs(angle-w.ending.angle)<=.068);
      const inner=w.dense?98:w.rings[0].r;
      assert.ok(inner*Math.sin(half-Math.abs(angle-w.ending.angle))>s.ballSize+s.thickness/2);
      assert.equal(gapHalf(w,ring),half);
      assert.ok(Math.abs(rotateGap(w,ring,59)-angle-turn)<1e-10);
      assert.ok(inner*Math.sin(half-Math.abs(rotateGap(w,ring,59)-w.ending.angle))>s.ballSize+s.thickness/2);
    }
    assert.ok(angles.size>1);
    assert.equal(endingTimes({...s,finale:false}),null);
  }
  const short=endingTimes({...sceneSettings('mass'),duration:10});
  assert.ok(short.start>4&&short.aligned<10);
});

test('corridor boundaries keep the same radial spacing curve even as the stack feeds inward',()=>{
  for(const corridor of [1,12,40]){
    const w=createWorld({...sceneSettings('mass'),corridor,dense:3000});
    for(const t of [0,2.75,8.3]){
      advance(w,t);
      const boundary=(Math.floor(w.next/corridor)+2)*corridor;
      const [a,b,c]=w.rings.slice(boundary-2,boundary+1);
      assert.ok(Math.abs((c.r-b.r)-(b.r-a.r)-.072)<1e-6);
    }
  }
});

test('the scoreboard follows the actual ring inventory, with an optional smaller target',()=>{
  const world=createWorld({...sceneSettings('mass'),dense:4321,passable:300,finishAll:false,streakBoost:0});
  assert.equal(ringCounterText('remaining',ringProgress(world)),formatNumber(4321));
  advance(world,.75);
  assert.equal(ringProgress(world).remaining,4321-world.count);
  assert.equal(resultContent(world),null);
  world.s={...world.s,counterTarget:'goal',resultWhen:'success',resultText:'{passed}/{total}. Осталось {remaining} · {percent}%'};
  assert.equal(ringProgress(world).total,300);
  assert.equal(resultContent(world),null);
  advance(world,world.s.duration);
  assert.ok(world.count>=300);
  assert.deepEqual(resultContent(world).lines,['300/300. Осталось 0 · 100%']);
  world.s={...world.s,counterTarget:'all',resultWhen:'end'};
  assert.ok(resultContent(world).lines[0].includes(formatNumber(4321)));
  assert.notEqual(ringCounterText('percent',ringProgress(world)),'100%');
});

test('race lanes count each marble separately and the final card uses the lead',()=>{
  const world=createWorld({...sceneSettings('escapeRace'),rings:20});
  world.bodies[0].next=3;
  world.bodies[1].next=8;
  world.count=8;
  world.t=world.s.duration;
  assert.equal(ringCounterText('fraction',ringProgress(world,world.bodies[0])),'3 / 20');
  assert.equal(ringCounterText('fraction',ringProgress(world,world.bodies[1])),'8 / 20');
  assert.deepEqual(resultContent(world).lines,['Пройдено 8 из 20']);
});

test('random seeds change dense ring geometry and launch without changing the ring count',()=>{
  const s=sceneSettings('mass');
  const a=createWorld({...s,seed:11111}), b=createWorld({...s,seed:22222});
  assert.equal(a.total,b.total);
  assert.equal(a.bodies[0].r,b.bodies[0].r);
  assert.ok(Math.abs(rotateGap(a,a.rings[0])-rotateGap(b,b.rings[0]))>.25);
  advance(a,1.3);advance(b,1.3);
  assert.ok(Math.hypot(a.bodies[0].x-b.bodies[0].x,a.bodies[0].y-b.bodies[0].y)>20);
  const repeat=createWorld({...s,seed:11111});advance(repeat,1.3);
  assert.deepEqual(a.events,repeat.events);
  assert.deepEqual(a.bodies[0].trail,repeat.bodies[0].trail);
});

test('the finishing sweep physically clears each numbered arc before the deadline',()=>{
  for(const [mode,duration,dense] of [['mass',15,3000],['mass',2,30000],['vortex',5.2,500],['maze',2,120],['escapeRace',2,120]]){
    const s={...sceneSettings(mode),duration,dense,seed:12345,speed:.35};
    const w=createWorld(s,null,false);
    const radiusOf=e=>Math.hypot(e.x-X,e.y-Y);
    let read=0;
    for(let tick=1;tick<=Math.round(duration/STEP);tick++){
      advance(w,tick*STEP);
      for(;read<w.events.length;read++){
        const e=w.events[read];
        if(e.kind!=='break'||!w.finish?.rushing||e.actor!==w.finish.leader.i)continue;
        const b=w.finish.leader, bound=b.r+s.thickness/2;
        const threshold=radiusOf(e)+(w.dense?b.r:-b.r)-s.thickness/2;
        assert.ok(w.rings[e.i].r<=threshold+.001,mode+' crosses the moving arc');
        const direction=Math.atan2(e.y-Y,e.x-X);
        const margin=gapHalf(w,w.rings[e.i])-Math.abs(wrap(direction-rotateGap(w,w.rings[e.i])));
        assert.ok(margin>Math.asin(bound/(w.dense?98-s.thickness-3:w.rings[e.i].r))-.001,
          mode+' physically fits the common opening');
      }
    }
    const last=w.events.find(e=>e.allRingsPassed);
    assert.ok(last&&last.t<duration-.1,mode);
    assert.equal(w.count,w.total,mode);
    const cleared=w.events.filter(e=>e.kind==='break'&&(mode!=='escapeRace'||e.actor===last.actor));
    assert.equal(new Set(cleared.map(e=>e.i)).size,w.total,mode);
  }
});
