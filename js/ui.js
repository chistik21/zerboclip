import { templates, byId, groups, palettes, defaults, sceneSettings, ringModes, passableModes, ringCount, ringCountRange, scoreboardDefaults, titleKey, winnerModes } from './catalog.js';
import { W,H,clamp,createWorld,advance,simulate } from './physics.js';
import { formatNumber,ringProgress } from './scoreboard.js';
import { render,textLayer,textPlacement,makeTextBitmap } from './render.js';
import { analyze,mixAudio,readMidi,trackTimeline } from './audio.js';

const $=id=>document.getElementById(id);
const icons={
  brand:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.4"/><path d="M12 4v4m0 8v4M4 12h4m8 0h4"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  studio:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11"/>',
  grid:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16m8-16v16M3 9h5m8 0h5M3 15h5m8 0h5"/>',
  export:'<path d="M12 3v12m-4-4 4 4 4-4m-12 4v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  save:'<path d="M5 4h12l3 3v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path d="M8 4v5h8V4m1 16v-7H7v7"/>',
  upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  restart:'<path d="M5 9a7.5 7.5 0 1 1 .4 7.4M5 4v5h5"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  shuffle:'<path d="M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-4c1-2 2-4 4-4h3m-3-3 3 3-3 3"/>',
  play:'<path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  volume:'<path d="M11 5 6 9H3v6h3l5 4zm4 4a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  mute:'<path d="M11 5 6 9H3v6h3l5 4zm5 5 5 5m0-5-5 5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  search:'<circle cx="10" cy="10" r="5.5"/><path d="m14 14 5 5"/>'
};
const icon=name=>'<i data-icon="'+name+'" aria-hidden="true"></i>';
function showIcon(el,name){
  if(!el)return;
  el.dataset.icon=name;
  el.setAttribute('aria-hidden','true');
  el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
}
function fillIcons(root=document){root.querySelectorAll('i[data-icon]').forEach(e=>showIcon(e,e.dataset.icon));}
function escape(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);}
function loadLocal(key,fallback){
  try{const v=localStorage.getItem('zc.'+key);return v?JSON.parse(v):fallback;}catch{return fallback;}
}
function saveLocal(key,data){try{localStorage.setItem('zc.'+key,JSON.stringify(data));}catch{}}
const range=(key,name,min,max,step,suffix='')=>({key,name,min,max,step,suffix,type:'range'});
const number=(key,name,min,max,step)=>({key,name,min,max,step,type:'number'});
const select=(key,name,options)=>({key,name,options,type:'select'});
const check=(key,name)=>({key,name,type:'checkbox'});
const color=(key,name)=>({key,name,type:'color'});
const words=(key,name,limit=110,type='text')=>({key,name,type,limit});
const fonts=['Inter','Arial','Georgia','Verdana','Impact','Courier New','Trebuchet MS','Times New Roman','Custom'];
const textFields=[
  select('font','Шрифт',fonts.map(f=>[f,f==='Custom'?'Загруженный шрифт':f])),
  range('markSize','Размер',8,160,1,' px'),range('opacity','Прозрачность',0,100,1,'%'),color('markColor','Цвет текста'),
  check('bold','Жирный'),range('outline','Толщина обводки',0,12,.5,' px'),color('outlineColor','Цвет обводки'),
  range('shadow','Тень',0,25,1),range('markGlow','Свечение текста',0,35,1),range('spacing','Межбуквенный интервал',-2,15,.5,' px'),
  range('markX','Положение по X',0,100,1,'%'),range('markY','Положение по Y',0,100,1,'%'),
  select('markAnim','Появление',[['none','Без анимации'],['fade','Плавное'],['rise','Подъём'],['zoom','Приближение']]),
  check('markItalic','Курсив'),
  select('markAlign','Выравнивание',[['left','Слева'],['center','По центру'],['right','Справа']]),
  select('markCase','Регистр',[['natural','Как введено'],['upper','ПРОПИСНЫЕ'],['lower','строчные']]),
  range('markWidth','Ширина блока',15,100,1,'%'),range('markLineHeight','Межстрочный интервал',70,220,1,'%'),
  range('markAngle','Поворот',-180,180,1,'°'),
  check('markGradient','Градиент текста'),color('markColor2','Второй цвет'),range('markGradientAngle','Угол градиента',0,360,1,'°'),
  color('markShadowColor','Цвет тени'),range('markShadowX','Смещение тени по X',-30,30,1,' px'),
  range('markShadowY','Смещение тени по Y',-30,30,1,' px'),
  range('markBoxOpacity','Прозрачность подложки',0,100,1,'%'),color('markBoxColor','Цвет подложки'),
  range('markPadding','Отступы подложки',0,48,1,' px'),range('markRadius','Скругление подложки',0,50,1,' px'),
  number('markStart','Начало показа, с',0,3600,.1),number('markEnd','Конец показа, с (0 — до конца)',0,3600,.1),
  number('markAnimTime','Длительность появления, с',.05,30,.05),
  select('markExit','Исчезновение',[['none','Без анимации'],['fade','Плавное'],['rise','Подъём'],['zoom','Уменьшение']]),
  number('markExitTime','Длительность исчезновения, с',.05,30,.05)
];
const textKeys=new Set(textFields.flatMap(({key})=>[key,titleKey(key)]));
const scoreboardKeys=Object.keys(scoreboardDefaults);
const hudStyleFields=prefix=>[
  range(prefix+'Size','Размер текста',12,115,1,' px'),color(prefix+'Color','Цвет текста'),
  range(prefix+'Opacity','Непрозрачность текста',0,100,1,'%'),
  range(prefix+'X','Положение по X',0,100,1,'%'),
  range(prefix+'Y',prefix==='counter'?'Положение по Y (0 — авто)':'Положение по Y',0,100,1,'%'),
  color(prefix+'BoxColor','Цвет подложки'),
  range(prefix+'Background','Непрозрачность подложки',0,100,1,'%')
];
const fields=[
  range('balls','Количество шариков',1,40,1),range('ballSize','Размер шарика',4,32,1,' px'),
  range('speed','Скорость',.35,2.5,.05,'×'),range('gravity','Гравитация',0,1100,5),range('bounce','Упругость',.48,1.10,.01),
  range('passBoost','Ускорение после прохода',0,100,5,'%'),
  range('streakBoost','Дополнительный разгон за стрик',0,150,5,'%'),
  range('rings','Количество колец',2,42,1),number('dense','Количество колец',ringCountRange.min,ringCountRange.max,1),
  number('corridor','Колец подряд в одном проходе',1,30000,1),
  number('passable','Колец для прохождения',0,ringCountRange.max,1),
  range('thickness','Толщина колец',.5,12,.1,' px'),range('gap','Размер прохода',18,135,1,'°'),
  range('spin','Скорость вращения',0,3,.05),select('direction','Направление',[[1,'По часовой'],[-1,'Против часовой']]),
  number('seed','Номер вариации (seed)',1,2147483647,1),words('names','Имена через запятую',250),
  select('palette','Палитра',Object.keys(palettes).map(p=>[p,p])),
  select('material','Материал',[['glass','Стекло'],['flat','Плоский'],['matte','Матовый'],['chrome','Хром']]),
  color('background','Цвет фона'),range('particles','Частицы',0,100,1,'%'),range('glow','Свечение шарика',0,100,1,'%'),range('ringGlow','Неоновое свечение колец',0,100,1,'%'),
  range('trail','Шлейф',0,100,1,'%'),range('blur','Размытие движения',0,100,1,'%'),
  check('rainbow','Радужный цикл'),check('rgb','RGB-разделение'),check('shock','Ударные волны'),check('stars','Звёзды на фоне'),
  check('flash','Вспышка'),check('shake','Тряска камеры'),check('glitch','Глитч'),check('lightning','Молнии'),
  select('music','Музыка',[['beat','Синтетический бит'],['file','Свой трек'],['none','Без музыки']]),
  range('initialGain','Громкость внутри (от открытой)',30,100,1,'%'),range('finalGain','Громкость при проходе',0,100,1,'%'),
  range('bass','Подъём баса',0,15,.5,' dB'),range('muffle','Звук за стенкой',0,100,1,'%'),range('reveal','Скорость раскрытия',0,100,1,'%'),
  number('trim','От начала трека, с',0,3600,.1),number('trimLength','Длина фрагмента, с (0 — до конца)',0,3600,.1),
  check('hits','Звуки столкновений'),check('breaks','Звуки разрушения'),check('midi','MIDI-ноты на столкновениях'),
  check('beatSync','Синхронизация с битами'),number('bpm','Темп встроенного бита, BPM',55,230,1),
  number('drop','Момент дропа, с (0 — авто)',0,60,.1),words('title','Заголовок внутри видео',400,'textarea'),check('counter','Показывать счётчик'),
  select('counterTarget','Какие кольца считать',[['all','Все кольца сцены'],['goal','Только заданную цель']]),
  select('counterFormat','Формат числа',[['remaining','Осталось'],['passed','Пройдено'],['fraction','Пройдено / всего'],['percent','Процент']]),
  words('counterLabel','Подпись счётчика',70),check('counterBar','Полоса прогресса'),
  check('counterHideOnResult','Скрывать счётчик при показе результата'),
  ...hudStyleFields('counter'),
  check('result','Показывать результат'),
  select('resultWhen','Когда показать',[['end','Перед концом видео'],['success','После достижения цели']]),
  number('resultSeconds','Показывать за сколько секунд до конца',.1,60,.1),
  words('resultTitle','Заголовок результата',70),words('resultText','Текст результата',260,'textarea'),
  ...hudStyleFields('result'),
  check('watermark','Добавить водяной знак'),words('markText','Текст водяного знака',400,'textarea'),
  ...textFields,...textFields.map(f=>({...f,key:titleKey(f.key)})),
  range('finaleSpin','Вращение в финале',0,100,1,'%'),
  check('finishAll','Пройти все кольца к концу'),
  check('finale','Выровнять отверстия к финалу'),number('duration','Длительность, с',2,60,1),check('matchTrack','Длина видео под трек'),
  check('freshSeed','Новая вариация при каждом экспорте'),
  select('resolution','Разрешение',[[360,'360 × 640'],[540,'540 × 960'],[720,'720 × 1280'],[1080,'1080 × 1920']]),
  select('fps','Частота кадров',[[24,'24 FPS'],[30,'30 FPS'],[60,'60 FPS']]),range('bitrate','Битрейт видео',.5,24,.5,' Мбит/с'),
  select('quality','Качество',[['small','Быстрый рендер'],['balanced','Сбалансированное'],['high','Высокое']]),
  select('exportEngine','Кодирование',[['auto','Автоматически'],['wasm','FFmpeg WASM']])
];
const defs=Object.fromEntries(fields.map(f=>[f.key,f]));
function constrain(f,v){
  if(f.type==='checkbox')return typeof v==='boolean'?v:defaults[f.key];
  if(f.options){const allowed=f.options.find(x=>String(x[0])===String(v));return allowed?allowed[0]:defaults[f.key];}
  if(f.type==='range'||f.type==='number'){
    const amount=typeof v!=='boolean'&&v!==''&&v!==null&&Number.isFinite(+v)?clamp(+v,f.min,f.max):defaults[f.key];
    return f.key==='dense'||f.key==='passable'||f.key==='corridor'?Math.round(amount):amount;
  }
  if(f.type==='color')return /^#[a-f\d]{6}$/i.test(String(v))?v:defaults[f.key];
  return typeof v==='string'?v.slice(0,f.limit):defaults[f.key];
}
function clean(input){
  const s=sceneSettings(byId[input?.mode]?.id||'escape');
  for(const f of fields)if(input&&Object.hasOwn(input,f.key)){
    const value=f.key==='initialGain'&&input.initialGain===12?defaults.initialGain:input[f.key];
    s[f.key]=constrain(f,value);
  }
  s.passable=Math.min(s.passable,ringCount(s));
  if(input?.counter===false&&!Object.hasOwn(input,'result'))s.result=false;
  return s;
}
let s=clean(loadLocal('settings',{})), tab='style', asset={}, motion=null, world=null, playTime=.27, play=false, muted=false;
let videoDuration=s.duration;
let ctx, currentSource, destination, syncStart=0, syncTime=0, playbackRequest=0, revision=0, prepared=null, textSequence={title:0,mark:0};
let job=null, history=[], variations=1;
const usedSeeds=new Set();
let presets=loadLocal('presets',[]);
if(!Array.isArray(presets))presets=[];
const canvas=$('preview'), paint=canvas.getContext('2d',{alpha:false});
const safeStatus=message=>{$('studio-status').textContent=message;};
function displayTime(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');}
function durationLabel(t){return t.toLocaleString('ru',{maximumFractionDigits:3})+' с';}
function syncDurationControl(){
  const input=$('setting-duration'), note=$('duration-note');
  if(!input||!note)return;
  const matched=s.matchTrack&&s.music==='file'&&!!asset.audio;
  input.disabled=matched;
  input.value=matched?Number(videoDuration.toFixed(3)):s.duration;
  note.textContent=matched?'По выбранному фрагменту · '+durationLabel(videoDuration):
    s.matchTrack?'Выберите свой трек во вкладке «Звук», чтобы применить эту настройку.':'';
}
function syncControls(){
  $('scene-name').textContent=byId[s.mode].title;$('scene-category').textContent=byId[s.mode].group;
  $('facts').textContent='9:16 · '+s.resolution+'p · '+s.fps+' FPS';
  $('end-clock').textContent=displayTime(videoDuration);$('end-clock').title=durationLabel(videoDuration);
  $('seek').max=videoDuration;
  $('export-spec').textContent=s.resolution+' × '+Math.round(s.resolution*16/9)+' · '+s.fps+' FPS · '+durationLabel(videoDuration)+' · H.264 + AAC';
  syncDurationControl();
  const finish=$('setting-finishAll');
  if(finish)finish.disabled=!s.finale;
  const goal=$('setting-passable');
  if(goal){goal.max=ringCount(s);goal.value=s.passable;}
  syncScoreboardControls();
  const seed=$('setting-seed');if(seed)seed.value=s.seed;
  document.querySelectorAll('.card[data-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.mode===s.mode)));
  canvas.classList.toggle('movable',Boolean(s.title.trim()||s.watermark&&s.markText.trim()));
}
function updateTextBitmaps(layers=['title','mark']){
  for(const layer of layers){
    const request=++textSequence[layer], key=layer+'Bitmap';
    asset[key]?.image.close();asset[key]=null;
    makeTextBitmap(s,asset,layer).then(bitmap=>{
      if(request!==textSequence[layer]){bitmap?.image.close();return;}
      asset[key]=bitmap;paintFrame();
    }).catch(()=>{if(request===textSequence[layer])paintFrame();});
  }
}
function paintFrame(){
  if(!world)return;
  const settings=videoDuration===s.duration?s:{...s,duration:videoDuration};
  if(playTime<world.t-.003)world=createWorld(settings,motion);
  world.s=settings;
  advance(world,playTime);render(paint,world,asset);
  $('seek').value=playTime;$('clock').textContent=displayTime(playTime);
}
function stopPlayback(){
  ++playbackRequest;play=false;
  if(currentSource){try{currentSource.stop();currentSource.disconnect();}catch{}currentSource=null;}
  showIcon($('play').querySelector('i'),'play');$('play').title='Воспроизвести';$('play').setAttribute('aria-label','Воспроизвести');
}
function resetWorld(time=.23,reanalyze=true){
  stopPlayback();
  const settings=trackTimeline(s,asset.audio);
  videoDuration=settings.duration;
  if(reanalyze)motion=analyze(asset.audio,settings,asset.midi);
  playTime=Math.min(time,videoDuration);world=createWorld(settings,motion);paintFrame();
}
function invalidate(reanalyze=true){
  revision++;prepared=null;resetWorld(playTime,reanalyze);
}
function getContext(){
  if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    destination=ctx.createGain();destination.gain.value=muted?0:1;destination.connect(ctx.destination);
  }
  return ctx;
}
function worker(){
  const blob=new Blob([exportWorkerCode],{type:'text/javascript'}), url=URL.createObjectURL(blob);
  let thread;
  try{thread=new Worker(url);}finally{URL.revokeObjectURL(url);}
  return thread;
}
async function plan(s,motion){
  if(!window.Worker)return simulate(s,motion);
  const thread=worker();
  return new Promise((resolve,reject)=>{
    thread.onmessage=({data})=>{
      thread.terminate();
      if(data.type==='error')reject(Error(data.error));else resolve(data.events);
    };
    thread.onerror=(e)=>{thread.terminate();reject(Error(e.message));};
    thread.postMessage({type:'plan',s,motion});
  });
}
async function startPlayback(){
  if(play||$('play').disabled){stopPlayback();return;}
  let ticket=++playbackRequest;
  try{
    const context=getContext();await context.resume();
    if(ticket!==playbackRequest)return;
    const currentRevision=revision, settings={...s,duration:videoDuration};
    let audio=prepared?.revision===currentRevision?prepared.audio:null;
    if(!audio){
      safeStatus('Обрабатываю звук…');
      const events=await plan(settings,motion);
      if(ticket!==playbackRequest)return;
      audio=await mixAudio(settings,asset,events);
      if(ticket!==playbackRequest||revision!==currentRevision)return;
      prepared={revision:currentRevision,audio};
    }
    if(playTime>=videoDuration-Math.min(.035,.5/s.fps)){playTime=0;world=createWorld(settings,motion);}
    currentSource=context.createBufferSource();currentSource.buffer=audio;currentSource.connect(destination);
    syncStart=context.currentTime+.015;syncTime=playTime;
    currentSource.start(syncStart,playTime);play=true;
    $('play').title='Пауза';$('play').setAttribute('aria-label','Пауза');showIcon($('play').querySelector('i'),'pause');
    safeStatus('Воспроизведение');requestAnimationFrame(animatePreview);
  }catch(e){safeStatus(e.message||'Не удалось включить звук');stopPlayback();}
}
function animatePreview(){
  if(!play)return;
  playTime=Math.min(videoDuration,syncTime+Math.max(0,ctx.currentTime-syncStart));
  paintFrame();
  if(playTime>=videoDuration-.004){stopPlayback();safeStatus('Предпросмотр готов');return;}
  requestAnimationFrame(animatePreview);
}
function field(key){
  const f=defs[key], v=s[key], label='<span>'+escape(f.name)+'</span>';
  const base='data-key="'+key+'" id="setting-'+key+'"';
  if(f.type==='select'){
    const options=f.options.map(([k,name])=>'<option value="'+escape(k)+'"'+(k===v?' selected':'')+(k==='Custom'&&(key==='font'&&!asset.fontFamily||key===titleKey('font')&&!asset.titleFontFamily)?' disabled':'')+'>'+escape(name)+'</option>').join('');
    return '<label class="field">'+label+'<select '+base+'>'+options+'</select></label>';
  }
  if(f.type==='checkbox'){
    const toggle=key==='matchTrack'?' role="switch" class="track-switch"':'';
    return '<label class="field">'+label+'<input type="checkbox" '+base+toggle+(v?' checked':'')+'></label>';
  }
  if(f.type==='range')return '<label class="field range">'+label+'<output for="setting-'+key+'" id="value-'+key+'">'+v+f.suffix+'</output><input type="range" '+base+' value="'+v+'" min="'+f.min+'" max="'+f.max+'" step="'+f.step+'"></label>';
  if(f.type==='number')return '<label class="field">'+label+'<input type="number" '+base+' value="'+v+'" min="'+f.min+'" max="'+(key==='passable'?ringCount(s):f.max)+'" step="'+f.step+'" inputmode="decimal"></label>';
  if(f.type==='textarea')return '<label class="field stacked">'+label+'<textarea '+base+' maxlength="'+f.limit+'">'+escape(v)+'</textarea></label>';
  return '<label class="field '+(f.type==='text'?'stacked':'')+'">'+label+'<input type="'+f.type+'" '+base+' value="'+escape(v)+'"'+(f.limit?' maxlength="'+f.limit+'"':'')+'></label>';
}
function section(name,body){return '<div class="setting-section"><h3>'+escape(name)+'</h3>'+body+'</div>';}
const fieldsHTML=(...keys)=>keys.map(field).join('');
function denseControl(){
  const quick=s.mode==='mass'?[3000,5000,10000,30000]:[120,360,720,1000];
  const buttons=quick.map(count=>'<button class="button secondary ring-count" type="button" data-ring-count="'+count+'" aria-pressed="'+(s.dense===count)+'">'+count.toLocaleString('ru')+'</button>').join('');
  return field('dense')+'<div class="pair">'+buttons+'</div>'+
    '<p>120–30 000 колец. Внешние дуги уходят за кадр и остаются в симуляции.</p>';
}
function fileInput(id,label,accept,filename='',multiple=false){
  return '<label class="button secondary file-btn">'+icon('upload')+'<span>'+label+'</span><input id="'+id+'" type="file" accept="'+accept+'"'+(multiple?' multiple':'')+'></label>'+(filename?'<small class="file-name">'+escape(filename)+'</small>':'');
}
const textSections=[
  ['Шрифт и строки','font','markSize','bold','markItalic','markCase','markAlign','markWidth','spacing','markLineHeight'],
  ['Цвет и эффекты','markColor','opacity','markGradient','markColor2','markGradientAngle','outline','outlineColor','markGlow','shadow','markShadowColor','markShadowX','markShadowY'],
  ['Подложка','markBoxOpacity','markBoxColor','markPadding','markRadius'],
  ['Положение','markX','markY','markAngle'],
  ['Время и анимация','markStart','markEnd','markAnim','markAnimTime','markExit','markExitTime']
];
let editingText='title';
const textPanel=(name,body,open=false)=>'<details class="text-options"'+(open?' open':'')+
  '><summary>'+name+'</summary>'+body+'</details>';
const hudStyle=(prefix)=>fieldsHTML(...hudStyleFields(prefix).map(f=>f.key));
function scoreboardControls(layer){
  const rings=passableModes.has(s.mode);
  if(layer==='counter'){
    if(!rings&&s.mode!=='elimination'&&s.mode!=='war'&&s.mode!=='score')return '<p>В этой сцене нет счётчика.</p>';
    const ringOptions=rings?fieldsHTML('counterTarget','counterFormat','counterBar','counterHideOnResult')+
      '<p id="counter-total"></p>':'';
    const options=rings||s.mode==='elimination'?field('counterLabel')+textPanel('Оформление',hudStyle('counter')):'';
    return field('counter')+ringOptions+options;
  }
  if(!rings&&!winnerModes.has(s.mode))return '<p>В этой сцене нет результата.</p>';
  const timing=rings?field('resultWhen')+'<div id="result-timing"'+(s.resultWhen==='end'?'':' hidden')+'>'+field('resultSeconds')+'</div>':'';
  return field('result')+timing+fieldsHTML('resultTitle','resultText')+
    '<p>Пустой текст — автоматический. '+(rings?
      'Подстановки: {passed} — пройдено, {total} — всего, {remaining} — осталось, {percent} — процент.':'')+
      (winnerModes.has(s.mode)?' {winner} — имя победителя.':'')+'</p>'+
    textPanel('Оформление',hudStyle('result'))+
    '<button type="button" class="button secondary" id="preview-result">Перейти к концу ролика</button>';
}
function textControls(){
  const layers=[['title','Заголовок'],['mark','Водяной знак'],['counter','Счётчик'],['result','Результат']];
  const buttons=layers.map(([key,label])=>
    '<button type="button" class="button secondary" data-text-layer="'+key+'" aria-pressed="'+(key===editingText)+'">'+label+'</button>').join('');
  const header=section('Слой текста','<div class="pair text-layers">'+buttons+'</div>');
  const label=layers.find(([key])=>key===editingText)[1];
  if(editingText==='counter'||editingText==='result')return header+section(label,scoreboardControls(editingText));
  const isTitle=editingText==='title';
  const editor=textSections.map(([name,...keys],i)=>{
    const file=i===0?fileInput(isTitle?'title-font-file':'font-file','Загрузить TTF / OTF / WOFF2','.ttf,.otf,.woff,.woff2',
      isTitle?asset.titleFontName:asset.fontName)+'<div class="font-sample" id="font-sample"></div>':'';
    return textPanel(name,fieldsHTML(...keys.map(key=>isTitle?titleKey(key):key))+file,i===0);
  }).join('');
  return header+section(label,isTitle?
    field('title')+editor:field('watermark')+(s.watermark?field('markText')+editor:''))+
    '<p class="text-help">Перетащите надпись прямо на видео. Время появления и исчезновения задаётся от начала ролика.</p>';
}
function syncScoreboardControls(){
  const total=$('counter-total');
  if(total&&world)total.textContent='Колец в счёте: '+formatNumber(ringProgress(world).total)+' из '+formatNumber(world.total);
  const timing=$('result-timing');
  if(timing)timing.hidden=s.resultWhen!=='end';
}
function applyTab(){
  const controls=$('controls');let html='';
  document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-selected',String(b.dataset.tab===tab));});
  if(tab==='motion'){
    const pattern=['spiro','mandala','spectrum','pulse','piano','machine','poly'].includes(s.mode);
    if(!pattern||s.mode==='poly')html+=section('Шарики',s.mode==='poly'?field('balls'):
      fieldsHTML('balls','ballSize','speed','gravity','bounce')+(passableModes.has(s.mode)?fieldsHTML('passBoost','streakBoost'):''));
    if(ringModes.has(s.mode)){
      const dense=s.mode==='mass'||s.mode==='vortex', closed=['bounce','shrink'].includes(s.mode);
      const goal=passableModes.has(s.mode)?field('passable')+'<p>Это цель для счётчика в режиме «Только заданная цель». 0 — все кольца сцены.</p>':'';
      html+=section('Кольца',(dense?denseControl()+field('corridor'):closed||s.mode==='elimination'?'':field('rings'))+goal+field('thickness')+(closed?'':fieldsHTML('gap','spin','direction')));
    }
    if(['thread','royale','photo','triangle','fusion','battle','escapeRace','race','score','war','elimination'].includes(s.mode)){
      html+=section('Участники',field('names')+(['thread','royale','photo','fusion'].includes(s.mode)?fileInput('photo-file','Загрузить изображения','image/*',asset.photoNames,true):''));
    }
    html+=section('Вариации',field('seed')+'<div class="pair"><button class="button secondary" id="randomize">'+icon('shuffle')+'Случайные параметры</button></div>');
  } else if(tab==='style'){
    const swatches=Object.entries(palettes).map(([name,[a,b,c]])=>'<button class="swatch" type="button" data-palette="'+name+'" aria-pressed="'+(name===s.palette)+'"><span class="swatch-bar" style="background:linear-gradient(105deg,hsl('+a+' 88% 62%),hsl('+b+' 87% 66%),hsl('+c+' 84% 60%))"></span>'+name+'</button>').join('');
    html=section('Палитра','<div class="palette-grid">'+swatches+'</div>')+section('Оформление',fieldsHTML('material','background')+
      '<div class="pair">'+fileInput('background-file','Загрузить фон','image/*',asset.backgroundName)+(asset.background?'<button class="button secondary" id="clear-bg">Убрать</button>':'')+'</div>')+
      section('Эффекты',(ringModes.has(s.mode)?field('ringGlow'):'')+fieldsHTML('glow','trail','particles','blur','shock','stars','rainbow','rgb','lightning','flash','shake','glitch'));
  } else if(tab==='audio'){
    html=section('Источник',fieldsHTML('music','bpm')+fileInput('audio-file','Загрузить MP3 / WAV','audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac',asset.audioName)+
      (s.music==='file'?fieldsHTML('trim','trimLength'):''));
    html+=section('Раскрытие трека',fieldsHTML('initialGain','finalGain','bass','muffle','reveal')+
      (['bounce','shrink'].includes(s.mode)?
        '<p>В замкнутом кольце трек слышен весь ролик, с приглушёнными высокими частотами.</p>':
        '<p>Внутри кольца трек слышен, как за стенкой. На проходах возвращаются громкость и высокие частоты. После последнего кольца звук остаётся открытым.</p>'));
    html+=section('Синхронизация',fieldsHTML('beatSync','drop','hits','breaks','midi')+fileInput('midi-file','Загрузить MIDI','.mid,.midi,audio/midi',asset.midiName));
  } else if(tab==='text'){
    html=textControls();
  } else {
    html=section('Параметры MP4',fieldsHTML('matchTrack','duration')+'<p id="duration-note" role="status"></p>'+(passableModes.has(s.mode)?fieldsHTML('finale','finaleSpin','finishAll'):'')+fieldsHTML('resolution','fps','bitrate','quality','exportEngine')+field('freshSeed')+
      '<label class="field"><span>Количество вариаций</span><select id="variant-count"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></label>'+
      '<p>Выключите новую вариацию, чтобы экспортировать текущий предпросмотр. В серии каждый дополнительный ролик получает свой номер.</p>');
  }
  controls.innerHTML=html;
  fillIcons(controls);syncFontSample();syncScoreboardControls();
  syncDurationControl();
  const finish=$('setting-finishAll');
  if(finish)finish.disabled=!s.finale;
  if($('variant-count'))$('variant-count').value=variations;
}
function syncFontSample(){
  const el=$('font-sample');if(!el)return;
  const layer=textLayer(s,editingText,asset);
  el.style.fontFamily=layer.font==='Custom'?layer.fontFamily||'Arial':layer.font;
  el.style.fontWeight=layer.bold?'700':'400';el.style.fontStyle=layer.markItalic?'italic':'normal';
  el.style.color=layer.markColor;
  el.style.textTransform=layer.markCase==='upper'?'uppercase':layer.markCase==='lower'?'lowercase':'none';
  el.textContent=layer.text.trim()||'Твой текст · Aa';
}
const physicsKeys=new Set(['balls','ballSize','speed','passBoost','streakBoost','gravity','bounce','rings','dense','corridor','passable','thickness','gap','spin','direction','seed','duration','finale','finaleSpin','finishAll','matchTrack','fps','bpm','drop','beatSync','music','trim','trimLength','midi']);
const visualOnly=new Set([...scoreboardKeys,'palette','material','background','glow','ringGlow','trail','blur','shock','flash','shake','rgb','rainbow','stars','glitch','lightning','names']);
function update(key,value,soft=false){
  const parsed=constrain(defs[key],value);
  const next=key==='passable'?Math.min(parsed,ringCount(s)):parsed;
  if(s[key]===next)return;
  s={...s,[key]:next};s.passable=Math.min(s.passable,ringCount(s));
  saveLocal('settings',s);
  if(physicsKeys.has(key))invalidate(!soft);
  else if(visualOnly.has(key))paintFrame();
  else if(key==='particles'){resetWorld(playTime,false);}
  else if(['hits','breaks','initialGain','finalGain','bass','muffle','reveal'].includes(key)){revision++;prepared=null;if(play){stopPlayback();startPlayback();}}
  if(textKeys.has(key)||['title','markText','watermark','resolution'].includes(key)){
    const layers=key==='resolution'?['title','mark']:[key.startsWith('title')?'title':'mark'];
    if(/(?:Mark|mark)(?:X|Y|Angle|Anim(?:Time)?|Start|End|Exit(?:Time)?)$/.test(key)||key==='opacity'||key===titleKey('opacity'))paintFrame();
    else{updateTextBitmaps(layers);paintFrame();}
    syncFontSample();
  }
  const out=$('value-'+key);if(out)out.textContent=next+defs[key].suffix;
  if(key==='dense'){
    const count=$('setting-dense');if(count)count.value=next;
    document.querySelectorAll('[data-ring-count]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.ringCount===next)));
  }
  syncControls();
}
$('controls').addEventListener('input',e=>{
  const key=e.target.dataset.key;if(!key||e.target.type==='number')return;
  const value=e.target.type==='checkbox'?e.target.checked:e.target.value;
  update(key,value,e.target.type==='range'&&key!=='bpm'&&key!=='duration');
});
$('controls').addEventListener('change',async e=>{
  const key=e.target.dataset.key;
  if(key){
    if(e.target.type==='number'){ update(key,e.target.value);e.target.value=s[key]; }
    if(key==='watermark'||key==='music')applyTab();
    return;
  }
  if(e.target.id==='variant-count'){variations=+e.target.value;return;}
  const file=e.target.files?.[0];if(!file)return;
  try{
    if(e.target.id==='audio-file'){
      if(file.size>120*1024*1024)throw Error('Выберите аудиофайл до 120 МБ');
      const decoded=await getContext().decodeAudioData(await file.arrayBuffer());
      if(decoded.duration<=0)throw Error('Пустой аудиофайл');
      asset.audio=decoded;
      asset.audioName=file.name+' · '+decoded.duration.toFixed(1)+' с';
      s={...s,music:'file',trim:0,trimLength:0};
      invalidate();safeStatus('Трек загружен');
    }
    if(e.target.id==='midi-file'){
      asset.midi=readMidi(await file.arrayBuffer());asset.midiName=file.name;s={...s,midi:true};invalidate();safeStatus('MIDI загружен');
    }
    if(e.target.id==='font-file'||e.target.id==='title-font-file'){
      if(file.size>16*1024*1024)throw Error('Выберите шрифт до 16 МБ');
      const layer=e.target.id==='title-font-file'?'title':'mark';
      const key=layer==='title'?'titleFont':'font';
      const fontFamily='ZerboclipFont'+Date.now();
      const face=new FontFace(fontFamily,await file.arrayBuffer());
      await face.load();document.fonts.add(face);
      if(asset[key+'Face'])document.fonts.delete(asset[key+'Face']);
      asset[key+'Face']=face;asset[key+'Family']=fontFamily;asset[key+'Name']=file.name;
      s={...s,[layer==='title'?titleKey('font'):'font']:'Custom'};
      updateTextBitmaps([layer]);paintFrame();safeStatus('Шрифт загружен');
    }
    if(e.target.id==='background-file'){
      const bg=await openImage(file);
      asset.background?.close();asset.background=bg;asset.backgroundName=file.name;paintFrame();
    }
    if(e.target.id==='photo-file'){
      const files=[...e.target.files].slice(0,10), results=await Promise.allSettled(files.map(openImage));
      if(results.some(r=>r.status!=='fulfilled')){
        for(const r of results)if(r.status==='fulfilled')r.value.close();
        throw Error('Не удалось открыть одно из изображений');
      }
      asset.photos?.forEach(p=>p.close());
      asset.photos=results.map(r=>r.value);asset.photoNames=files.map(f=>f.name).join(', ');paintFrame();
    }
    saveLocal('settings',s);applyTab();syncControls();
  }catch(error){safeStatus('Файл не загружен. '+(error?.message||'Проверьте формат.'));e.target.value='';}
});
async function openImage(file){
  if(file.size>32*1024*1024)throw Error('Выберите изображение до 32 МБ');
  const original=await createImageBitmap(file);
  const width=Math.min(1920,original.width),height=Math.round(original.height*width/original.width);
  if(width===original.width&&height<=1920)return original;
  const factor=Math.min(1920/original.width,1920/original.height);
  try{return await createImageBitmap(original,{resizeWidth:Math.max(1,Math.round(original.width*factor)),resizeHeight:Math.max(1,Math.round(original.height*factor)),resizeQuality:'high'});}
  finally{original.close();}
}
$('controls').addEventListener('click',e=>{
  const ringCount=e.target.closest('[data-ring-count]');
  if(ringCount){update('dense',ringCount.dataset.ringCount);return;}
  const palette=e.target.closest('[data-palette]');
  if(palette){update('palette',palette.dataset.palette);document.querySelectorAll('[data-palette]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.palette===s.palette)));return;}
  if(e.target.closest('#randomize')){
    const a=Math.random, id=s.mode;const choices=Object.keys(palettes);
    s={...s,seed:randomSeed(),palette:choices[a()*choices.length|0],speed:.72+Math.round(a()*20)*.05,
      gravity:130+Math.round(a()*104)*5,spin:.48+Math.round(a()*30)*.05,gap:36+Math.round(a()*64),glow:30+Math.round(a()*70)};
    refresh('Новые параметры · '+byId[id].title);
  }
  if(e.target.closest('#clear-bg')){asset.background?.close();asset.background=null;asset.backgroundName='';paintFrame();applyTab();}
});
function randomSeed(){
  usedSeeds.add(s.seed);
  let seed;
  do{seed=1+((Math.random()*2147483647)|0);}while(usedSeeds.has(seed));
  usedSeeds.add(seed);
  return seed;
}
function refresh(message,time=.23){
  saveLocal('settings',s);revision++;prepared=null;resetWorld(time);syncControls();applyTab();updateTextBitmaps();
  if(message)safeStatus(message);
}
function chooseMode(id){
  if(!byId[id])return;
  const scene=sceneSettings(id), preserve=[
    'duration','finale','finaleSpin','finishAll','matchTrack','freshSeed','resolution','fps','bitrate','quality','exportEngine','music','initialGain','finalGain','bass','muffle','reveal','trim','trimLength','hits','breaks','midi','beatSync','bpm','drop',
    'passBoost','streakBoost','ringGlow','title','watermark','markText',...textKeys,...scoreboardKeys
  ];
  for(const k of preserve)scene[k]=s[k];
  s=scene;refresh(byId[id].summary);navigate('studio');
}
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let animatedCards=[], visible=new IntersectionObserver(entries=>entries.forEach(entry=>{entry.target.inView=entry.isIntersecting;}));
function card(t,full){
  const b=document.createElement('button');b.type='button';b.className='card';b.dataset.mode=t.id;
  b.setAttribute('aria-pressed',String(s.mode===t.id));b.title=t.title+' · '+t.summary;
  b.innerHTML='<canvas width="126" height="224" aria-hidden="true"></canvas><b>'+escape(t.title)+'</b>'+(full?'<p>'+escape(t.summary)+'</p>':'');
  const c=b.firstChild, g=c.getContext('2d',{alpha:false}), settings={...sceneSettings(t.id),counter:false,stars:false,glow:41,particles:28,blur:0};
  let thumb=createWorld(settings);const offset=['race','plinko','sand','sort','press','roller'].includes(t.id)?1.8:.64;
  advance(thumb,offset);render(g,thumb,{},true);
  const record={el:b,g,settings,thumb,t:offset,full};animatedCards.push(record);visible.observe(b);
  b.onclick=()=>chooseMode(t.id);
  return b;
}
for(const id of ['escape','mass','vortex','shatter'])$('quick-grid').append(card(byId[id],false));
$('template-count').textContent=templates.length;
let group='Все';
function renderGroups(){
  $('groups').replaceChildren();
  for(const name of ['Все',...groups]){
    const b=document.createElement('button');b.type='button';b.textContent=name;b.setAttribute('aria-pressed',String(group===name));
    b.onclick=()=>{group=name;renderGroups();renderCatalog();};$('groups').append(b);
  }
}
function renderCatalog(){
  for(const c of animatedCards.filter(c=>c.full))visible.unobserve(c.el);
  animatedCards=animatedCards.filter(c=>!c.full);
  const needle=$('catalog-search').value.trim().toLowerCase(), dest=$('full-grid');
  const result=templates.filter(t=>(group==='Все'||t.group===group)&&[t.title,t.summary,t.group].join(' ').toLowerCase().includes(needle));
  dest.replaceChildren(...result.map(t=>card(t,true)));
  if(!result.length){const p=document.createElement('p');p.textContent='Шаблоны не найдены.';dest.append(p);}
}
let cardIndex=0;
if(!reduced)setInterval(()=>{
  if(document.hidden)return;
  const candidates=animatedCards.filter(({el,full})=>el.inView&&(!full||$('catalog-dialog').open));
  for(let i=0;i<Math.min(candidates.length,8);i++){
    const c=candidates[(cardIndex++)%candidates.length];
    c.t+=.094*candidates.length/Math.min(candidates.length,8);
    if(c.t>6){c.t=.29;c.thumb=createWorld(c.settings);}
    advance(c.thumb,c.t);render(c.g,c.thumb,{},true);
  }
},94);
$('catalog-search').addEventListener('input',renderCatalog);
let currentRoute='studio';
function navigate(name){if(location.hash!=='#'+name)location.hash=name;else updateRoute();}
function updateRoute(){
  const route=location.hash.slice(1), next=['catalog','videos'].includes(route)?route:'studio';
  currentRoute=next;
  for(const k of ['studio','catalog','videos'])$('nav-'+k).classList.toggle('active',k===next);
  if(next!=='catalog'&&$('catalog-dialog').open)$('catalog-dialog').close();
  if(next!=='videos'&&$('export-dialog').open)$('export-dialog').close();
  if(next==='catalog'&&!$('catalog-dialog').open){renderGroups();renderCatalog();$('catalog-dialog').showModal();}
  if(next==='videos'&&!$('export-dialog').open)$('export-dialog').showModal();
}
window.addEventListener('hashchange',updateRoute);
for(const dialog of document.querySelectorAll('dialog')){
  dialog.querySelector('.close-dialog').onclick=()=>navigate('studio');
  dialog.addEventListener('close',()=>{if(currentRoute===(dialog.id==='catalog-dialog'?'catalog':'videos'))navigate('studio');});
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;applyTab();});
$('play').onclick=()=>{if(play){stopPlayback();safeStatus('Предпросмотр на паузе');}else startPlayback();};
$('restart').onclick=()=>{const was=play;resetWorld(0,false);if(was)startPlayback();};
$('mute').onclick=()=>{
  muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));showIcon($('mute').querySelector('i'),muted?'mute':'volume');
  if(destination)destination.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.025);
};
$('seek').addEventListener('input',()=>{stopPlayback();playTime=+$('seek').value;paintFrame();});
$('reroll').onclick=()=>{s={...s,seed:randomSeed()};refresh('Вариация · seed '+s.seed);};
$('reset').onclick=()=>{s=sceneSettings(s.mode);refresh('Настройки сцены сброшены');};
let drag=null;
function pointer(e){
  const rect=canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)/rect.width*W,y:(e.clientY-rect.top)/rect.height*H};
}
$('controls').addEventListener('click',e=>{
  const layer=e.target.closest('[data-text-layer]')?.dataset.textLayer;
  if(layer){editingText=layer;applyTab();}
  if(e.target.closest('#preview-result')){stopPlayback();playTime=videoDuration;paintFrame();}
});
canvas.addEventListener('pointerdown',e=>{
  const p=pointer(e);
  for(const layer of ['mark','title']){
    paint.save();
    const b=textPlacement(paint,{...s,duration:videoDuration},playTime,asset,layer);
    paint.restore();
    if(!b||b.alpha<.05)continue;
    const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle),sin=Math.sin(b.angle);
    if(Math.abs(dx*c+dy*sin)>Math.max(28,b.bounds.width*b.scale/2+12)
      ||Math.abs(dy*c-dx*sin)>Math.max(26,b.bounds.height*b.scale/2+12))continue;
    const xKey=layer==='title'?titleKey('markX'):'markX', yKey=layer==='title'?titleKey('markY'):'markY';
    drag={id:e.pointerId,xKey,yKey,dx:W*s[xKey]/100-p.x,dy:H*s[yKey]/100-p.y};
    canvas.setPointerCapture(e.pointerId);
    if(tab==='text'&&editingText!==layer){editingText=layer;applyTab();}
    break;
  }
});
canvas.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const p=pointer(e);
  const x=clamp(Math.round((p.x+drag.dx)/W*100),0,100),y=clamp(Math.round((p.y+drag.dy)/H*100),0,100);
  s={...s,[drag.xKey]:x,[drag.yKey]:y};
  for(const [key,value] of [[drag.xKey,x],[drag.yKey,y]]){
    const control=$('setting-'+key);if(control){control.value=value;$('value-'+key).textContent=value+'%';}
  }
  paintFrame();
});
const dropDrag=()=>{if(!drag)return;drag=null;saveLocal('settings',s);};
canvas.addEventListener('pointerup',dropDrag);canvas.addEventListener('pointercancel',dropDrag);canvas.addEventListener('lostpointercapture',dropDrag);
function download(data,name){
  const url=URL.createObjectURL(data), a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function renderPresets(){
  const el=$('presets');el.replaceChildren();
  for(const [i,p] of presets.entries()){
    if(!p?.s)continue;
    const item=document.createElement('div');item.className='preset-row';
    const load=document.createElement('button');load.textContent=p.name;load.title='Загрузить настройки';
    load.onclick=()=>{s=clean(p.s);refresh('Загружен пресет · '+p.name);};
    const save=document.createElement('button');save.textContent='↓';save.setAttribute('aria-label','Скачать пресет '+p.name);
    const remove=document.createElement('button');remove.textContent='×';remove.setAttribute('aria-label','Удалить пресет '+p.name);
    save.onclick=()=>download(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),'zerboclip-preset-'+(i+1)+'.json');
    remove.onclick=()=>{presets.splice(i,1);saveLocal('presets',presets);renderPresets();};
    item.append(load,save,remove);el.append(item);
  }
}
$('save-preset').onclick=()=>{
  const name=byId[s.mode].title+' · '+s.seed;
  presets=[{name,s:{...s}},...presets.filter(p=>p?.name!==name)].slice(0,12);
  saveLocal('presets',presets);renderPresets();safeStatus('Пресет сохранён');
};
$('import-preset').onclick=()=>$('preset-file').click();
$('preset-file').onchange=async e=>{
  try{
    const f=e.target.files[0];if(!f)return;
    if(f.size>500000)throw Error('JSON слишком большой');
    const raw=JSON.parse(await f.text());
    if(!byId[(raw?.s||raw)?.mode])throw Error('В JSON отсутствует шаблон Zerboclip');
    s=clean(raw.s||raw);
    const name=typeof raw.name==='string'?raw.name.slice(0,90):byId[s.mode].title+' · '+s.seed;
    presets=[{name,s:{...s}},...presets.filter(p=>p?.name!==name)].slice(0,12);
    saveLocal('presets',presets);renderPresets();refresh('Пресет импортирован');
  }catch(err){safeStatus('Не удалось импортировать пресет. '+err.message);}
  finally{e.target.value='';}
};

const renderLabels={
  plan:'Вычисляю траектории и столкновения',
  sound:'Сведение музыки и звуков',
  start:'Подготавливаю материалы'
};
function exportStatus(pct,label){
  $('progress').value=pct;$('percent').textContent=pct+'%';$('export-status').textContent=label;
}
function displayHistory(){
  const el=$('output-assets');el.replaceChildren();
  for(const file of history){
    const item=document.createElement('div');item.className='output-item';
    const name=document.createElement('span');name.textContent=file.name;
    const info=document.createElement('small');info.textContent=file.engine+' · '+(file.size/1024/1024).toFixed(1)+' МБ';
    name.append(info);
    const link=document.createElement('a');link.className='button secondary';link.href=file.url;link.download=file.name;link.textContent='Скачать MP4';
    item.append(name,link);el.append(item);
  }
}
function busy(on){
  $('cancel').hidden=!on;$('generate-in-dialog').disabled=on;
  document.querySelectorAll('[data-generate]').forEach(b=>{b.disabled=on;});
}
function threadRequest(job,request,motion,jobAssets,preparedAudio){
  return new Promise((resolve,reject)=>{
    const thread=worker();job.thread=thread;job.reject=reject;
    thread.onerror=e=>reject(Error(e.message||'Воркер экспорта завершился с ошибкой'));
    let fallback=null;
    thread.onmessage=async({data})=>{
      if(data.type==='error')reject(Error(data.error));
      if(data.type==='plan')resolve(data.events);
      if(data.type==='done')resolve(data);
      if(data.type==='progress'){
        const pct=Math.max(job.localProgress||0,data.value);job.localProgress=pct;
        exportStatus(Math.min(100,Math.round(100*(job.index+pct/100)/job.total)),data.label+(job.total>1?' · '+(job.index+1)+' / '+job.total:''));
      }
      if(data.type==='frame'){
        try{
          if(!fallback){
            const c=document.createElement('canvas');c.width=request.s.resolution;c.height=Math.round(c.width*16/9);
            fallback={c,g:c.getContext('2d',{alpha:false}),world:createWorld(request.s,motion)};
          }
          advance(fallback.world,data.i/request.s.fps);render(fallback.g,fallback.world,jobAssets);
          const blob=await new Promise(ok=>fallback.c.toBlob(ok,'image/jpeg',request.s.quality==='high'?.96:.90));
          if(!blob)throw Error('Не удалось получить JPEG-кадр.');
          const bytes=await blob.arrayBuffer();thread.postMessage({type:'frame',bytes},[bytes]);
        }catch(error){reject(error);}
      }
    };
    if(!preparedAudio){thread.postMessage(request);return;}
    const clonedAudio=Array.from({length:preparedAudio.numberOfChannels},(_,i)=>preparedAudio.getChannelData(i));
    try{
      // The offline export mix belongs to this worker. Keep the preview's assets intact.
      thread.postMessage({...request,audio:clonedAudio},clonedAudio.map(channel=>channel.buffer));
    }catch(error){reject(error);}
  }).finally(()=>{job.thread?.terminate();job.thread=null;job.reject=null;});
}
function encoderUrls(){
  const external='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
  const local=location.protocol!=='file:' && document.documentElement.dataset.portable!=='1';
  const base=local?new URL('./vendor/',location.href):new URL(external);
  return {core:new URL('ffmpeg-core.js',base).href,wasm:new URL('ffmpeg-core.wasm',base).href};
}
async function exportVideos(){
  if(job)return;
  navigate('videos');stopPlayback();syncControls();
  if(!window.Worker){exportStatus(0,'Для экспорта нужен браузер с Web Workers.');return;}
  if(s.music==='file'&&!asset.audio){exportStatus(0,'Загрузите трек во вкладке «Звук» или выберите другой источник.');return;}
  if(s.watermark&&s.markText.trim()&&s.font==='Custom'&&!asset.fontFamily||s.title.trim()&&s[titleKey('font')]==='Custom'&&!asset.titleFontFamily){exportStatus(0,'Загрузите выбранный шрифт во вкладке «Текст».');return;}
  const active={cancelled:false,total:variations,index:0,thread:null,reject:null,localProgress:0};
  job=active;busy(true);exportStatus(0,renderLabels.start);
  if(s.freshSeed){
    s={...s,seed:randomSeed()};
    saveLocal('settings',s);
    revision++;prepared=null;
    resetWorld(.23,false);
    syncControls();
    safeStatus('Вариация '+s.seed+' · предпросмотр первого ролика');
  }
  usedSeeds.add(s.seed);
  const fixed={...s,duration:videoDuration}, source={audio:asset.audio,midi:asset.midi};
  let resources={};
  try{
    const sceneMotion=analyze(source.audio,fixed,source.midi);
    resources={photos:[]};
    resources.background=asset.background?await createImageBitmap(asset.background):null;
    resources.titleBitmap=await makeTextBitmap(fixed,asset,'title');
    resources.markBitmap=await makeTextBitmap(fixed,asset,'mark');
    for(const photo of asset.photos||[])resources.photos.push(await createImageBitmap(photo));
    for(let i=0;i<active.total;i++){
      if(active.cancelled)break;
      active.index=i;active.localProgress=0;
      const settings=i===0?fixed:{...fixed,seed:randomSeed()};
      exportStatus(Math.round(i*100/active.total),renderLabels.plan);
      const events=await threadRequest(active,{type:'plan',s:settings,motion:sceneMotion});
      if(active.cancelled)break;
      exportStatus(Math.round((i+.04)*100/active.total),renderLabels.sound);
      const pcm=await mixAudio(settings,source,events);
      if(active.cancelled)break;
      const result=await threadRequest(active,{type:'encode',s:settings,motion:sceneMotion,assets:resources,urls:encoderUrls()},
        sceneMotion,resources,pcm);
      if(active.cancelled)break;
      const blob=new Blob([result.buffer],{type:'video/mp4'});
      if(blob.size<128)throw Error('Кодер вернул пустой MP4');
      const url=URL.createObjectURL(blob);
      history=[{url,engine:result.engine,name:'zerboclip-'+settings.mode+'-'+settings.seed+'.mp4',size:blob.size},...history];
      for(const old of history.slice(7))URL.revokeObjectURL(old.url);
      history=history.slice(0,7);displayHistory();
    }
    if(!active.cancelled)exportStatus(100,active.total===1?'MP4 готов к скачиванию':'Вариации готовы к скачиванию');
  }catch(e){
    if(!active.cancelled)exportStatus($('progress').value,'Экспорт не завершён. '+e.message);
  }finally{
    resources.background?.close();resources.photos?.forEach(b=>b.close());resources.markBitmap?.image.close();resources.titleBitmap?.image.close();
    if(job===active){job=null;busy(false);if(active.cancelled)exportStatus($('progress').value,'Генерация отменена');}
  }
}
$('cancel').onclick=()=>{
  if(!job)return;
  job.cancelled=true;
  job.thread?.terminate();job.reject?.(new DOMException('Генерация отменена','AbortError'));
  exportStatus($('progress').value,'Генерация отменена');
};
for(const b of document.querySelectorAll('[data-generate]'))b.onclick=exportVideos;
$('generate-in-dialog').onclick=exportVideos;
fillIcons();renderPresets();refresh();updateRoute();
document.fonts.ready.then(()=>{updateTextBitmaps();paintFrame();});
