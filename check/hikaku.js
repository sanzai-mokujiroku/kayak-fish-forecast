// 前後比較：古い版と今の版で、代表的な日の点数を並べる。
// 使い方: node check/hikaku.js <古いindex.htmlのパス>
const fs=require('fs'),path=require('path');
function load(file){
  const src=fs.readFileSync(file,'utf8').split('\n');const L=re=>src.findIndex(l=>re.test(l));
  const code=[src[L(/^const WIND_GO/)],src.slice(L(/^const SPECIES/),L(/^function buildEnv/)).join('\n'),
    src.slice(L(/^\/\/=+ 水温の層補正/),L(/^\/\/=+ 釣行ログ連携/)).join('\n')].join('\n');
  const ctx={};new Function('ctx',code+`\nctx.SPECIES=SPECIES;ctx.scoreSpecies=scoreSpecies;ctx.grade=typeof grade!=='undefined'?grade:null;
   ctx.bias=typeof SST_BIAS!=='undefined'?SST_BIAS:0;ctx.A=typeof GRADE_A!=='undefined'?GRADE_A:.75;`)(ctx);
  return ctx;
}
// grade() は描画部にあるので、線だけ使って自前で判定
const mk=(s,A,B,C)=>s>=A?'◎':s>=B?'○':s>=C?'△':'×';
const OLD=load(process.argv[2]), NEW=load(path.join(__dirname,'..','index.html'));
const SUN={1:[6.95,16.95],4:[5.3,18.3],6:[4.55,19.1],8:[5.15,18.6],10:[5.95,17.2],12:[6.75,16.55]};
// model=予報モデルの水温（実測の平年値＋0.6℃くらいで出る）
const SC=[['1月15日・真冬',1,12.9],['4月15日・春',4,12.9],['6月10日・初夏',6,20.4],['8月10日・真夏',8,28.0],['10月15日・秋',10,22.6],['12月1日・初冬',12,17.5],
  ['10月15日・前日に大雨20mm',10,22.6,{precDay:0,precEff:12,prevRain:20}],['10月15日・3日で水温1.5℃低下',10,22.6,{sstTrend:-1.5}]];
function env(ctx,m,model,extra,isNew){
  const d=m===12?'01':'15';const ex=[];for(let k=-2;k<4;k++)ex.push({t:7+k*6.21,cm:k%2?10:30});
  const e={dateStr:`2026-${String(m).padStart(2,'0')}-${m===12?'01':(m===6?'10':(m===8?'10':'15'))}`,month:m,sstAvg:model+(isNew?ctx.bias:0),
    sunrise:SUN[m][0],sunset:SUN[m][1],precDay:0,presMin:1015,thunder:false,tideDay:{extremes:ex,type:'mid',range:28},sstTrend:0};
  if(extra){ if(extra.sstTrend!=null) e.sstTrend=extra.sstTrend; if(extra.prevRain){ if(isNew) e.precEff=extra.precEff; } }
  return e;
}
for(const [name,m,model,extra] of SC){
  const rowsO=OLD.SPECIES.map(sp=>({n:sp.name.replace(/（.*/,''),s:OLD.scoreSpecies(env(OLD,m,model,extra,false),sp,'day').score}));
  const rowsN=NEW.SPECIES.map(sp=>({n:sp.name.replace(/（.*/,''),s:NEW.scoreSpecies(env(NEW,m,model,extra,true),sp,'day').score}));
  const fmt=(r,A,B,C)=>r.slice().sort((a,b)=>b.s-a.s).map(x=>`${x.n}${mk(x.s,A,B,C)}${Math.round(x.s*100)}`);
  const o=fmt(rowsO,.75,.58,.42), n=fmt(rowsN,.80,.63,.45);
  const cnt=(r,A)=>r.filter(x=>x.s>=A).length;
  console.log(`\n■${name}（◎の数：前${cnt(rowsO,.75)} → 後${cnt(rowsN,.80)}）`);
  console.log('  前：'+o.join(' '));
  console.log('  後：'+n.join(' '));
}
