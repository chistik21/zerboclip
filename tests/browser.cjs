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
  for(let i=0;i<len;i++)b.writeInt16LE(Math.round(6500*Math.sin(i*2*Math.PI*82/rate)+6800*Math.sin(i*2*Math.PI*2200/rate)),44+i*2);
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
    const count=page.locator('#setting-dense');
    assert.equal(await count.inputValue(),'3000');
    await page.locator('[data-ring-count="30000"]').click();
    assert.equal(await count.inputValue(),'30000');
    await count.fill('4201');
    await count.press('Tab');
    assert.equal(await count.inputValue(),'4201');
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
    await page.locator('#setting-watermark').check();
    await page.locator('#setting-markText').fill('ZERBO STUDIO');
    await page.locator('#font-file').setInputFiles(font);
    await page.getByText(/Шрифт загружен/).waitFor();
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
    await finale.uncheck();await finale.check();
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
    assert.ok(Math.abs(Number(video.duration)-5.2)<.001);
    assert.ok(Math.abs(Number(video.duration)-Number(sound.duration))<.05);
    const {sceneSettings}=await import('../js/catalog.js');
    const {simulate}=await import('../js/physics.js');
    const events=simulate({...sceneSettings('mass'),duration:5.2,drop:2.8,passable:72},{drop:2.8});
    const opening=events.find(e=>e.kind==='gap').t;
    assert.equal(events.some(e=>e.kind==='break'&&e.p===1&&e.t<opening+.2),false);
    const pcm=execFileSync('ffmpeg',['-v','error','-i',output,'-map','0:a:0','-ac','1','-ar','48000','-f','f32le','-'],{maxBuffer:8*1024*1024});
    const quiet=tone(pcm,opening-.24,opening-.08,2200);
    assert.ok(tone(pcm,opening+.10,opening+.22,2200)>quiet*12,'treble opens on the first gap');
    assert.ok(tone(pcm,opening+.10,opening+.22,82)>tone(pcm,opening-.24,opening-.08,82)*2,'bass opens on the first gap');
    for(const hz of [82,2200]){
      const first=tone(pcm,4.81,4.91,hz), last=tone(pcm,5.01,5.11,hz);
      assert.ok(last>tone(pcm,opening-.24,opening-.08,hz)*2,'full ending at '+hz+' Hz');
      assert.ok(Math.abs(20*Math.log10(last/first))<.8,'steady ending at '+hz+' Hz');
    }
    await page.locator('#export-dialog .close-dialog').click();
    await page.locator('.top-generate').click();
    await page.locator('#cancel').click();
    await page.getByText('Генерация отменена',{exact:true}).waitFor();
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto(url);
    await mobile.getByRole('heading',{name:'Escape Rings',exact:true}).waitFor();
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log('38 scenes, passable rings, track-length switch, trim and manual duration, WAV opening on first gap, custom font, drag, preview, H.264/AAC, cancellation, mobile layout');
  }finally{
    await browser.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
