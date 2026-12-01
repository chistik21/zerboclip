import { X,Y,TAU,clamp,addBody,event,burst,circleContact } from './physics.js';

const rect=(x,y,w,h,a=0)=>({shape:'rect',x,y,w,h,a});
const disc=(x,y,r,teeth=0,a=0)=>({shape:'disc',x,y,r,teeth,a});
const line=(x,y,x2,y2,w=7)=>({shape:'line',x,y,x2,y2,w});
const modeCycle={press:2.35,stamp:1,roller:1.4,jaw:1.2,piston:1.7,gyratory:2.8,twin:1.85,compactor:4.2,lever:2.5,blade:1.9};

export function machinery(w) {
  const {s}=w,m=s.mode;
  const period=m==='stamp'&&s.beatSync?60/s.bpm:modeCycle[m];
  const t=w.t+w.motionPhase*period;
  const p=(t/period)%1, close=Math.pow(Math.sin(Math.PI*p),5);
  switch(m){
    case 'press':
      return [rect(312,741,482,22),rect(334,492+close*180,188,80),rect(334,384+close*105,68,162)];
    case 'stamp':
      return [rect(300,752,492,27),...Array.from({length:4},(_,i)=>{
        const phase=(t/period+i*.25)%1, y=493+Math.pow(Math.sin(Math.PI*phase),7)*192;
        return rect(111+i*126,y,86,76);
      })];
    case 'roller':
      return [line(89,356,201,539,18),line(511,356,399,539,18),disc(204,609,79,14,t*3.5),disc(396,609,79,14,-t*3.5)];
    case 'jaw':
      return [line(118+close*51,420,269+close*24,720,44),line(491-close*51,420,331-close*24,720,44)];
    case 'piston':
      return Array.from({length:5},(_,i)=>{
        const a=i*TAU/5+t*.11, press=Math.pow(Math.sin(Math.PI*((p+i*.21)%1)),5),r=110+press*105;
        return rect(X+Math.cos(a)*r,Y+Math.sin(a)*r,106,54,a);
      });
    case 'gyratory':
      return [disc(X+Math.cos(t*2.4)*111,Y+Math.sin(t*2.4)*111,104,12,t)];
    case 'twin':
      return [rect(101+close*124,545,76,390),rect(499-close*124,545,76,390),rect(300,747,485,24)];
    case 'compactor':
      return [rect(89+close*154,550,38,393),rect(511-close*154,550,38,393),rect(300,755,485,26),rect(300,326+close*112,458-close*270,31)];
    case 'lever':
      return [rect(X+Math.cos(t*2.55)*103,Y+Math.sin(t*2.55)*103,230,38,t*2.55),disc(X,Y,25)];
    default:
      return Array.from({length:3},(_,i)=>{
        const a=t*4.5+i*TAU/3;
        return rect(X+Math.cos(a)*104,Y+Math.sin(a)*104,195,16,a);
      }).concat(disc(X,Y,33,9,t*4.5));
  }
}
export function createMechanism(w){
  w.spawn=0;w.nextSpawn=0;w.pieces=0;
  if(['piston','lever','blade','gyratory'].includes(w.s.mode))w.chamber=237;
}
function contact(b,o){
  if(o.shape==='disc'){
    const dx=b.x-o.x,dy=b.y-o.y,d=Math.hypot(dx,dy),r=o.r+(o.teeth?4:0);
    if(d>=r+b.r)return null;
    return {nx:d>0?dx/d:1,ny:d>0?dy/d:0,p:r+b.r-d};
  }
  if(o.shape==='line'){
    const dx=o.x2-o.x,dy=o.y2-o.y,k=clamp(((b.x-o.x)*dx+(b.y-o.y)*dy)/(dx*dx+dy*dy),0,1);
    return contact(b,disc(o.x+k*dx,o.y+k*dy,o.w*.5));
  }
  const c=Math.cos(o.a),s=Math.sin(o.a), dx=b.x-o.x,dy=b.y-o.y,x=dx*c+dy*s,y=-dx*s+dy*c;
  const px=clamp(x,-o.w/2,o.w/2),py=clamp(y,-o.h/2,o.h/2);
  const bx=x-px,by=y-py,d=Math.hypot(bx,by);
  if(d>=b.r)return null;
  let nx,ny,p;
  if(d>.001){ nx=bx/d;ny=by/d;p=b.r-d; }
  else if(o.w/2-Math.abs(x)<o.h/2-Math.abs(y)){nx=Math.sign(x)||1;ny=0;p=b.r+o.w/2-Math.abs(x);}
  else {ny=Math.sign(y)||1;nx=0;p=b.r+o.h/2-Math.abs(y);}
  return {nx:nx*c-ny*s,ny:nx*s+ny*c,p};
}
export function stepMechanism(w,dt){
  const {s,random:r}=w, mode=s.mode;
  if(w.t>=w.nextSpawn){
    w.nextSpawn=w.t+(mode==='compactor'?.17:mode==='stamp'?.31:.44)/clamp(s.speed,.5,2);
    const interior=['piston','gyratory','lever','blade'].includes(mode);
    for(let j=0;j<Math.min(5,s.balls);j++){
      const x=mode==='press'?55:mode==='stamp'?111+(w.spawn%4)*126:X+(r()-.5)*(mode==='roller'?90:215);
      const b=addBody(w,x,interior?330:mode==='press'?715:265,Math.max(6,s.ballSize),w.spawn++);
      b.vx=(mode==='press'?320:(r()-.5)*125)*s.speed; b.vy=mode==='press'?0:45;b.last=-1;
    }
  }
  const geometry=machinery(w);
  for(const b of w.bodies){
    if(!b.on)continue;
    b.vy+=Math.max(130,s.gravity)*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(w.chamber){
      const dy=b.y-Y,dx=b.x-X,d=Math.hypot(dx,dy),limit=w.chamber-b.r;
      if(d>limit){
        const nx=dx/d,ny=dy/d,dot=b.vx*nx+b.vy*ny;
        b.x=X+nx*limit;b.y=Y+ny*limit;
        if(dot>0){b.vx-=(1+s.bounce)*dot*nx;b.vy-=(1+s.bounce)*dot*ny;}
      }
    }
    for(const o of geometry){
      const c=contact(b,o);
      if(!c)continue;
      const {nx,ny,p}=c;
      b.x+=nx*(p+.05);b.y+=ny*(p+.05);
      const v=b.vx*nx+b.vy*ny;
      if(v<0){b.vx-=(1+s.bounce*.72)*v*nx;b.vy-=(1+s.bounce*.72)*v*ny;}
      if((p>2.25||v<-135)&&b.r>=7&&w.t-b.last>.23&&!(o.shape==='rect'&&o.y>=735)){
        b.last=w.t;w.count++;event(w,'hit',b.x,b.y,0,.72,b.i);burst(w,b.x,b.y,b.i*6,17);
        const split=['twin','jaw','lever','piston','gyratory','blade'].includes(mode);
        if(split && w.bodies.length<150){
          b.r*=.71;
          const child=addBody(w,b.x+ny*b.r,b.y-nx*b.r,b.r,w.spawn++);
          child.vx=b.vx+ny*105;child.vy=b.vy-nx*110;child.last=w.t;
          b.vx-=ny*100;b.vy+=nx*102;
        }else {b.on=false;break;}
      }
    }
    if(mode==='press'&&b.on&&b.y>=718)b.vx=Math.max(b.vx,250*s.speed);
    if(b.y>970||b.x<-45||b.x>645||(!b.trail.length&&b.i+280<w.spawn))b.on=false;
    if(w.chamber&&w.t-b.last>2.5&&Math.hypot(b.vx,b.vy)<110)b.vx+=(r()-.5)*24;
  }
  if(w.tick%48===0)w.bodies=w.bodies.filter(b=>b.on).slice(-160);
}
