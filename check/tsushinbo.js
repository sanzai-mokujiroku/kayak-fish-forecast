// 通信簿：ツールの「月ごとの平均点」と、富山湾の「月ごとの漁獲量の平年値」を比べる。
// 使い方: node check/tsushinbo.js   （index.html の判定ロジックをそのまま読み込んで計算する）
// 漁獲データ: 富山県水産研究所「富山湾 漁況・海況概報」各月の「平年（過去10年平均）」。
//   概報に載るのは、その月の上位10種ほど。載っていない月は「少ない（上位外）」として扱う。
const fs=require('fs'), path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').split('\n');
const L=re=>src.findIndex(l=>re.test(l));
const code=[
  src[L(/^const WIND_GO/)],
  src.slice(L(/^const SPECIES/), L(/^function buildEnv/)).join('\n'),
  src.slice(L(/^\/\/=+ 水温の層補正/), L(/^\/\/=+ 釣行ログ連携/)).join('\n'),
].join('\n');
const ctx={}; new Function('ctx', code+'\nctx.SPECIES=SPECIES;ctx.scoreSpecies=scoreSpecies;ctx.gradeCls=gradeCls;ctx.GRADE=[GRADE_A,GRADE_B,GRADE_C];')(ctx);
// 試し：SEASON_X=0.6 node check/tsushinbo.js で旬の重さを0.6倍（減った分は水温へ）にして比べられる
const SX=+(process.env.SEASON_X||1);
if(SX!==1) for(const sp of ctx.SPECIES){const w=sp.weight,d=w.season*(1-SX);w.season-=d;w.temp+=d;}

// 富山湾の表面水温の平年値（同じ概報・観測速報の「水温値−平年差」から。観測日の値）
const SST_NORMAL=[['01-06',13.4],['01-25',11.4],['03-08',10.2],['04-06',10.9],['04-27',13.9],['06-01',18.7],['06-25',22.3],
  ['08-02',27.5],['08-30',26.8],['09-27',23.9],['11-04',19.9],['12-01',16.9]];
function doy(md){const [m,d]=md.split('-').map(Number);return [0,31,59,90,120,151,181,212,243,273,304,334][m-1]+d;}
function sstNormal(md){const x=doy(md),P=SST_NORMAL.map(([k,v])=>[doy(k),v]);
  for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];const bx=b[0]+(i+1===P.length?365:0),xx=x<a[0]?x+365:x;
    if(xx>=a[0]&&xx<=bx) return a[1]+(b[1]-a[1])*(xx-a[0])/(bx-a[0]);} return P[0][1];}
// 富山の日の出・日の入り（月の15日ごろ、おおよそ）
const SUN={1:[6.95,16.95],2:[6.6,17.45],3:[6.0,17.9],4:[5.3,18.3],5:[4.75,18.75],6:[4.55,19.1],7:[4.75,19.05],8:[5.15,18.6],9:[5.55,17.9],10:[5.95,17.2],11:[6.4,16.65],12:[6.8,16.55]};
// 潮：中潮、満干の時刻を1時間ずつずらした12通りの平均（どの日でも起こりうる潮の平均）
function envFor(m, phase, tideType){
  const md=`${String(m).padStart(2,'0')}-15`;
  const ex=[];for(let k=-2;k<4;k++){ex.push({t:phase+k*6.21,cm:k%2?10:30});}
  return {dateStr:`2026-${md}`,month:m,sstAvg:sstNormal(md),sunrise:SUN[m][0],sunset:SUN[m][1],
    precDay:0,presMin:1015,thunder:false,tideDay:{extremes:ex,type:tideType||'mid',range:28},sstTrend:0};  // 富山の潮位差はおよそ20〜40cm
}
function monthScore(sp,m,scope){let s=0,n=0;for(let p=0;p<12;p++){for(const ty of ['big','mid','small']){
  s+=ctx.scoreSpecies(envFor(m,p,ty),sp,scope||'day').score;n++;}}return s/n;}
const SG=JSON.parse(fs.readFileSync(path.join(__dirname,'seigyoki.json'),'utf8'));
const mix=(ks)=>{const T=SG._tons;let tot=ks.reduce((p,k)=>p+T[k],0);return SG[ks[0]].map((_,i)=>ks.reduce((p,k)=>p+SG[k][i]*T[k],0)/tot);};
// ツールの魚 → 研究報告の魚（カワハギはウマヅラハギ込みなので参考扱い）
const CATCH={aori:SG.aori,buri:mix(['buri','gando']),kobuRI:mix(['fukuragi','sawara']),hata:SG.kijihata,flat:SG.hirame,aji:SG.aji,
  tachi:SG.tachiuo,madai:SG.madai,suzuki:SG.suzuki,chinu:SG.kurodai,kamasu:SG.kamasu,akamutsu:SG.akamutsu,kawahagi:SG.kawahagirui};
const REF={kawahagi:1};
function spearman(a,b){const rk=v=>{const s=v.map((x,i)=>[x,i]).sort((p,q)=>p[0]-q[0]);const r=Array(v.length);
  for(let i=0;i<s.length;){let j=i;while(j+1<s.length&&s[j+1][0]===s[i][0])j++;for(let k=i;k<=j;k++)r[s[k][1]]=(i+j)/2;i=j+1;}return r;};
  const x=rk(a),y=rk(b),mx=x.reduce((p,q)=>p+q)/x.length,my=y.reduce((p,q)=>p+q)/y.length;
  let n=0,dx=0,dy=0;for(let i=0;i<x.length;i++){n+=(x[i]-mx)*(y[i]-my);dx+=(x[i]-mx)**2;dy+=(y[i]-my)**2;}return n/Math.sqrt(dx*dy);}
const out={};
console.log('月ごとの平均点（日中）／下段＝その月の漁獲が1年に占める割合%（2013〜2022年の平均）');
for(const sp of ctx.SPECIES){
  const sc=[];for(let m=1;m<=12;m++)sc.push(monthScore(sp,m));
  let line=sp.name.slice(0,8).padEnd(9)+sc.map(x=>String(Math.round(x*100)).padStart(3)).join(' ');
  const ca=CATCH[sp.id];
  if(ca){const r=spearman(sc,ca);if(!REF[sp.id])out[sp.id]=r;
    line+=`\n${''.padEnd(9)}${ca.map(c=>String(Math.round(c)).padStart(3)).join(' ')}  → 一致 ${r.toFixed(2)}${REF[sp.id]?'（参考・ウマヅラ込み）':''}`;}
  else line+='  （漁獲データなし）';
  console.log(line);
}
const vals=Object.values(out);console.log('平均の一致（1=完全一致・0=無関係・12魚種）',(vals.reduce((a,b)=>a+b)/vals.length).toFixed(2));
// ◎の出やすさ：12か月×潮の全パターンで◎(75点以上)になる割合
const S=[];for(const sp of ctx.SPECIES)for(let m=1;m<=12;m++)for(let p=0;p<12;p+=2)for(const ty of ['big','mid','small'])S.push(ctx.scoreSpecies(envFor(m,p,ty),sp,'day').score);
S.sort((a,b)=>b-a);const q=f=>S[Math.floor(S.length*f)].toFixed(3);
const [A,B,C]=ctx.GRADE;const pc=t=>Math.round(S.filter(x=>x>=t).length/S.length*100);
console.log(`点数の分布：上位25%=${q(.25)} 上位60%=${q(.6)} 上位85%=${q(.85)}`);
console.log(`今の線（◎${A}/○${B}/△${C}）での割合：◎${pc(A)}% ○${pc(B)-pc(A)}% △${pc(C)-pc(B)}% ×${100-pc(C)}%`);
