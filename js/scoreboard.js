import { passableModes } from './catalog.js';

const numberFormat=new Intl.NumberFormat('ru-RU');
export const formatNumber=n=>numberFormat.format(n);

export function ringProgress(w,actor){
  const total=w.s.counterTarget==='goal'?w.goal:w.total;
  const passed=Math.max(0,Math.min(total,actor?.next??w.count));
  const fraction=total>0?passed/total:0;
  return {total,passed,remaining:total-passed,fraction,percent:Math.floor(fraction*100)};
}

export function ringCounterText(format,p){
  if(format==='passed')return formatNumber(p.passed);
  if(format==='fraction')return formatNumber(p.passed)+' / '+formatNumber(p.total);
  if(format==='percent')return p.percent+'%';
  return formatNumber(p.remaining);
}

export function resultContent(w){
  const {s,t}=w;
  if(!s.result)return null;
  const winner=w.winner>=0?(s.names.split(',')[w.winner]?.trim()||'Шар '+(w.winner+1)):'';
  if(!passableModes.has(s.mode)){
    if(!winner)return null;
    const text=s.resultText||'{winner} победил';
    return {title:s.resultTitle,lines:text.replaceAll('{winner}',()=>winner).split('\n')};
  }
  const p=ringProgress(w);
  const reached=p.total>0&&p.remaining===0;
  const endWindow=t>=Math.max(0,s.duration-s.resultSeconds);
  if(s.resultWhen==='success'?!reached:!endWindow)return null;
  const values={
    passed:formatNumber(p.passed),total:formatNumber(p.total),
    remaining:formatNumber(p.remaining),percent:String(p.percent),winner
  };
  const summary='Пройдено {passed} из {total}';
  const text=s.resultText||(winner?'{winner} победил\n'+summary:summary);
  return {title:s.resultTitle,lines:text.replace(/\{(passed|total|remaining|percent|winner)\}/g,(_,key)=>values[key]).split('\n')};
}
