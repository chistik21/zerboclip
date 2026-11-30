import { clamp, endingTimes } from './physics.js';

const sampleRate=48000, fallbackMelody=[60,67,63,70,72,67,65,63,60,70,63,67,75,72,67,65];
const midiHz=m=>440*2**((m-69)/12);
const smooth=x=>x*x*(3-2*x);
const windowOf=(buffer,s)=>{
  const offset=clamp(s.trim,0,Math.max(0,buffer.duration-.015));
  const length=Math.min(buffer.duration-offset,s.trimLength||Infinity);
  return {offset,length};
};
export function trackTimeline(s,buffer){
  if(!s.matchTrack||s.music!=='file'||!buffer)return s;
  const {length}=windowOf(buffer,s);
  const frames=Math.max(1,Math.ceil(length*s.fps-1e-9));
  return {...s,duration:frames/s.fps};
}
export function readMidi(bytes){
  const b=new DataView(bytes);let p=0;
  const u=(n)=>{if(p+n>b.byteLength)throw Error('Повреждён MIDI-файл');const v=n===1?b.getUint8(p):n===2?b.getUint16(p):b.getUint32(p);p+=n;return v;};
  const vlq=()=>{let v=0;for(let i=0;i<4;i++){const n=u(1);v=(v<<7)|(n&127);if(!(n&128))return v;}throw Error('Неверное время в MIDI');};
  if(u(4)!==0x4d546864)throw Error('Ожидается файл Standard MIDI');
  const h=u(4), format=u(2), trackCount=u(2), division=u(2);
  if(!division||division&0x8000||format>1||h<6)throw Error('Поддерживаются MIDI типа 0 и 1 с PPQ');
  p=8+h;
  const events=[];
  for(let tr=0;tr<trackCount;tr++){
    if(u(4)!==0x4d54726b)throw Error('Не найдена MIDI-дорожка');
    const size=u(4),end=p+size;
    if(end>b.byteLength)throw Error('MIDI-дорожка обрезана');
    let tick=0,status=0;
    while(p<end){
      tick+=vlq();
      let cmd=u(1);
      if(cmd<128){p--;cmd=status;if(cmd<128)throw Error('Неверный статус MIDI');}
      if(cmd===255){
        const meta=u(1), size=vlq(), next=p+size;
        if(meta===0x51&&size===3){const tempo=u(1)*65536+u(1)*256+u(1);events.push({tick,tempo});}
        p=next;
        if(meta===47)break;
      }else if(cmd===0xf0||cmd===0xf7){const len=vlq();p+=len;}
      else if(cmd<0xf0&&cmd>=0x80){
        status=cmd;const data=u(1),op=cmd>>4;
        const value=op===0xc||op===0xd?0:u(1);
        if(op===9&&value>0&&(cmd&15)!==9)events.push({tick,note:data,vel:value/127});
      }else throw Error('Неподдерживаемое событие MIDI');
    }
    p=end;
  }
  if(!events.some(e=>e.note!==undefined))throw Error('В MIDI нет нот');
  let last=0, t=0, tempo=.5;const notes=[];
  events.sort((a,b)=>a.tick-b.tick||Number(a.tempo===undefined)-Number(b.tempo===undefined));
  for(const e of events){
    t+=(e.tick-last)*tempo/division;last=e.tick;
    if(e.tempo)tempo=e.tempo/1e6;
    else notes.push({t,note:e.note,pitch:((e.note-48)%24+24)%24,strength:e.vel});
  }
  return notes;
}
export function analyze(buffer,s,midi=[]){
  const manual=s.drop>0?clamp(s.drop,0,Math.max(0,s.duration-.12)):0;
  const hop=1/30, n=Math.ceil((s.duration+1.5)/hop);
  if(!buffer||s.music!=='file'){
    return {hop,drop:manual||(s.beatSync&&s.music==='beat'?Math.round((s.duration*.62)/(60/s.bpm))*(60/s.bpm):0),
      notes:s.midi?midi:[]};
  }
  const {offset,length}=windowOf(buffer,s), channel=buffer.getChannelData(0), sr=buffer.sampleRate;
  const end=Math.min(channel.length,Math.round((offset+length)*sr));
  const energy=new Float32Array(n), bands=new Float32Array(n*12), bass=new Float32Array(n), flux=new Float32Array(n);
  const pitches=[55,82,123,184,276,414,621,932,1398,2097,3145,4600];
  const sampleStep=Math.max(1,Math.floor(sr/11200));
  const take=320, dt=sampleStep/sr, coefficients=pitches.map(f=>2*Math.cos(2*Math.PI*f*dt));
  const window=Float32Array.from({length:take},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(take-1)));
  const cache=new Float32Array(take), notes=[];
  let maxBass=.008,maxFlux=.001,maxMag=.012,lastNote=-1,bassSmooth=.01;
  for(let j=0;j<n;j++){
    const start=Math.floor((offset+(s.matchTrack?j*hop:j*hop%length))*sr);
    for(let i=0;i<take;i++){
      const index=start+i*sampleStep;
      cache[i]=index<end?channel[index]*window[i]:0;
    }
    for(let k=0;k<12;k++){
      const c=coefficients[k];let a=0,b=0;
      for(let i=0;i<take;i++){const x=cache[i]+c*a-b;b=a;a=x;}
      const v=Math.sqrt(Math.max(0,a*a+b*b-c*a*b))*4/take;
      bands[j*12+k]=v;maxMag=Math.max(maxMag,v);
    }
    bass[j]=bands[j*12]+bands[j*12+1]+bands[j*12+2];
    flux[j]=Math.max(0,bass[j]-bassSmooth);
    bassSmooth=.65*bassSmooth+.35*bass[j];
    maxBass=Math.max(maxBass,bass[j]);maxFlux=Math.max(maxFlux,flux[j]);
  }
  for(let j=0;j<n;j++){
    const strength=clamp((bass[j]/maxBass)*.59+(flux[j]/maxFlux)*.66,0,1);energy[j]=strength;
    for(let k=0;k<12;k++)bands[j*12+k]=clamp(Math.pow(bands[j*12+k]/maxMag,.54)*1.34,0,1);
    if(j>0&&j<n-1&&flux[j]>maxFlux*.13&&flux[j]>=flux[j+1]&&j*hop-lastNote>.16){
      let peak=0;for(let k=1;k<10;k++)if(bands[j*12+k]>bands[j*12+peak])peak=k;
      notes.push({t:j*hop,pitch:((Math.round(69+12*Math.log2(pitches[peak]/440))-48)%24+24)%24,strength});
      lastNote=j*hop;
    }
  }
  let drop=manual;
  if(!drop&&s.beatSync){
    let best=-1, mid=s.duration*.62;
    for(let j=Math.ceil(s.duration*.35/hop);j<Math.min(n,Math.round(s.duration*.82/hop));j++){
      const value=energy[j]*(1-.45*Math.abs(j*hop-mid)/Math.max(1,s.duration*.22));
      if(value>best){best=value;drop=j*hop;}
    }
    if(best<.05)drop=mid;
  }
  return {hop,energy,bands,drop,notes:s.midi&&midi.length?midi:notes};
}
function oscillator(ctx,dst,t,freq,vol,length,type='sine',endFreq=0){
  if(vol<=0||length<=.01)return;
  const osc=ctx.createOscillator(), gain=ctx.createGain();
  osc.type=type;
  osc.frequency.setValueAtTime(freq,t);
  if(endFreq)osc.frequency.exponentialRampToValueAtTime(endFreq,t+length*.84);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(Math.max(.00011,vol),t+Math.min(.012,length*.25));
  gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  osc.connect(gain).connect(dst);osc.start(t);osc.stop(t+length+.001);
}
function musicGraph(ctx,s,events,dst){
  const gain=ctx.createGain(), low=ctx.createBiquadFilter(), shelf=ctx.createBiquadFilter();
  low.type='lowpass';low.Q.value=.27;
  shelf.type='lowshelf';shelf.frequency.value=126;
  low.connect(shelf).connect(gain).connect(dst);
  // Only scenes with an escape progression use the closed-wall starting profile.
  const gated=['escape','mass','vortex','shatter','maze','elimination','escapeRace'].includes(s.mode);
  const values=p=>[
    (s.initialGain+(s.finalGain-s.initialGain)*smooth(p))/100,
    18500*Math.pow((18500*Math.pow(10,-s.muffle/38))/18500,1-smooth(p)),
    -Math.min(4,s.muffle/25)*(1-p)+s.bass*p
  ];
  const controls=[gain.gain,low.frequency,shelf.gain], begin=gated?values(0):values(1);
  for(let i=0;i<3;i++)controls[i].setValueAtTime(begin[i],0);
  if(!gated)return low;
  const attack=.009+(100-s.reveal)*.00031;
  const release=.105+(100-s.reveal)*.0011;
  const hold=.14;
  const ending=endingTimes(s);
  const complete=ending?Infinity:events.find(e=>e.kind==='break'&&e.p===1)?.t ?? Infinity;
  let highest=0, releaseAt=-Infinity;
  const automate=(progress,t,tau)=>{
    if(t>=s.duration)return;
    const target=values(progress);
    for(let i=0;i<3;i++)controls[i].setTargetAtTime(target[i],t,tau);
  };
  // Merge the steady final opening with the usual short attacks on real gaps.
  // The ending has its own clock so a missed gap cannot leave the track muffled.
  let floorTick=0, currentLevel=0;
  const floorAt=t=>ending?smooth(clamp((t-ending.start)/(ending.full-ending.start),0,1)):0;
  const writeFloorUntil=t=>{
    if(!ending)return;
    while(ending.start+floorTick/30<Math.min(t,ending.full)){
      const at=ending.start+floorTick++/30;
      automate(currentLevel+(1-currentLevel)*floorAt(at),at,attack);
    }
  };
  const schedule=(p,t,tau)=>{
    if(!Number.isFinite(t))return;
    writeFloorUntil(t);
    currentLevel=p;
    if(!ending||t<ending.full)automate(p+(1-p)*floorAt(t),t,tau);
  };
  for(const e of events){
    if(e.kind!=='gap'||e.t>=s.duration||e.t>complete)continue;
    if(e.t>releaseAt){
      if(releaseAt<complete&&releaseAt>=0)schedule(.83*Math.pow(highest,.72),releaseAt,release);
      schedule(.87+.13*Math.max(highest,e.p),e.t,attack);
    }
    highest=Math.max(highest,e.p);
    releaseAt=e.t+hold;
  }
  if(releaseAt<complete&&releaseAt>=0)schedule(.83*Math.pow(highest,.72),releaseAt,release);
  if(ending){
    writeFloorUntil(ending.full);
    automate(1,ending.full,attack);
  }else automate(1,complete,attack);
  return low;
}
export async function mixAudio(s,asset,events){
  const Ctx=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(!Ctx)throw Error('Для обработки звука нужен браузер с OfflineAudioContext.');
  const ctx=new Ctx(2,Math.round(s.duration*sampleRate),sampleRate);
  const comp=ctx.createDynamicsCompressor(), master=ctx.createGain();
  comp.threshold.value=-14;comp.knee.value=9;comp.ratio.value=7;comp.attack.value=.003;comp.release.value=.12;
  comp.connect(master).connect(ctx.destination);master.gain.setValueAtTime(.82,0);
  master.gain.setValueAtTime(.82,Math.max(0,s.duration-.023));master.gain.linearRampToValueAtTime(0,s.duration);
  const music=musicGraph(ctx,s,events,comp), audio=asset.audio;
  if(s.music==='file'&&audio){
    const {offset,length}=windowOf(audio,s);
    const fade=Math.min(.014,length*.20), interval=s.matchTrack?Infinity:Math.max(.045,length-fade);
    for(let t=0;t<s.duration;t+=interval){
      const src=ctx.createBufferSource(), trim=ctx.createGain(), span=Math.min(length,s.duration-t);
      src.buffer=audio;src.connect(trim).connect(music);
      trim.gain.setValueAtTime(0,t);trim.gain.linearRampToValueAtTime(1,t+Math.min(fade,span/2));
      trim.gain.setValueAtTime(1,t+span-Math.min(fade,span/2));trim.gain.linearRampToValueAtTime(0,t+span);
      src.start(t,offset,span);
    }
  }
  if(s.music==='beat'){
    const period=60/s.bpm;
    for(let i=0;i*period<s.duration;i++){
      const t=i*period,n=fallbackMelody[i%fallbackMelody.length];
      oscillator(ctx,music,t,138,.59,.24,'sine',43);
      oscillator(ctx,music,t+.044,midiHz(n-24),.20,.40,'triangle');
      oscillator(ctx,music,t+.016,midiHz(n),.105,.25,'sine');
      oscillator(ctx,music,t+period*.49,midiHz(n+12),.054,.17,'triangle');
      if(i%2)oscillator(ctx,music,t+.002,1360,.027,.09,'triangle',268);
    }
  }
  const midi=asset.midi?.length?asset.midi.map(n=>n.note):fallbackMelody;
  let idx=0, lastAccent=-1,lastNote=-1;
  for(const event of events){
    const {t,kind,p,strength,i}=event;
    if(t>=s.duration)continue;
    if(kind==='hit'&&(s.hits||s.midi)){
      const freq=s.midi?midiHz(midi[idx++%midi.length]):330+52*(i%9);
      oscillator(ctx,comp,t,freq,.089*strength+.018,s.midi?.29:.095,s.midi?'triangle':'sine');
    }
    if(kind==='break'&&s.breaks&&(t-lastAccent>.12||p===1)&&strength>.45){
      oscillator(ctx,comp,t,p===1?152:205,.20,.25,'sine',p===1?44:62);
      oscillator(ctx,comp,t+.016,690+(i%8)*55,.061,.23,'triangle',330);
      lastAccent=t;
    }
    if(kind==='note'&&t-lastNote>.025&&(s.music==='beat'||s.midi)&&s.hits){
      oscillator(ctx,comp,t,midiHz(48+i%31),.084,.22,'triangle');lastNote=t;
    }
  }
  const rendered=await ctx.startRendering();
  // A final soft ceiling keeps pathological uploaded tracks below PCM clipping.
  for(let ch=0;ch<rendered.numberOfChannels;ch++){
    const data=rendered.getChannelData(ch);
    for(let i=0;i<data.length;i++)if(Math.abs(data[i])>.95)data[i]=Math.sign(data[i])*(.95+.041*Math.tanh((Math.abs(data[i])-.95)/.041));
  }
  return rendered;
}
