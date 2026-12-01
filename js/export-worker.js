import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { createWorld, advance, simulate } from './physics.js';
import { render } from './render.js';

const scope=self;
let pendingFrame=null;
scope.onmessage=({data})=>{
  if(data.type==='frame'){const resolve=pendingFrame;pendingFrame=null;resolve?.(data.bytes);return;}
  if(data.type==='plan'){
    try{scope.postMessage({type:'plan',events:simulate(data.s,data.motion)});}
    catch(error){fail(error);}return;
  }
  if(data.type==='encode')encode(data).catch(fail);
};
const fail=e=>scope.postMessage({type:'error',error:e?.message||String(e)});
let lastProgress=-1;
function progress(value,label){
  const pct=Math.round(value);
  if(pct===lastProgress)return;
  lastProgress=pct;scope.postMessage({type:'progress',value:pct,label});
}
const delay=()=>new Promise(resolve=>setTimeout(resolve,0));
const metadata=(s)=>({width:s.resolution,height:Math.round(s.resolution*16/9),fps:s.fps,bitrate:Math.round(s.bitrate*1000000)});
function aacConfig(audio){
  return {codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:audio.length,bitrate:160000};
}
async function configFor(m,quality){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame)return null;
  const level=m.width>=1080?(m.fps>30?'2a':'29'):'28';
  for(const acceleration of ['no-preference','prefer-hardware','prefer-software'])for(const profile of ['6400','4d00','4200']){
    const c={codec:'avc1.'+profile+level,...m,framerate:m.fps,hardwareAcceleration:acceleration,
      latencyMode:'realtime', bitrateMode:quality==='small'?'constant':'variable', avc:{format:'avc'}};
    delete c.fps;
    try{if((await VideoEncoder.isConfigSupported(c)).supported)return c;}catch{}
  }
  return null;
}
function muxerFor(m,audio){
  return new Muxer({
    target:new ArrayBufferTarget(), fastStart:'in-memory', firstTimestampBehavior:'offset',
    video:{codec:'avc',width:m.width,height:m.height,frameRate:m.fps},
    audio:audio?{codec:'aac',sampleRate:48000,numberOfChannels:audio.length}:undefined
  });
}
async function encodeAAC(audio, config, muxer){
  let error=null, rejectWaiting=null, firstTime=null, packets=0;
  const block=1024,channels=audio.length,len=audio[0].length,rate=config.sampleRate;
  const time=sample=>Math.round(sample*1e6/rate);
  const endTime=time(len);
  const failAudio=e=>{error=e;rejectWaiting?.(e);};
  const enc=new AudioEncoder({
    output:(chunk,meta)=>{
      firstTime??=chunk.timestamp;
      const timestamp=time(packets*block);
      if(timestamp>=endTime||error)return;
      if(Math.abs(chunk.timestamp-firstTime-timestamp)>1500){
        failAudio(Error('Кодер AAC вернул разрыв во времени.'));
        return;
      }
      packets++;
      const duration=Math.min(time(packets*block),endTime)-timestamp;
      try{
        const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
        muxer.addAudioChunkRaw(data,chunk.type,timestamp,duration,meta);
      }catch(e){failAudio(e);}
    },
    error:failAudio
  });
  const drainQueue=()=>new Promise((resolve,reject)=>{
    const cleanup=()=>{enc.removeEventListener('dequeue',check);rejectWaiting=null;};
    const check=()=>{
      if(enc.encodeQueueSize>=16)return;
      cleanup();resolve();
    };
    rejectWaiting=e=>{cleanup();reject(e);};
    if(error){rejectWaiting(error);return;}
    enc.addEventListener('dequeue',check);
    check();
  });
  try{
    enc.configure(config);
    const samples=new Float32Array(block*channels);
    for(let offset=0;offset<len;offset+=block){
      samples.fill(0);
      const n=Math.min(block,len-offset);
      for(let ch=0;ch<channels;ch++)samples.set(audio[ch].subarray(offset,offset+n),ch*block);
      const a=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:block,numberOfChannels:channels,
        timestamp:time(offset),data:samples});
      try{enc.encode(a);}finally{a.close();}
      // Wait for capacity without flushing the encoder in the middle of the track.
      if(enc.encodeQueueSize>=32)await drainQueue();
      if(error)throw error;
    }
    await enc.flush();
    if(error)throw error;
    if(packets*block<len)throw Error('Кодер AAC вернул неполную звуковую дорожку.');
  }finally{if(enc.state!=='closed')enc.close();}
}
async function nativeVideo(job,canvas,g,m,config,aac){
  const muxer=muxerFor(m,aac?job.audio:null);
  const w=createWorld(job.s,job.motion);
  let error=null;
  const enc=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{error=e;}});
  try{
    enc.configure(config);
    if(aac)await encodeAAC(job.audio, aac, muxer);
    const frames=Math.round(job.s.duration*m.fps);
    for(let i=0;i<frames;i++){
      if(error)throw error;
      advance(w,i/m.fps);render(g,w,job.assets);
      const timestamp=Math.round(i*1e6/m.fps);
      const frame=new VideoFrame(canvas,{timestamp,duration:Math.round((i+1)*1e6/m.fps)-timestamp,alpha:'discard'});
      try{enc.encode(frame,{keyFrame:i%Math.round(m.fps*2)===0});}finally{frame.close();}
      if(enc.encodeQueueSize>9)await enc.flush();
      if(i%8===0){progress(10+(i/frames)*83,'Рендер кадров и H.264');await delay();}
    }
    await enc.flush();if(error)throw error;
    muxer.finalize();return muxer.target.buffer;
  }finally{if(enc.state!=='closed')enc.close();}
}
function wavBytes(audio){
  const channels=audio.length,len=audio[0].length,bytes=new Uint8Array(44+len*channels*2),d=new DataView(bytes.buffer);
  const str=(p,s)=>{for(let i=0;i<s.length;i++)bytes[p+i]=s.charCodeAt(i);};
  str(0,'RIFF');d.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);
  d.setUint32(24,48000,true);d.setUint32(28,48000*channels*2,true);
  d.setUint16(32,2*channels,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,len*2*channels,true);
  let p=44;
  for(let i=0;i<len;i++)for(let ch=0;ch<channels;ch++){
    const v=Math.max(-1,Math.min(1,audio[ch][i]));d.setInt16(p,Math.round(v*(v<0?32768:32767)),true);p+=2;
  }
  return bytes;
}
async function loadFFmpeg(job) {
  const {core,wasm}=job.urls;
  progress(7,'Запуск FFmpeg WASM');
  try{importScripts(core);}catch{throw Error('Не удалось загрузить FFmpeg WASM. Откройте проект на GitHub Pages или запустите его через локальный HTTP-сервер.');}
  const create=scope.createFFmpegCore;
  if(!create)throw Error('FFmpeg WASM не загрузился.');
  const mainScriptUrlOrBlob=core+'#'+btoa(JSON.stringify({wasmURL:wasm,workerURL:''}));
  return create({mainScriptUrlOrBlob});
}
function runFF(ff,args){
  const code=ff.exec('-hide_banner','-loglevel','error',...args);
  ff.reset();
  if(code!==0)throw Error('FFmpeg завершился с кодом '+code+'. Попробуйте 720p или 30 FPS.');
}
const frameName=i=>'img'+String(i).padStart(4,'0')+'.jpg';
async function jpgFrame(job,canvas,g,w,i,fps){
  if(!canvas){
    const result = new Promise(resolve=>{pendingFrame=resolve;});
    scope.postMessage({type:'frame',i});
    const bytes=await result;
    if(!bytes)throw Error('Не удалось получить кадр из браузера.');
    return new Uint8Array(bytes);
  }
  advance(w,i/fps);render(g,w,job.assets);
  const blob=await canvas.convertToBlob({type:'image/jpeg',quality:job.s.quality==='high'?.96:.90});
  return new Uint8Array(await blob.arrayBuffer());
}
async function softwareVideo(job,ff,canvas,g,m){
  const w=canvas?createWorld(job.s,job.motion):null;
  const frames=Math.round(job.s.duration*m.fps), segmentSize=48, parts=[];
  const preset=job.s.quality==='high'?'veryfast':job.s.quality==='small'?'ultrafast':'superfast';
  for(let first=0;first<frames;first+=segmentSize){
    const span=Math.min(segmentSize,frames-first);
    for(let j=0;j<span;j++){
      ff.FS.writeFile(frameName(j),await jpgFrame(job,canvas,g,w,first+j,m.fps));
      if(j%5===0)progress(10+83*(first+j)/frames,'Рендер кадров · FFmpeg WASM');
    }
    const segment='part'+parts.length+'.mp4';
    progress(10+83*(first+span*.7)/frames,'Кодирование H.264 · FFmpeg WASM');
    runFF(ff,['-framerate',String(m.fps),'-i','img%04d.jpg','-frames:v',String(span),'-an','-c:v','libx264',
      '-preset',preset,'-threads','1','-b:v',String(m.bitrate),'-maxrate',String(m.bitrate*1.25),
      '-bufsize',String(m.bitrate*2),'-pix_fmt','yuv420p','-g',String(m.fps*2),'-bf','0','-video_track_timescale','60000',segment]);
    for(let j=0;j<span;j++)ff.FS.unlink(frameName(j));
    parts.push(segment);
    await delay();
  }
  ff.FS.writeFile('parts.txt',new TextEncoder().encode(parts.map(p=>"file '"+p+"'").join('\n')));
  return ['-f','concat','-safe','0','-i','parts.txt'];
}
async function encode(job){
  lastProgress=-1;
  if(scope.fonts&&globalThis.FontFace){
    await Promise.allSettled(canvasFonts.map(async f=>{
      const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));
      const face=new FontFace('Inter',bytes,{weight:'100 900',unicodeRange:f.range});
      scope.fonts.add(await face.load());
    }));
  }
  const m=metadata(job.s);
  let canvas=null,g=null;
  if(globalThis.OffscreenCanvas){
    try{
      canvas=new OffscreenCanvas(m.width,m.height);
      g=canvas.getContext('2d',{alpha:false});
    }catch{}
    if(!g)canvas=null;
  }
  let video=null, config=canvas&&g&&job.s.exportEngine!=='wasm'?await configFor(m,job.s.quality):null;
  let aac=null;
  if(config&&globalThis.AudioEncoder&&globalThis.AudioData){
    const candidate=aacConfig(job.audio);
    try{if((await AudioEncoder.isConfigSupported(candidate)).supported)aac=candidate;}catch{}
  }
  if(config){
    try{
      video=await nativeVideo(job,canvas,g,m,config,aac);
      if(aac){progress(100,'MP4 готов');scope.postMessage({type:'done',buffer:video,engine:'WebCodecs'},[video]);return;}
    }catch(e){
      if(aac){
        try{video=await nativeVideo(job,canvas,g,m,config,null);}catch{}
      }
    }
  }
  const ff=await loadFFmpeg(job);
  let input;
  if(video){
    ff.FS.writeFile('video.mp4',new Uint8Array(video));video=null;
    input=['-i','video.mp4'];
  }else input=await softwareVideo(job,ff,canvas,g,m);
  progress(96,'Сведение H.264 и AAC');
  ff.FS.writeFile('mix.wav',wavBytes(job.audio));
  runFF(ff,[...input,'-i','mix.wav','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','160k',
    '-t',String(job.s.duration),'-movflags','+faststart','final.mp4']);
  const buffer=ff.FS.readFile('final.mp4').buffer;
  progress(100,'MP4 готов');
  scope.postMessage({type:'done',buffer,engine:input[0]==='-f'?'FFmpeg WASM':'WebCodecs + FFmpeg AAC'},[buffer]);
}
