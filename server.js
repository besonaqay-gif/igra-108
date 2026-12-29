const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const S=['♥','♦','♣','♠'],R=['6','7','8','9','10','J','Q','K','A'],V={6:6,7:7,8:8,9:0,10:10,J:2,Q:3,K:4,A:11};
const rooms=new Map();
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
const legal=(g,c)=>!g.over&&(g.pen?c.r===top(g).r:c.r==='Q'||c.r===top(g).r||c.s===g.suit);
function newGame(g){g.score=Array(g.n).fill(0);g.round=0;g.end=false;g.log=[];deal(g)}
function deal(g){
 g.round++;
 const alive=[...Array(g.n).keys()].filter(i=>!out(g,i));
 const max=Math.max(...alive.map(i=>g.score[i]));
 const best=g.round===1?alive:alive.filter(i=>g.score[i]===max);
 const dealer=best[rnd(best.length)];
 Object.assign(g,{deck:shuffle(S.flatMap(s=>R.map(r=>({s,r})))),pile:[],hand:g.players.map(()=>[]),turn:next(g,dealer),pen:0,drawn:null,over:false});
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
 h.splice(h.indexOf(c),1);g.pile.push(c);g.suit=c.r==='Q'?suit:c.s;g.drawn=null;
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
 if(c.r==='A'){const k=next(g,p);say(g,'skip',k);g.turn=next(g,k);return}
 pass(g);
}
function take(g){
 const p=g.turn,h=g.hand[p];
 if(g.pen){draw(g,p,g.pen);say(g,'took',p,g.pen);g.pen=0;return pass(g)}
 draw(g,p,1);g.drawn=true;
 say(g,'took1',p);
}
function finish(g,w){
 if(g.pen){const l=next(g,w);draw(g,l,g.pen);say(g,'took',l,g.pen);g.pen=0}
 g.over=true;g.winner=w;say(g,'win',w);
 for(let i=0;i<g.n;i++){if(i===w||out(g,i))continue;
  const pts=g.hand[i].reduce((a,c)=>a+V[c.r],0);g.score[i]+=pts;say(g,'pts',i,pts);
  if(g.score[i]===108){g.score[i]=0;say(g,'reset',i)}
  if(out(g,i))say(g,'out',i)}
 const team=t=>g.players.some((_,i)=>i%2===t&&!out(g,i));
 if(!team(0)||!team(1)){g.end=true;const t=team(0)?0:1;g.champ=g.players.map((_,i)=>i).filter(i=>i%2===t);say(g,'victory',g.champ)}
}
function view(g,me,code){
 const v={code,me,n:g.n,names:g.players.map(p=>p.name),bots:g.players.map(p=>!!p.bot),waiting:!g.score,chat:(g.chat||[]).filter(x=>!x.team||x.p%2===me%2)};
 if(v.waiting)return v;
 const mine=!g.over&&g.turn===me;
 return Object.assign(v,{score:g.score,turn:g.turn,over:g.over,end:g.end,winner:g.over?g.winner:null,champ:g.end?g.champ:null,pen:g.pen,suit:g.suit,top:top(g),deck:g.deck.length,log:g.log,ev:g.ev,seq:g.seq,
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
 const photo=/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,20000}$/.test(m.photo)?m.photo:null;
 let code=String(m.room||'').toUpperCase().slice(0,8),g;
 if(m.a==='create'){
  if(rooms.size>500)return{error:'busy'};
  do code=crypto.randomBytes(3).toString('hex').toUpperCase();while(rooms.has(code));
  g={n:m.n===4&&!m.bot?4:2,players:[{token,name,photo}],seq:0,ev:[],moved:Date.now()};rooms.set(code,g);
  if(m.bot){g.players.push({token:null,name:'',bot:true});newGame(g)}
 }else g=rooms.get(code);
 if(!g)return{error:'noroom'};
 g.used=Date.now();
 let me=g.players.findIndex(p=>p.token===token);
 if(me<0){
  if(m.a!=='join')return{error:'notin'};
  if(g.players.length>=g.n)return{error:'full'};
  me=g.players.push({token,name,photo})-1;
  if(g.players.length===g.n)newGame(g);
 }
 if(m.a==='react'&&[0,1,2,3,4,5].includes(m.e)&&Date.now()-(g.players[me].reacted||0)>1500){g.players[me].reacted=Date.now();event(g,'react',me,{e:m.e})}
 if(m.a==='chat'){
  const text=String(m.text||'').replace(/\s+/g,' ').trim().slice(0,200),p=g.players[me];
  if(text&&Date.now()-(p.wrote||0)>500){p.wrote=Date.now();g.chat=g.chat||[];g.chat.push({s:g.chatSeq=(g.chatSeq||0)+1,p:me,team:!!m.team&&g.n===4,text});g.chat=g.chat.slice(-50)}
 }
 if(g.score){
  const mine=!g.over&&g.turn===me;
  if(mine&&m.a==='play'){const c=g.hand[me][m.i];if(c&&legal(g,c)&&(c.r!=='Q'||S.includes(m.suit)))play(g,c,m.suit)}
  if(mine&&m.a==='take'&&!g.drawn)take(g);
  if(mine&&m.a==='keep'&&g.drawn){say(g,'pass',me);pass(g)}
  if(m.a==='next'&&g.over){if(g.end)newGame(g);else deal(g)}
 }
 if(!['state','join','react','chat'].includes(m.a))g.moved=Date.now();
 else if(g.score&&!g.over&&g.players[g.turn].bot&&Date.now()-g.moved>1400){botMove(g);g.moved=Date.now()}
 const res=view(g,me,code);
 if(m.seen!==g.players.length)res.photos=g.players.map(p=>p.photo||null);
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
 res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
 fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);
}).listen(process.env.PORT||3000);
