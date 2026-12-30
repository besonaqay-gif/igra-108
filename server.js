const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const S=['♥','♦','♣','♠'],R=['6','7','8','9','10','J','Q','K','A'],V={6:6,7:7,8:8,9:0,10:10,J:2,Q:3,K:4,A:11};
const rooms=new Map(),CHARS=6;
let GIFS=[];try{GIFS=require('./gifs.js').map(x=>({mp4:Buffer.from(x.v,'base64'),jpg:Buffer.from(x.p,'base64')}))}catch(e){console.error('gifs.js not loaded:',e.code||e.message)}
const rnd=n=>crypto.randomInt(n);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const out=(g,p)=>g.score[p]>108;
const next=(g,p)=>{do p=(p+1)%g.n;while(out(g,p));return p};
const say=(g,...e)=>{g.log.unshift(e);g.log.length=Math.min(g.log.length,60)};
const event=(g,t,p,x)=>{g.ev.push({s:++g.seq,t,p,...x});g.ev=g.ev.slice(-24)};
const top=g=>g.pile[g.pile.length-1];
function draw(g,p,k){for(let i=0;i<k;i++){
 if(!g.deck.length){if(g.pile.length<2)return;const t=g.pile.pop();g.deck=shuffle(g.pile);g.pile=[t];say(g,'shuffle')}
 g.hand[p].push(g.deck.pop());event(g,'draw',p)}}
const legal=(g,c)=>!g.over&&!g.ask&&(g.pen?c.r===top(g).r:c.r==='Q'||c.r===top(g).r||c.s===g.suit);
function newGame(g){g.score=Array(g.n).fill(0);g.round=0;g.end=false;g.log=[];deal(g)}
function deal(g){
 g.round++;
 const alive=[...Array(g.n).keys()].filter(i=>!out(g,i));
 const max=Math.max(...alive.map(i=>g.score[i]));
 const best=g.round===1?alive:alive.filter(i=>g.score[i]===max);
 const dealer=best[rnd(best.length)];
 Object.assign(g,{deck:shuffle(S.flatMap(s=>R.map(r=>({s,r})))),pile:[],hand:g.players.map(()=>[]),turn:next(g,dealer),pen:0,drawn:null,ask:false,hint:null,over:false,count:null,dealId:++g.seq,dealt:Date.now()});
 alive.forEach(p=>g.hand[p].push(...g.deck.splice(-5)));
 const c=g.deck.pop(),first=g.turn;g.pile=[c];g.suit=c.s;
 say(g,'deal',g.round,dealer,c.r+c.s);
 if(c.r==='6'||c.r==='7'){draw(g,first,c.r==='6'?1:2);say(g,'penOpen',first,c.r==='6'?1:2);g.turn=next(g,first)}
 if(c.r==='A'){say(g,'skip',first);g.turn=next(g,first)}
 if(c.r==='8')g.turn=dealer;
 if(c.r==='Q')g.suit=g.deck[0].s;
}
function pass(g){g.turn=next(g,g.turn);g.drawn=null}
function play(g,c,suit){
 const p=g.turn,h=g.hand[p];
 h.splice(h.indexOf(c),1);g.pile.push(c);g.suit=c.r==='Q'?suit||g.suit:c.s;g.drawn=null;
 say(g,'play',p,c.r+c.s,c.r==='Q'?suit:'');
 if(c.r==='6')g.pen+=1;
 if(c.r==='7')g.pen+=2;
 event(g,'play',p,{c,pen:g.pen});
 if(!h.length){
  if(c.r!=='8')return finish(g,p);
  draw(g,p,1);
  if(!h.length)return finish(g,p);
  g.drawn=true;
  return;
 }
 if(c.r==='8')return say(g,'close8',p);
 if(c.r==='Q'&&!suit){g.ask=true;return}
 if(c.r==='A'){const k=next(g,p);say(g,'skip',k);g.turn=next(g,k);return}
 pass(g);
}
function choose(g,suit){g.ask=false;g.hint=null;g.suit=suit;const e=g.log[0];if(e&&e[0]==='play')e[3]=suit;pass(g)}
function take(g){
 const p=g.turn,h=g.hand[p];
 if(g.pen){draw(g,p,g.pen);say(g,'took',p,g.pen);g.pen=0;return pass(g)}
 draw(g,p,1);g.drawn=true;
 say(g,'took1',p);
}
function finish(g,w){
 if(g.pen){const l=next(g,w);draw(g,l,g.pen);say(g,'took',l,g.pen);g.pen=0}
 g.over=true;g.winner=w;say(g,'win',w);
 const rows=[];
 for(let k=1;k<g.n;k++){const i=(w+k)%g.n;if(out(g,i))continue;
  const cards=g.hand[i].slice(),pts=cards.reduce((a,c)=>a+V[c.r],0),row={p:i,cards,pts,from:g.score[i]};
  g.score[i]+=pts;say(g,'pts',i,pts);
  if(g.score[i]===108){g.score[i]=0;row.reset=true;say(g,'reset',i)}
  if(out(g,i)){row.out=true;say(g,'out',i)}
  row.to=g.score[i];rows.push(row)}
 g.count={id:++g.seq,rows};
 g.crown=[w];
 const alive=[...Array(g.n).keys()].filter(i=>!out(g,i)),team=t=>alive.some(i=>i%2===t);
 if(g.n===4?!team(0)||!team(1):alive.length<2){g.end=true;g.champ=g.n===4?[0,1,2,3].filter(i=>i%2===(team(0)?0:1)):alive;g.crown=g.champ;say(g,'victory',g.champ)}
}
function view(g,me,code){
 const v={code,me,n:g.n,names:g.players.map(p=>p?p.name:null),bots:g.players.map(p=>!!(p&&p.bot)),waiting:!g.score,chars:g.players.map(p=>p?p.ch:null),gifs:GIFS.length,crown:g.crown||[],chat:(g.chat||[]).filter(x=>!x.team||x.p%2===me%2)};
 if(v.waiting)return v;
 const mine=!g.over&&g.turn===me;
 return Object.assign(v,{score:g.score,turn:g.turn,over:g.over,end:g.end,winner:g.over?g.winner:null,champ:g.end?g.champ:null,pen:g.pen,suit:g.suit,ask:!!g.ask,hint:g.ask?g.hint:null,top:top(g),deck:g.deck.length,log:g.log,ev:g.ev,seq:g.seq,
  dealId:g.dealId,fresh:Date.now()-g.dealt<5000,count:g.over?g.count:null,
  counts:g.hand.map(h=>h.length),shown:g.over?g.hand:null,drawn:mine&&!!g.drawn,
  hand:g.hand[me].map(c=>({...c,ok:mine&&legal(g,c)}))});
}
function botMove(g){
 const h=g.hand[g.turn],ok=h.filter(c=>legal(g,c)).sort((a,b)=>(a.r==='Q')-(b.r==='Q')||V[b.r]-V[a.r]);
 if(ok.length){const c=ok[0];play(g,c,S.slice().sort((a,b)=>h.filter(x=>x!==c&&x.s===b).length-h.filter(x=>x!==c&&x.s===a).length)[0])}
 else if(g.drawn)pass(g);
 else take(g);
}
function api(m){
 const token=String(m.token||'').slice(0,64);if(!token)return{error:'nokey'};
 const name=String(m.name||'').replace(/['`]/g,'’').replace(/[<>&"]/g,'').trim().slice(0,16);
 const ch=Number.isInteger(m.ch)&&m.ch>=0&&m.ch<CHARS?m.ch:null;
 let code=String(m.room||'').toUpperCase().slice(0,8),g;
 if(m.a==='create'){
  if(rooms.size>500)return{error:'busy'};
  if(ch===null)return{error:'nochar'};
  do code=crypto.randomBytes(3).toString('hex').toUpperCase();while(rooms.has(code));
  const n=!m.bot&&(m.n===3||m.n===4)?m.n:2;
  g={n,players:Array(n).fill(null),host:token,seq:0,ev:[],moved:Date.now()};rooms.set(code,g);
  g.players[0]={token,name,ch};
  if(m.bot){const free=[...Array(CHARS).keys()].filter(c=>c!==ch);g.players[1]={token:null,name:'',bot:true,ch:free[rnd(free.length)]};newGame(g)}
 }else g=rooms.get(code);
 if(!g)return{error:'noroom'};
 if(m.a==='peek')return{taken:g.players.filter(p=>p&&p.token!==token).map(p=>p.ch)};
 g.used=Date.now();
 let me=g.players.findIndex(p=>p&&p.token===token);
 if(me<0){
  if(m.a!=='join')return{error:'notin'};
  me=g.players.indexOf(null);
  if(me<0||g.score)return{error:'full'};
  if(ch===null)return{error:'nochar'};
  const used=g.players.filter(Boolean).map(p=>p.ch);
  if(used.includes(ch))return{error:'taken',taken:used};
  g.players[me]={token,name,ch};
  if(g.n!==4&&g.players.every(Boolean))newGame(g);
 }
 const P=g.players[me];P.at=Date.now();
 const isHost=()=>P.token===g.host||!g.players.some(p=>p&&p.token===g.host&&Date.now()-p.at<15000);
 if(!g.score&&g.n===4){
  const seat=x=>Number.isInteger(x)&&x>=0&&x<4;
  if(m.a==='sit'&&seat(m.i)&&!g.players[m.i]){g.players[m.i]=P;g.players[me]=null;me=m.i}
  if(m.a==='swap'&&isHost()&&seat(m.i)&&seat(m.j)&&m.i!==m.j){[g.players[m.i],g.players[m.j]]=[g.players[m.j],g.players[m.i]];me=g.players.indexOf(P)}
  if(m.a==='start'&&isHost()&&g.players.every(Boolean))newGame(g);
 }
 const now=Date.now();
 if(g.score&&m.a==='react'&&Number.isInteger(m.e)&&m.e>=0&&m.e<6+GIFS.length&&now-(P.reacted||0)>1500){P.reacted=now;event(g,'react',me,{e:m.e})}
 if(g.score&&m.a==='throw'&&Number.isInteger(m.to)&&m.to!==me&&g.players[m.to]&&(m.k==='t'||m.k==='f')&&now-(P.threw||0)>2500){P.threw=now;event(g,'throw',me,{to:m.to,k:m.k})}
 if(m.a==='chat'){
  const text=String(m.text||'').replace(/\s+/g,' ').trim().slice(0,200),p=g.players[me];
  if(text&&Date.now()-(p.wrote||0)>500){p.wrote=Date.now();g.chat=g.chat||[];g.chat.push({s:g.chatSeq=(g.chatSeq||0)+1,p:me,team:!!m.team&&g.n===4,text});g.chat=g.chat.slice(-50)}
 }
 if(g.score){
  const mine=!g.over&&g.turn===me;
  if(mine&&m.a==='play'){const c=g.hand[me][m.i];if(c&&legal(g,c))play(g,c,S.includes(m.suit)?m.suit:'')}
  else if(mine&&m.a==='suit'&&g.ask&&S.includes(m.suit))choose(g,m.suit);
  if(mine&&m.a==='take'&&!g.drawn&&!g.ask)take(g);
  if(mine&&m.a==='keep'&&g.drawn){say(g,'pass',me);pass(g)}
  if(m.a==='hint'&&g.n===4&&g.ask&&!g.over&&me===(g.turn+2)%4&&!out(g,me)&&S.includes(m.suit))g.hint={p:me,suit:m.suit};
  if(m.a==='next'&&g.over){if(g.end)newGame(g);else deal(g)}
 }
 if(['create','play','suit','take','keep','next'].includes(m.a))g.moved=Date.now();
 else if(g.score&&!g.over&&g.players[g.turn].bot&&Date.now()-g.moved>1400&&Date.now()-g.dealt>3000){botMove(g);g.moved=Date.now()}
 const res=view(g,me,code);
 if(!g.score)res.host=isHost();
 return res;
}
setInterval(()=>{for(const[k,g]of rooms)if(Date.now()-g.used>36e5*6)rooms.delete(k)},36e5).unref();
http.createServer((req,res)=>{
 if(req.method==='POST'&&req.url==='/api'){
  let b='';req.on('data',d=>{b+=d;if(b.length>30000)req.destroy()});
  req.on('end',()=>{let r;try{r=api(JSON.parse(b))}catch(e){console.error(e);r={error:'bad'}}
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(r))});
  return;
 }
 const f=/^\/g\/(\d{1,2})\.(mp4|jpg)$/.exec(req.url);
 if(f){
  const b=GIFS[+f[1]]&&GIFS[+f[1]][f[2]];if(!b){res.writeHead(404);return res.end()}
  const h={'content-type':f[2]==='mp4'?'video/mp4':'image/jpeg','accept-ranges':'bytes','cache-control':'public, max-age=3600'};
  const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
  if(r&&(r[1]||r[2])){
   const a=r[1]?+r[1]:Math.max(b.length-+r[2],0),z=r[1]&&r[2]?Math.min(+r[2],b.length-1):b.length-1;
   if(a>z){res.writeHead(416,{'content-range':'bytes */'+b.length});return res.end()}
   res.writeHead(206,{...h,'content-range':`bytes ${a}-${z}/${b.length}`,'content-length':z-a+1});return res.end(b.subarray(a,z+1));
  }
  res.writeHead(200,{...h,'content-length':b.length});return res.end(b);
 }
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});
 fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);
}).listen(process.env.PORT||3000);
