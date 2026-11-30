import { build } from 'esbuild';
import { readFile,writeFile } from 'node:fs/promises';

const unicode={
  latin:'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  cyrillic:'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  'cyrillic-ext':'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F'
};
const fonts=await Promise.all(Object.entries(unicode).map(async([name,range])=>({
  range, data:(await readFile('vendor/inter-'+name+'.woff2')).toString('base64')
})));
const buildScript=async(entry,define={})=>{
  const result=await build({entryPoints:[entry],bundle:true,write:false,format:'iife',target:['es2021'],
    charset:'utf8',minify:false,define,legalComments:'inline'});
  return result.outputFiles[0].text;
};
const worker=await buildScript('js/export-worker.js',{canvasFonts:JSON.stringify(fonts)});
const ui=await buildScript('js/ui.js',{exportWorkerCode:JSON.stringify(worker)});
const source=await readFile('studio.html','utf8'), css=await readFile('studio.css','utf8');
const fontCss=fonts.map(({range,data})=>"@font-face{font-family:Inter;src:url(data:font/woff2;base64,"+data+") format('woff2');font-weight:100 900;font-display:swap;unicode-range:"+range+"}").join('\n');
const output=source.replace('/* INLINE_CSS */',()=>fontCss+'\n'+css).replace('/* INLINE_JS */',()=>ui.replace(/<\/script/gi,'<\\/script'));
await writeFile('index.html',output);
if(process.argv[2])await writeFile(process.argv[2],output.replace('<html lang="ru">','<html lang="ru" data-portable="1">'));
