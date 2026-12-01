import { clamp } from './physics.js';
import { ringModes } from './catalog.js';

const sampleRate=48000, fallbackMelody=[60,67,63,70,72,67,65,63,60,70,63,67,75,72,67,65];
const midiHz=m=>440*2**((m-69)/12);
const smooth=x=>x*x*(3-2*x);
const windowOf=(buffer,s)=>{
  const offset=clamp(s.trim,0,Math.max(0,buffer.duration-.015));
  const length=Math.min(buffer.duration-offset,s.trimLength||Infinity);
  return {offset,length};
};
function trackSamples(buffer,s){
  const {offset,length}=windowOf(buffer,s);
  const rate=buffer.sampleRate;
  const start=Math.min(buffer.length-1,Math.round(offset*rate));
  const end=Math.min(buffer.length,Math.max(start+1,Math.round((offset+length)*rate)));
  const repeats=!s.matchTrack&&s.duration*rate>end-start+.5;
  const overlap=repeats?Math.floor(Math.min(rate*.06,(end-start)*.20)):0;
  return {rate,start,end,repeats,overlap,period:end-start-overlap};
}
function blendLoop(channel,track,index){
  const head=channel[track.start+index];
  if(index>=track.overlap)return head;
  const mix=smooth(index/track.overlap);
  return channel[track.start+track.period+index]*(1-mix)+head*mix;
}
function trackSample(channel,track,time){
  if(!track.repeats)return track.start+time<track.end?channel[track.start+time]:0;
  if(time<track.period)return channel[track.start+time];
  return blendLoop(channel,track,(time-track.period)%track.period);
}
function scheduleTrack(ctx,music,audio,s){
  const track=trackSamples(audio,s);
  const {rate,start,end,repeats,period}=track;
  const intro=ctx.createBufferSource(), gain=ctx.createGain();
  intro.buffer=audio;
  intro.connect(gain).connect(music);
  const span=Math.min(s.duration,(repeats?period:end-start)/rate);
  const fade=Math.min(.014,span/2);
  gain.gain.setValueAtTime(0,0);
  gain.gain.linearRampToValueAtTime(1,fade);
  if(!repeats){
    gain.gain.setValueAtTime(1,span-fade);
    gain.gain.linearRampToValueAtTime(0,span);
  }
  intro.start(0,start/rate,span);
  if(!repeats)return;
  // Bake one overlapped repeat instead of allocating a source for every pass.
  const loop=ctx.createBuffer(audio.numberOfChannels,period,rate);
  for(let ch=0;ch<audio.numberOfChannels;ch++){
    const input=audio.getChannelData(ch), output=loop.getChannelData(ch);
    output.set(input.subarray(start,start+period));
    for(let i=0;i<track.overlap;i++)output[i]=blendLoop(input,track,i);
  }
  const repeat=ctx.createBufferSource();
  repeat.buffer=loop;
  repeat.loop=true;
  repeat.connect(music);
  repeat.start(period/rate);
}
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
  const track=trackSamples(buffer,s), channel=buffer.getChannelData(0), sr=track.rate;
  const energy=new Float32Array(n), bands=new Float32Array(n*12), bass=new Float32Array(n), flux=new Float32Array(n);
  const pitches=[55,82,123,184,276,414,621,932,1398,2097,3145,4600];
  const sampleStep=Math.max(1,Math.floor(sr/11200));
  const take=320, dt=sampleStep/sr, coefficients=pitches.map(f=>2*Math.cos(2*Math.PI*f*dt));
  const window=Float32Array.from({length:take},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(take-1)));
  const cache=new Float32Array(take), notes=[];
  let maxBass=.008,maxFlux=.001,maxMag=.012,lastNote=-1,bassSmooth=.01;
  for(let j=0;j<n;j++){
    const start=Math.floor(j*hop*sr);
    for(let i=0;i<take;i++){
      const index=start+i*sampleStep;
      cache[i]=trackSample(channel,track,index)*window[i];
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
  const gain=ctx.createGain(), wall=ctx.createBiquadFilter(), low=ctx.createBiquadFilter();
  const shelf=ctx.createBiquadFilter();
  wall.type='highshelf';wall.frequency.value=760;
  low.type='lowpass';low.Q.value=Math.SQRT1_2;
  shelf.type='lowshelf';shelf.frequency.value=126;
  wall.connect(low).connect(shelf).connect(gain).connect(dst);
  // Closed arenas also have a wall, but emit no pass events to open it.
  const gated=ringModes.has(s.mode);
  // Keep the bass and lower mids audible even on small speakers. A shelf
  // attenuates high frequencies by a finite amount instead of filtering them out.
  const openGain=s.finalGain/100;
  const roomGain=openGain*clamp(s.initialGain,30,100)/100;
  const wallDepth=15*s.muffle/100;
  const values=p=>{
    const openness=smooth(p);
    return [
      roomGain+(openGain-roomGain)*openness,
      -wallDepth*(1-openness),
      18500-10500*(s.muffle/100)*(1-openness),
      s.bass*openness
    ];
  };
  const controls=[gain.gain,wall.gain,low.frequency,shelf.gain];
  if(!gated){
    const profile=values(1);
    for(let i=0;i<controls.length;i++)controls[i].setValueAtTime(profile[i],0);
    return wall;
  }
  const attack=.009+(100-s.reveal)*.00031;
  const release=.053+(100-s.reveal)*.00068;
  const hold=.105;
  // A gap approach can end in a bounce. Only a committed pass emits 'break'.
  // Clock time and a smaller scoreboard goal cannot open the music.
  const frames=Math.max(2,Math.ceil(s.duration*120)+1);
  const curves=controls.map(()=>new Float32Array(frames));
  const dt=s.duration/(frames-1);
  const attackStep=1-Math.exp(-dt/attack),releaseStep=1-Math.exp(-dt/release);
  let eventIndex=0, lastPass=-Infinity, cleared=false, level=0;
  for(let frame=0;frame<frames;frame++){
    const t=frame*dt;
    while(eventIndex<events.length&&events[eventIndex].t<=t){
      const e=events[eventIndex++];
      if(e.kind==='break'){
        lastPass=e.t;
        if(e.allRingsPassed)cleared=true;
      }
    }
    const target=cleared||t-lastPass<=hold?1:0;
    level+=(target-level)*(target>level?attackStep:releaseStep);
    const profile=values(level);
    for(let i=0;i<curves.length;i++)curves[i][frame]=profile[i];
  }
  for(let i=0;i<controls.length;i++)controls[i].setValueCurveAtTime(curves[i],0,s.duration);
  return wall;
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
  if(s.music==='file'&&audio)scheduleTrack(ctx,music,audio,s);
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
  // Collision sounds have their own level and cannot duck the music compressor.
  const effects=ctx.createGain();
  effects.gain.value=s.music==='none'?.82:.60;
  effects.connect(master);
  const midi=asset.midi?.length?asset.midi.map(n=>n.note):fallbackMelody;
  let idx=0, lastAccent=-1,lastNote=-1;
  for(const event of events){
    const {t,kind,p,strength,i}=event;
    if(t>=s.duration)continue;
    if(kind==='hit'&&(s.hits||s.midi)){
      const freq=s.midi?midiHz(midi[idx++%midi.length]):330+52*(i%9);
      oscillator(ctx,effects,t,freq,.089*strength+.018,s.midi?.29:.095,s.midi?'triangle':'sine');
    }
    if(kind==='break'&&s.breaks&&(t-lastAccent>.12||p===1)&&strength>.45){
      oscillator(ctx,effects,t,p===1?152:205,.20,.25,'sine',p===1?44:62);
      oscillator(ctx,effects,t+.016,690+(i%8)*55,.061,.23,'triangle',330);
      lastAccent=t;
    }
    if(kind==='note'&&t-lastNote>.025&&(s.music==='beat'||s.midi)&&s.hits){
      oscillator(ctx,effects,t,midiHz(48+i%31),.084,.22,'triangle');lastNote=t;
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
