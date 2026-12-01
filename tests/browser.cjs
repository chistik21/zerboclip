const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync,rmSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {chromium}=require(process.env.ZC_PLAYWRIGHT||'playwright');

function audioFixture(file){
  const rate=48000, len=rate*6;
  const b=Buffer.alloc(44+len*2);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(len*2,40);
  for(let i=0;i<len;i++)b.writeInt16LE(Math.round(6500*Math.sin(i*2*Math.PI*82/rate)+3800*Math.sin(i*2*Math.PI*400/rate)+6800*Math.sin(i*2*Math.PI*2200/rate)),44+i*2);
  writeFileSync(file,b);
}
function tone(pcm,from,to,frequency){
  const rate=48000, first=Math.round(from*rate), last=Math.round(to*rate);
  let real=0,imag=0;
  for(let i=first;i<last;i++){
    const v=pcm.readFloatLE(i*4), a=2*Math.PI*frequency*i/rate;
    real+=v*Math.cos(a);imag+=v*Math.sin(a);
  }
  return 2*Math.hypot(real,imag)/(last-first);
}
async function test(){
  const dir=mkdtempSync(join(tmpdir(),'zerboclip-test-'));
  const browser=await chromium.launch({executablePath:process.env.ZC_CHROME||undefined,headless:true,args:['--no-sandbox']});
  const url=process.env.ZC_URL||'http://localhost:8000/';
  const audio=join(dir,'tones.wav'), output=join(dir,'video.mp4');
  const font=process.env.ZC_FONT||join(__dirname,'../vendor/inter-latin.woff2');
  audioFixture(audio);
  try{
    const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:930}});
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    // Listen to the actual offline mix at the middle of repeated fragments.
    const seams=await page.evaluate(async()=>{
      const {mixAudio}=await import('./js/audio.js');
      const {sceneSettings}=await import('./js/catalog.js');
      const src=new AudioBuffer({length:24000,sampleRate:48000,numberOfChannels:1});
      src.getChannelData(0).fill(.14);
      const settings={...sceneSettings('thread'),duration:2,music:'file',trimLength:.019,
        finalGain:65,bass:0,hits:false,breaks:false};
      const mixed=await mixAudio(settings,{audio:src},[]);
      const pcm=mixed.getChannelData(0);
      let min=Infinity,max=-Infinity;
      for(let i=24000;i<72000;i++){min=Math.min(min,pcm[i]);max=Math.max(max,pcm[i]);}
      return {min,max};
    });
    assert.ok(seams.min>.04&&seams.max-seams.min<.004,'a very short trimmed track loops without mid-video dropouts');
    const gate=await page.evaluate(async()=>{
      const {mixAudio}=await import('./js/audio.js');
      const {sceneSettings}=await import('./js/catalog.js');
      const rate=48000, duration=6;
      const audio=new AudioBuffer({length:rate*duration,sampleRate:rate,numberOfChannels:1});
      const signal=audio.getChannelData(0);
      for(let i=0;i<signal.length;i++)signal[i]=.16*Math.sin(i*2*Math.PI*2200/rate)+.13*Math.sin(i*2*Math.PI*400/rate);
      const s={...sceneSettings('mass'),duration,music:'file',hits:false,breaks:false,finale:true};
      const events=[
        {kind:'gap',t:1,p:1},
        {kind:'hit',t:1.10,p:0},
        {kind:'break',t:2,p:1},
        {kind:'gap',t:4.3,p:1},
        {kind:'hit',t:4.4,p:0}
      ];
      const [mixed,finished,bounce,shrink,maxWall]=await Promise.all([
        mixAudio(s,{audio},events),
        mixAudio(s,{audio},[...events,{kind:'break',t:4.8,p:0,allRingsPassed:true}]),
        mixAudio({...s,mode:'bounce'},{audio},[{kind:'hit',t:3,p:0}]),
        mixAudio({...s,mode:'shrink'},{audio},[{kind:'hit',t:3,p:0}]),
        mixAudio({...s,mode:'bounce',initialGain:30,muffle:100},{audio},[])
      ]);
      const band=(buffer,a,b,hz=2200)=>{
        const samples=buffer.getChannelData(0),first=Math.round(a*rate),last=Math.round(b*rate);
        let real=0,imag=0;
        for(let i=first;i<last;i++){
          const phase=i*2*Math.PI*hz/rate;
          real+=samples[i]*Math.cos(phase);
          imag+=samples[i]*Math.sin(phase);
        }
        return 2*Math.hypot(real,imag)/(last-first);
      };
      const openMid=band(finished,5.1,5.25,400);
      return {
        baseline:band(mixed,.5,.65), nearMiss:band(mixed,1.02,1.15),
        pass:band(mixed,2.06,2.12), pause:band(mixed,3,3.15),
        finale:band(mixed,5.1,5.25), finalRing:band(finished,5.1,5.25),
        bounce:band(bounce,3.5,3.65),shrink:band(shrink,5,5.15),
        midRatio:band(bounce,3.5,3.65,400)/openMid,
        strongestWallMidRatio:band(maxWall,3.5,3.65,400)/openMid
      };
    });
    assert.ok(gate.pass>gate.baseline*4,'music opens at a confirmed pass');
    assert.ok(gate.baseline>gate.finalRing*.055,'highs are reduced but never cut to silence');
    assert.ok(gate.midRatio>.28&&gate.midRatio<.70,'lower mids are audible inside the ring');
    assert.ok(gate.strongestWallMidRatio>.20,'lower mids remain audible at maximum wall settings');
    for(const key of ['nearMiss','pause','finale','bounce','shrink'])
      assert.ok(Math.abs(gate[key]/gate.baseline-1)<.04,key+' stays at the muffled profile');
    assert.ok(gate.finalRing>gate.baseline*4,'true last ring leaves the music open');
    const halo=await page.evaluate(async()=>{
      const {render}=await import('./js/render.js');
      const {createWorld,W,H,X,Y}=await import('./js/physics.js');
      const {sceneSettings}=await import('./js/catalog.js');
      const canvas=document.createElement('canvas');
      canvas.width=W;canvas.height=Math.round(H);
      const g=canvas.getContext('2d');
      const s={...sceneSettings('bounce'),stars:false,glow:0};
      const world=createWorld(s);
      const x=Math.round(X+world.rings[0].r+8), y=Math.round(Y);
      const sum=()=>Array.from(g.getImageData(x,y,1,1).data.slice(0,3)).reduce((a,b)=>a+b,0);
      render(g,createWorld({...s,ringGlow:0}));
      const unlit=sum();render(g,world);
      return sum()-unlit;
    });
    assert.ok(halo>12,'neon adds light beyond the physical arc');
    await page.getByRole('heading',{name:'Escape Rings',exact:true}).waitFor();
    await page.locator('#nav-catalog').click();
    await page.locator('#full-grid .card').last().waitFor();
    const catalog=await page.locator('#full-grid .card').evaluateAll(nodes=>nodes.map(n=>[n.dataset.mode,n.querySelector('b').textContent]));
    assert.equal(catalog.length,38);
    for(const [id,title] of catalog){
      const card=page.locator('#full-grid .card[data-mode="'+id+'"]');
      await card.click();
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
      await page.locator('#nav-catalog').click();
    }
    await page.locator('#catalog-search').fill('3000 Rings');
    await page.locator('#full-grid .card[data-mode=mass]').click();
    await page.getByRole('tab',{name:'Физика'}).click();
    assert.equal(await page.locator('#setting-streakBoost').inputValue(),'90');
    const count=page.locator('#setting-dense');
    assert.equal(await count.inputValue(),'3000');
    await page.locator('[data-ring-count="30000"]').click();
    assert.equal(await count.inputValue(),'30000');
    await count.fill('4201');
    await count.press('Tab');
    assert.equal(await count.inputValue(),'4201');
    await page.getByRole('tab',{name:'Текст'}).click();
    await page.locator('[data-text-layer=counter]').click();
    const total=page.locator('#counter-total');
    const countText=await total.textContent();
    assert.match(countText.replace(/\s/g,''),/4201из4201/);
    await page.locator('#setting-counterTarget').selectOption('goal');
    assert.match((await total.textContent()).replace(/\s/g,''),/300из4201/);
    await page.locator('#setting-counterTarget').selectOption('all');
    await page.locator('#setting-counterFormat').selectOption('fraction');
    await page.getByRole('tab',{name:'Физика'}).click();
    await page.locator('[data-ring-count="3000"]').click();
    const passable=page.locator('#setting-passable');
    assert.equal(await passable.inputValue(),'300');
    await passable.fill('72');await passable.press('Tab');
    assert.equal(await passable.inputValue(),'72');
    await page.getByRole('tab',{name:'Звук'}).click();
    await page.locator('#audio-file').setInputFiles(audio);
    await page.getByText(/tones.wav/).waitFor();
    await page.locator('#setting-hits').uncheck();
    await page.locator('#setting-breaks').uncheck();
    await page.locator('#setting-drop').fill('2.8');
    await page.locator('#setting-drop').press('Tab');
    await page.locator('#setting-trim').fill('0.5');
    await page.locator('#setting-trim').press('Tab');
    await page.locator('#setting-trimLength').fill('5.2');
    await page.locator('#setting-trimLength').press('Tab');
    await page.getByRole('tab',{name:'Текст'}).click();
    await page.locator('[data-text-layer=title]').click();
    await page.locator('#setting-title').fill('Заголовок\nдве строки');
    await page.locator('#title-font-file').setInputFiles(font);
    await page.getByText(/Шрифт загружен/).waitFor();
    await page.locator('#setting-titleStyleMarkAlign').selectOption('left');
    await page.locator('summary').getByText('Подложка',{exact:true}).click();
    await page.locator('#setting-titleStyleMarkBoxColor').fill('#00ff28');
    await page.locator('#setting-titleStyleMarkBoxOpacity').evaluate(input=>{
      input.value=100;input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await page.locator('summary').getByText('Время и анимация',{exact:true}).click();
    await page.locator('#setting-titleStyleMarkStart').fill('1.4');
    await page.locator('#setting-titleStyleMarkStart').press('Tab');
    await page.locator('[data-text-layer=mark]').click();
    await page.locator('#setting-watermark').check();
    await page.locator('#setting-markText').fill('ZERBO STUDIO');
    await page.locator('#font-file').setInputFiles(font);
    await page.getByText(/Шрифт загружен/).waitFor();
    await page.locator('summary').getByText('Время и анимация',{exact:true}).click();
    await page.locator('#setting-markAnim').selectOption('none');
    const p=await page.locator('#preview').boundingBox();
    await page.mouse.move(p.x+p.width*.50,p.y+p.height*.81);
    await page.mouse.down();
    await page.mouse.move(p.x+p.width*.62,p.y+p.height*.65,{steps:6});
    await page.mouse.up();
    assert.equal(Number(await page.locator('#setting-markX').inputValue()),62);
    await page.getByRole('button',{name:'Воспроизвести',exact:true}).click();
    await page.getByRole('button',{name:'Пауза',exact:true}).click();
    await page.getByRole('tab',{name:'Видео'}).click();
    const finale=page.locator('#setting-finale');
    assert.equal(await finale.isChecked(),true);
    const finish=page.locator('#setting-finishAll');
    assert.equal(await finish.isChecked(),true);
    await finale.uncheck();
    assert.equal(await finish.isDisabled(),true);
    await finale.check();
    assert.equal(await finish.isEnabled(),true);
    const duration=page.locator('#setting-duration');
    await duration.fill('9');
    await duration.press('Tab');
    await page.locator('#setting-resolution').selectOption('360');
    await page.locator('#setting-fps').selectOption('30');
    const toggle=page.getByRole('switch',{name:'Длина видео под трек'});
    await toggle.check();
    assert.equal(await duration.inputValue(),'5.2');
    assert.equal(await duration.isDisabled(),true);
    assert.equal(await page.locator('#seek').getAttribute('max'),'5.2');
    await toggle.uncheck();
    assert.equal(await duration.inputValue(),'9');
    assert.equal(await duration.isEnabled(),true);
    await toggle.check();
    await page.getByRole('tab',{name:'Текст'}).click();
    await page.locator('[data-text-layer=result]').click();
    await page.locator('#setting-resultTitle').fill('ИТОГ ПРОЛЁТА');
    await page.locator('#setting-resultText').fill('{passed} / {total} · {percent}%');
    await page.locator('summary').getByText('Оформление',{exact:true}).click();
    await page.locator('#setting-resultBoxColor').fill('#ff1306');
    await page.locator('#preview-result').click();
    assert.equal(await page.locator('#seek').inputValue(),'5.2');
    await page.getByRole('tab',{name:'Видео'}).click();
    const autoVariation=page.locator('#setting-freshSeed');
    assert.equal(await autoVariation.isChecked(),true);
    await autoVariation.uncheck();
    if(process.env.ZC_WASM)await page.locator('#setting-exportEngine').selectOption('wasm');
    await page.locator('.top-generate').click();
    const link=page.getByRole('link',{name:'Скачать MP4'});
    await link.waitFor({timeout:180000});
    const pending=page.waitForEvent('download');
    await link.click();
    await (await pending).saveAs(output);
    const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',output],{encoding:'utf8'}));
    const [video,sound]=streams;
    assert.equal(video.codec_name,'h264');
    assert.equal(sound.codec_name,'aac');
    assert.equal(video.width,360);assert.equal(video.height,640);
    assert.equal(video.avg_frame_rate,'30/1');
    assert.equal(Number(video.nb_frames),156);
    const greenPixels=time=>{
      const pixels=execFileSync('ffmpeg',['-v','error','-ss',String(time),'-i',output,'-frames:v','1','-vf','crop=360:85:0:35','-f','rawvideo','-pix_fmt','rgb24','-']);
      let count=0;
      for(let i=0;i<pixels.length;i+=3)if(pixels[i+1]>190&&pixels[i]<60&&pixels[i+2]<85)count++;
      return count;
    };
    assert.ok(greenPixels(1.0)<30,'title is hidden before its start time');
    assert.ok(greenPixels(2.0)>1000,'exported title includes its colored background');
    const redPixels=time=>{
      const pixels=execFileSync('ffmpeg',['-v','error','-ss',String(time),'-i',output,'-frames:v','1','-vf','crop=360:70:0:540','-f','rawvideo','-pix_fmt','rgb24','-']);
      let count=0;
      for(let i=0;i<pixels.length;i+=3)if(pixels[i]>145&&pixels[i+1]<65&&pixels[i+2]<65)count++;
      return count;
    };
    assert.ok(redPixels(1.5)<20,'the result is absent before its end window');
    assert.ok(redPixels(4.8)>700,'the result card appears in the exported finale');
    assert.ok(Math.abs(Number(video.duration)-5.2)<.001);
    assert.ok(Math.abs(Number(video.duration)-Number(sound.duration))<.05);
    const {sceneSettings}=await import('../js/catalog.js');
    const {simulate}=await import('../js/physics.js');
    const events=simulate({...sceneSettings('mass'),duration:5.2,drop:2.8,passable:72},{drop:2.8});
    const opening=events.find(e=>e.kind==='break').t;
    const completed=events.find(e=>e.allRingsPassed);
    assert.ok(completed&&completed.t<4.8);
    assert.equal(events.filter(e=>e.kind==='break').length,3000);
    assert.equal(events.some(e=>e.kind==='break'&&e.p===1&&e.t<opening+.2),false);
    const pcm=execFileSync('ffmpeg',['-v','error','-i',output,'-map','0:a:0','-ac','1','-ar','48000','-f','f32le','-'],{maxBuffer:8*1024*1024});
    const quiet=tone(pcm,opening-.24,opening-.08,2200);
    assert.ok(tone(pcm,opening+.10,opening+.22,2200)>quiet*4,'treble opens on the first confirmed pass');
    assert.ok(tone(pcm,opening+.10,opening+.22,82)>tone(pcm,opening-.24,opening-.08,82)*2,'bass opens on the first confirmed pass');
    assert.equal(events.some(e=>e.kind==='break'&&e.t>1.8&&e.t<2.65),false);
    const pause=tone(pcm,2.42,2.55,2200), open=tone(pcm,opening+.10,opening+.22,2200);
    const pauseMid=tone(pcm,2.42,2.55,400), openMid=tone(pcm,opening+.10,opening+.22,400);
    assert.ok(pause>open*.05&&pause<open*.27,'exported music is muffled but present during the mid-video bounce');
    assert.ok(pauseMid>openMid*.28&&pauseMid<openMid*.70,'exported mids stay audible during the bounce');
    for(const hz of [82,2200]){
      const first=tone(pcm,4.81,4.91,hz), last=tone(pcm,5.01,5.11,hz);
      assert.ok(last>tone(pcm,opening-.24,opening-.08,hz)*2,'continuous passes open the music at '+hz+' Hz');
      assert.ok(Math.abs(20*Math.log10(last/first))<.8,'steady ending at '+hz+' Hz');
    }
    await page.locator('#export-dialog .close-dialog').click();
    if(!process.env.ZC_WASM){
      await autoVariation.check();
      await toggle.uncheck();
      await duration.fill('2');
      await duration.press('Tab');
      const selected=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('zc.settings')));
      const fixed=await selected();
      const exports=[];
      for(let index=0;index<2;index++){
        await page.locator('.top-generate').click();
        await page.getByText('MP4 готов к скачиванию',{exact:true}).waitFor({timeout:180000});
        const current=await selected();
        const file=join(dir,'variation-'+index+'.mp4');
        const pending=page.waitForEvent('download');
        await page.getByRole('link',{name:'Скачать MP4'}).first().click();
        const downloaded=await pending;
        assert.equal(downloaded.suggestedFilename(),'zerboclip-mass-'+current.seed+'.mp4');
        await downloaded.saveAs(file);
        const frame=execFileSync('ffmpeg',['-v','error','-ss','0.4','-i',file,'-frames:v','1','-f','framemd5','-']);
        exports.push({seed:current.seed,frame:frame.toString()});
        assert.deepEqual({...current,seed:fixed.seed},fixed);
        await page.locator('#export-dialog .close-dialog').click();
      }
      assert.notEqual(exports[0].seed,fixed.seed);
      assert.notEqual(exports[0].seed,exports[1].seed);
      assert.notEqual(exports[0].frame,exports[1].frame,'decoded frames from separate exports differ');
    }
    await page.locator('.top-generate').click();
    await page.locator('#cancel').click();
    await page.getByText('Генерация отменена',{exact:true}).waitFor();
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto(url);
    await mobile.getByRole('heading',{name:'Escape Rings',exact:true}).waitFor();
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log('38 scenes, passable rings, track-length switch, trim and manual duration, WAV gating on confirmed passes, mid-video bounce, custom font, drag, preview, H.264/AAC, cancellation, mobile layout');
  }finally{
    await browser.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
