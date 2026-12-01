import { W,H,X,Y,TAU,clamp,rng,rotateGap,gapHalf,signals,patternNotes } from './physics.js';
import { hue,palettes,ringModes,passableModes,patternModes,industrialModes,textStyleDefaults,titleKey } from './catalog.js';
import { machinery } from './mechanisms.js';
import { formatNumber,ringCounterText,ringProgress,resultContent } from './scoreboard.js';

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
function drawBallSpin(g,w,b,x,y,r){
  if(!w.ending||w.t<=w.ending.aligned||!w.s.finaleSpin)return;
  const elapsed=w.t-w.ending.aligned;
  const angle=b.i+elapsed*(2.7+w.s.speed)*w.s.finaleSpin/100*w.s.direction;
  g.save();
  g.translate(x,y);g.rotate(angle);
  g.globalAlpha=.78*clamp(elapsed*3,0,1);
  g.strokeStyle='#4a308a';g.lineWidth=Math.max(.6,r*.16);g.lineCap='round';
  arc(g,0,0,r*.55,.25,Math.PI*1.13);g.stroke();
  g.fillStyle='#a479ff';point(g,r*.48,-r*.22,r*.17);g.fill();
  g.restore();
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
    drawBallSpin(g,w,b,b.x,b.y,r);
    const name=(s.names||'').split(',')[b.i]?.trim();
    if(name&&!actor){
      g.font='600 15px Inter, system-ui';g.fillStyle='#fff';g.textAlign='center';g.textBaseline='bottom';
      g.fillText(name,b.x,b.y-r-6,115);
    }
  }
}
function paintNeonArc(g,color,width,strength,dense,active,baseLight){
  if(strength>0){
    // Shared path across the halo layers keeps dense ring scenes inexpensive.
    const reach=(dense?12:25)*Math.sqrt(strength);
    const spill=dense?(active?.75:.43):1;
    g.lineWidth=width+reach;
    g.strokeStyle=ink(color,48,strength*spill*.21);g.stroke();
    g.lineWidth=width+reach*.59;
    g.strokeStyle=ink(color,56,strength*spill*.32);g.stroke();
    g.lineWidth=width+reach*.26;
    g.strokeStyle=ink(color,64,strength*spill*.53);g.stroke();
  }
  g.lineWidth=width;
  g.strokeStyle=ink(color,Math.min(97,baseLight+strength*(dense?5:18)),.96);
  g.stroke();
}
function drawRingStack(g,w,view,actor) {
  const {s,t}=w, {x,y,width,height}=view;
  const neon=s.ringGlow/100;
  const pad=s.thickness/2+(neon?15:2);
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
    const active=i===(actor?.next??w.next);
    paintNeonArc(g,color,s.thickness,neon,false,active,active?83:62+i%5*3);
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
      const label=name+(visibleRingCounter(w)?' · '+ringCounterText(w.s.counterFormat,ringProgress(w,b)):'');
      g.fillText(label,centerX,y+cellHeight-17,cellWidth-18);
    }
    g.restore();
  }
}
const denseCenterY=H*.535;
const densePoint=(x,y)=>({x,y:y-Y+denseCenterY});
function drawDenseRings(g,w){
  const {s,t}=w, palette=palettes[s.palette]||palettes.Laser;
  const neon=s.ringGlow/100;
  const tint=s.mode==='mass'&&s.palette==='Laser'?27+14.1*t:palette[0]+6*t;
  const far=Math.hypot(W/2,Math.max(denseCenterY,H-denseCenterY))+12;
  g.lineCap='round';
  for(let i=w.next;i<w.rings.length;i++){
    const ring=w.rings[i], r=ring.r;
    if(r>far)break;
    if(ring.dead)continue;
    const a=rotateGap(w,ring), color=s.rainbow?hue(s,i,t):tint+i*(s.mode==='vortex'?.49:.058);
    const half=gapHalf(w,ring);
    arc(g,X,denseCenterY,r,a+half,a+TAU-half);
    paintNeonArc(g,color,s.thickness,neon,true,i===w.next,i===w.next?94:87+i%4);
  }
}
function hudCard(g,{x,y,size,color,opacity,background,boxColor,label,lines,fraction}){
  if(!opacity)return;
  g.save();
  g.globalAlpha*=opacity/100;
  g.textAlign='center';g.textBaseline='middle';
  const labelSize=Math.min(26,Math.max(10,size*.35)), lineHeight=size*1.19;
  const maxWidth=W-44;
  g.font='800 '+size+'px Inter, system-ui';
  let width=Math.max(1,...lines.map(line=>g.measureText(line).width));
  if(label){
    g.font='650 '+labelSize+'px Inter, system-ui';
    width=Math.max(width,g.measureText(label).width);
  }
  width=Math.min(maxWidth,fraction===undefined?width:Math.max(100,width));
  const labelHeight=label?labelSize+8:0;
  const barHeight=fraction===undefined?0:13, padding=10;
  const blockHeight=labelHeight+lineHeight*lines.length+barHeight;
  const top=y-blockHeight/2;
  if(background){
    g.save();g.globalAlpha*=background/100;g.fillStyle=boxColor;
    g.beginPath();g.roundRect(x-width/2-padding,top-padding,width+2*padding,blockHeight+2*padding,12);g.fill();g.restore();
  }
  g.fillStyle=color;
  if(label)g.fillText(label,x,top+labelSize/2,width);
  g.font='800 '+size+'px Inter, system-ui';
  lines.forEach((line,i)=>g.fillText(line,x,top+labelHeight+(i+.5)*lineHeight,width));
  if(barHeight){
    const barWidth=Math.max(100,width);
    const left=x-barWidth/2, barY=top+blockHeight-4;
    g.save();g.globalAlpha*=.25;g.fillRect(left,barY,barWidth,4);g.restore();
    g.fillRect(left,barY,barWidth*fraction,4);
  }
  g.restore();
}
function visibleRingCounter(w){
  return w.s.counter&&!(w.s.counterHideOnResult&&resultContent(w));
}
function drawRingCounter(g,w){
  const {s}=w, p=ringProgress(w);
  const y=s.counterY?H*s.counterY/100:w.dense?denseCenterY:w.s.mode==='escapeRace'?H*.043:H*.81;
  const label=s.counterLabel||(w.dense||w.s.mode==='escapeRace'?'':{
    remaining:'ОСТАЛОСЬ КОЛЕЦ',passed:'ПРОЙДЕНО КОЛЕЦ',fraction:'КОЛЬЦА',percent:'ПРОГРЕСС'
  }[s.counterFormat]);
  hudCard(g,{x:W*s.counterX/100,y,size:s.counterSize,color:s.counterColor,
    opacity:s.counterOpacity,background:s.counterBackground,boxColor:s.counterBoxColor,
    label,lines:[ringCounterText(s.counterFormat,p)],fraction:s.counterBar?p.fraction:undefined});
}
function drawStreak(g,w){
  if(!w.s.streakBoost||!passableModes.has(w.s.mode))return;
  let streak=0;
  for(const ball of w.bodies){
    if(w.t-ball.lastPass<=.46)streak=Math.max(streak,ball.streak);
  }
  if(streak<2)return;
  const y=w.dense?H*.593:w.s.mode==='escapeRace'?H*.082:H*.748;
  hudCard(g,{x:X,y,size:17,color:'#ffdd91',opacity:100,background:78,boxColor:'#301528',
    label:'',lines:['STREAK ×'+formatNumber(streak)]});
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
    drawBallSpin(g,w,b,p.x,p.y,core);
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
  if(!thumbnail&&visibleRingCounter(w))drawRingCounter(g,w);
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
  const {s,t,orientation,motionPhase}=w, {energy,band}=meter,h=hue(s,3+orientation*6,t*.2), beat=energy*(s.beatSync?1:0), period=60/s.bpm;
  const color=(i,a=1)=>ink(hue(s,i+orientation*6,t*.40),66,a);
  if(s.mode==='spiro'){
    const rot=t*.7+orientation;const loop=(i)=>{const a=i*.023+rot;return [X+147*Math.cos(a)+74*Math.cos(a*5+rot),Y+147*Math.sin(a)-74*Math.sin(a*5+rot)];};
    g.lineWidth=1.8;
    for(let j=0;j<10;j++){
      g.beginPath();for(let i=j*32;i<j*32+34;i++){const [x,y]=loop(i);g.lineTo(x,y);}
      g.strokeStyle=color(j*5,.40+j*.06);g.stroke();
    }
    const [x,y]=loop(320);g.strokeStyle=color(13,.65);line(g,X,Y,x,y);
    point(g,x,y,7);g.fillStyle='#fff';g.fill();
  }else if(s.mode==='poly'){
    for(let i=0;i<Math.min(28,s.balls);i++){
      const r=28+i*210/Math.max(4,s.balls-1),p=t/(period*6/(i+3)),a=Math.PI+orientation+(p%1)*TAU;
      g.strokeStyle=color(i*4,.55);g.lineWidth=2;point(g,X,Y,r);g.stroke();
      point(g,X+Math.cos(a)*r,Y+Math.sin(a)*r,5+beat*3);g.fillStyle=color(i*4,1);g.fill();
    }
  }else if(s.mode==='mandala'){
    for(let j=0;j<8;j++){
      const n=6+j%4*2,rad=25+j*27+(beat*11);
      g.lineWidth=1.6;g.strokeStyle=color(j*4,.78);g.fillStyle=color(j*4,.06);
      const phase=t*(j%2===0?.14:-.10)+j*.16+orientation*(1+j*.04);
      for(let i=0;i<n;i++){
        const a=i*TAU/n+phase;g.save();g.translate(X+Math.cos(a)*rad,Y+Math.sin(a)*rad);g.rotate(a+1.57);
        g.beginPath();g.ellipse(0,0,10+j*2.8,28+j*2+beat*8,0,0,TAU);g.fill();g.stroke();g.restore();
      }
    }
  }else if(s.mode==='spectrum'){
    const baseline=667, grad=g.createLinearGradient(0,baseline-276,0,baseline);
    grad.addColorStop(0,color(28));grad.addColorStop(1,color(1,.50));
    for(let i=0;i<60;i++){
      const a=band(Math.floor(i/5)), ht=8+Math.max(0,a)*245*(.82+.18*Math.sin(i*1.7+t*2.4+orientation))+Math.sin(i*.87+orientation)*motionPhase*7;
      g.fillStyle=grad;g.fillRect(50+i*8.3,baseline-ht,5.9,ht);
      g.fillStyle=color(i,.15);g.fillRect(50+i*8.3,baseline+5,5.9,ht*.31);
      g.fillStyle=color(i,.74);g.fillRect(50+i*8.3,baseline-ht-10,5.9,3);
    }
    g.strokeStyle=ink(h,65,.54);g.lineWidth=1;line(g,45,baseline,555,baseline);
  }else if(s.mode==='pulse'){
    for(let i=18;i>0;i--){
      g.lineWidth=1.1+beat*1.8;g.strokeStyle=color(i*2,.15+i*.026);
      g.beginPath();for(let j=0;j<=80;j++){
        const a=j*TAU/80,r=18+i*11+beat*(7+i*1.1)+Math.sin(a*7+t*2+i*.4+orientation)*(band(i%12)*13+motionPhase*3);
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
      if(piano){g.beginPath();g.roundRect(x-key*.34,bottom-offset-38,key*(.68-motionPhase*.14),37,5);g.fill();}
      else{const source=(nt.pitch%2?492:107)+Math.sin(orientation+nt.pitch)*motionPhase*44,f=clamp(1-(nt.t-t)/1.42,0,1);point(g,source+(x-source)*f,bottom-480*(1-f)*(.8+f),8.5);g.fill();}
    }
    for(let i=0;i<keys;i++){
      g.fillStyle=active.has(i)?color(i*2.7):piano?(i%5===2?'#5a5573':motionPhase?color(i*.8,.46):'#cac5dd'):color(i*4,.6);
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
  if('letterSpacing' in g||!spacing)return g.measureText(line).width;
  return Math.max(0,characters(line).reduce((v,c)=>v+g.measureText(c).width+spacing,0)-spacing);
}
export function textLayer(s,layer,assets={}){
  const isTitle=layer==='title';
  const result={text:isTitle?s.title:s.markText,enabled:isTitle||s.watermark};
  for(const key of Object.keys(textStyleDefaults))result[key]=s[isTitle?titleKey(key):key];
  result.fontFamily=isTitle?assets.titleFontFamily:assets.fontFamily;
  result.bitmap=isTitle?assets.titleBitmap:assets.markBitmap;
  return result;
}
function textLayout(g,s){
  const font=s.font==='Custom'?s.fontFamily||'Arial':s.font;
  g.font=(s.markItalic?'italic ':'')+(s.bold?'700':'400')+' '+s.markSize+'px "'+font+'", Inter, sans-serif';
  if('letterSpacing' in g)g.letterSpacing=s.spacing+'px';
  const text=s.markCase==='upper'?s.text.toLocaleUpperCase():s.markCase==='lower'?s.text.toLocaleLowerCase():s.text;
  const max=W*s.markWidth/100;
  const lines=[];
  for(const paragraph of text.split('\n')){
    let line='';
    for(let word of paragraph.split(/\s+/)){
      if(line&&word&&lineWidth(g,line+' '+word,s.spacing)>max){
        lines.push(line);line='';
      }
      if(lineWidth(g,word,s.spacing)>max){
        let piece='';
        for(const ch of characters(word)){
          if(piece&&lineWidth(g,piece+ch,s.spacing)>max){lines.push(piece);piece='';}
          piece+=ch;
        }
        word=piece;
      }
      line+=(line&&word?' ':'')+word;
    }
    lines.push(line);
  }
  const widths=lines.map(l=>lineWidth(g,l,s.spacing));
  const lineHeight=s.markSize*s.markLineHeight/100;
  const width=Math.max(1,...widths);
  const height=(lines.length-1)*lineHeight+s.markSize*1.23;
  return {lines,widths,lineHeight,width,height};
}
function animationProgress(kind,p,leaving=false){
  if(kind==='none')return {alpha:1,dy:0,scale:1};
  const ease=1-(1-p)**3;
  return {alpha:p,dy:kind==='rise'?(1-ease)*(leaving?-41:41):0,
    scale:kind==='zoom'?.64+.36*ease:1};
}
export function textPlacement(g,settings,t,assets={},layer='mark'){
  const s=textLayer(settings,layer,assets);
  if(!s.enabled||!s.text?.trim())return null;
  const end=s.markEnd>0?Math.min(settings.duration,s.markEnd):settings.duration;
  if(t<s.markStart||t>end||end<s.markStart)return null;
  const enter=animationProgress(s.markAnim,clamp((t-s.markStart)/s.markAnimTime,0,1));
  const exit=animationProgress(s.markExit,clamp((end-t)/s.markExitTime,0,1),true);
  const bounds=s.bitmap||textLayout(g,s);
  return {s,bounds,x:W*s.markX/100,y:H*s.markY/100+enter.dy+exit.dy,
    alpha:s.opacity/100*enter.alpha*exit.alpha,scale:enter.scale*exit.scale,angle:s.markAngle*Math.PI/180};
}
function paintText(g,s,b){
  const {lines,widths,lineHeight,width,height}=b;
  if(s.markBoxOpacity){
    g.save();
    g.globalAlpha*=s.markBoxOpacity/100;g.fillStyle=s.markBoxColor;
    const p=s.markPadding;
    g.beginPath();g.roundRect(-width/2-p,-height/2-p,width+2*p,height+2*p,s.markRadius);g.fill();g.restore();
  }
  g.textBaseline='middle';g.textAlign='left';g.lineJoin='round';
  g.lineWidth=s.outline*2;g.strokeStyle=s.outlineColor;
  let fill=s.markColor;
  if(s.markGradient){
    const angle=s.markGradientAngle*Math.PI/180, dx=Math.cos(angle),dy=Math.sin(angle);
    const radius=(width*Math.abs(dx)+height*Math.abs(dy))/2;
    fill=g.createLinearGradient(-dx*radius,-dy*radius,dx*radius,dy*radius);
    fill.addColorStop(0,s.markColor);fill.addColorStop(1,s.markColor2);
  }
  g.fillStyle=fill;
  const run=(blur,color,x,y)=>{
    g.shadowBlur=blur;g.shadowColor=color;g.shadowOffsetX=x;g.shadowOffsetY=y;
    lines.forEach((l,i)=>{
      let at=s.markAlign==='left'?-width/2:s.markAlign==='right'?width/2-widths[i]:-widths[i]/2;
      const yy=(i-(lines.length-1)/2)*lineHeight;
      const native='letterSpacing' in g||!s.spacing;
      for(const word of (native?[l]:characters(l))){
        if(s.outline)g.strokeText(word,at,yy);
        g.fillText(word,at,yy);
        if(!native)at+=g.measureText(word).width+s.spacing;
      }
    });
  };
  if(s.shadow||s.markShadowX||s.markShadowY)run(s.shadow,s.markShadowColor,s.markShadowX,s.markShadowY);
  run(s.markGlow,s.markColor,0,0);
}
function drawTextLayer(g,settings,t,assets,layer){
  g.save();
  const placement=textPlacement(g,settings,t,assets,layer);
  if(placement){
    const {s,bounds,x,y,alpha,scale,angle}=placement;
    g.globalAlpha*=alpha;g.translate(x,y);g.rotate(angle);g.scale(scale,scale);
    if(s.bitmap)g.drawImage(s.bitmap.image,-bounds.width/2,-bounds.height/2,bounds.width,bounds.height);
    else paintText(g,s,bounds);
  }
  g.restore();
}
export async function makeTextBitmap(settings,assets,layer){
  const s=textLayer(settings,layer,assets);
  if(!s.enabled||!s.text?.trim())return null;
  const c=document.createElement('canvas'),g=c.getContext('2d');
  const b=textLayout(g,s);
  const pad=4+Math.ceil(s.outline+Math.max(s.markPadding,s.shadow*2+Math.max(Math.abs(s.markShadowX),Math.abs(s.markShadowY)),s.markGlow*2));
  const width=Math.ceil(b.width+pad*2),height=Math.ceil(b.height+pad*2);
  const scale=Math.min(settings.resolution/W,8192/height,8192/width);
  c.width=Math.ceil(width*scale);c.height=Math.ceil(height*scale);
  g.scale(scale,scale);g.translate(width/2,height/2);
  textLayout(g,s);
  paintText(g,s,b);
  return {image:await createImageBitmap(c),width,height};
}
function overlays(g,w,thumbnail){
  if(thumbnail)return;
  const {s,t}=w;
  g.save();
  g.textAlign='center';g.textBaseline='middle';
  if(!w.dense&&passableModes.has(s.mode)&&visibleRingCounter(w))drawRingCounter(g,w);
  if(s.counter&&s.mode==='elimination'){
    hudCard(g,{x:W*s.counterX/100,y:s.counterY?H*s.counterY/100:H*.81,size:s.counterSize,color:s.counterColor,
      opacity:s.counterOpacity,background:s.counterBackground,boxColor:s.counterBoxColor,
      label:s.counterLabel||'В ИГРЕ',lines:[formatNumber(s.balls-w.count)]});
  }
  if(s.counter&&s.mode==='war'){
    let n=0;for(const v of w.grid)n+=v;
    g.font='700 22px Inter, system-ui';g.fillStyle='#ff81cd';g.fillText(Math.round(100*(1-n/w.grid.length))+'%',X-105,154);
    g.fillStyle='#71fff1';g.fillText(Math.round(n/w.grid.length*100)+'%',X+105,154);
  }
  if(s.counter&&s.mode==='score'){
    g.font='700 19px Inter, system-ui';w.bodies.slice(0,8).forEach((b,i)=>{g.fillStyle=ink(hue(s,b.i*7),78);g.fillText(String(b.points),102+i*395/Math.max(1,Math.min(w.bodies.length,8)-1),170);});
  }
  const result=resultContent(w);
  if(result)hudCard(g,{x:W*s.resultX/100,y:H*s.resultY/100,size:s.resultSize,color:s.resultColor,
    opacity:s.resultOpacity,background:s.resultBackground,boxColor:s.resultBoxColor,
    label:result.title,lines:result.lines});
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
  if(!thumbnail){
    drawStreak(g,w);
    drawTextLayer(g,s,t,assets,'title');
    drawTextLayer(g,s,t,assets,'mark');
  }
}
