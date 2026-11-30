import { W,H,X,Y,TAU,clamp,rng,rotateGap,gapHalf,signals,patternNotes } from './physics.js';
import { hue,palettes,ringModes,patternModes,industrialModes } from './catalog.js';
import { machinery } from './mechanisms.js';

const ink=(h,l=65,a=1)=>'hsla('+h+',91%,'+l+'%,'+a+')';
const point=(g,x,y,r)=>{g.beginPath();g.arc(x,y,Math.max(.05,r),0,TAU);};
const arc=(g,x,y,r,a,b)=>{g.beginPath();g.arc(x,y,Math.max(.05,r),a,b);};
const line=(g,ax,ay,bx,by)=>{g.beginPath();g.moveTo(ax,ay);g.lineTo(bx,by);g.stroke();};
const stars=Array.from({length:128},()=>0);
const r=rng(12367);
for(let i=0;i<stars.length;i++)stars[i]=[r()*W,r()*H,r(),r()];
const cover=(g,image,w,h)=>{const scale=Math.max(w/image.width,h/image.height);g.drawImage(image,(w-image.width*scale)/2,(h-image.height*scale)/2,image.width*scale,image.height*scale);};
function paintBackground(g,w,assets){
  const {s,t}=w, palette=palettes[s.palette]||palettes.Ultraviolet;
  g.fillStyle=s.background;g.fillRect(0,0,W,H);
  if(assets.background){cover(g,assets.background,W,H);g.fillStyle='#02020755';g.fillRect(0,0,W,H);}
  else{
    const glow=g.createRadialGradient(X,Y,25,X,Y,520);
    const intensity=s.mode==='mass'?.085:.30;
    glow.addColorStop(0,ink(palette[0],25,intensity));glow.addColorStop(.52,ink(palette[0],21,intensity*.5));glow.addColorStop(1,'#02020776');
    g.fillStyle=glow;g.fillRect(0,0,W,H);
  }
  if(!s.stars)return;
  for(const [x,y,size,phase] of stars){
    g.fillStyle=ink(palette[0]+32,84,(.12+size*.41)*(.69+.31*Math.sin(t*2+phase*TAU)));
    g.fillRect(x,y,1+size*1.75,1+size*1.75);
  }
}
function material(g,b,r,s,beat){
  const h=hue(s,b.i*7,b.spin||0), material=s.material;
  if(material==='flat')return ink(h,69);
  const x=b.x,y=b.y;
  const spherical=g.createRadialGradient(x-r*.32,y-r*.38,r*.03,x,y,r);
  if(material==='chrome'){
    spherical.addColorStop(0,'#fff');spherical.addColorStop(.35,ink(h,79));spherical.addColorStop(.47,'#f7f8ff');
    spherical.addColorStop(.53,'#272039');spherical.addColorStop(.84,ink(h,72));spherical.addColorStop(1,'#1d1628');
  }else if(material==='matte'){
    spherical.addColorStop(0,ink(h,79));spherical.addColorStop(1,ink(h,48));
  }else{
    spherical.addColorStop(0,'#ffffff');spherical.addColorStop(.32,ink(h,90));spherical.addColorStop(.70,ink(h,65));spherical.addColorStop(1,ink(h,38));
  }
  return spherical;
}
function balls(g,w,beat,assets,actor){
  const {s,t}=w;
  for(const b of actor?[actor]:w.bodies){
    if(!b.on)continue;
    const h=hue(s,b.i*8,t*.36), r=b.r;
    if(s.trail&&b.trail.length>1){
      const len=Math.min(b.trail.length,Math.max(2,Math.round(s.trail/4)));
      const from=b.trail.length-len;
      for(let j=from;j<b.trail.length;j++){
        const [x,y]=b.trail[j], f=(j-from+1)/len;
        g.fillStyle=ink(h,65,f*f*f*.4);point(g,x,y,r*(.18+.73*f));g.fill();
      }
    }
    if(s.blur){
      const intensity=s.blur*.00025;
      for(let j=4;j>0;j--){
        g.fillStyle=ink(h,72,.13*(5-j));point(g,b.x-b.vx*intensity*j,b.y-b.vy*intensity*j,r*(1-j*.10));g.fill();
      }
    }
    if(s.rgb){g.fillStyle='#ff1b7777';point(g,b.x-r*.42,b.y,r*1.07);g.fill();g.fillStyle='#27e7ff85';point(g,b.x+r*.42,b.y,r);g.fill();}
    if(s.glow){
      const aura=g.createRadialGradient(b.x,b.y,r*.4,b.x,b.y,r*(1.4+s.glow/60));
      aura.addColorStop(0,ink(h,67,.44+s.glow/230));aura.addColorStop(1,ink(h,65,0));
      g.fillStyle=aura;point(g,b.x,b.y,r*(1.4+s.glow/60));g.fill();
    }
    g.fillStyle=material(g,{...b,spin:t*.36},r,s,beat);point(g,b.x,b.y,r);g.fill();
    const image=assets.photos?.[b.i%assets.photos.length];
    if(image&&(s.mode==='photo'||s.mode==='fusion'||['thread','royale'].includes(s.mode))){
      g.save();g.clip();g.translate(b.x-r,b.y-r);cover(g,image,2*r,2*r);g.restore();
      g.strokeStyle=ink(h,77);g.lineWidth=2;g.stroke();
    }
    const name=(s.names||'').split(',')[b.i]?.trim();
    if(name&&!actor){
      g.font='600 15px Inter, system-ui';g.fillStyle='#fff';g.textAlign='center';g.textBaseline='bottom';
      g.fillText(name,b.x,b.y-r-6,115);
    }
  }
}
function drawRingStack(g,w,view,actor) {
  const {s,t}=w, {x,y,width,height}=view;
  const pad=s.thickness/2+(s.glow?10:2);
  const dx=x-X,dy=y-Y,halfW=width/2+pad,halfH=height/2+pad;
  const near=Math.hypot(Math.max(0,Math.abs(dx)-halfW),Math.max(0,Math.abs(dy)-halfH));
  const far=Math.hypot(Math.abs(dx)+halfW,Math.abs(dy)+halfH);
  const first=actor?.next??w.next;
  const distance=Math.hypot(dx,dy), viewportRadius=Math.hypot(halfW,halfH);
  const angle=Math.atan2(dy,dx), cone=distance>viewportRadius?Math.asin(viewportRadius/distance):Math.PI;
  g.lineCap='round';
  for(let i=first;i<w.rings.length;i++){
    const ring=w.rings[i];
    if(ring.r>far)break;
    if(ring.dead||ring.r<near)continue;
    const a=rotateGap(w,ring), half=gapHalf(w,ring), start=a+half, end=a+TAU-half;
    const color=hue(s,i,t*.2);
    g.beginPath();
    if(cone===Math.PI)g.arc(X,Y,ring.r,start,end);
    else{
      const mid=start+((angle-start)%TAU+TAU)%TAU;
      for(const center of [mid-TAU,mid,mid+TAU]){
        const from=Math.max(start,center-cone),to=Math.min(end,center+cone);
        if(to<=from)continue;
        g.moveTo(X+Math.cos(from)*ring.r,Y+Math.sin(from)*ring.r);
        g.arc(X,Y,ring.r,from,to);
      }
    }
    if(s.glow){
      g.lineWidth=s.thickness+4;g.strokeStyle=ink(color,57,s.glow*.0025);g.stroke();
    }
    const active=actor?.next??w.next;
    g.lineWidth=s.thickness;
    g.strokeStyle=ink(color,i===active?83:62+i%5*3,.93);
    g.stroke();
  }
}
function drawRingRace(g,w,meter,assets,thumbnail){
  const n=w.bodies.length, cols=Math.min(n,Math.ceil(Math.sqrt(n*W/H))), rows=Math.ceil(n/cols);
  const margin=24, top=w.s.title.trim()?152:82;
  const cellWidth=(W-2*margin)/cols, cellHeight=(H-top-88)/rows;
  const arena=w.rings.at(-1).r+20;
  const scale=Math.min((cellWidth-15)/(arena*2),(cellHeight-37)/(arena*2));
  for(const b of w.bodies){
    const x=margin+b.i%cols*cellWidth,y=top+Math.floor(b.i/cols)*cellHeight;
    const centerX=x+cellWidth/2,centerY=y+(cellHeight-28)/2;
    g.save();
    g.beginPath();g.roundRect(x+5,y+4,cellWidth-10,cellHeight-8,11);g.clip();
    g.fillStyle='#15102382';g.fillRect(x,y,cellWidth,cellHeight);
    g.save();g.translate(centerX,centerY);g.scale(scale,scale);g.translate(-X,-Y);
    drawRingStack(g,w,{x:X,y:Y,width:cellWidth/scale,height:(cellHeight-30)/scale},b);
    balls(g,w,meter.energy,assets,b);effects(g,w,b.i);
    g.restore();
    if(!thumbnail){
      const name=w.s.names.split(',')[b.i]?.trim()||'Шар '+(b.i+1);
      g.font='600 15px Inter, system-ui';g.fillStyle=ink(hue(w.s,b.i*8),82);
      g.textAlign='center';g.textBaseline='middle';
      const label=name+(w.s.counter?' · '+Math.max(0,w.goal-b.next):'');
      g.fillText(label,centerX,y+cellHeight-17,cellWidth-18);
    }
    g.restore();
  }
}
const denseCenterY=H*.535;
const densePoint=(x,y)=>({x,y:y-Y+denseCenterY});
function drawDenseRings(g,w){
  const {s,t}=w, palette=palettes[s.palette]||palettes.Laser;
  const tint=s.mode==='mass'&&s.palette==='Laser'?27+14.1*t:palette[0]+6*t;
  const far=Math.hypot(W/2,Math.max(denseCenterY,H-denseCenterY))+12;
  g.lineCap='round';
  for(let i=w.next;i<w.rings.length;i++){
    const ring=w.rings[i], r=ring.r;
    if(r>far)break;
    if(ring.dead)continue;
    const a=rotateGap(w,ring), color=s.rainbow?hue(s,i,t):tint+i*(s.mode==='vortex'?.49:.058);
    const width=s.thickness;
    const half=gapHalf(w,ring);
    arc(g,X,denseCenterY,r,a+half,a+TAU-half);
    if(s.glow){
      g.lineWidth=width+2.2;g.strokeStyle=ink(color,68,s.glow*.0010);g.stroke();
    }
    g.lineWidth=width;
    g.strokeStyle='hsla('+color+',52%,'+(i===w.next?94:87+i%4)+ '%,.94)';
    g.stroke();
  }
}
function denseGauge(g,w){
  g.save();
  g.font='850 49px Inter, system-ui';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#dad5e46d';
  g.fillText(Math.max(0,w.goal-w.count).toLocaleString('en-US'),X,denseCenterY);
  g.restore();
}
function drawDenseBodies(g,w){
  const {s}=w;
  for(const b of w.bodies){
    if(!b.on)continue;
    const p=densePoint(b.x,b.y);
    if(p.x<-150||p.x>W+150||p.y<-150||p.y>H+150)continue;
    const core=b.r, white=b.i===0?'#fffaff':ink(hue(s,b.i*8,w.t*.4),87);
    if(s.trail&&b.trail.length>1){
      const count=Math.min(b.trail.length,Math.max(2,Math.round(s.trail*.17)));
      const history=b.trail.slice(-count);
      history.push([b.x,b.y]);
      g.fillStyle=white;
      for(let i=1;i<history.length;i++){
        const [ax,ay]=history[i-1], [bx,by]=history[i];
        const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
        if(len<.01)continue;
        const nx=-dy/len,ny=dx/len,from=(i-1)/count,to=i/count;
        const ra=core*.8*from,rb=core*.8*to,offset=denseCenterY-Y;
        g.globalAlpha=.49*to;
        g.beginPath();
        g.moveTo(ax+nx*ra,ay+offset+ny*ra);
        g.lineTo(bx+nx*rb,by+offset+ny*rb);
        g.lineTo(bx-nx*rb,by+offset-ny*rb);
        g.lineTo(ax-nx*ra,ay+offset-ny*ra);
        g.closePath();g.fill();
      }
      g.globalAlpha=1;
    }
    if(s.blur){
      g.fillStyle=white;
      for(let i=3;i>0;i--){
        const at=densePoint(b.x-b.vx*.00023*s.blur*i,b.y-b.vy*.00023*s.blur*i);
        g.globalAlpha=.065*(4-i);point(g,at.x,at.y,core*(.56+i*.10));g.fill();
      }
      g.globalAlpha=1;
    }
    if(s.glow){
      const radius=core*(1.6+s.glow*.015);
      const aura=g.createRadialGradient(p.x,p.y,core*.15,p.x,p.y,radius);
      aura.addColorStop(0,'#f7edff73');aura.addColorStop(1,'#f7edff00');
      g.fillStyle=aura;point(g,p.x,p.y,radius);g.fill();
    }
    if(s.rgb){
      point(g,p.x-core*.55,p.y,core);g.fillStyle='#ff287a66';g.fill();
      point(g,p.x+core*.55,p.y,core);g.fillStyle='#39edff66';g.fill();
    }
    g.fillStyle=s.material==='glass'?white:material(g,{...b,x:p.x,y:p.y},core,s,0);
    point(g,p.x,p.y,core);g.fill();
  }
}
function drawDenseImpact(g,w){
  if(!w.s.lightning)return;
  for(const hit of w.impacts){
    const age=w.t-hit.t, life=clamp(1-age/.31,0,1);
    if(!life)continue;
    const angle=hit.angle,c=Math.cos(angle),s=Math.sin(angle);
    const contact=densePoint(X+c*hit.r,Y+s*hit.r), random=rng(hit.seed);
    const length=(47+48*hit.strength)*clamp(.17+age*15,0,1);
    let x=0,y=0;
    const main=[[x,y]];
    for(let i=1;i<=7;i++){
      x=i*length/7;
      y+=(random()-.5)*(5+length*.14);
      main.push([x,y]);
    }
    const branches=[main];
    for(const i of [2,4,5]){
      const [bx,by]=main[i], side=random()<.5?-1:1;
      const spread=length*(.20+random()*.15);
      branches.push([[bx,by],[bx+spread*.23,by+side*spread*.55],
        [bx+spread*.78,by+side*spread*.62],[bx+spread,by+side*spread]]);
    }
    g.save();g.translate(contact.x,contact.y);g.rotate(angle);
    g.lineCap='round';g.lineJoin='round';
    const stroke=(points)=>{
      g.beginPath();g.moveTo(...points[0]);
      for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
      g.stroke();
    };
    g.globalAlpha=life*.91;g.strokeStyle='#090714';g.lineWidth=3.5;
    for(const branch of branches)stroke(branch);
    g.globalAlpha=life*.58;g.strokeStyle='#d9c7ff';g.lineWidth=1.2;
    stroke(main.slice(0,5));
    g.globalAlpha=life*.86;g.fillStyle='#ffefff';point(g,0,0,1.6+hit.strength*1.2);g.fill();
    g.restore();
  }
}
function drawDenseScene(g,w,recent,thumbnail){
  drawDenseRings(g,w);
  drawDenseImpact(g,w);
  if(w.s.counter&&!thumbnail)denseGauge(g,w);
  drawDenseBodies(g,w);
  const project=object=>{
    return {...object,...densePoint(object.x,object.y)};
  };
  g.save();
  if(w.s.shake&&recent)g.translate(Math.sin(w.t*133)*recent*7,Math.cos(w.t*111)*recent*5);
  effects(g,{...w,particles:w.particles.map(project),flashes:w.flashes.map(project)});
  g.restore();
}
function field(g,w){
  const {s,t}=w, mode=s.mode;
  g.lineWidth=2;
  if(w.pegs?.length){
    g.strokeStyle='#5b507a77';g.strokeRect(33,219,534,693);
    for(const p of w.pegs){
      point(g,p.x,p.y,p.r+3);g.fillStyle=ink(hue(s,Math.floor(p.y/51),t*.1),53,.24);g.fill();
      point(g,p.x,p.y,p.r);g.fillStyle='#bdb0e9';g.fill();
    }
    if(['race','plinko'].includes(mode)){
      for(let i=0;i<13;i++){
        g.strokeStyle='#5b507acc';line(g,38+i*40,881,38+i*40,951);
        g.fillStyle=ink(hue(s,i*2),67,.60);g.fillRect(42+i*40,950-Math.min(65,w.bins[i]*4),31,Math.min(65,w.bins[i]*4));
      }
    }
  }
  if(w.grid){
    for(let i=0;i<w.grid.length;i++){
      g.fillStyle=ink(w.grid[i]===0?303:181,49,.23+(i%5)*.024);
      g.fillRect(30+(i%18)*30,203+Math.floor(i/18)*30,28,28);
    }
  }
  if(mode==='battle'){
    const radius=clamp(255-t/s.duration*244,18,255);
    point(g,X,Y,radius);g.strokeStyle='#ff447a';g.lineWidth=3;g.stroke();g.fillStyle='#ff336410';g.fill();
  }
  if(['thread','royale','photo','triangle'].includes(mode)){
    if(mode==='triangle'){
      g.strokeStyle='#88749c66';g.beginPath();
      const anchors=w.bodies.slice(0,3);anchors.forEach(b=>g.lineTo(b.ax,b.ay));g.closePath();g.stroke();
    }else {g.strokeStyle='#80779870';point(g,X,Y,232);g.stroke();}
    for(const b of w.bodies){
      if(!b.on||b.cut)continue;
      g.strokeStyle=ink(hue(s,b.i*7),78,.68);g.lineWidth=1.6;line(g,b.ax,b.ay,b.x,b.y);
      point(g,b.ax,b.ay,4.4);g.fillStyle=ink(hue(s,b.i*7),76);g.fill();
    }
  }
  if(mode==='fusion'){
    g.strokeStyle='#766596bb';g.lineWidth=4;g.beginPath();g.moveTo(38,445);g.lineTo(38,893);g.lineTo(562,893);g.lineTo(562,445);g.stroke();
  }
  if(mode==='sort'){
    for(let i=0;i<5;i++){
      const x=103+i*98,h=hue(s,i*6),n=w.bins[i];
      g.strokeStyle=ink(h,77,.56);g.fillStyle=ink(h,49,.10);g.lineWidth=3;
      g.beginPath();g.roundRect(x-34,584,68,329,25);g.fill();g.stroke();
      for(let j=0;j<n;j++){point(g,x+(j%3-1)*12,890-j*9,9);g.fillStyle=ink(h,62);g.fill();}
    }
  }
  if(w.sand){
    let fill=-10;
    for(let i=0;i<w.sand.length;i++){
      const value=w.sand[i];if(value===-1)continue;
      if(value!==fill){fill=value;g.fillStyle=value===-2?'#5b477a':ink((value+hue(s,4))%360,62);}
      g.fillRect(36+(i%120)*4.4,168+Math.floor(i/120)*4.55,4.5,4.65);
    }
  }
}
function machines(g,w){
  const {s,t}=w;
  if(w.chamber){
    point(g,X,Y,w.chamber);g.lineWidth=10;g.strokeStyle='#83879f';g.stroke();
    point(g,X,Y,w.chamber+12);g.lineWidth=2;g.strokeStyle='#443e5b';g.stroke();
  }
  if(s.mode==='press'){
    for(let x=62;x<535;x+=40){point(g,x+(t*133%40),766,11);g.fillStyle='#423950';g.fill();}
  }
  for(const o of machinery(w)){
    g.save();g.translate(o.x,o.y);g.rotate(o.a||0);
    const depth=o.h||o.r||o.w, gradient=g.createLinearGradient(0,-depth/2,0,depth/2);
    gradient.addColorStop(0,'#cad2ef');gradient.addColorStop(.16,'#6b728d');
    gradient.addColorStop(.58,'#292b3b');gradient.addColorStop(.84,'#696583');gradient.addColorStop(1,'#353448');
    g.fillStyle=gradient;g.strokeStyle='#c1b5ee';g.lineWidth=1.7;
    if(o.shape==='rect'){
      g.beginPath();g.roundRect(-o.w/2,-o.h/2,o.w,o.h,6);g.fill();g.stroke();
      if(o.h>31){g.strokeStyle=ink(hue(s,7),71,.65);g.lineWidth=2;line(g,-o.w*.42,o.h*.26,o.w*.42,o.h*.26);}
    }else if(o.shape==='disc'){
      if(o.teeth){
        g.beginPath();
        for(let j=0;j<o.teeth*4;j++){
          const a=j*TAU/(o.teeth*4),r=o.r+(j%4<2?8:0);g.lineTo(Math.cos(a)*r,Math.sin(a)*r);
        }
        g.closePath();g.fill();g.stroke();
      }else {point(g,0,0,o.r);g.fill();g.stroke();}
      point(g,0,0,o.r*.29);g.fillStyle='#292637';g.fill();g.stroke();
    }else{
      g.lineWidth=o.w;g.lineCap='round';g.strokeStyle=gradient;line(g,0,0,o.x2-o.x,o.y2-o.y);
    }
    g.restore();
  }
}
function patterns(g,w,meter){
  const {s,t}=w, {energy,band}=meter,h=hue(s,3,t*.2), beat=energy*(s.beatSync?1:0), period=60/s.bpm;
  const color=(i,a=1)=>ink(hue(s,i,t*.40),66,a);
  if(s.mode==='spiro'){
    const rot=t*.7;const loop=(i)=>{const a=i*.023+rot;return [X+147*Math.cos(a)+74*Math.cos(a*5+rot),Y+147*Math.sin(a)-74*Math.sin(a*5+rot)];};
    g.lineWidth=1.8;
    for(let j=0;j<10;j++){
      g.beginPath();for(let i=j*32;i<j*32+34;i++){const [x,y]=loop(i);g.lineTo(x,y);}
      g.strokeStyle=color(j*5,.40+j*.06);g.stroke();
    }
    const [x,y]=loop(320);g.strokeStyle=color(13,.65);line(g,X,Y,x,y);
    point(g,x,y,7);g.fillStyle='#fff';g.fill();
  }else if(s.mode==='poly'){
    for(let i=0;i<Math.min(28,s.balls);i++){
      const r=28+i*210/Math.max(4,s.balls-1),p=t/(period*6/(i+3)),a=Math.PI+(p%1)*Math.PI*2;
      g.strokeStyle=color(i*4,.55);g.lineWidth=2;point(g,X,Y,r);g.stroke();
      point(g,X+Math.cos(a)*r,Y+Math.sin(a)*r,5+beat*3);g.fillStyle=color(i*4,1);g.fill();
    }
  }else if(s.mode==='mandala'){
    for(let j=0;j<8;j++){
      const n=6+j%4*2,rad=25+j*27+(beat*11);
      g.lineWidth=1.6;g.strokeStyle=color(j*4,.78);g.fillStyle=color(j*4,.06);
      const phase=t*(j%2===0?.14:-.10)+j*.16;
      for(let i=0;i<n;i++){
        const a=i*TAU/n+phase;g.save();g.translate(X+Math.cos(a)*rad,Y+Math.sin(a)*rad);g.rotate(a+1.57);
        g.beginPath();g.ellipse(0,0,10+j*2.8,28+j*2+beat*8,0,0,TAU);g.fill();g.stroke();g.restore();
      }
    }
  }else if(s.mode==='spectrum'){
    const baseline=667, grad=g.createLinearGradient(0,baseline-276,0,baseline);
    grad.addColorStop(0,color(28));grad.addColorStop(1,color(1,.50));
    for(let i=0;i<60;i++){
      const a=band(Math.floor(i/5)), ht=8+Math.max(0,a)*245*(.82+.18*Math.sin(i*1.7+t*2.4));
      g.fillStyle=grad;g.fillRect(50+i*8.3,baseline-ht,5.9,ht);
      g.fillStyle=color(i,.15);g.fillRect(50+i*8.3,baseline+5,5.9,ht*.31);
      g.fillStyle=color(i,.74);g.fillRect(50+i*8.3,baseline-ht-10,5.9,3);
    }
    g.strokeStyle=ink(h,65,.54);g.lineWidth=1;line(g,45,baseline,555,baseline);
  }else if(s.mode==='pulse'){
    for(let i=18;i>0;i--){
      g.lineWidth=1.1+beat*1.8;g.strokeStyle=color(i*2,.15+i*.026);
      g.beginPath();for(let j=0;j<=80;j++){
        const a=j*TAU/80,r=18+i*11+beat*(7+i*1.1)+Math.sin(a*7+t*2+i*.4)*band(i%12)*13;
        g.lineTo(X+Math.cos(a)*r,Y+Math.sin(a)*r);
      }g.closePath();g.stroke();
    }
  }else{
    const piano=s.mode==='piano', keys=piano?24:15, key=492/keys, bottom=piano?755:718;
    const notes=patternNotes(w,Math.max(-.001,t-.20),t+1.45);
    const active=new Set();
    for(const nt of notes){
      const p=nt.pitch%keys,x=54+key*(p+.5), offset=(nt.t-t)*350;
      if(offset<-43)continue;
      if(Math.abs(offset)<38)active.add(p);
      const col=color(nt.pitch*2,Math.min(1,.44+nt.strength*.55));
      g.fillStyle=col;
      if(piano){g.beginPath();g.roundRect(x-key*.34,bottom-offset-38,key*.68,37,5);g.fill();}
      else{const source=nt.pitch%2?492:107,f=clamp(1-(nt.t-t)/1.42,0,1);point(g,source+(x-source)*f,bottom-480*(1-f)*(.8+f),8.5);g.fill();}
    }
    for(let i=0;i<keys;i++){
      g.fillStyle=active.has(i)?color(i*2.7):piano?(i%5===2?'#5a5573':'#cac5dd'):color(i*4,.6);
      g.beginPath();g.roundRect(54+i*key,bottom,key-2,piano?65:25+i*2.1,4);g.fill();
    }
    if(!piano){g.strokeStyle='#aba0d4';g.lineWidth=9;line(g,64,269,116,308);line(g,540,269,488,308);}
  }
}
function effects(g,w,actor){
  const {s,t}=w;
  for(const p of w.particles){
    if(actor!==undefined&&p.actor!==actor)continue;
    const f=clamp(p.life/p.max,0,1);
    g.fillStyle=ink(p.h,60+f*29,f*.86);
    point(g,p.x,p.y,p.r*(.4+f*.6));g.fill();
  }
  for(const p of w.flashes){
    if(actor!==undefined&&p.actor!==actor)continue;
    const dt=t-p.t;
    if(s.shock&&p.strength>.66&&dt<.43&&!(w.dense&&s.lightning&&p.kind==='hit')){
      g.strokeStyle=ink(p.h,77,(.43-dt)*p.strength);g.lineWidth=p.kind==='break'?3:1.8;
      point(g,p.x,p.y,9+dt*(p.kind==='break'?263:133));g.stroke();
    }
    if(s.lightning&&!w.dense&&p.kind==='break'&&p.strength>.7&&dt<.20){
      g.strokeStyle=ink(p.h,83,(.20-dt)*4);g.lineWidth=2;
      for(let j=0;j<5;j++){
        const a=p.i+j*TAU/5;g.beginPath();g.moveTo(p.x,p.y);
        for(let k=1;k<8;k++)g.lineTo(p.x+Math.cos(a)*k*16+Math.sin(k*2+j)*13,p.y+Math.sin(a)*k*16+Math.cos(k*3+j)*13);
        g.stroke();
      }
    }
    if(s.flash&&p.kind==='break'&&p.strength>.8&&dt<.16){
      g.fillStyle=ink(p.h,81,(.16-dt)*.8);g.fillRect(w.camera?w.camera.x-W/(2*w.camera.zoom):0,w.camera?w.camera.y-H/(2*w.camera.zoom):0,W/(w.camera?.zoom||1),H/(w.camera?.zoom||1));
    }
  }
}
const segmenter=globalThis.Intl?.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const characters=line=>segmenter?Array.from(segmenter.segment(line),s=>s.segment):Array.from(line);
function lineWidth(g,line,spacing){
  const text=characters(line);
  if('letterSpacing' in g||!spacing)return g.measureText(line).width;
  return Math.max(0,text.reduce((v,c)=>v+g.measureText(c).width+spacing,0)-spacing);
}
export function watermarkLayout(g,s,t,assets={}){
  const custom=assets.markBitmap;
  const font=s.font==='Custom'&&assets.fontFamily?assets.fontFamily:s.font==='Custom'?'Arial':s.font;
  g.font=(s.bold?'700':'400')+' '+s.markSize+'px "'+font+'", Inter, sans-serif';
  const lines=s.markText.split('\n').slice(0,10);
  if('letterSpacing' in g)g.letterSpacing=s.spacing+'px';
  const widths=lines.map(l=>lineWidth(g,l,s.spacing));
  const idealWidth=custom?.width ?? Math.max(1,...widths);
  const lineHeight=s.markSize*1.23;
  const width=custom?custom.width:idealWidth,height=custom?custom.height:lines.length*lineHeight;
  return {lines,widths,width,height,lineHeight,x:W*s.markX/100,y:H*s.markY/100};
}
export function drawMark(g,s,t,assets={}){
  if(!s.watermark||!s.markText.trim())return;
  g.save();
  const bounds=watermarkLayout(g,s,t,assets), {lines,widths,lineHeight,x,y}=bounds;
  const anim=clamp(t/.72,0,1), slide=s.markAnim==='rise'?(1-anim)**3*41:0;
  g.globalAlpha=s.opacity/100*(s.markAnim==='none'?1:anim);
  if(assets.markBitmap){
    g.drawImage(assets.markBitmap.image,x-bounds.width/2,y+slide-bounds.height/2,bounds.width,bounds.height);g.restore();return;
  }
  paintText(g,s,lines,widths,lineHeight,x,y+slide);g.restore();
}
function paintText(g,s,lines,widths,lineHeight,x,y){
  g.textBaseline='middle';g.textAlign='left';g.lineJoin='round';
  g.lineWidth=s.outline*2;g.strokeStyle=s.outlineColor;g.fillStyle=s.markColor;
  const run=(blur,color,offset)=>{
    g.shadowBlur=blur;g.shadowColor=color;g.shadowOffsetY=offset;
    lines.forEach((l,i)=>{
      let at=x-widths[i]/2;const yy=y+(i-(lines.length-1)/2)*lineHeight;
      const native='letterSpacing' in g||!s.spacing;
      for(const word of (native?[l]:characters(l))){
        if(s.outline)g.strokeText(word,at,yy);g.fillText(word,at,yy);
        if(!native)at+=g.measureText(word).width+s.spacing;
      }
    });
  };
  if(s.shadow)run(s.shadow,'#03020b',s.shadow*.42);
  run(s.markGlow,s.markColor,0);
}
export async function makeMarkBitmap(s,fontFamily){
  if(!s.watermark||!s.markText.trim())return null;
  // Rasterize with the browser's loaded face at export density and send it to the worker.
  const c=document.createElement('canvas'), g=c.getContext('2d');
  const b=watermarkLayout(g,s,0,{fontFamily}), pad=2+Math.ceil(s.outline+s.shadow*1.8+s.markGlow*2);
  const scale=s.resolution/W,width=Math.ceil(b.width+pad*2),height=Math.ceil(b.height+pad*2);
  c.width=Math.ceil(width*scale);c.height=Math.ceil(height*scale);
  g.scale(scale,scale);
  watermarkLayout(g,s,0,{fontFamily});
  paintText(g,s,b.lines,b.widths,b.lineHeight,width/2,height/2);
  return {image:await createImageBitmap(c),width,height};
}
function overlays(g,w,thumbnail){
  if(thumbnail)return;
  const {s,t}=w;
  g.save();
  g.textAlign='center';g.textBaseline='middle';
  if(s.title.trim()){
    g.fillStyle='#f6efff';g.shadowBlur=16;g.shadowColor='#080710';
    g.font='bold 38px Inter, system-ui';g.fillText(s.title,X,125,535);g.shadowBlur=0;
  }
  if(s.counter&&!w.dense&&w.total>0&&w.count<=w.total&&!['battle','thread','royale','photo','triangle','fusion','escapeRace','bounce','shrink'].includes(s.mode)){
    g.fillStyle='#c5b9df';g.font='600 13px Inter, system-ui';g.fillText(s.mode==='elimination'?'В ИГРЕ':'ОСТАЛОСЬ КОЛЕЦ',X,845);
    g.font='700 30px Inter, system-ui';g.fillStyle='#f9f2ff';g.fillText(String(Math.max(0,(w.goal??w.total)-w.count)+(s.mode==='elimination'?1:0)),X,878);
  }
  if(s.counter&&s.mode==='war'){
    let n=0;for(const v of w.grid)n+=v;
    g.font='700 22px Inter, system-ui';g.fillStyle='#ff81cd';g.fillText(Math.round(100*(1-n/w.grid.length))+'%',X-105,154);
    g.fillStyle='#71fff1';g.fillText(Math.round(n/w.grid.length*100)+'%',X+105,154);
  }
  if(s.counter&&s.mode==='score'){
    g.font='700 19px Inter, system-ui';w.bodies.slice(0,8).forEach((b,i)=>{g.fillStyle=ink(hue(s,b.i*7),78);g.fillText(String(b.points),102+i*395/Math.max(1,Math.min(w.bodies.length,8)-1),170);});
  }
  if(s.counter&&w.winner>=0){
    g.font='700 25px Inter, system-ui';g.fillStyle='#fff7ff';g.fillText((s.names.split(',')[w.winner]?.trim()||'Шар '+(w.winner+1))+' победил',X,948,465);
  }
  g.restore();
}
export function render(g,w,assets={},thumbnail=false){
  const {s,t}=w, {canvas}=g;
  g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  const meter=signals(s,w.data,t);
  paintBackground(g,w,assets);
  g.save();
  const latest=w.flashes.at(-1), recent=latest?.kind==='break'?clamp(1-(t-latest.t)*6,0,1):0;
  if(s.shake&&recent&&!w.dense)g.translate(Math.sin(t*133)*recent*7,Math.cos(t*111)*recent*5);
  const camera=w.camera||{x:W/2,y:H/2,zoom:1};
  if(w.camera){
    g.translate(W/2,H/2);g.scale(camera.zoom,camera.zoom);g.translate(-camera.x,-camera.y);
  }
  if(w.dense)drawDenseScene(g,w,recent,thumbnail);
  else if(s.mode==='escapeRace')drawRingRace(g,w,meter,assets,thumbnail);
  else{
    if(ringModes.has(s.mode))drawRingStack(g,w,{x:camera.x,y:camera.y,width:W/camera.zoom,height:H/camera.zoom});
    else if(patternModes.has(s.mode))patterns(g,w,meter);
    else if(industrialModes.has(s.mode))machines(g,w);
    else field(g,w);
    balls(g,w,meter.energy,assets);
    effects(g,w);
  }
  g.restore();
  if(s.glitch&&recent){
    g.globalAlpha=recent*.33;g.fillStyle='#f95bc795';g.fillRect(32,400,530,4);g.fillStyle='#27edff88';g.fillRect(54,720,485,5);g.globalAlpha=1;
  }
  overlays(g,w,thumbnail);
  if(!thumbnail) drawMark(g,s,t,assets);
}
