import { ringModes, passableModes, patternModes, industrialModes, hue, ringCountRange, byId, defaults } from './catalog.js';
import { createMechanism, stepMechanism } from './mechanisms.js';

export const W=600, H=1066.6666666667, X=300, Y=523, TAU=Math.PI*2, STEP=1/240;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function rng(seed) {
  let a=seed|0;
  return ()=>{a=a+0x6D2B79F5|0; let m=Math.imul(a^a>>>15,1|a); m=m+Math.imul(m^m>>>7,61|m)^m; return ((m^m>>>14)>>>0)/4294967296;};
}
const denseMode=s=>s.mode==='mass'||s.mode==='vortex';
const closedMode=s=>s.mode==='bounce'||s.mode==='shrink';
const arenaMode=s=>closedMode(s)||s.mode==='elimination';
const streakWindow=.46;
// These radii are the collision geometry as well as the drawing geometry.
// Only the ring stack moves after a passage; the ball and its velocity never
// pass through a camera lens or get rescaled with the remaining ring count.
function denseRadius(w,index,scroll=w.ringScroll){
  const n=index-scroll;
  return 98+w.ringSpacing*n+.036*Math.max(0,n)**2;
}
function oldRadius(w,r){return w.dense?denseRadius(w,r.i,w.previousScroll):r.r-(r.radialSpeed||0)*w.contactStep;}
function wallVelocity(w,r){return w.dense?(r.r-oldRadius(w,r))/w.contactStep:r.radialSpeed||0;}

export function signals(s, data, t) {
  const period=60/s.bpm;
  const index=Math.round(t/(data?.hop||.0333));
  return {
    energy:data?.energy?.[index] ?? (s.music==='file'||s.music==='none' ? 0 : Math.exp(-(t%period)*13)),
    band:(i)=>data?.bands?.[index*12+(i%12)] ?? (s.music==='file'||s.music==='none' ? 0 : .45*Math.exp(-((t+i*.017)%period)*8)*(.7+.3*Math.sin(t*9+i*2))),
  };
}
export function endingTimes(s){
  if(!s.finale||!passableModes.has(s.mode))return null;
  const length=Math.min(20,Math.max(s.duration*.55,s.duration-5));
  const start=s.duration-length;
  return {start,aligned:start+length*.25};
}
function easedFraction(t,start,end){
  const p=clamp((t-start)/(end-start),0,1);
  return p*p*(3-2*p);
}
export function createWorld(s,data=null,visual=true) {
  const random=rng(s.seed), effects=rng(s.seed^0x596fc7), mode=s.mode;
  // Keep the original look at the catalog seed. Other seeds get their own
  // orientation and launch angle, separate from the event and particle streams.
  const varied=s.seed!==(byId[mode]?.options.seed??defaults.seed);
  const layout=rng(s.seed^0x4367fa21);
  const orientation=varied?layout()*TAU:0;
  const launchTurn=varied?(layout()-.5)*TAU:0;
  const motionPhase=varied?layout():0;
  const corridorTurn=2.65+(varied?(motionPhase-.5)*.22:0);
  const w={s,data,visual,random,effects,orientation,motionPhase,tick:0,t:0,bodies:[],rings:[],particles:[],flashes:[],events:[],count:0,total:0,next:0,
    lastSound:-1,score:[],winner:-1};
  if (ringModes.has(mode)) {
    const dense=denseMode(s), count=dense?clamp(Math.round(s.dense),ringCountRange.min,ringCountRange.max):arenaMode(s)?1:s.rings;
    const radius=arenaMode(s)?230:dense?98:Math.max(70,233-(count-1)*15);
    const requested=dense?3.25:count>1?(247-radius)/(count-1):1;
    const clearance=dense?s.thickness+.95:2*s.ballSize+s.thickness+2;
    const step=Math.max(requested,clearance);
    const goal=passableModes.has(mode)?clamp(Math.round(s.passable)||count,1,count):count;
    const outer=radius+step*(count-1);
    w.ringSpacing=step;
    w.ending=endingTimes(s);
    if(w.ending){
      const throat=dense&&s.finishAll?radius-s.thickness-3:radius;
      const clearance=Math.asin(Math.min(.99,(s.ballSize+s.thickness/2+1)/throat));
      w.ending.half=Math.max(s.gap*Math.PI/360,clearance+.025);
      w.ending.spread=Math.min(.068,(w.ending.half-clearance)*.75);
      w.ending.turn=Math.min(.21,(w.ending.half-clearance-w.ending.spread)*.65)
        * (s.finaleSpin??100)/100*s.direction;
    }
    if(dense||!closedMode(s)&&outer+2*s.ballSize+s.thickness/2>W/2-21){
      if(!dense&&mode!=='escapeRace')w.camera={x:X,y:Y,zoom:Math.min(1,250/outer)};
      w.arenaRadius=outer+W;
    }
    if(dense){
      w.corridor=clamp(Math.round(s.corridor||40),1,count);
      w.ringScroll=0;w.previousScroll=0;w.contactStep=STEP;
      w.impacts=[];
    }
    w.rings=Array.from({length:count},(_,i)=>{
      const r=radius+i*step, isMaze=mode==='maze';
      const phase=orientation+(isMaze?(i%2?1:-1)*.7+(i%3)*1.35
        :dense?1.50+Math.floor(i/w.corridor)*corridorTurn
          +Math.sin(i*.075+orientation)*.085+Math.sin(i*2.399+s.seed)*.036
        :i===0?-.40:random()*TAU);
      const aperture=s.gap*Math.PI/360;
      const gap=aperture*(dense?1+Math.sin(i*.137)*.12:isMaze?(i%3===0?.92:1.08):1);
      const minimum=s.passable>0&&passableModes.has(mode)?Math.asin(Math.min(.99,(s.ballSize+s.thickness/2+1)/r)):0;
      const half=closedMode(s)||mode==='elimination'&&s.balls===1?0:Math.max(gap,minimum);
      const omega=s.spin*s.direction*(isMaze&&i%2?-1:1)*(dense?1.3:1.20+(i%5)*.13);
      const ring=dense?{i,get r(){return denseRadius(w,i);}}:{i,r};
      const seedPhase=(s.seed%997)*.037;
      const wave=.65*Math.sin(i*.23+seedPhase)+.35*Math.sin(i*1.93+seedPhase);
      return Object.assign(ring,{a:phase,half,omega,dead:false,endOffset:w.ending?wave*w.ending.spread:0});
    });
    w.total=mode==='elimination'?Math.max(0,s.balls-1):count;
    w.goal=mode==='elimination'?w.total:goal;
    w.dense=dense;
    for(let i=0;i<s.balls;i++){
      const start=.60+launchTurn+i*2.399+random()*.10;
      const r=Math.min(s.ballSize, i===0?30:Math.max(9,radius*.13));
      const b=addBody(w,X+Math.cos(start)*Math.min(radius*.35,i*16),Y+Math.sin(start)*Math.min(radius*.35,i*16),r,i);
      b.vx=Math.cos(start)*440*s.speed; b.vy=-Math.sin(start)*440*s.speed;
      b.next=0; b.entered=new Set();b.gates=new Set();
      b.streak=0;
    }
  } else if(industrialModes.has(mode)) {
    createMechanism(w);
  } else if(!patternModes.has(mode)) {
    createField(w);
  }
  return w;
}
export function addBody(w,x,y,r,i=w.bodies.length) {
  const b={x,y,r,i,vx:0,vy:0,on:true,trail:[],hue:hue(w.s,i*6),points:0};
  w.bodies.push(b); return b;
}
export function event(w,kind,x,y,progress=0, strength=1, i=0, actor, allRingsPassed=false) {
  if(kind==='hit') {
    if(w.t-w.lastSound<.055) return;
    w.lastSound=w.t;
  }
  const e={t:w.t,kind,x,y,p:progress,strength:clamp(strength,0,1),i,actor};
  if(allRingsPassed)e.allRingsPassed=true;
  w.events.push(e);
  if(w.visual&&kind!=='note'&&kind!=='gap'){
    if(w.flashes.length>36)w.flashes.shift();
    w.flashes.push({...e,h:hue(w.s,i,w.t)});
  }
}
export function burst(w,x,y,i,n,size=1,actor) {
  if(!w.visual||w.s.particles===0) return;
  const count=Math.round(n*w.s.particles/75);
  if(w.particles.length+count>650) w.particles.splice(0,w.particles.length+count-650);
  for(let j=0;j<count;j++){
    const a=w.effects()*TAU, speed=(40+w.effects()*250)*size, life=(.25+w.effects()*.52);
    w.particles.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,max:life,r:1+w.effects()*3.5,h:hue(w.s,i+j*.15,w.t),actor});
  }
}
function spinTime(w,time){
  const drop=w.data?.drop??w.s.drop;
  return w.dense&&w.s.beatSync&&drop>0?time+.13*easedFraction(time,drop-.28,drop+.28):time;
}
function prepareEnding(w){
  const ending=w.ending;
  if(!ending||ending.angle!==undefined||w.t<ending.start)return;
  const b=w.bodies.find(b=>b.on);
  if(!b)return;
  const dx=b.x-X,dy=b.y-Y;
  const radius=Math.max(1,(w.rings[b.next||w.next]||w.rings.at(-1)).r-b.r);
  // Aim at the next outward intersection of the current flight with the rim.
  const speed2=b.vx*b.vx+b.vy*b.vy;
  const dot=dx*b.vx+dy*b.vy;
  const time=clamp((-dot+Math.sqrt(Math.max(0,dot*dot+speed2*(radius*radius-dx*dx-dy*dy))))/Math.max(1,speed2),0,1);
  ending.angle=Math.atan2(dy+b.vy*time+.5*w.s.gravity*time*time,dx+b.vx*time);
  ending.clock=spinTime(w,ending.start);
}
function finaleDirection(ending,time){
  const elapsed=Math.max(0,time-ending.aligned);
  return ending.angle+ending.turn*easedFraction(elapsed,0,1.3)*Math.sin(elapsed*1.45);
}
export function rotateGap(w,r,time=w.t){
  const ending=w.ending;
  if(!ending||ending.angle===undefined||time<=ending.start)return r.a+r.omega*spinTime(w,time);
  const target=ending.angle+r.endOffset;
  if(time>=ending.aligned)return finaleDirection(ending,time)+r.endOffset;
  const delta=spinTime(w,time)-ending.clock;
  const atStart=r.a+r.omega*ending.clock;
  const blend=easedFraction(time,ending.start,ending.aligned);
  // Unwrap once relative to the initial phase; crossing ±π cannot flip the arc.
  return atStart+(1-blend)*r.omega*delta/(1+delta)+blend*wrap(target-atStart);
}
export function gapHalf(w,r,time=w.t){
  const ending=w.ending;
  if(!ending||time<=ending.start)return r.half;
  if(time>=ending.aligned)return ending.half;
  return r.half+(ending.half-r.half)*easedFraction(time,ending.start,ending.aligned);
}
const goalProgress=(w,count)=>count<=w.goal?count/w.goal:0;
function recordRingPass(w,r,b,count,strength){
  b.streak=w.t-(b.lastPass??-Infinity)<=streakWindow?b.streak+1:1;
  b.lastPass=w.t;
  event(w,'break',b.x,b.y,goalProgress(w,count),strength,r.i,b.i,count===w.total);
}
function breakRing(w,r,b) {
  if(r.dead)return;
  r.dead=true;w.count++;
  while(w.rings[w.next]?.dead)w.next++;
  const major=!w.dense||(w.count-1)%Math.max(1,Math.floor(w.goal/55))===0||w.count===w.goal;
  recordRingPass(w,r,b,w.count,major?1:.28);
  if(!major)return;
  if(w.finish?.rushing){
    if(w.finish.lastBurst===w.tick)return;
    w.finish.lastBurst=w.tick;
  }
  burst(w,b.x,b.y,r.i,w.s.mode==='shatter'?62:26,1.1);
  if(w.s.mode==='shatter')for(let j=0;j<9;j++){
    const a=j*TAU/9+w.t;
    burst(w,X+Math.cos(a)*r.r,Y+Math.sin(a)*r.r,r.i,4,.8);
  }
}
function recoverSpeed(b,target) {
  const speed=Math.hypot(b.vx,b.vy);
  if(speed>target*1.8){b.vx*=target*1.8/speed;b.vy*=target*1.8/speed;}
  if(speed>1&&speed<target*.75){b.vx*=target*.75/speed;b.vy*=target*.75/speed;}
  if(speed<=1){b.vx=target*.7;b.vy=-target*.65;}
}
function setRingSpeed(w,b){
  const age=w.t-(b.lastPass??-Infinity);
  if(age>streakWindow)b.streak=0;
  const pass=(w.s.passBoost??defaults.passBoost)/100*(1-easedFraction(age,0,.36));
  const combo=(w.s.streakBoost??defaults.streakBoost)/100*(1-Math.exp(-Math.max(0,b.streak-1)/14))
    *(1-easedFraction(age,.14,streakWindow));
  const multiplier=1+pass+combo;
  const change=multiplier/(b.passSpeedMultiplier??1);
  // Recalculate a bounded multiplier instead of stacking impulses in dense rings.
  b.vx*=change;b.vy*=change;
  b.passSpeedMultiplier=multiplier;
  recoverSpeed(b,450*w.s.speed*multiplier);
}
function frameRings(w,dt){
  const ball=w.bodies[0], camera=w.camera;
  const x=ball.x-X,y=ball.y-Y;
  const followX=Math.sign(x)*Math.max(0,Math.abs(x)-W*.29/camera.zoom);
  const followY=Math.sign(y)*Math.max(0,Math.abs(y)-H*.30/camera.zoom);
  const weight=1-Math.exp(-dt*14);
  camera.x=clamp(camera.x+(X+followX-camera.x)*weight,ball.x-W*.43/camera.zoom,ball.x+W*.43/camera.zoom);
  camera.y=clamp(camera.y+(Y+followY-camera.y)*weight,ball.y-H*.43/camera.zoom,ball.y+H*.43/camera.zoom);
}
function moveBox(w,b,left=21,right=W-21,top=86,bottom=H-75) {
  let hit=false;
  if(b.x<left+b.r){b.x=left+b.r;if(b.vx<0){b.vx*=-w.s.bounce;hit=true;}}
  if(b.x>right-b.r){b.x=right-b.r;if(b.vx>0){b.vx*=-w.s.bounce;hit=true;}}
  if(b.y<top+b.r){b.y=top+b.r;if(b.vy<0){b.vy*=-w.s.bounce;hit=true;}}
  if(b.y>bottom-b.r){b.y=bottom-b.r;if(b.vy>0){b.vy*=-w.s.bounce;hit=true;}}
  if(hit){
    if(b.streak!==undefined)b.streak=0;
    event(w,'hit',b.x,b.y,0,.5,b.i);
  }
}
function arcContact(w,b,r,before,after,wall) {
  const dx=b.x-X,dy=b.y-Y;
  const d=Math.hypot(dx,dy), angle=Math.atan2(dy,dx), a=rotateGap(w,r,after);
  const half=gapHalf(w,r,after), diff=wrap(angle-a), bound=b.r+wall;
  let nx,ny,penetration,sx=0,sy=0,contact=angle;
  if(Math.abs(diff)>=half){
    const side=!half||before<oldRadius(w,r)?-1:1;
    nx=Math.cos(angle)*side;ny=Math.sin(angle)*side;
    penetration=bound-side*(d-r.r);
    sx=wallVelocity(w,r)*Math.cos(angle);sy=wallVelocity(w,r)*Math.sin(angle);
  }else{
    const side=Math.sign(diff||1), cap=a+side*half;
    contact=cap;
    const cos=Math.cos(cap),sin=Math.sin(cap);
    const px=dx-cos*r.r,py=dy-sin*r.r, len=Math.hypot(px,py);
    if(len>=bound)return;
    nx=len>.00001?px/len:-cos;ny=len>.00001?py/len:-sin;
    penetration=bound-len;
    const previousTime=after-w.contactStep;
    const previousCap=rotateGap(w,r,previousTime)+side*gapHalf(w,r,previousTime);
    const speed=wrap(cap-previousCap)/w.contactStep;
    sx=wallVelocity(w,r)*cos-sin*r.r*speed;
    sy=wallVelocity(w,r)*sin+cos*r.r*speed;
  }
  if(penetration<=0)return;
  b.x+=nx*(penetration+.002);b.y+=ny*(penetration+.002);
  const relative=(b.vx-sx)*nx+(b.vy-sy)*ny;
  if(relative>=-1)return;
  b.streak=0;
  const incomingSpeed=Math.hypot(b.vx,b.vy);
  const impulse=(1+w.s.bounce)*relative;
  b.vx-=impulse*nx;b.vy-=impulse*ny;
  // The motor feeding the dense stack cannot add unbounded energy to a marble.
  // Keep the reflected direction, limiting its speed to the incoming speed.
  if(w.dense){
    const reflected=Math.hypot(b.vx,b.vy);
    if(reflected>incomingSpeed){b.vx*=incomingSpeed/reflected;b.vy*=incomingSpeed/reflected;}
  }
  event(w,'hit',b.x,b.y,0,Math.abs(relative)/520,r.i,b.i);
  if(w.visual&&w.dense&&relative<-45){
    const last=w.impacts.at(-1);
    if(!last||w.t-last.t>.074||Math.abs(wrap(contact-last.angle))>.37){
      if(w.impacts.length===12)w.impacts.shift();
      w.impacts.push({t:w.t,r:r.r,angle:contact,strength:clamp(-relative/620,.24,1),seed:w.tick*31+r.i});
    }
  }
  if(w.s.mode==='shrink'&&w.t-(r.lastShrink||-1)>.13){
    r.lastShrink=w.t;
    r.target=Math.max(w.minRadius,r.r*.967);
    if(r.target<r.r)burst(w,b.x,b.y,r.i,12,.65,b.i);
  }
}
function candidates(w,b,before,after,clearance){
  // The live stack remains ordered. Nearby arcs can overlap the ball at the
  // same time, even when the ball has yet to fully clear the inner one.
  const start=w.s.mode==='escapeRace'?b.next:w.next;
  const near=Math.min(before,after)-clearance, far=Math.max(before,after)+clearance;
  const find=(distance,inclusive)=>{
    let left=start,right=w.rings.length;
    while(left<right){
      const mid=(left+right)>>>1, r=w.rings[mid].r;
      if(r<distance||inclusive&&r===distance)left=mid+1;
      else right=mid;
    }
    return left;
  };
  return [find(near,false),find(far,true)-1];
}
function passRaceRing(w,r,b){
  b.next++;
  recordRingPass(w,r,b,b.next,1);
  if(b.next===w.goal&&w.winner<0)w.winner=b.i;
  w.count=Math.max(w.count,b.next);
  burst(w,b.x,b.y,b.i*7,18,1,b.i);
}
function processGaps(w,b,first,last,before,after,wall,time) {
  const {mode}=w.s, race=mode==='escapeRace', bound=b.r+wall;
  const angle=Math.atan2(b.y-Y,b.x-X);
  for(let i=first;i<=last;i++){
    const r=w.rings[i];
    const half=gapHalf(w,r,time);
    if(!half||r.dead||race&&i<b.next)continue;
    const previous=oldRadius(w,r), outward=after-r.r>before-previous;
    if(after<r.r-bound-.015){
      b.gates.delete(i);b.entered.delete(i);
      continue;
    }
    const distance=Math.abs(wrap(angle-rotateGap(w,r,time))), edge=half-distance;
    const capDistance=Math.hypot(after-r.r,2*Math.sqrt(after*r.r)*Math.sin(edge/2));
    const crossing=outward&&before<=previous&&after>=r.r&&edge>0&&capDistance>=bound-.006;
    const fits=edge>Math.asin(Math.min(1,bound/r.r));
    if(outward&&(crossing||fits)&&!b.gates.has(i)){
      b.gates.add(i);
      const progress=goalProgress(w,mode==='elimination'?w.count+1:i+1);
      event(w,'gap',b.x,b.y,progress,1,i,b.i);
    }
    // Adjacent dense walls can sit closer than a ball diameter. Shatter an open
    // arc once the leading surface passes its outer face and the ball fits the
    // opening. The next solid arc remains a collider for the same substep.
    if(w.dense&&outward&&fits&&after+b.r>=r.r+wall&&b.gates.has(i)){
      b.gates.delete(i);b.entered.delete(i);
      breakRing(w,r,b);
      continue;
    }
    if(crossing)b.entered.add(i);
    if(after<r.r+bound||!b.entered.has(i)||!outward||race&&i!==b.next)continue;
    b.gates.delete(i);b.entered.delete(i);
    if(mode==='elimination'){
      b.on=false;w.count++;
      event(w,'break',b.x,b.y,goalProgress(w,w.count),1,b.i,b.i);
      burst(w,b.x,b.y,b.i*7,32,1,b.i);
      if(w.count===w.total){
        r.half=0;
        w.winner=w.bodies.find(ball=>ball.on).i;
      }
      return;
    }
    if(race)passRaceRing(w,r,b);
    else breakRing(w,r,b);
  }
}
function startFinish(w,race,wall){
  if(!w.s.finishAll||!w.ending||w.ending.angle===undefined)return null;
  const start=Math.max(w.ending.aligned,w.s.duration-Math.min(6,w.s.duration*.52));
  if(w.t<start)return null;
  const leader=w.bodies.reduce((best,b)=>b.on&&(!best||race&&b.next>best.next)?b:best,null);
  const first=w.rings[race?leader?.next:w.next];
  if(!leader||!first)return null;
  const end=w.s.duration-Math.min(.50,w.s.duration*.12);
  const lead=Math.min(.44,(end-start)*.26);
  const bound=leader.r+wall;
  const entryRadius=Math.min(w.dense?110:Infinity,first.r-bound-2);
  const exitRadius=w.dense?entryRadius+65:w.rings.at(-1).r+bound+3;
  return w.finish={leader,x:leader.x,y:leader.y,clock:w.t,entryRadius,exitRadius,approachEnd:start+lead,
    end,scroll:w.ringScroll};
}
function stepFinish(w,dt,race,wall){
  const f=w.finish||startFinish(w,race,wall);
  if(!f||f.done)return null;
  const b=f.leader, direction=finaleDirection(w.ending,w.t);
  const prevX=b.x,prevY=b.y;
  if(w.t<f.approachEnd){
    // Approach from the inside before starting the outward sweep.
    const blend=easedFraction(w.t,f.clock,Math.max(f.clock+STEP,f.approachEnd));
    b.x=f.x+(X+Math.cos(direction)*f.entryRadius-f.x)*blend;
    b.y=f.y+(Y+Math.sin(direction)*f.entryRadius-f.y)*blend;
  }else{
    f.rushing=true;
    const t=clamp((w.t-f.approachEnd)/(f.end-f.approachEnd),0,1);
    const progress=t*(.16+.84*t);
    const radius=f.entryRadius+(f.exitRadius-f.entryRadius)*progress;
    b.x=X+Math.cos(direction)*radius;
    b.y=Y+Math.sin(direction)*radius;
    if(w.dense){
      w.ringScroll=f.scroll+(w.total-f.scroll)*progress;
      w.previousScroll=w.ringScroll;
    }
    // The runner stays centered in the common opening. Sweep all crossed
    // radii, even when several arcs go by within a single simulation tick.
    const clearedRadius=radius+(w.dense?b.r:-b.r)-wall;
    let ring;
    while((ring=w.rings[race?b.next:w.next])&&ring.r<=clearedRadius){
      b.gates.delete(ring.i);b.entered.delete(ring.i);
      if(race)passRaceRing(w,ring,b);
      else breakRing(w,ring,b);
    }
    if(t===1){f.done=true;f.rushing=false;}
  }
  b.vx=(b.x-prevX)/dt;b.vy=(b.y-prevY)/dt;
  return b;
}
function stepRings(w,dt) {
  prepareEnding(w);
  const {s}=w, race=s.mode==='escapeRace', wall=s.thickness/2;
  const runner=stepFinish(w,dt,race,wall);
  if(s.mode==='shrink'){
    const r=w.rings[0], old=r.r;
    w.minRadius=Math.max(48,Math.max(...w.bodies.map(b=>b.r))*2.5+wall);
    if(r.target!==undefined)r.r+=(r.target-r.r)*(1-Math.exp(-dt*14));
    r.radialSpeed=(r.r-old)/dt;
  }
  let scrollSpeed=0;
  if(w.dense&&!runner){
    const lag=Math.max(0,w.next-w.ringScroll);
    // Bounded, continuous inward travel. No snapped radii, ball repositioning
    // or count-dependent slowdown after a burst of passages.
    const spacing=w.ringSpacing+.072*lag;
    scrollSpeed=Math.min(lag*32,Math.max(800,900*s.speed)/spacing);
  }
  const free=w.bodies.filter(b=>b.on&&b!==runner);
  for(const b of free)setRingSpeed(w,b);
  const fastest=Math.max(0,...free.map(b=>Math.hypot(b.vx,b.vy)));
  const reach=Math.max(98,...free.map(b=>Math.hypot(b.x-X,b.y-Y)+b.r));
  const startRadius=w.dense?denseRadius(w,w.next):0;
  const endRadius=w.dense?denseRadius(w,w.next,Math.min(w.next,w.ringScroll+scrollSpeed*dt)):0;
  const surface=(startRadius-endRadius)/dt+reach*Math.abs(s.spin)*1.8;
  const sub=Math.ceil(Math.max(1,(fastest+surface)*dt/Math.min(w.ringSpacing*.35,Math.max(1,w.s.ballSize*.3))));
  const h=dt/sub;w.contactStep=h;
  for(let k=0;k<sub;k++){
    if(w.dense&&!runner){w.previousScroll=w.ringScroll;w.ringScroll=Math.max(w.ringScroll,Math.min(w.next,w.ringScroll+scrollSpeed*h));}
    for(const b of free){
      if(!b.on)continue;
      const oldD=Math.hypot(b.x-X,b.y-Y), time=w.t-dt+h*(k+1);
      b.vy+=s.gravity*h;b.x+=b.vx*h;b.y+=b.vy*h;
      if(w.dense&&scrollSpeed>0){
        // In the dense template the moving stack carries an outgoing marble.
        // Integrate that inward transport at each substep, never relocate the
        // ball on a break event. On a rebound it leaves the flow immediately.
        const dx=b.x-X,dy=b.y-Y, distance=Math.hypot(dx,dy);
        if(dx*b.vx+dy*b.vy>0&&distance>80){
          const n=Math.max(0,(Math.sqrt(w.ringSpacing*w.ringSpacing+.144*Math.max(0,distance-98))-w.ringSpacing)/.072);
          const carriedRing=w.previousScroll+n;
          const wallTravel=denseRadius(w,carriedRing,w.previousScroll)-denseRadius(w,carriedRing);
          const drift=wallTravel*clamp((distance-80)/18,0,1);
          const scale=Math.max(0,distance-drift)/distance;
          b.x=X+dx*scale;b.y=Y+dy*scale;
        }
      }
      let d=Math.hypot(b.x-X,b.y-Y);
      const travel=Math.abs(d-oldD)+surface*h+.025, bound=b.r+wall;
      const [first,last]=candidates(w,b,oldD,d,bound+travel);
      for(let i=first;i<=last;i++){
        const r=w.rings[i];
        if(!r.dead)arcContact(w,b,r,oldD,time,wall);
      }
      d=Math.hypot(b.x-X,b.y-Y);
      processGaps(w,b,first,last,oldD,d,wall,time);
      const extent=w.dense&&w.next===w.rings.length?0:w.arenaRadius;
      if(b.on&&extent)moveBox(w,b,X-extent,X+extent,Y-extent,Y+extent);
      else if(b.on)moveBox(w,b);
    }
  }
  if(!race)for(let i=0;i<free.length;i++)for(let j=i+1;j<free.length;j++)ballsContact(w,free[i],free[j]);
  if(w.visual&&w.dense&&w.impacts.length&&w.t-w.impacts[0].t>.36)w.impacts.shift();
  if(w.camera&&w.visual)frameRings(w,dt);
}
export function circleContact(w,b,x,y,r,dt=0) {
  const dx=b.x-x,dy=b.y-y,l=Math.hypot(dx,dy),sum=b.r+r;
  if(l>=sum)return false;
  const nx=l>.001?dx/l:0,ny=l>.001?dy/l:-1;
  b.x=x+nx*(sum+.015);b.y=y+ny*(sum+.015);
  const v=b.vx*nx+b.vy*ny;
  if(v>=0)return false;
  b.vx-=(1+w.s.bounce)*v*nx;b.vy-=(1+w.s.bounce)*v*ny;
  if(Math.abs(v)>18)event(w,'hit',b.x,b.y,0,Math.abs(v)/460,b.i);
  return true;
}
function ballsContact(w,a,b,merge=false){
  if(!a.on||!b.on)return;
  const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy),r=a.r+b.r;
  if(l>=r)return;
  if(merge&&a.level===b.level){
    const m1=a.r*a.r,m2=b.r*b.r;
    a.x=(a.x*m1+b.x*m2)/(m1+m2);a.y=(a.y*m1+b.y*m2)/(m1+m2);
    a.vx=(a.vx+b.vx)*.50;a.vy=(a.vy+b.vy)*.50-82;
    a.r=Math.min(89,Math.sqrt(m1+m2));a.level++;b.on=false;b.consumed=true;
    w.count++;event(w,'break',a.x,a.y,w.count/w.total,1,a.level*6);burst(w,a.x,a.y,a.level*6,35);
    return;
  }
  const nx=l>.001?dx/l:1,ny=l>.001?dy/l:0;
  const overlap=(r-l+.02)*.5;
  a.x-=nx*overlap;a.y-=ny*overlap;b.x+=nx*overlap;b.y+=ny*overlap;
  const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(v>=0)return;
  const impulse=-(1+w.s.bounce)*v*.5;
  a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;
  if(-v>40)event(w,'hit',(a.x+b.x)/2,(a.y+b.y)/2,0,-v/600,a.i);
}
const threadModes=new Set(['thread','royale','photo','triangle']);
function createField(w){
  const {s,random:r}=w,mode=s.mode;
  w.pegs=[];w.bins=Array.from({length:13},()=>0);
  if(['plinko','race','score'].includes(mode))for(let row=0;row<11;row++){
    if(mode==='race'&&row%3===2)continue;
    for(let j=0;j<10;j++){
      const x=67+j*50+(row%2)*24;if(x>551)continue;
      w.pegs.push({x,y:245+row*50,r:6+(mode==='race'?row%3:0)});
    }
  }
  if(mode==='sand'){
    w.sand=new Int16Array(120*164);w.sand.fill(-1);
    for(let y=0;y<164;y++)for(let x=0;x<120;x++){
      if(Math.hypot(x-48,y-53)<11||Math.hypot(x-75,y-86)<13||Math.abs(y-(117+.36*(x-60)))<2&&Math.abs(x-60)<29)w.sand[y*120+x]=-2;
    }
    return;
  }
  if(mode==='war'){w.grid=new Uint8Array(18*22);for(let i=0;i<w.grid.length;i++)w.grid[i]=i%18<9?0:1;}
  const count=mode==='plinko'?Math.max(64,s.balls*8):mode==='sort'?Math.max(34,s.balls*5):s.balls;
  w.total=mode==='fusion'?count-1:threadModes.has(mode)||mode==='battle'?count-1:0;
  for(let i=0;i<count;i++){
    let b=addBody(w,X+(r()-.5)*230,Y+(r()-.5)*205,mode==='plinko'?6:mode==='sort'?9:s.ballSize,i);
    b.vx=(r()-.5)*520*s.speed;b.vy=(r()-.52)*580*s.speed;
    if(['plinko','race','score','sort','fusion'].includes(mode)){
      b.x=mode==='race'?64+i*47:X+(r()-.5)*(mode==='plinko'?86:165);
      b.y=mode==='score'?175+i*9:160;
      b.start=i*(mode==='plinko'?.135:mode==='sort'?.22:mode==='fusion'?.26:.055);
      b.on=i===0||mode==='score'; b.level=0; b.vy=30; b.vx=(r()-.50)*90;
    }
    if(threadModes.has(mode)){
      const a=(i/count)*TAU-Math.PI/2;
      b.ax=X+Math.cos(a)*232;b.ay=Y+Math.sin(a)*232;
      b.x=X+Math.cos(a)*135;b.y=Y+Math.sin(a)*135;
      b.vx=(-Math.sin(a)*(250+r()*218)+(r()-.5)*170)*s.speed;b.vy=(Math.cos(a)*(270+r()*177)+(r()-.5)*240)*s.speed;
      b.length=440;
    }
  }
}
function cutThreads(w){
  for(const a of w.bodies)for(const b of w.bodies){
    if(a===b||!a.on||!b.on||a.cut||b.cut||w.t<.55)continue;
    const dx=b.x-b.ax,dy=b.y-b.ay;
    const along=clamp(((a.x-b.ax)*dx+(a.y-b.ay)*dy)/(dx*dx+dy*dy||1),0,.91);
    if(along<.09)continue;
    if(Math.hypot(a.x-b.ax-dx*along,a.y-b.ay-dy*along)<a.r*.76){
      b.cut=w.t;w.count++;
      event(w,'break',a.x,a.y,w.count/Math.max(1,w.total),1,b.i*7);burst(w,a.x,a.y,b.i*7,42);
      const active=w.bodies.filter(b=>!b.cut);
      if(active.length===1)w.winner=active[0].i;
    }
  }
}
function updateSand(w) {
  const sand=w.sand;
  for(let y=162;y>=0;y--)for(let k=0;k<120;k++){
    const x=w.tick%16<8?k:119-k, i=y*120+x, color=sand[i];
    if(color<0)continue;
    const dir=(w.tick+x+y)%2===0?1:-1;
    for(const d of [0,dir,-dir]){
      if(x+d<0||x+d>=120)continue;
      const next=i+120+d;
      if(sand[next]===-1){sand[next]=color;sand[i]=-1;break;}
    }
  }
  for(let j=0;j<Math.min(50,12+w.s.balls*2);j++){
    const i=43+(w.random()*35|0);
    if(sand[i]===-1)sand[i]=Math.floor(w.t*13)%360;
  }
  if(w.tick%240===0)event(w,'hit',X,208,0,.38,w.tick/240);
}
function stepField(w,dt){
  const {s}=w, mode=s.mode, threads=threadModes.has(mode);
  if(mode==='sand'){if(w.tick%8===0)updateSand(w);return;}
  for(const b of w.bodies){
    if(!b.on&&!b.consumed&&b.start!==undefined&&w.t>=b.start)b.on=true;
    if(!b.on)continue;
    const oldY=b.y;
    b.vy+=(mode==='war'?0:mode==='battle'?s.gravity*.04:s.gravity)*dt;
    recoverSpeed(b,(mode==='score'?500:mode==='race'?500:mode==='plinko'?345:threads?415:360)*s.speed);
    b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(mode==='sort'){
      if(b.y>465){
        const target=103+(b.i%5)*98;
        b.vx=(target-b.x)*5.5*clamp((b.y-465)/48,0,1);
        b.vy=Math.max(b.vy,340);
      }
      if(b.y>891-w.bins[b.i%5]*9){
        b.y=891-w.bins[b.i%5]*9;b.x=103+(b.i%5)*98;
        b.on=false;b.consumed=true;w.bins[b.i%5]++;w.count++;
        event(w,'hit',b.x,b.y,0,.65,b.i);burst(w,b.x,b.y,b.i*6,8);
      }
      continue;
    }
    if(threads){
      if(b.cut){if(b.y>H+80)b.on=false;continue;}
      const dx=b.x-b.ax,dy=b.y-b.ay,d=Math.hypot(dx,dy);
      if(d>b.length){
        const nx=dx/d,ny=dy/d,dot=b.vx*nx+b.vy*ny;
        b.x=b.ax+nx*b.length;b.y=b.ay+ny*b.length;
        if(dot>0){b.vx-=1.26*dot*nx;b.vy-=1.26*dot*ny;event(w,'hit',b.x,b.y,0,.55,b.i);}
      }
    }
    if(mode==='battle'){
      const d=Math.hypot(b.x-X,b.y-Y), r=clamp(255-w.t/w.s.duration*244,18,255);
      if(d+b.r>r&&w.bodies.filter(x=>x.on).length>1){
        b.on=false;w.count++;
        event(w,'break',b.x,b.y,w.count/Math.max(1,w.total),1,b.i*7);burst(w,b.x,b.y,b.i*7,24);continue;
      }
      if(w.count>=w.total){w.winner=b.i;moveBox(w,b);}
      continue;
    }
    if(mode==='war'){
      const row=clamp(Math.floor((b.y-203)/30),0,21), col=clamp(Math.floor((b.x-30)/30),0,17);
      const index=row*18+col,team=b.i%2;
      if(w.grid[index]!==team){w.grid[index]=team;b.points++;event(w,'hit',b.x,b.y,0,.28,b.i);}
      moveBox(w,b,30,570,203,863);continue;
    }
    for(const p of w.pegs){
      if(Math.abs(p.y-b.y)>25)continue;
      if(circleContact(w,b,p.x,p.y,p.r)&&mode==='score'){
        b.points=Math.min(100,b.points+1);
        if(b.points===100&&w.winner<0){w.winner=b.i;event(w,'break',b.x,b.y,1,1,b.i);}
      }
    }
    if(mode==='race'||mode==='plinko'){
      if(b.y>=903){
        b.on=false;b.consumed=true;
        const bin=clamp(Math.floor((b.x-38)/40),0,12);
        w.bins[bin]++;w.count++;
        if(mode==='race'&&w.winner<0){w.winner=b.i;event(w,'break',b.x,b.y,1,1,b.i);}
        if(mode==='plinko')event(w,'hit',b.x,b.y,0,.58,b.i);
        continue;
      }
    }
    if(mode==='fusion'&&oldY<893-b.r&&b.y>=893-b.r)b.vx+=(X-b.x)*1.3;
    moveBox(w,b,38,W-38,145,mode==='fusion'?893:mode==='score'?875:H-75);
  }
  if(['fusion','score','race','plinko'].includes(mode)||threads){
    for(let i=0;i<w.bodies.length;i++)for(let j=i+1;j<w.bodies.length;j++)ballsContact(w,w.bodies[i],w.bodies[j],mode==='fusion');
  }
  if(threads)cutThreads(w);
}
function stepPattern(w){
  const {s}=w, t=w.t, period=60/s.bpm;
  if(s.mode==='poly'){
    for(let i=0;i<s.balls;i++){
      const step=period*6/(i+3);
      const phase=w.orientation/TAU;
      if(Math.floor(t/step+phase)>Math.floor((t-STEP)/step+phase))event(w,'note',X,Y,0,.7,i);
    }
  }else if(s.mode==='spiro'){
    if(Math.floor(t/(period/2))>Math.floor((t-STEP)/(period/2)))event(w,'note',X,Y,0,.45,Math.floor(t/(period/2))%8);
  }else if(s.mode==='machine'||s.mode==='piano'){
    for(const n of patternNotes(w,t-STEP,t+1e-7))event(w,'note',X,Y,0,n.strength,n.pitch);
  }
}
export function patternNotes(w,from,to){
  if(w.data?.notes?.length){
    const notes=w.data.notes;
    let low=0,high=notes.length;
    while(low<high){const mid=(low+high)>>1;if(notes[mid].t<=from)low=mid+1;else high=mid;}
    const result=[];
    for(let i=low;i<notes.length&&notes[i].t<=to;i++)result.push(notes[i]);
    return result;
  }
  if(w.s.music==='file'||w.s.music==='none')return [];
  const period=30/w.s.bpm, melody=[0,7,3,10,12,7,5,3,0,10,3,7,15,12,7,5], out=[];
  for(let k=Math.max(0,Math.floor(from/period)+1);k*period<=to;k++)out.push({t:k*period,pitch:melody[k%melody.length],strength:.8});
  return out;
}
export function advance(w,to){
  const target=Math.round(to/STEP);
  while(w.tick<target){
    w.tick++;w.t=w.tick*STEP;
    if(ringModes.has(w.s.mode))stepRings(w,STEP);
    else if(patternModes.has(w.s.mode))stepPattern(w);
    else if(industrialModes.has(w.s.mode))stepMechanism(w,STEP);
    else stepField(w,STEP);
    if(!w.visual)continue;
    if(w.tick%4===0)for(const b of w.bodies){
      if(!b.on)continue;
      b.trail.push([b.x,b.y]);if(b.trail.length>25)b.trail.shift();
    }
    for(const p of w.particles){p.x+=p.vx*STEP;p.y+=p.vy*STEP;p.vy+=112*STEP;p.life-=STEP;}
    if(w.tick%16===0){
      w.particles=w.particles.filter(p=>p.life>0);
      w.flashes=w.flashes.filter(p=>w.t-p.t<(p.kind==='ghost'?1.3:.68));
    }
  }
}
export function simulate(s,data){
  const world=createWorld(s,data,false);advance(world,s.duration);
  return world.events;
}
