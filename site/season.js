/* Operations calendar rules. One file, used by the website (to draw the Calendar page and show a change at once)
   and by the Apps Script service (to check a change again before it goes in the Sheet), so both work the same.
   The maths and the saving rules are the finished design's (season-playbook design A), with one difference:
   season names, dates, machine counts and lead times are not in this file. They come from the Sheet's six
   calendar tabs (Seasons, Season states, Season steps, OSM counts, Plan changes, Calendar items).
   D, the calendar's data: { set, plan, orig, fact, changes, extra, today, updated } (see fromRows). */
var SeasonCal = (function () {
'use strict';
// Worked out from the data each time (use): the seasons' names and the months the calendar runs through
const K={SEASON:{kharif:{name:'Kharif',short:'Kharif'},rabi:{name:'Rabi',short:'Rabi'}},FIRST:'',LAST:''};
function use(D){
  ['kharif','rabi'].forEach(se=>{const S=D.set[se];K.SEASON[se]={name:S.name||cap(se),short:S.short||cap(se)}});
  let a='';['kharif','rabi'].forEach(se=>Object.keys(D.plan[se]).forEach(s=>[D.plan[se][s].est,D.orig[se][s].est].forEach(p=>{if(p&&p[0]&&(!a||p[0]<a))a=p[0]})));
  const e=D.set.rabi.end||D.set.kharif.end,y=+e.slice(0,4)+(+e.slice(5,7)>3?1:0);   // to the end of the financial year (March) after the last season
  K.FIRST=a.slice(0,7);K.LAST=y+'-03';
}
const cap=t=>String(t).replace(/^./,q=>q.toUpperCase());
const GONE='That item is no longer in the calendar. Refresh to see the latest.';
const itemAt=(D,F)=>F.id?D.extra.findIndex(x=>x.id===F.id):(F.x!=null&&D.extra[F.x]?+F.x:-1);
const DAYMS=864e5;
const D=s=>new Date(s+'T00:00:00Z');
const iso=d=>d.toISOString().slice(0,10);
const add=(s,n)=>{const d=D(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const days=(a,b)=>Math.round((D(b)-D(a))/DAYMS);
const dow=s=>D(s).getUTCDay();
const isWd=s=>dow(s)!==0;
const wd=(a,b)=>{let n=0;for(let d=a;d<=b;d=add(d,1))if(isWd(d))n++;return n};           // inclusive, Sundays off
const addWd=(s,n)=>{let d=s,c=0;for(;;){if(isWd(d)){c++;if(c>=n)return d}d=add(d,1)}};   // nth working day, s counts as day 1
const nextWd=s=>{let d=add(s,1);while(!isWd(d))d=add(d,1);return d};
const max=(...a)=>a.filter(Boolean).sort().pop();
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WK=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const NB='\u00a0';
const fd=s=>+s.slice(8,10)+NB+MON[+s.slice(5,7)-1].slice(0,3);   // a date never breaks across lines
const fdw=s=>WK[dow(s)].slice(0,3)+NB+fd(s);
const fdl=s=>WK[dow(s)]+' '+(+s.slice(8,10))+NB+MON[+s.slice(5,7)-1]+' '+s.slice(0,4);
const rng=(a,b)=>fd(a)+' to'+NB+fd(b);   // a range breaks only before "to"
const pl=(n,w,ws)=>n+NB+(n===1?w:(ws||w+'s'));   // a number stays with its word
const dl=n=>pl(n,'day');
/* The calendar's data and its maths: a chain of steps for each state, worked out from the plan and what has happened. */
const STN={MP:'Madhya Pradesh',HR:'Haryana',PB:'Punjab',RJ:'Rajasthan'},ALL=['MP','HR','PB','RJ'];
const andList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const late=n=>dl(n)+' late';
const STEP={est:'Parts estimate',appr:'Approval',order:'Order parts',parts:'Parts on the way',osm:'OSM'};
const STEPS=['est','appr','order','parts','osm'];   // the ready date is the last step
const clone=o=>JSON.parse(JSON.stringify(o));
const machines=(D,se,s)=>se==='kharif'?D.set.m[s]:D.set.m[s]+(+D.set.rabi.split[s]||0);
const osmFrom=p=>nextWd(p);

function chain(D,se,s,F){ // F: other facts to try, for "what if"
  const T=D.today,P=D.plan[se][s],O=D.orig[se][s],f=F||D.fact[se][s],S=D.set[se],m=machines(D,se,s),st={},lt=S.lead;
  let prev=null;
  for(const k of ['est','appr','order','parts']){
    const c=st[k]={k,plan:P[k],orig:O[k],from:k==='est'?P.est[0]:add(prev,1)};
    if(f[k]){c.state='done';c.to=f[k];c.late=days(P[k][1],f[k]);prev=f[k];continue}
    const gap={est:0,appr:lt.appr,order:lt.order,parts:lt.vendor}[k],open=k==='est'?T>=P.est[0]:!!f[STEPS[STEPS.indexOf(k)-1]];
    let x=k==='est'?P.est[1]:k==='parts'&&f.order?add(prev,gap):max(P[k][1],add(prev,gap));
    c.state=open?'now':'up';c.late=days(P[k][1],x);
    const xp=f.exp&&f.exp[k];if(xp&&xp>=T){c.exp=xp;if(open&&k==='appr'){c.with=f.bh?'Finance':'Business Head';c.since=f.bh||prev;c.wait=days(c.since,T)}
      c.late=Math.max(0,days(P[k][1],xp));if(T>P[k][1])c.over=1;c.to=xp;prev=xp;continue}
    if(open&&k==='appr'){c.with=f.bh?'Finance':'Business Head';c.since=f.bh||prev;c.wait=days(c.since,T);if(T>P.appr[1]){x=T;c.late=days(P.appr[1],T);c.over=1}else c.late=0}
    else if(open&&T>x){c.nc=1;c.due=x;x=T;c.late=0}
    c.to=x;prev=x;
  }
  const W=wd(P.osm[0],P.osm[1]),o=st.osm={k:'osm',plan:P.osm,orig:O.osm,m,W,perDay:m/W,tech:S.tech[s]||null},rb=add(S.ready,-1);
  if(f.done){Object.assign(o,{state:'done',from:f.start||P.osm[0],to:f.done,n:m})}
  else if(f.start){
    o.state='now';o.from=f.start;const C=f.counts||[];
    if(C.length){const c=C[C.length-1],q=C[C.length-2],pace=(q&&wd(add(q.on,1),c.on)>2?(c.n-q.n)/wd(add(q.on,1),c.on):c.n/wd(f.start,c.on))*(f.boost||1);
      const nd=nextWd(c.on),left=m-c.n;o.n=c.n;o.on=c.on;o.left=left;o.pace=pace;o.to=left<=0?c.on:pace>0?addWd(nd,Math.ceil(left/pace)):addWd(nd,W);
      o.planN=Math.min(m,Math.round(m*wd(P.osm[0],c.on)/W));const wl=wd(nd,rb);o.need=wl>0?left/wl:null;if(o.tech&&o.need)o.techNeed=Math.ceil(o.need/(pace/o.tech))}
    else{o.n=0;o.to=addWd(f.start,W)}
  }else{
    o.state='up';o.from=max(P.osm[0],osmFrom(st.parts.to));if(T>o.from&&f.parts){o.nc=1;o.from=T}
    const dur=o.tech&&S.rate?Math.ceil(m/(o.tech*S.rate)):W;o.dur=dur;o.to=addWd(o.from,dur);
  }
  o.ready=add(o.to,1);o.lateReady=days(S.ready,o.ready);o.spare=Math.max(0,Math.min(lt.spare,lt.spare-days(o.to,rb)));   // always against the ready date, so changing the plan can't hide a used spare week
  const cur=STEPS.find(k=>st[k].state!=='done')||'ready';
  let h='ok';if(o.state!=='done'){if(o.lateReady>0)h='bad';else if(o.spare>0||(st.appr.state==='now'&&st.appr.late>0))h='warn'}
  return {se,s,name:STN[s],st,osm:o,cur,h,no:cur==='ready'?6:STEPS.indexOf(cur)+1};
}
function holdBy(D,se,s){ // the last approval date that still makes the ready date at the planned speed
  const f=clone(D.fact[se][s]);if(f.appr)return null;let best=null;
  for(let d=D.today,i=0;i<90;i++,d=add(d,1)){f.appr=d;if(chain(D,se,s,f).osm.lateReady<=0)best=d;else break}
  return best;
}
function movesOf(D){const [a,b]=D.plan.moves,f=D.fact.moves,T=D.today;
  if(f.done)return {state:'done',from:f.start||a,to:f.done,late:days(b,f.done)};
  if(f.start){const x=f.expect&&f.expect>=T?f.expect:(T>b?T:b);return {state:'now',from:f.start,to:x,late:Math.max(0,days(b,x)),nc:!(f.expect>=T)&&T>b}}
  return {state:T>=a?'nc':'up',from:a,to:b,late:0}}
function model(D){
  use(D);const T=D.today,seasons=['kharif','rabi'].map(se=>{const S=D.set[se],G=Object.keys(D.plan[se]).sort((a,b)=>ALL.indexOf(a)-ALL.indexOf(b)).map(s=>chain(D,se,s));
    const first=G.map(c=>c.st.est.from).sort()[0],all=G.every(c=>c.osm.state==='done');
    const phase=T<first&&!G.some(c=>c.st.est.state==='done')?'before':all&&T>S.end?'over':all&&T>=S.ready?'season':'work';
    return {se,...K.SEASON[se],S,G,phase,first,health:['bad','warn','ok'].find(h=>G.some(c=>c.h===h)),left:days(T,S.ready),mv:se==='rabi'?movesOf(D):null}});
  const main=seasons.find(s=>s.phase==='work')||seasons.find(s=>s.phase!=='over')||seasons[1];
  return {D,T,seasons,main};
}

/* ---------- dated items ---------- */
const REG=[];   // what each bar or list line opens (the page empties it before each drawing)
const who=L=>L.length===4?'all 4 states':L.length===1?STN[L[0]]:L.join(', ');
function items(m,split){
  const {D,T}=m,E=[];
  const push=(key,row,kind,st,from,to,labels,d)=>{if(from<=to)E.push({id:REG.push(d)-1,key,row,kind,st,from,to,labels:labels.filter(Boolean),d})};
  for(const s of m.seasons){
    const lines={};
    s.G.forEach(c=>STEPS.forEach(k=>{const x=c.st[k],segs=[];
      if(k!=='osm'){
        if(x.state==='done')segs.push(['done',x.from,x.to,x.late>0?', done '+fd(x.to)+', '+late(x.late):', done '+fd(x.to)]);
        else if(x.state==='now'&&(x.over||(x.exp&&x.late>0))){segs.push(['now',x.from,x.plan[1],'']);const w=x.to<T?x.to:T;if(x.over)segs.push(['late',max(x.from,add(x.plan[1],1)),w,', '+late(days(x.plan[1],w))]);if(x.exp)segs.push(['exp',max(add(x.plan[1],1),add(w,1)),x.exp,', now expected '+fd(x.exp)])}
        else if(x.state==='now')segs.push([x.nc?'nc':'now',x.from,x.to,x.nc?', not confirmed':', due '+fd(x.to)]);
        else segs.push(['exp',x.from,x.to,k==='parts'?', due '+fd(x.to):'']);
      }else{
        const rb=add(s.S.ready,-1),pe=add(rb,-s.S.lead.spare),lr=x.lateReady;
        if(x.state==='done')segs.push(['done',x.from,x.to,', done '+fd(x.to)]);
        else{let a=x.from;if(x.state==='now'){segs.push(['now',x.from,x.to<T?x.to:T,', '+(x.n||0)+' of '+x.m+' done']);a=add(T,1)}
          segs.push(['exp',a,x.to<pe?x.to:pe,x.state==='now'?', finishes '+fd(x.to):'']);
          if(x.to>pe)segs.push(['use',max(a,add(pe,1)),x.to<rb?x.to:rb,', uses '+pl(x.spare,'spare day')]);
          if(lr>0)segs.push(['late',max(a,s.S.ready),x.to,', '+late(lr)])}
      }
      const g=segs.filter(q=>q[1]<=q[2]),sig=k+JSON.stringify(g)+(split?c.s:'');(lines[sig]=lines[sig]||{k,g,L:[],x}).L.push(c.s)}));
    Object.values(lines).forEach(({k,g,L,x})=>{const key=s.se+k+L.join(''),kind=k==='osm'?'osm':'parts',b=STEP[k],t={est:'Estimate',appr:'Approval',order:'Order',parts:'Parts',osm:'OSM'}[k];
      const d={se:s.se,k,L,title:(k==='osm'?'OSM (Off Season Maintenance)':b),where:who(L).replace(/^all/,'All')};
      g.forEach(([st,a,z,x2])=>push(key,split?L[0]:'',kind,st,a,z,split?[b+x2,t+x2,x2.replace(/^, /,'').replace(/^./,q=>q.toUpperCase()),b,t]:[b+', '+who(L)+x2,b+', '+L.join(', ')+x2,t+', '+L.join(', ')+x2,/late|spare|done|finishes/.test(x2)&&L.join(', ')+x2,b+', '+who(L),t+', '+L.join(', '),t,L.join(', ')],d))});
    {push(s.se+'spare','KEY','spare','spare',add(s.S.ready,-s.S.lead.spare),add(s.S.ready,-1),['Spare week','Spare'],{title:'Spare days before the ready date',where:'All states',note:'Kept free for slips'});}
    push(s.se+'ready','KEY','flag','flag',s.S.ready,s.S.ready,[s.short+' ready date'],{title:s.short+' ready date',where:'All machines ready by this day',se:s.se,set:1});
    push(s.se+'end','KEY','flag','end',s.S.end,s.S.end,[s.short+' ends'],{title:s.short+' season ends',where:s.se==='kharif'?'All 4 states':'Punjab and Haryana',se:s.se,set:1});
    s.G.forEach(c=>{const x=c.st.appr;if(x.state==='now'&&x.late>0){const h=holdBy(D,s.se,c.s);if(h)push(s.se+'hold'+c.s,'KEY','parts','due',h,h,['Last day to approve, '+c.s],{title:'Last day to approve, '+c.name,where:'After this, '+fd(s.S.ready)+' needs faster OSM'})}});
  }
  const mv=m.seasons[1].mv,ml=['Rajasthan moves to Punjab and Haryana','Rajasthan moves','RJ moves'],md={title:'Rajasthan moves to Punjab and Haryana',where:'Team and '+D.set.m.RJ+' machines',mv:1};
  if(mv.state==='now'&&mv.late>0){push('mv','RJ','move','now',mv.from,D.plan.moves[1],ml,md);push('mv','RJ','move','late',add(D.plan.moves[1],1),mv.to,['Rajasthan moves, '+late(mv.late),late(mv.late)],md)}
  else push('mv','RJ','move',{done:'done',now:'now',up:'exp',nc:'nc'}[mv.state],mv.from,mv.to,ml,md);
  const ke=add(D.set.kharif.end,1);
  push('mp','MP','move','pt',ke,ke,['MP machines to parking spaces'],{title:'Madhya Pradesh machines go to parking spaces',where:D.set.mpOut?'Until '+fd(D.set.mpOut):'Until: not set',set:1});
  if(D.set.mpOut)push('mpo','MP','move','pt',D.set.mpOut,D.set.mpOut,['MP machines leave parking'],{title:'Madhya Pradesh machines leave parking',where:'',set:1});
  if(D.set.rjBack)push('rjb','RJ','move','pt',D.set.rjBack,D.set.rjBack,['Rajasthan machines go home'],{title:'Rajasthan machines go home',where:'',set:1});
  D.extra.forEach((x,i)=>{for(let k=0,a=x.from,z=x.to;a.slice(0,7)<=K.LAST&&k<15;k++){
    const st=z<T?'done':a<=T?'now':'exp',w=x.where==='ALL'?'all 4 states':x.where==='HO'?'head office':STN[x.where];
    const lab=split?[days(a,z)<5&&x.title.length>26?x.title.slice(0,25).trim()+'…':x.title]:[x.title+', '+w,x.title];
    const one=split&&days(a,z)<5;   // short items in the state rows are a mark with the name beside it
    push('x'+i+'_'+k,x.where==='HO'||x.where==='ALL'?'KEY':x.where,'other',one?'pt':st,a,one?a:z,lab,{title:x.title,where:w.replace(/^./,q=>q.toUpperCase()),by:x.who,x:i,id:x.id});
    if(!x.rep)break;const n=x.rep*(k+1),mvd=d=>{const ym=ymAdd(d.slice(0,7),n),e=mEnd(ym),t=ym+d.slice(7);return t>e?e:t};a=mvd(x.from);z=add(a,days(x.from,x.to))}});
  return E;
}
/* the overview: states on the same step share one bar, so a week holds two or three bars instead of one for each state */
function calm(m,E){
  const G={},out=[],T=m.T;
  E.forEach(e=>{const k=e.d.k;if(!k){out.push(e);return}const st=e.st,q=e.d.se+k+st,g=G[q]=G[q]||{se:e.d.se,k,st,key:q,ev:[]};g.ev.push(e)});
  Object.values(G).forEach(g=>{const e0=g.ev[0],L=ALL.filter(s=>g.ev.some(e=>e.d.L.includes(s))),from=g.ev.map(e=>e.from).sort()[0],to=g.ev.map(e=>e.to).sort().pop();
    if(g.ev.length===1){out.push({...e0,key:g.key,st:g.st,labels:g.st==='done'?e0.labels.filter(l=>!/done|late/.test(l)):e0.labels});return}
    const C=m.seasons.find(s=>s.se===g.se).G.filter(c=>L.includes(c.s)),b=STEP[g.k],t={est:'Estimate',appr:'Approval',order:'Order',parts:'Parts',osm:'OSM'}[g.k],Ls=L.join(', '),D=C.map(c=>c.st[g.k].to).sort(),a=D[0],z=D[D.length-1],span=a===z?fd(a):rng(a,z);
    const x=g.st==='late'?', up to '+late(Math.max(...C.map(c=>g.k==='osm'?c.osm.lateReady:days(c.st[g.k].plan[1],T)))):g.st==='use'?', using spare days':g.st==='now'?(g.k==='osm'?', '+C.reduce((n,c)=>n+(c.osm.n||0),0)+' of '+C.reduce((n,c)=>n+c.osm.m,0)+' done':', due '+span):g.st==='exp'&&g.k==='osm'&&C.some(c=>c.osm.state==='now')?', finishes '+span:g.st==='nc'?', not confirmed':'';
    const d={se:g.se,k:g.k,L,group:1,title:e0.d.title,where:who(L).replace(/^all/,'All')};
    out.push({id:REG.push(d)-1,key:g.key,row:'',kind:e0.kind,st:g.st,from,to,labels:[x&&b+', '+who(L)+x,x&&b+', '+Ls+x,x&&t+', '+Ls+x,b+', '+who(L),t+', '+Ls,t].filter(Boolean),d})});
  return out;
}
const ymAdd=(ym,n)=>{let y=+ym.slice(0,4),q=+ym.slice(5)-1+n;y+=Math.floor(q/12);q=((q%12)+12)%12;return y+'-'+String(q+1).padStart(2,'0')};
const mEnd=ym=>add(ymAdd(ym,1)+'-01',-1);

/* ---------- the saving rules: each form is applied to a copy of the data ---------- */
const sn=se=>K.SEASON[se].short;
const statesOf=se=>se==='kharif'?ALL:['PB','HR'];
const seOf=D=>{const m=model(D);return m.main.se};
const same=(L,f)=>{const v=L.map(f);return v.every(x=>x===v[0])?v[0]||'':''};
const openers={
  rec(D,o){const se=o.se||seOf(D),m=model(D),s=m.seasons.find(x=>x.se===se),run=s.G.some(c=>c.osm.state==='now');
    const tab=o.k||o.mv?'step':run?'count':'step',F={type:'rec',se,tab,on:add(D.today,-1),n:{}};
    if(o.mv)F.k='moves';else F.k=o.k||STEPS.concat('ready').find(k=>s.G.some(c=>c.cur===k));if(F.k==='ready')F.k='osm';
    F.st=o.L?o.L.slice():s.G.filter(c=>c.cur===F.k).map(c=>c.s);if(!F.st.length)F.st=statesOf(se).slice();fillFacts(D,F);return F},
  plan(D,o){const se=o.se||seOf(D),F={type:'plan',se,k:o.mv?'moves':o.k||'osm',st:o.L?o.L.slice():statesOf(se).slice(),shift:true,why:'',who:''};fillPlan(D,F);return F},
  add(D,o){if(o.x!=null){const x=D.extra[o.x];return {type:'add',x:o.x,id:x.id,title:x.title,from:x.from,to:x.to,where:x.where,who:x.who,rep:String(x.rep)}}
    return {type:'add',title:'',from:o.day||'',to:'',where:'ALL',who:'',rep:'0'}},
  set(D,o){const F={type:'set',se:o.se||seOf(D)};fillSet(D,F);return F}
};
function fillFacts(D,F){if(F.k==='moves'){const f=D.fact.moves;F.start=f.start||'';F.done=f.done||'';F.exp=f.expect||'';return}
  const f=s=>D.fact[F.se][s];F.bh=same(F.st,s=>f(s).bh);F.start=same(F.st,s=>f(s).start);F.done=same(F.st,s=>F.k==='osm'?f(s).done:f(s)[F.k]);F.exp=same(F.st,s=>f(s).exp&&f(s).exp[F.k]);
  F.f0={bh:F.bh,start:F.start,done:F.done,exp:F.exp};F.mix=F.st.some(s=>['bh','start',F.k==='osm'?'done':F.k].some(k=>f(s)[k]!==f(F.st[0])[k]))}   // f0: only a field that was changed is saved
function fillPlan(D,F){const p=F.k==='moves'?D.plan.moves:D.plan[F.se][F.st[0]||statesOf(F.se)[0]][F.k];F.from=p[0];F.to=p[1];F.mix=F.k!=='moves'&&F.st.some(s=>D.plan[F.se][s][F.k].join()!==p.join())}
function fillSet(D,F){const S=D.set[F.se],str=v=>v==null?'':String(v);F.ready=S.ready;F.end=S.end;F.rate=str(S.rate);F.move=true;F.m={};F.t={};statesOf(F.se).forEach(s=>{F.m[s]=str(D.set.m[s]);F.t[s]=str(S.tech[s])});
  F.sp={PB:str(D.set.rabi.split.PB),HR:str(D.set.rabi.split.HR)};F.mv0=D.plan.moves[0];F.mv1=D.plan.moves[1];F.rjBack=str(D.set.rjBack);F.mpOut=str(D.set.mpOut)}

/* applies the form to a copy: {D, err, saved} */
const PREV={appr:'est',order:'appr',parts:'order'},NM={est:'The parts estimate',appr:'The approval',order:'The parts order',parts:'The parts delivery',osm:'OSM'};
function factsOk(D,se,s){const f=D.fact[se][s],Q=[['est',f.est,'The parts estimate'],['bh',f.bh,'Business Head approval'],['appr',f.appr,'Finance approval'],['order',f.order,'The parts order'],['parts',f.parts,'The parts delivery'],['start',f.start,'The OSM start'],['done',f.done,'The OSM finish']];
  let gap=null,last=null;for(const [k,d,n] of Q){if(!d){gap=gap||n;continue}
    if(d>D.today)return STN[s]+': '+n.toLowerCase().replace(/osm/,'OSM').replace(/business head/,'Business Head').replace(/finance/,'Finance')+' is dated after today, '+fd(D.today)+'. Use the expected date for the future.';
    if(gap)return STN[s]+': '+gap.replace(/^The/,'the')+' is not recorded yet. Record it first.';
    if(last&&d<last[0])return STN[s]+': '+n.replace(/^The/,'the')+' can’t be before '+last[1].replace(/^The/,'the')+' ('+fd(last[0])+').';last=[d,n]}
  return ''}
function apply(D0,F){
  use(D0);const D=clone(D0),T=D.today;let saved='';const no=err=>({D,err});
  if(F.type==='rec'&&F.tab==='count'){
    if(!F.on)return no('Choose the date of the count.');if(F.on>T)return no('The count can’t be after today, '+fd(T)+'.');let any=0;
    for(const s of statesOf(F.se)){const v=F.n[s];if(v==null||v==='')continue;const f=D.fact[F.se][s],m=machines(D,F.se,s),n=+v;any=1;
      if(!/^\d+$/.test(v))return no(STN[s]+': type a whole number.');if(n>m)return no(STN[s]+' has '+m+' machines, so the count can’t be '+n+'.');
      if(F.on<f.start)return no(STN[s]+' started OSM on '+fd(f.start)+', after this date.');
      const C=(f.counts||[]).filter(c=>c.on<F.on),p=C[C.length-1];if(p&&n<p.n)return no(STN[s]+': '+p.n+' were already done on '+fd(p.on)+'. The count is all machines done so far.');
      f.counts=C.concat({on:F.on,n});if(n===m)f.done=F.on}
    if(!any)return no('');saved='Counts saved for '+fd(F.on)}
  else if(F.type==='rec'){
    if(F.k==='moves'){const f=D.fact.moves;if(!F.start&&!F.done&&!F.exp)return no('');
      if(F.start>T||F.done>T)return no('A date that has happened can’t be after today, '+fd(T)+'.');if(F.done&&!F.start)return no('Add the day the move started.');if(F.done&&F.done<F.start)return no('The move can’t finish before it starts.');
      if(F.exp&&!F.done&&F.exp<T)return no('The expected date must be today or later.');
      D.fact.moves={start:F.start||undefined,done:F.done||undefined,expect:F.done?undefined:F.exp||undefined};saved='Move updated'}
    else{if(!F.st.length)return no('Choose at least one state.');if(F.exp&&!F.done&&F.exp<T)return no('The expected date must be today or later.');
      for(const s of F.st){const f=D.fact[F.se][s],put=(k,v,n)=>{if(v===F.f0[n||k])return;if(v)f[k]=v;else delete f[k]};
        if(F.k==='appr'){put('bh',F.bh);put('appr',F.done,'done')}else if(F.k==='osm'){put('start',F.start);put('done',F.done);if(!f.start)delete f.counts}else put(F.k,F.done,'done');
        const fin=F.k==='appr'?f.appr:f[F.k];if(F.exp&&!fin&&F.k!=='osm')f.exp={...f.exp,[F.k]:F.exp};else if(f.exp&&(fin||F.exp!==F.f0.exp))delete f.exp[F.k];
        const e=factsOk(D,F.se,s);if(e)return no(e)}
      if(JSON.stringify(D.fact)===JSON.stringify(D0.fact))return no('');saved=STEP[F.k]+' updated for '+who(F.st)}}
  else if(F.type==='plan'){
    if(!F.from||!F.to)return no('Choose both dates.');if(F.to<F.from)return no('The finish date is before the start date.');
    if(F.k==='moves'){if(F.from===D.plan.moves[0]&&F.to===D.plan.moves[1])return no('');const w=D.plan.moves;D.plan.moves=[F.from,F.to];log(D,'Rajasthan move',rng(F.from,F.to),'Was '+rng(...w),F)}
    else{if(!F.st.length)return no('Choose at least one state.');const was=[];let ch=0,mvd=null;
      for(const s of F.st){const P=D.plan[F.se][s],i=STEPS.indexOf(F.k),b=P[F.k],o0=P.osm.join();if(b[0]!==F.from||b[1]!==F.to)ch=1;was.push(rng(...b));
        if(i&&F.to<=P[STEPS[i-1]][1])return no(STN[s]+': '+NM[STEPS[i-1]].replace(/^The/,'the')+' is planned until '+fd(P[STEPS[i-1]][1])+'. Pick a later date, or change that step first.');
        P[F.k]=[F.from,F.to];if(F.shift)STEPS.slice(i+1).forEach((k,j)=>{const pv=P[STEPS[i+j]][1],o=P[k];   // a later step moves only when it no longer fits, so spare days are used first
          if(k==='osm'){const n=nextWd(pv);if(n>o[0])P[k]=[n,addWd(n,wd(...o))]}
          else{const lt=D.set[F.se].lead,e=add(pv,{appr:lt.appr,order:lt.order,parts:lt.vendor}[k]);if(pv>=o[0]||e>o[1])P[k]=[max(o[0],add(pv,1)),max(o[1],e)]}});
        else if(F.k!=='osm'&&F.to>=P[STEPS[i+1]][1])return no(STN[s]+': the next step, '+STEP[STEPS[i+1]].toLowerCase()+', is planned to finish '+fd(P[STEPS[i+1]][1])+'. Move the later steps too, or pick an earlier date.');if(F.k!=='osm'&&P.osm.join()!==o0)mvd=P.osm}
      if(!ch)return no('');log(D,(F.k==='osm'?'OSM':STEP[F.k])+', '+who(F.st),rng(F.from,F.to)+(mvd?'. OSM moves to '+rng(...mvd):''),'Was '+(was.every(x=>x===was[0])?was[0]:'different in each state'),F)}
    if(!F.why.trim())return {D,err:'Add a reason, so everyone can see why the plan changed.',soft:1};saved='Plan changed'}
  else if(F.type==='add'){
    const x={title:F.title.trim(),from:F.from,to:F.to||F.from,where:F.where,who:F.who.trim(),rep:+F.rep};if(!x.title&&!x.from)return no('');if(!x.title)return no('Give the item a name.');if(!x.from)return no('Choose the date.');if(x.to<x.from)return no('The last day is before the first day.');
    if(x.from<K.FIRST+'-01'||x.from>mEnd(K.LAST))return no('This calendar runs from '+MON[+K.FIRST.slice(5)-1].slice(0,3)+' '+K.FIRST.slice(0,4)+' to '+MON[+K.LAST.slice(5)-1].slice(0,3)+' '+K.LAST.slice(0,4)+'.');if(x.rep&&days(x.from,x.to)>27)return no('An item that repeats can last up to 4 weeks.');
    if(F.x!=null){const i=itemAt(D,F);if(i<0)return no(GONE);x.id=D.extra[i].id;D.extra[i]=x}else D.extra.push(x);saved=x.title+(F.x!=null?' updated':' added')}
  else if(F.type==='remove'){const i=itemAt(D,F);if(i<0)return no(GONE);saved=D.extra.splice(i,1)[0].title+' removed'}
  else if(F.type==='set'){
    const S=D.set[F.se],num=v=>v===''?null:+v,bad=v=>v!==''&&!/^\d+$/.test(v);if(!F.ready||!F.end)return no('Choose the ready date and the season’s last day.');if(F.end<=F.ready)return no('The season ends before the machines are ready.');
    for(const s of statesOf(F.se)){if(bad(F.m[s])||F.m[s]===''||+F.m[s]<1)return no(STN[s]+': type how many machines it has.');if(bad(F.t[s])||F.t[s]==='0')return no(STN[s]+': type how many technicians, or leave it empty.');D.set.m[s]=+F.m[s];if(F.t[s]==='')delete S.tech[s];else S.tech[s]=+F.t[s]}
    if(bad(F.rate)||F.rate==='0')return no('Machines a technician does a day: type a whole number, or leave it empty.');S.rate=num(F.rate);
    const d=days(S.ready,F.ready);if(d&&F.move)statesOf(F.se).forEach(s=>STEPS.forEach(k=>D.plan[F.se][s][k]=D.plan[F.se][s][k].map(x=>add(x,d))));
    const lg=(n,a,b)=>{if(a!==b)log(D,n,b?fd(b):'Not set','Was '+(a?fd(a):'not set'),{why:'Season settings',who:''})};
    lg(sn(F.se)+' ready date',S.ready,F.ready);lg(sn(F.se)+' last day',S.end,F.end);S.ready=F.ready;S.end=F.end;
    if(F.se==='rabi'){const a=F.sp.PB,b=F.sp.HR;if(bad(a)||bad(b))return no('Rajasthan’s machines: type whole numbers.');if((a==='')!==(b===''))return no('Rajasthan has '+D.set.m.RJ+' machines. Fill in both Punjab and Haryana, or leave both empty.');
      if(a!==''&&+a+ +b!==D.set.m.RJ)return no('Rajasthan has '+D.set.m.RJ+' machines, and these add up to '+(+a+ +b)+'.');D.set.rabi.split={PB:num(a),HR:num(b)};
      if(!F.mv0||!F.mv1||F.mv1<F.mv0)return no('Check the dates of Rajasthan’s move.');if(F.mv0!==D.plan.moves[0]||F.mv1!==D.plan.moves[1]){log(D,'Rajasthan move',rng(F.mv0,F.mv1),'Was '+rng(...D.plan.moves),{why:'Season settings',who:''});D.plan.moves=[F.mv0,F.mv1]}
      const ke=D.set.kharif.end;if((F.rjBack&&F.rjBack<=F.mv1)||(F.mpOut&&F.mpOut<=ke))return no('A return date must be after the machines have moved.');D.set.rjBack=F.rjBack||null;D.set.mpOut=F.mpOut||null}
    if(JSON.stringify(D)===JSON.stringify(D0))return no('');saved=K.SEASON[F.se].name+' settings saved'}
  D.updated=T;return {D,err:'',saved};
}
const log=(D,what,now,was,F)=>D.changes.push({what,now,was,why:(F.why||'').trim(),who:(F.who||'').trim(),on:D.today});


/* ---------- the Sheet's six tabs and D: one converter each way ---------- */
// The columns of each tab, by key (the same keys as TABLES in apps-script/server.js)
const TABS={
  seasons:['id','name','short','ready','end','rate','apprDays','orderDays','vendorDays','spareDays','updated'],
  seasonStates:['season','state','machines','tech','fromRJ'],
  seasonSteps:['season','state','step','origFrom','origTo','from','to','started','bh','done','expected'],
  osmCounts:['season','state','on','machinesDone'],
  planChanges:['id','on','what','now','was','why','by'],
  calItems:['id','title','from','to','where','rep','person']};
const KEY={seasons:r=>r.id,seasonStates:r=>r.season+'|'+r.state,seasonSteps:r=>r.season+'|'+r.state+'|'+r.step,osmCounts:r=>r.season+'|'+r.state+'|'+r.on,planChanges:r=>r.id,calItems:r=>r.id};
const STEPN={est:'Parts estimate',appr:'Approval',order:'Order parts',parts:'Parts arrive',osm:'OSM'};
const MOVE='Move to Punjab and Haryana',PARK='Leave parking',HOME='Go home';
const FORN={ALL:'All 4 states',HO:'Head office'},REPN={0:'Does not repeat',1:'Every month',3:'Every 3 months',12:'Every year'};
const txt=v=>v==null?'':String(v).trim();
const num=v=>{v=txt(v);return v!==''&&isFinite(+v)?+v:null};
const lower=v=>txt(v).toLowerCase();
const code=v=>{v=txt(v);if(STN[v])return v;for(const k in STN)if(STN[k].toLowerCase()===v.toLowerCase())return k;return ''};
const stepCode=v=>{v=lower(v);for(const k in STEPN)if(k===v||STEPN[k].toLowerCase()===v)return k;return v==='parts on the way'?'parts':''};
const whereCode=v=>{v=txt(v);if(/^all/i.test(v)||v==='')return 'ALL';if(v==='HO'||/^head office$/i.test(v))return 'HO';return code(v)||'ALL'};
const repCode=v=>{v=lower(v);for(const k in REPN)if(String(k)===v||REPN[k].toLowerCase()===v)return +k;return 0};
const statesOfSe=se=>se==='kharif'?ALL:['PB','HR'];
// The starting template (setup's private block, or the demo's): seasons with their steps, and the machines
function fromTemplate(t,today){
  const D={set:{m:Object.assign({},t.machines),rjBack:null,mpOut:null},plan:{},orig:null,fact:{moves:{}},changes:[],extra:(t.items||[]).map(x=>Object.assign({rep:0,who:'',where:'ALL'},x)),today:today||'',updated:''};
  t.seasons.forEach(s=>{D.set[s.id]={name:s.name,short:s.short,ready:s.ready,end:s.end,rate:null,tech:{},lead:Object.assign({},s.lead)};if(s.id==='rabi'){D.set.rabi.split={PB:null,HR:null};D.plan.moves=s.moves.slice()}
    D.plan[s.id]={};D.fact[s.id]={};statesOfSe(s.id).forEach(st=>{D.plan[s.id][st]=clone(s.steps);D.fact[s.id][st]={}})});
  D.orig=clone(D.plan);return D;
}
// The rows of the six tabs, as the Sheet gives them, into D. null when the calendar has no seasons yet.
function fromRows(db,today){
  const R=db.seasons||[];if(!R.length)return null;
  const D={set:{m:{},rjBack:null,mpOut:null},plan:{moves:null},orig:{moves:null},fact:{moves:{}},changes:[],extra:[],today:today||'',updated:''};
  ['kharif','rabi'].forEach(se=>{const r=R.find(x=>lower(x.id)===se)||{};
    D.set[se]={name:txt(r.name)||cap(se),short:txt(r.short)||cap(se),ready:txt(r.ready),end:txt(r.end),rate:num(r.rate),tech:{},lead:{appr:num(r.apprDays)||0,order:num(r.orderDays)||0,vendor:num(r.vendorDays)||0,spare:num(r.spareDays)||0}};
    if(se==='rabi')D.set.rabi.split={PB:null,HR:null};
    D.plan[se]={};D.orig[se]={};D.fact[se]={};statesOfSe(se).forEach(s=>{D.plan[se][s]={};D.orig[se][s]={};D.fact[se][s]={}});
    if(txt(r.updated)>D.updated)D.updated=txt(r.updated)});
  (db.seasonStates||[]).forEach(r=>{const se=lower(r.season),s=code(r.state);if(!D.plan[se]||(se!=='kharif'&&!D.plan[se][s]&&s!=='RJ')||!s)return;
    const m=num(r.machines);if(m!=null&&(D.set.m[s]==null||se==='kharif'))D.set.m[s]=m;
    const t=num(r.tech);if(t!=null&&D.plan[se][s])D.set[se].tech[s]=t;
    if(se==='rabi'&&D.set.rabi.split.hasOwnProperty(s))D.set.rabi.split[s]=num(r.fromRJ)});
  (db.seasonSteps||[]).forEach(r=>{const se=lower(r.season),s=code(r.state),st=lower(r.step),pl=[txt(r.from),txt(r.to)],og=[txt(r.origFrom)||pl[0],txt(r.origTo)||pl[1]];
    if(st===MOVE.toLowerCase()){D.plan.moves=pl;D.orig.moves=og;const f={};if(txt(r.started))f.start=txt(r.started);if(txt(r.done))f.done=txt(r.done);if(txt(r.expected))f.expect=txt(r.expected);D.fact.moves=f;return}
    if(st===PARK.toLowerCase()){D.set.mpOut=pl[0]||null;return}
    if(st===HOME.toLowerCase()){D.set.rjBack=pl[0]||null;return}
    const k=stepCode(st);if(!k||!D.plan[se]||!D.plan[se][s])return;
    D.plan[se][s][k]=pl;D.orig[se][s][k]=og;const f=D.fact[se][s];
    if(k==='osm'){if(txt(r.started))f.start=txt(r.started);if(txt(r.done))f.done=txt(r.done)}
    else{if(k==='appr'&&txt(r.bh))f.bh=txt(r.bh);if(txt(r.done))f[k]=txt(r.done);if(txt(r.expected))(f.exp=f.exp||{})[k]=txt(r.expected)}});
  (db.osmCounts||[]).slice().sort((a,b)=>txt(a.on).localeCompare(txt(b.on))).forEach(r=>{const se=lower(r.season),s=code(r.state),n=num(r.machinesDone);if(!D.fact[se]||!D.fact[se][s]||n==null||!txt(r.on))return;const f=D.fact[se][s];(f.counts=f.counts||[]).push({on:txt(r.on),n})});
  D.changes=(db.planChanges||[]).map(r=>({id:txt(r.id),what:txt(r.what),now:txt(r.now),was:txt(r.was),why:txt(r.why),who:txt(r.by),on:txt(r.on)}));
  D.extra=(db.calItems||[]).map(r=>({id:txt(r.id),title:txt(r.title),from:txt(r.from),to:txt(r.to)||txt(r.from),where:whereCode(r.where),who:txt(r.person),rep:repCode(r.rep)}));
  return D;
}
// What is missing for the maths to run, in words ('' when nothing is)
function problem(D){
  if(!D)return 'No seasons are set up yet.';
  for(const se of ['kharif','rabi']){const S=D.set[se];if(!S.ready||!S.end)return K.SEASON[se]?S.name+' has no ready date or last day in the Seasons tab.':'';
    for(const s of statesOfSe(se)){if(D.set.m[s]==null)return STN[s]+' has no machine count in the Season states tab.';for(const k of STEPS){const p=D.plan[se][s][k];if(!p||!p[0]||!p[1])return S.name+', '+STN[s]+': '+STEPN[k].toLowerCase()+' has no plan dates in the Season steps tab.'}}}
  if(D.set.m.RJ==null)return 'Rajasthan has no machine count in the Season states tab.';
  if(!D.plan.moves||!D.plan.moves[0]||!D.plan.moves[1])return 'The Rajasthan move has no plan dates in the Season steps tab.';
  return '';
}
// D back into the rows of the six tabs. Rows keep their IDs; new items and plan changes get one from idFor(prefix, rows).
// The first plan is written once for each step and never changed after that.
function toRows(D,db,idFor){
  const old={};(db.seasonSteps||[]).forEach(r=>{old[KEY.seasonSteps(r)]=r});
  const was=(db.seasons||[]).reduce((o,r)=>(o[lower(r.id)]=r,o),{}),O={seasons:[],seasonStates:[],seasonSteps:[],osmCounts:[],planChanges:[],calItems:[]},v=x=>x==null?'':x;
  ['kharif','rabi'].forEach(se=>{const S=D.set[se],r=was[se]||{};O.seasons.push({id:se,name:v(r.name)||S.name,short:v(r.short)||S.short,ready:S.ready,end:S.end,rate:v(S.rate),apprDays:v(r.apprDays)!==''?r.apprDays:S.lead.appr,orderDays:v(r.orderDays)!==''?r.orderDays:S.lead.order,vendorDays:v(r.vendorDays)!==''?r.vendorDays:S.lead.vendor,spareDays:v(r.spareDays)!==''?r.spareDays:S.lead.spare,updated:v(D.updated)})});
  O.seasonStates=ALL.map(s=>({season:'kharif',state:STN[s],machines:v(D.set.m[s]),tech:v(D.set.kharif.tech[s]),fromRJ:''})).concat(['PB','HR'].map(s=>({season:'rabi',state:STN[s],machines:v(D.set.m[s]),tech:v(D.set.rabi.tech[s]),fromRJ:v(D.set.rabi.split[s])})),[{season:'rabi',state:STN.RJ,machines:v(D.set.m.RJ),tech:'',fromRJ:''}]);
  const step=(se,state,name,p,o,extra)=>{const r=Object.assign({season:se,state,step:name,origFrom:'',origTo:'',from:p?v(p[0]):'',to:p?v(p[1]):'',started:'',bh:'',done:'',expected:''},extra||{}),q=old[KEY.seasonSteps(r)];
    if(o){r.origFrom=q&&txt(q.origFrom)?txt(q.origFrom):v(o[0]);r.origTo=q&&txt(q.origTo)?txt(q.origTo):v(o[1])}return r};
  ['kharif','rabi'].forEach(se=>statesOfSe(se).forEach(s=>{const f=D.fact[se][s]||{};STEPS.forEach(k=>{
    const x=k==='osm'?{started:v(f.start),done:v(f.done)}:{done:v(f[k]),bh:k==='appr'?v(f.bh):'',expected:v(f.exp&&f.exp[k])};
    O.seasonSteps.push(step(se,STN[s],STEPN[k],D.plan[se][s][k],D.orig[se][s][k],x))})}));
  const mv=D.fact.moves||{};O.seasonSteps.push(step('rabi',STN.RJ,MOVE,D.plan.moves,D.orig.moves||D.plan.moves,{started:v(mv.start),done:v(mv.done),expected:v(mv.expect)}));
  O.seasonSteps.push(step('kharif',STN.MP,PARK,[D.set.mpOut,''],null),step('rabi',STN.RJ,HOME,[D.set.rjBack,''],null));
  ['kharif','rabi'].forEach(se=>statesOfSe(se).forEach(s=>((D.fact[se][s]||{}).counts||[]).forEach(c=>O.osmCounts.push({season:se,state:STN[s],on:c.on,machinesDone:c.n}))));
  D.changes.forEach(c=>{if(!c.id)c.id=idFor('C-',O.planChanges.concat(db.planChanges||[]));O.planChanges.push({id:c.id,on:c.on,what:c.what,now:c.now,was:c.was,why:c.why,by:c.who})});
  D.extra.forEach(x=>{if(!x.id)x.id=idFor('I-',O.calItems.concat(db.calItems||[]));O.calItems.push({id:x.id,title:x.title,from:x.from,to:x.to===x.from?'':x.to,where:FORN[x.where]||STN[x.where]||x.where,rep:REPN[x.rep]||REPN[0],person:x.who||''})});
  Object.assign(db,O);return db;
}
// The next free number for a prefix, for the demo and tests (the Sheet's own counter is used on the server)
const nextFree=(p,rows)=>{let n=0;rows.forEach(r=>{const m=txt(r.id).match(/(\d+)$/);if(m)n=Math.max(n,+m[1])});return p+String(n+1).padStart(3,'0')};

/* ---------- two people editing ---------- */
// A form is saved on the latest data. Season settings and the Rajasthan move send every box, so a box the person
// did not change takes the latest value instead (seen: the form as it was opened). Step updates already keep only
// changed boxes (f0), and counts, plan changes and items carry only what was typed.
function rebase(D,F,seen){
  if(!seen||!F)return F;
  if(F.type==='set'){const G=openers.set(D,{se:F.se});
    ['ready','end','rate','mv0','mv1','rjBack','mpOut'].forEach(k=>{if(F[k]!==seen[k])G[k]=F[k]});
    ['m','t','sp'].forEach(o=>{const a=F[o]||{},b=seen[o]||{};for(const s in a)if(a[s]!==b[s]&&G[o])G[o][s]=a[s]});
    G.move=F.move;return G}
  if(F.type==='rec'&&F.k==='moves'){const f=D.fact.moves||{},cur={start:f.start||'',done:f.done||'',exp:f.expect||''},G=Object.assign({},F);['start','done','exp'].forEach(k=>{if(F[k]===seen[k])G[k]=cur[k]});return G}
  return F;
}
// Undo on the live site sends the opposite change: the rows a save touched, as they were and as they became.
// It is refused when someone has changed one of those rows since.
const sig=(tab,r)=>r?TABS[tab].map(k=>txt(r[k])).join('\u0001'):'';
function diffRows(a,b){
  const P=[];Object.keys(TABS).forEach(tab=>{const A=a[tab]||[],B=b[tab]||[],ka={},kb={};A.forEach((r,i)=>{ka[KEY[tab](r)]=[r,i]});B.forEach((r,i)=>{kb[KEY[tab](r)]=[r,i]});
    B.forEach(r=>{const k=KEY[tab](r),o=ka[k];if(!o)P.push({tab,key:k,was:null,now:r});else if(sig(tab,o[0])!==sig(tab,r))P.push({tab,key:k,was:o[0],now:r,at:o[1]})});
    A.forEach((r,i)=>{const k=KEY[tab](r);if(!kb[k])P.push({tab,key:k,was:r,now:null,at:i})})});
  return P;
}
function undoRows(db,P){
  P.forEach(p=>{const R=db[p.tab]||[],i=R.findIndex(r=>KEY[p.tab](r)===p.key);if(sig(p.tab,i<0?null:R[i])!==sig(p.tab,p.now))throw new Error('Someone changed the calendar after this save, so it can’t be undone. Refresh to see the latest.')});
  P.slice().reverse().forEach(p=>{const R=db[p.tab]=(db[p.tab]||[]).slice(),i=R.findIndex(r=>KEY[p.tab](r)===p.key);
    if(!p.was)R.splice(i,1);else if(i>=0)R[i]=p.was;else R.splice(Math.min(p.at==null?R.length:p.at,R.length),0,p.was)});
  return db;
}

return {K,use,cap,REG,
  D,iso,add,days,dow,isWd,wd,addWd,nextWd,max,MON,WK,NB,fd,fdw,fdl,rng,pl,dl,
  STN,ALL,andList,late,STEP,STEPS,clone,machines,osmFrom,chain,holdBy,movesOf,model,who,items,calm,ymAdd,mEnd,
  sn,statesOf,seOf,same,openers,fillFacts,fillPlan,fillSet,PREV,NM,factsOk,apply,log,
  TABS,KEY,STEPN,fromTemplate,fromRows,toRows,problem,nextFree,rebase,diffRows,undoRows};
})();
if (typeof module !== 'undefined') module.exports = SeasonCal;
