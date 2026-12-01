const item = (id, title, group, summary, palette, options = {}) => ({id,title,group,summary,palette,options});
export const templates = [
  item('escape','Escape Rings','Кольца','Шар ищет проход во вращающихся кольцах. Каждый выход открывает звук.','Ultraviolet',{rings:14,seed:1976}),
  item('mass','3000 Rings','Кольца','Тысячи круглых дуг вращаются вокруг общего центра. Шар выбивает их сериями.','Laser',{dense:3000,passable:300,gap:88,seed:1962,speed:.8,gravity:15,direction:-1,particles:6,shock:false,ballSize:8,background:'#08070b',stars:false,lightning:true}),
  item('vortex','Vortex','Кольца','Цветные круглые дуги образуют спираль из вращающихся проёмов.','Glacier',{dense:360,passable:120,gap:72,spin:1.2,gravity:45,direction:-1,particles:10,shock:false,ballSize:8,lightning:true}),
  item('shatter','Shatter Rings','Кольца','Крупные дуги рассыпаются в яркие осколки.','Ember',{rings:9,thickness:5,particles:95,seed:1979}),
  item('maze','Ring Maze','Кольца','Чередующиеся проходы в концентрическом лабиринте.','Acid',{rings:6,gap:46,spin:.45,seed:1951}),
  item('bounce','Bouncing Ball','Физика','Упругие отскоки в замкнутой арене.','Ultraviolet',{balls:3,speed:1.15}),
  item('shrink','Shrinking Circle','Кольца','После отскоков физическая граница арены плавно сжимается.','Blush',{balls:1}),
  item('fusion','Fusion','Физика','Пары шаров сливаются и растут до финальной формы.','Ember',{balls:16,seed:2007}),
  item('spiro','Spirograph','Узоры','Вращающиеся рычаги рисуют непрерывную розетку.','Glacier'),
  item('poly','Polyrhythm','Узоры','Точки движутся по дорожкам в разных ритмах.','Laser',{balls:8}),
  item('mandala','Mandala','Музыка','Новые венцы лепестков раскрываются на битах.','Blush'),
  item('thread','Thread Clash','Соревнования','Два шара пересекают нити соперника.','Glacier',{balls:2,seed:1957}),
  item('royale','Thread Royale','Соревнования','Группа шаров пересекает нити до последнего участника.','Laser',{balls:8}),
  item('photo','Photo Duel','Соревнования','Две фотографии в роли соперников на нитях.','Blush',{balls:2,ballSize:23,seed:1957}),
  item('triangle','Friends Triangle','Соревнования','Три подписанных шара с треугольной расстановкой.','Ember',{balls:3}),
  item('battle','Battle Royale','Соревнования','Арена сжимается, пока в ней не останется один шар.','Ember',{balls:30}),
  item('score','Race to 100','Соревнования','Попадания в штифты дают очки. Побеждает первый со 100.','Acid',{balls:4,ballSize:11}),
  item('elimination','Elimination','Соревнования','Провалившийся в отверстие шар выбывает.','Glacier',{balls:8}),
  item('war','Color War','Соревнования','Команды перекрашивают клетки. Счётчик показывает доли.','Laser',{balls:8}),
  item('escapeRace','Escape Race','Соревнования','Шары наперегонки проходят свои слои колец.','Blush',{balls:4,rings:7}),
  item('race','Color Race','Соревнования','Шары обгоняют друг друга на падающей трассе.','Laser',{balls:8}),
  item('spectrum','Spectrum','Музыка','Частотные полосы и отражения реагируют на трек.','Glacier'),
  item('pulse','Pulse','Музыка','Неоновые окружности пульсируют на басах.','Ultraviolet'),
  item('piano','Piano Roll','Музыка','Ноты падают на клавиши в момент звучания.','Blush'),
  item('machine','Marble Machine','Музыка','Шары вылетают из двух направляющих к звучащим пластинам.','Acid'),
  item('press','Hydraulic Press','Механизмы','Поршень прижимает шары на конвейере.','Glacier'),
  item('stamp','Stamp Mill','Механизмы','Молотки срабатывают по очереди в ритме музыки.','Ember'),
  item('roller','Roller Crusher','Механизмы','Зубчатые ролики подхватывают шары из воронки.','Laser'),
  item('jaw','Jaw Crusher','Механизмы','Стальные челюсти дробят падающие шары.','Ember'),
  item('piston','Piston Star','Механизмы','Радиальные поршни разбивают шары у стенок камеры.','Blush'),
  item('gyratory','Gyratory Crusher','Механизмы','Эксцентричный диск прижимает шары к внешнему ободу.','Acid'),
  item('twin','Twin Press','Механизмы','Две встречные плиты разбивают шары на пары.','Ultraviolet'),
  item('compactor','Compactor','Механизмы','Камера заполняется шарами и постепенно сжимает их.','Glacier'),
  item('lever','Lever Crusher','Механизмы','Длинный рычаг сметает шары по кругу.','Ember'),
  item('blade','Blade Slicer','Механизмы','Вращающийся нож делит шары на мелкие фрагменты.','Blush'),
  item('sort','Color Sort','Физика','Цветные шары распределяются по своим прозрачным трубам.','Laser'),
  item('plinko','Plinko','Физика','Шары отскакивают от сетки штифтов и наполняют лотки.','Ultraviolet'),
  item('sand','Rainbow Sand','Физика','Цветные песчинки огибают препятствия и собираются слоями.','Ember')
];
export const byId = Object.fromEntries(templates.map(t=>[t.id,t]));
export const groups = [...new Set(templates.map(t=>t.group))];
export const ringCountRange = {min:120,max:30000};
export const palettes = {
  Ultraviolet:[262,328,196,'#110d20'],Laser:[310,176,223,'#090e21'],Glacier:[180,226,262,'#07151e'],
  Ember:[18,46,341,'#1a0d13'],Acid:[91,164,205,'#0d1916'],Blush:[328,273,32,'#1b1021'],
  Pastel:[298,192,52,'#191529'],Ocean:[218,179,198,'#071723'],Cosmos:[239,288,338,'#0b1023'],
  Mono:[224,224,224,'#14151b']
};
export const textStyleDefaults = {
  font:'Arial', markSize:35, markColor:'#ffffff', opacity:85, bold:true, markItalic:false,
  markAlign:'center', markCase:'natural', markWidth:92, markLineHeight:123,
  outline:0, outlineColor:'#0b0914', shadow:4, markShadowColor:'#03020b', markShadowX:0, markShadowY:2,
  markGlow:0, spacing:0, markX:50, markY:81, markAngle:0, markAnim:'fade', markAnimTime:.72,
  markStart:0, markEnd:0, markExit:'none', markExitTime:.45, markGradient:false, markColor2:'#c687ff',
  markGradientAngle:90, markBoxOpacity:0, markBoxColor:'#10101a', markPadding:10, markRadius:8
};
export const titleKey=key=>'titleStyle'+key[0].toUpperCase()+key.slice(1);
const titleStyleDefaults=Object.fromEntries(Object.entries({
  ...textStyleDefaults,font:'Inter',markSize:38,markColor:'#f6efff',opacity:100,markY:11.7,
  markAnim:'none',shadow:16,markShadowY:0,markWidth:89
}).map(([key,value])=>[titleKey(key),value]));
export const scoreboardDefaults = {
  counter:true, counterTarget:'all', counterFormat:'remaining', counterLabel:'',
  counterSize:42, counterColor:'#f9f2ff', counterOpacity:85, counterX:50, counterY:0,
  counterBar:false, counterHideOnResult:false, counterBackground:0, counterBoxColor:'#151020',
  result:true, resultWhen:'end', resultSeconds:2.5, resultTitle:'РЕЗУЛЬТАТ',
  resultText:'', resultSize:30, resultColor:'#fff7ff', resultOpacity:100,
  resultX:50, resultY:90, resultBackground:65, resultBoxColor:'#151020'
};
export const defaults = {
  mode:'escape', seed:1958, freshSeed:true, duration:15, finale:true, finaleSpin:100, finishAll:true, matchTrack:false, resolution:1080, fps:60, bitrate:10, quality:'balanced', exportEngine:'auto',
  balls:1, ballSize:10, speed:1, passBoost:50, streakBoost:90, gravity:385, bounce:.98, rings:14, dense:3000, corridor:40, passable:0, thickness:2.3, gap:69, spin:1,
  direction:1, palette:'Ultraviolet', material:'glass', background:'#0b0914', particles:65, glow:62, ringGlow:82, trail:62, blur:22,
  rainbow:false, rgb:false, shock:true, flash:false, shake:false, glitch:false, lightning:false, stars:true, ...scoreboardDefaults,
  title:'', names:'', music:'beat', initialGain:42, finalGain:82, bass:5, muffle:87, reveal:45, trim:0, trimLength:0,
  hits:true, breaks:true, midi:false, beatSync:true, bpm:126, drop:0,
  watermark:false, markText:'', ...textStyleDefaults, ...titleStyleDefaults
};
export function sceneSettings(id) {
  const t=byId[id] || templates[0];
  return {...defaults, mode:t.id, palette:t.palette, ...t.options};
}
export function hue(s,i,t=0) {
  const p=palettes[s.palette] || palettes.Ultraviolet;
  const cycle=s.rainbow ? i*16+t*54 : p[0]+(p[1]+360-p[0])%360*.5*(1-Math.cos(i*.20))+t*6;
  return ((cycle%360)+360)%360;
}
export const ringModes = new Set(['escape','mass','vortex','shatter','maze','bounce','shrink','elimination','escapeRace']);
export const passableModes = new Set(['escape','mass','vortex','shatter','maze','escapeRace']);
export const winnerModes = new Set(['escapeRace','elimination','battle','thread','royale','photo','triangle','race','score']);
export const ringCount = s=>s.mode==='mass'||s.mode==='vortex'?s.dense:s.rings;
export const patternModes = new Set(['spiro','poly','mandala','spectrum','pulse','piano','machine']);
export const industrialModes = new Set(templates.filter(t=>t.group==='Механизмы').map(t=>t.id));
