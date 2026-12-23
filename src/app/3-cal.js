/* The Calendar page: the operations calendar from the finished design (season-playbook design A), drawn from the
   Sheet's six calendar tabs. The maths and the saving rules are in site/season.js, shared with the Sheet's code.
   The design's own names are kept inside this part, so it sits apart from the rest of the page code. */
const Cal = (function () {
const C = SeasonCal;
const { K, REG, add, days, dow, max, MON, fd, fdw, fdl, rng, pl, dl, STN, ALL, late, STEP, STEPS, clone, machines, holdBy, model, items, calm, ymAdd, mEnd, statesOf, openers, fillFacts, fillPlan, apply } = C;
const S0 = { view: 'month', ym: null, pick: null, sse: null, yw: null };   // what the page shows
let F = null, SHOWN = null, BACK = null, SEEN = null, SZ = 'L', WAS = false, LAST = null, MEMO = { base: null, today: '', D: null };
/* ---------- the look: words and numbers come from the rules; this only decides what goes where ---------- */
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f1=n=>(Math.round(n*10)/10).toString();
const cap=t=>t.replace(/^./,q=>q.toUpperCase());
const mName=ym=>MON[+ym.slice(5)-1];
const ORD=['MP','PB','HR','RJ'],byOrd=(a,b)=>ORD.indexOf(a.s||a)-ORD.indexOf(b.s||b),Gs=s=>s.G.slice().sort(byOrd);   // one order of states everywhere
const nm=(L,low)=>{if(L.length===4)return low?'all 4 states':'All 4 states';const n=ORD.filter(s=>L.includes(s)).map(s=>STN[s]);return n.length<2?n[0]:n.slice(0,-1).join(', ')+' and '+n[n.length-1]};
const seasonWho=(se,low)=>se==='kharif'?(low?'all 4 states':'All 4 states'):'Punjab and Haryana';
const rel=(T,d)=>{const n=days(T,d);return n===0?'Today':n===1?'Tomorrow':n===-1?'Yesterday':n>0?'In '+dl(n):dl(-n)+' ago'};
/* dates that only hold if a late approval comes today (or on its expected date) */
const depOf=(m,se,s)=>{const S=m.seasons.find(x=>x.se===se),c=S&&S.G.find(x=>x.s===s),a=c&&c.st.appr;if(!a||a.state!=='now'||!a.over)return '';return a.exp?'if approved on '+fd(a.exp):'if approved today'};
const DEPK=new Set(['order','parts','osm']);

/* ---------- icons: 16 px line drawings ---------- */
const I={x:'<path d="m4 4 8 8M12 4l-8 8"/>',plus:'<path d="M8 3v10M3 8h10"/>',l:'<path d="M10 3 5 8l5 5"/>',r:'<path d="m6 3 5 5-5 5"/>',
  gear:'<circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4"/>',
  edit:'<path d="M3 13l.6-2.6 6.9-6.9 2 2-6.9 6.9z"/><path d="M9.3 4.7l2 2"/>',cal:'<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v2.5M10.5 2v2.5"/>',
  shift:'<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v2.5M10.5 2v2.5M6 10h4M8.6 8.6 10 10l-1.4 1.4"/>',
  home:'<path d="M2.5 7.5 8 3l5.5 4.5V13H10V9.5H6V13H2.5z"/>',goals:'<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2"/>',work:'<path d="M3 4.5h10M3 8h10M3 11.5h6"/>',
  people:'<circle cx="6" cy="6" r="2.3"/><path d="M2 13c.4-2.4 2-3.5 4-3.5s3.6 1.1 4 3.5M10.5 4a2.2 2.2 0 0 1 0 4.2M12 9.8c1.2.5 1.9 1.6 2.1 3.2"/>',review:'<rect x="2.5" y="3" width="11" height="8" rx="1.5"/><path d="M6 13.5h4"/>',
  est:'<rect x="3.5" y="2.8" width="9" height="11" rx="1.5"/><path d="M6.2 2.8V2h3.6v.8M6 7h4M6 9.5h4M6 12h2.5"/>',
  appr:'<path d="M6.3 2.5h3.4v3.2l2.3 2.1v1.7H4V7.8l2.3-2.1z"/><path d="M3.5 13h9"/>',
  order:'<path d="M1.8 3h2l1.6 7h6.8l1.4-5H4.6"/><circle cx="6.3" cy="12.7" r=".9"/><circle cx="11.3" cy="12.7" r=".9"/>',
  parts:'<path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11z"/><path d="M2.5 5 8 7.5 13.5 5M8 7.5v6"/>',
  osm:'<path d="M10.2 2.3a3.2 3.2 0 0 0-3 4.3l-4.6 4.6 2.2 2.2 4.6-4.6a3.2 3.2 0 0 0 4.3-3l-1.9 1.4-1.8-.6-.6-1.8z"/>',
  move:'<path d="M1.5 4.5h8v6.5h-8zM9.5 7h2.8l2.2 2.3V11h-5"/><circle cx="4.3" cy="11.8" r="1.2"/><circle cx="11.6" cy="11.8" r="1.2"/>',
  flag:'<path d="M4 14V2.5"/><path d="M4 3h7.8l-1.6 2.6L11.8 8H4"/>',other:'<circle cx="8" cy="8" r="2.4"/>',
  alert:'<path d="M8 2.3 14.2 13H1.8z"/><path d="M8 6.4v3.2M8 11.3v.1"/>',clock:'<circle cx="8" cy="8" r="5.6"/><path d="M8 4.8V8l2.1 1.4"/>',
  q:'<circle cx="8" cy="8" r="5.6"/><path d="M6.4 6.4a1.6 1.6 0 1 1 2.3 1.5c-.5.2-.7.6-.7 1v.2M8 11.1v.1"/>',
  tick:'<path d="M3 8.5 6.4 12 13 4.5"/>',season:'<path d="M2 12.5h12M4 12.5V8M8 12.5V5M12 12.5V9.5"/>'};
const ic=(n,z,c)=>'<svg class="ic'+(c?' '+c:'')+'" width="'+(z||16)+'" height="'+(z||16)+'" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[n]+'</svg>';
const tick='<svg class="ic tk" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="Done" role="img"><path d="M3 8.5 6.4 12 13 4.5"/></svg>';

/* status: a shape and a word, never colour alone */
const HL={ok:'On track',warn:'At risk',bad:'Off track'};
const SHP={ok:'<circle cx="6" cy="6" r="4.6"/>',warn:'<path d="M6 1.2l5 9.3H1z"/>',bad:'<rect x="1.4" y="1.4" width="9.2" height="9.2" rx="1.2"/>',none:'<path d="M2 6h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',done:'<circle cx="6" cy="6" r="5"/><path d="M3.6 6.2 5.3 7.9 8.5 4.4" stroke="var(--card)" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'};
const shape=h=>'<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">'+SHP[h]+'</svg>';
const hl=(h,w)=>'<span class="hl '+h+'">'+shape(h)+(w||HL[h])+'</span>';

/* ---------- what sits on which day (the sketch's rules, with full state names) ---------- */
const WORDS={est:['Estimate done','Estimate due','Estimate was due','Estimate'],appr:['Approved','Approval due','Approval was due','Approval'],order:['Parts ordered','Order parts','Order was due','Parts order'],parts:['Parts arrived','Parts arrive','Parts were due','Parts']};
const ORDER_IN_DAY={late:0,limit:1,kd:2,ask:3,next:4,missed:5,done:6};
function dayEvents(m,E){
  const T=m.T,R=[],put=(d,t,st,kind,s,c,k)=>{const dep=DEPK.has(k)&&st!=='done'?depOf(m,s.se,c.s):'',o=R.find(r=>r.L&&r.d===d&&r.t===t&&r.st===st&&r.se===s.se&&r.dep===dep);if(o){o.L.push(c.s);return}R.push({d,t,st,kind,L:[c.s],se:s.se,k,dep})};
  m.seasons.forEach(s=>s.G.forEach(c=>STEPS.forEach(k=>{const x=c.st[k];
    if(k==='osm'){put(x.from,x.state==='up'?'OSM starts':'OSM started',x.state==='up'?'next':'done','osm',s,c,k);
      if(x.state==='done')put(x.to,'OSM finished','done','osm',s,c,k);else put(x.to,x.lateReady>0?'OSM finishes '+late(x.lateReady):'OSM finishes',x.lateReady>0?'late':'next','osm',s,c,k);return}
    const W=WORDS[k];
    if(x.state==='done')put(x.to,W[0],'done','parts',s,c,k);
    else if(x.state==='now'&&x.nc){put(x.due,W[2],'missed','parts',s,c,k);put(T,W[3]+' not confirmed','ask','parts',s,c,k)}
    else if(x.state==='now'&&(x.over||x.exp)){if(x.over){put(x.plan[1],W[2],'missed','parts',s,c,k);put(T,W[3]+' '+late(days(x.plan[1],T)),'late','parts',s,c,k)}if(x.exp&&x.exp!==T)put(x.exp,W[3]+' expected','next','parts',s,c,k)}
    else put(x.to,W[1],'next','parts',s,c,k)})));
  const mv=m.seasons[1].mv,seen=new Set();
  E.forEach(e=>{const d=e.d;if(d.k||e.st==='spare')return;
    if(d.mv){if(seen.has('mv'))return;seen.add('mv');const id=e.id;R.push({d:mv.from,t:mv.state==='up'?'Move starts':'Move started',w:'Rajasthan to Punjab and Haryana',st:mv.state==='up'?'next':'done',kind:'move',id},{d:mv.to,t:mv.state==='done'?'Move finished':mv.late>0?'Move ends '+late(mv.late):'Move ends',w:'Rajasthan',st:mv.state==='done'?'done':mv.late>0?'late':'next',kind:'move',id});return}
    if(e.st==='due'){R.push({d:e.from,t:'Last day to approve',w:d.title.split(', ')[1],st:'limit',kind:'parts',k:'appr',id:e.id});return}
    if(e.st==='flag'||e.st==='end'){R.push({d:e.from,t:e.st==='flag'?K.SEASON[d.se].short+' ready date':K.SEASON[d.se].short+' season ends',w:d.se==='kharif'?'All 4 states':'Punjab and Haryana',st:e.from<T?'done':e.st==='flag'?'kd':'next',kind:e.st==='flag'?'kd':'end',id:e.id});return}
    if(d.x!=null){R.push({d:e.from,t:d.title,w:d.where+(e.to>e.from?', to '+fd(e.to):''),st:e.to<T?'done':'next',kind:'other',id:e.id});return}
    R.push({d:e.from,t:/home/.test(d.title)?'Machines go home':/leave/.test(d.title)?'Machines leave parking':'Machines to parking',w:/^Raj/.test(d.title)?'Rajasthan':'Madhya Pradesh',st:e.from<T?'done':'next',kind:'move',id:e.id})});
  R.forEach(r=>{if(!r.L)return;r.w=nm(r.L)+(r.dep?', '+r.dep:'');r.id=REG.push({se:r.se,k:r.k,L:r.L,group:r.L.length>1,title:r.k==='osm'?'OSM (Off Season Maintenance)':STEP[r.k],where:nm(r.L),dep:r.dep})-1});
  return R.sort((a,b)=>a.d.localeCompare(b.d)||ORDER_IN_DAY[a.st]-ORDER_IN_DAY[b.st]);
}
const evIcon=v=>v.st==='done'?tick:v.st==='late'?ic('alert',14):v.st==='limit'?ic('clock',14):v.st==='ask'?ic('q',14):v.kind==='kd'||v.kind==='end'?ic('flag',14):v.kind==='move'?ic('move',14):v.kind==='other'?ic('other',14):v.kind==='osm'?ic('osm',14):ic(v.k||'parts',14);
const evBtn=v=>'<button class="ev s-'+v.st+' k-'+(v.k||v.kind)+'" data-ev="'+v.id+'">'+evIcon(v)+'<span class="tx"><b>'+esc(v.t)+'</b><span>'+esc(v.w)+'</span></span></button>';

/* ---------- the season facts, above the calendar ---------- */
const stepNow=c=>({est:'Parts estimate',appr:'Approval',order:'Order parts',parts:'Parts on the way',osm:c.osm.state==='now'?'OSM (Off Season Maintenance)':'OSM next',ready:'Machines ready'})[c.cur];
function nowOn(s){
  const by={};Gs(s).forEach(c=>(by[stepNow(c)]=by[stepNow(c)]||[]).push(c));
  return Object.entries(by).map(([k,C])=>{let t=nm(C.map(c=>c.s),C.length===s.G.length&&s.se==='kharif');
    if(C.length===s.G.length)t=seasonWho(s.se,true);
    if(/^OSM \(/.test(k)){const n=C.reduce((a,c)=>a+(c.osm.n||0),0),M=C.reduce((a,c)=>a+c.osm.m,0);t+=', '+n+' of '+M+' done'}
    if(k==='OSM next')t+=', from '+fd(C.map(c=>c.osm.from).sort()[0]);
    return '<span class="ln"><b>'+k+':</b> '+t+'</span>'}).join('')+(s.mv&&s.mv.state==='now'?'<span class="ln"><b>Rajasthan move:</b> under way</span>':'');
}
function lateWords(m,s){ // what is late or at risk in a season, worst first
  const R=[],G=Gs(s);
  G.filter(c=>c.osm.state!=='done'&&c.osm.lateReady>0).sort((a,b)=>b.osm.lateReady-a.osm.lateReady).forEach(c=>R.push(['bad',c.name+': ready '+fd(c.osm.ready)+', '+late(c.osm.lateReady),'st:'+c.s]));
  G.filter(c=>c.st.appr.state==='now'&&c.st.appr.late>0).forEach(c=>{const a=c.st.appr;R.push(['bad',c.name+' approval, '+late(a.over?days(a.plan[1],m.T):a.late),'st:'+c.s])});
  G.forEach(c=>STEPS.forEach(k=>{const x=c.st[k];if(k!=='appr'&&k!=='osm'&&x.state==='now'&&x.exp&&x.late>0)R.push(['bad',c.name+' '+STEP[k].toLowerCase()+', '+late(x.late),'st:'+c.s])}));
  if(s.mv&&s.mv.state==='now'&&s.mv.late>0)R.push(['bad','Rajasthan move, '+late(s.mv.late),'mv']);
  G.filter(c=>c.osm.state!=='done'&&c.osm.lateReady<=0&&c.osm.spare>0).forEach(c=>R.push(['warn',c.name+': uses '+pl(c.osm.spare,'spare day'),'st:'+c.s]));
  return R;
}
function facts(m,sz){
  const order=m.seasons.slice().sort((a,b)=>(b===m.main)-(a===m.main));
  const cell=s=>{const S=s.S;
    if(s.phase==='over')return {st:hl('done','Finished'),left:'Ended '+fd(S.end),now:'All '+s.G.reduce((a,c)=>a+c.osm.m,0)+' machines were ready',late:'<span class="mut">Nothing</span>'};
    if(s.phase==='season')return {st:hl('done','Season running'),left:'Ends '+fdw(S.end),now:'Machines at work in '+seasonWho(s.se,true),late:'<span class="mut">Nothing</span>'};
    if(s.phase==='before')return {st:hl('none','Not started'),left:'<b class="big">'+s.left+'</b> days',now:'Starts '+fdw(s.first)+' with the parts estimate',late:'<span class="mut">Nothing</span>'};
    // The card names at most two items of the late list (one line each) and counts the rest of the list
    const keys=lateItems(m,s).map(x=>x.key),seen={},L=lateWords(m,s).filter(e=>keys.indexOf(e[2])>=0&&!seen[e[2]]&&(seen[e[2]]=1)).slice(0,2),more=keys.length-L.length;
    return {st:hl(s.health),left:'<b class="big">'+Math.abs(s.left)+'</b> days'+(s.left<0?' past':''),now:nowOn(s),late:L.length?L.map(([h,t])=>'<span class="ln '+(h==='bad'?'xr':'xa')+'">'+shape(h)+esc(t)+'</span>').join('')+(more>0?'<span class="ln mut">and '+more+' more in the list</span>':''):more>0?'<span class="ln mut">'+more+' to check in the list</span>':hl('ok','Nothing late')}};
  if(sz==='P'||sz==='T'){const s=order[0],c=cell(s),o=order[1],oc=cell(o);
    return '<section class="oc-card facts fp" aria-label="Seasons"><div class="fph"><h2>'+s.name+'</h2>'+c.st+'</div><dl class="fdl"><div><dt>Machines ready by</dt><dd><b>'+fdw(s.S.ready)+'</b></dd></div><div><dt>Time left</dt><dd>'+c.left+'</dd></div><div class="w"><dt>Now on</dt><dd>'+c.now+'</dd></div><div class="w"><dt>Running late</dt><dd>'+c.late+'</dd></div></dl>'+
      '<p class="fo"><b>'+o.name+'</b>'+c2t(oc.st)+'<span>Ready by '+fd(o.S.ready)+'</span></p></section>'}
  return '<section class="oc-card facts" aria-label="Seasons"><table class="ft2"><thead><tr><th scope="col">Season</th><th scope="col">Status</th><th scope="col">Machines ready by</th><th scope="col">Time left</th><th scope="col">Now on</th><th scope="col">Running late</th></tr></thead><tbody>'+
    order.map(s=>{const c=cell(s);return '<tr class="'+(s===m.main?'main':'quiet')+'"><th scope="row">'+s.name+'<small>'+seasonWho(s.se)+'</small></th><td class="st">'+c.st+'</td><td class="rd"><b>'+fdw(s.S.ready)+'</b></td><td class="lf">'+c.left+'</td><td class="oc-nw">'+c.now+'</td><td class="lt">'+c.late+'</td></tr>'}).join('')+'</tbody></table></section>';
}
const c2t=h=>h;

/* ---------- the month ---------- */
function running(m,ym){ // work that runs for weeks: one line above the grid, never a bar
  const a=ym+'-01',z=mEnd(ym),cur=m.T.slice(0,7)===ym,O=[],lap=(f,t)=>days(max(a,f),t<z?t:z)+1;
  m.seasons.forEach(s=>{
    STEPS.forEach(k=>{const C=s.G.filter(c=>{const x=c.st[k];return cur?x.state==='now':lap(x.from,x.to)>=8});if(!C.length)return;
      let w=C.length===s.G.length?seasonWho(s.se):nm(C.map(c=>c.s));
      if(cur&&k==='osm'){const n=C.reduce((a,c)=>a+(c.osm.n||0),0),M=C.reduce((a,c)=>a+c.osm.m,0),on=C.map(c=>c.osm.on).filter(Boolean).sort()[0];w+=', '+n+' of '+M+' done'+(on?' (count of '+fd(on)+')':'')}
      if(cur&&k==='appr'&&C.length===1&&C[0].st.appr.with)w+=', with '+C[0].st.appr.with;
      O.push([k,k==='parts'?'Parts on the way':k==='osm'?'OSM (Off Season Maintenance)':STEP[k],w])});
    if(s.mv&&(cur?s.mv.state==='now':lap(s.mv.from,s.mv.to)>=8))O.push(['move','Rajasthan moves','to Punjab and Haryana']);
    if(cur?m.T>=s.S.ready&&m.T<=s.S.end:lap(s.S.ready,s.S.end)>=8)O.push(['season',s.short+' season',seasonWho(s.se)])});
  return '<div class="run"><span class="rl">'+(cur?'Running now':'Through '+mName(ym))+'</span>'+(O.length?O.map(([k,t,w])=>'<span class="ri">'+ic(k,14)+'<b>'+t+'</b><span>'+esc(w)+'</span></span>').join(''):'<span class="ri mut">'+(cur?'Nothing runs for weeks right now':'Nothing runs for weeks this month')+'</span>')+'</div>';
}
function monthView(m,V,ym,sz){
  const a=ym+'-01',z=mEnd(ym),T=m.T,marks=sz==='P';let d=add(a,-((dow(a)+6)%7)),h='';
  for(;d<=z;d=add(d,7)){const ew=!V.some(v=>v.d>=d&&v.d<=add(d,6))&&!(T>=d&&T<=add(d,6));
    for(let i=0;i<7;i++){const x=add(d,i),out=x<a||x>z,L=V.filter(v=>v.d===x),cls='day'+(i===6?' sun':'')+(out?' out':'')+(x===T?' tdy':'')+(ew?' ew':'')+(marks&&x===S0.pick?' pick':'');
      if(marks){const mk=L.slice(0,3).map(v=>'<i class="mk s-'+v.st+'"></i>').join('')+(L.length>3?'<i class="mk more"></i>':'');
        h+='<button class="'+cls+'" data-pd="'+x+'" aria-pressed="'+(x===S0.pick)+'" aria-label="'+fdw(x)+(x===T?', today':'')+(L.length?', '+pl(L.length,'item'):'')+'"><span class="oc-dn">'+(+x.slice(8))+'</span><span class="mks">'+mk+'</span></button>';continue}
      h+='<div class="'+cls+'"><div class="dh"><button class="oc-dn" data-day="'+x+'" aria-label="'+fdw(x)+(x===T?', today':'')+(L.length?', '+pl(L.length,'item'):', nothing planned')+'">'+(+x.slice(8))+'</button>'+(x===T?'<span class="tl">Today</span>':'')+
        '<button class="add" data-form="add" data-o="'+esc(JSON.stringify({day:x}))+'" aria-label="Add an item on '+fdw(x)+'">'+ic('plus',13)+'</button></div>'+L.map(evBtn).join('')+'</div>'}
  }
  const quiet=!V.some(v=>v.d.slice(0,7)===ym);
  return running(m,ym).replace(/<\/div>$/,quiet?'<span class="ri mut">No dates fall in '+mName(ym)+'</span></div>':'</div>')+'<div class="mg'+(marks?' marks':'')+'"><div class="wdh">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((x,i)=>'<span'+(i===6?' class="sun"':'')+'>'+(marks?x.slice(0,1):x)+'</span>').join('')+'</div><div class="grid">'+h+'</div></div>'+
    (marks?dayList(m,V,S0.pick):'')+monthKey(marks,V.filter(v=>v.d>=add(a,-((dow(a)+6)%7))&&v.d<d));
}
function dayList(m,V,day){
  const L=V.filter(v=>v.d===day);
  return '<div class="pd" aria-live="polite"><div class="pdh"><h3>'+fdl(day).replace(/ \d{4}$/,'')+'</h3><span>'+rel(m.T,day)+'</span></div>'+(L.length?L.map(evBtn).join(''):'<p class="none">Nothing on this day.</p>')+
    '<button class="oc-btn sm" data-form="add" data-o="'+esc(JSON.stringify({day}))+'">'+ic('plus',14)+'Add item on '+fd(day)+'</button></div>';
}
const monthKey=(marks,V)=>{ // the key lists only the marks this month shows
  const has=t=>V.some(v=>v.st===t),K=[];
  if(marks){const day=V.reduce((o,v)=>(o[v.d]=(o[v.d]||0)+1,o),{}),seen={};V=V.filter(v=>(seen[v.d]=(seen[v.d]||0)+1)<=3);   // a phone day shows 3 marks
    if(has('next'))K.push('<span><i class="mk s-next"></i>Due</span>');
    if(has('done')||has('missed'))K.push('<span><i class="mk s-done"></i>'+(has('done')?'Done':'Was due')+'</span>');
    if(has('late')||has('limit'))K.push('<span class="xr"><i class="mk s-late"></i>'+(has('late')&&has('limit')?'Late, or last day to approve':has('late')?'Late':'Last day to approve')+'</span>');
    if(has('ask'))K.push('<span><i class="mk s-ask"></i>Not confirmed</span>');
    if(has('kd'))K.push('<span><i class="mk s-kd"></i>Ready date</span>');
    if(Object.values(day).some(n=>n>3))K.push('<span><i class="mk more"></i>More on this day</span>')}
  else{if(has('done'))K.push('<span>'+tick+'Done</span>');
    if(has('late'))K.push('<span class="xr">'+ic('alert',14)+'Late</span>');
    if(has('limit'))K.push('<span class="xr">'+ic('clock',14)+'Last day that keeps the ready date</span>');
    if(has('ask'))K.push('<span>'+ic('q',14)+'Not confirmed</span>');
    if(V.some(v=>v.kind==='kd'||v.kind==='end'))K.push('<span>'+ic('flag',14)+(V.some(v=>v.kind==='kd')?'Ready date':'Season ends')+'</span>')}
  return '<p class="key">'+K.join('')+'<span class="mut">OSM: Off Season Maintenance. Sundays are off.</span></p>'};

/* ---------- the year: one row for each step, days across ---------- */
const YRANK={late:6,use:5,nc:4,now:3,exp:2,done:1};
function yearView(m,W,sz){
  const ph=sz==='P',a=(ph?S0.yw:K.FIRST)+'-01',z=ph?mEnd(ymAdd(S0.yw,5)):mEnd(K.LAST),N=days(a,z)+1,T=m.T;
  const lw=ph?0:sz==='T'?132:150,TW=Math.max(200,W-lw-(ph?0:12)),X=d=>days(a,d)/N*100,Wd=(f,t)=>(days(f,t)+1)/N*100,F11='500 11.5px Inter, sans-serif';
  const E=calm(m,items(m,false)).filter(e=>e.to>=a&&e.from<=z),clip=e=>({f:e.from<a?a:e.from,t:e.to>z?z:e.to}),P=v=>v.toFixed(3)+'%';
  const HOL={exp:1,nc:1},SEEN=new Set(),seg=e=>{SEEN.add(e.st);const {f,t}=clip(e),x=X(f),w=Wd(f,t);
    const pos=HOL[e.st]?'left:clamp(0px,calc('+P(x+w/2)+' - max(6px,'+P(w/2)+')),calc(100% - max(12px,'+P(w)+')));width:max(12px,'+P(w)+')':'left:'+P(x)+';width:max(4px,'+P(w)+')';
    return '<button class="yb s-'+e.st+'" data-ev="'+e.id+'" style="'+pos+'" aria-label="'+esc(e.labels[0])+'"></button>'};
  const dot=(e,c)=>(SEEN.add(c),'')+'<button class="yd '+c+'" data-ev="'+e.id+'" style="left:clamp(6px,'+P(X(e.from)+50/N)+',calc(100% - 6px))" aria-label="'+esc(e.d.title)+', '+fd(e.from)+'"></button>';
  let grid='';for(let ym=a.slice(0,7);ym<=z.slice(0,7);ym=ymAdd(ym,1))if(ym+'-01'>a)grid+='<i class="mline" style="left:'+P(X(ym+'-01'))+'"></i>';
  const today=T>=a&&T<=z?'<i class="tline" style="left:'+P(X(T))+'"></i>':'';
  const row=(label,sub,lanes,extra,cls,bg)=>'<div class="yr'+(cls?' '+cls:'')+'"><div class="yh">'+label+(sub?'<small>'+sub+'</small>':'')+'</div><div class="yt"><div class="ybg">'+grid+(bg||'')+today+'</div><div class="yti" style="height:'+(Math.max(1,lanes.length)*20+8)+'px">'+extra+lanes.map((ln,i)=>'<div class="ylane" style="top:'+(i*20+4)+'px">'+ln+'</div>').join('')+'</div></div></div>';
  const px=d=>TW*days(a,d)/N,ext=e=>{const {f,t}=clip(e);let l=px(f),r=TW*(days(a,t)+1)/N;if(HOL[e.st]&&r-l<12){const c=(l+r)/2;l=Math.max(0,c-6);r=Math.min(TW,l+12);l=r-12}else if(r-l<4)r=l+4;return [l,r]},pack=G=>{ // groups share a lane when they do not overlap; a label goes right of its bars, else left, else only in the click
    const lanes=[];G.sort((p,q)=>p.from.localeCompare(q.from)).forEach(g=>{let i=lanes.findIndex(L=>L.every(o=>o.to<g.from||o.from>g.to));if(i<0){i=lanes.length;lanes.push([])}lanes[i].push(g)});
    return lanes.map(L=>{let edge=-1e9;return L.map((g,j)=>{const f=g.from<a?a:g.from,t=g.to>z?z:g.to,xs=g.xs||[],x0=Math.min(px(f),...xs.map(q=>q[0])),x1=Math.max(TW*(days(a,t)+1)/N,...xs.map(q=>q[1])),nx=L[j+1],lim=nx?px(nx.from<a?a:nx.from)-(nx.dot?12:6):TW,w=g.label?tw(g.label,F11)+12:0,ro=g.dot?10:4,lo=g.dot?10:4;let l='';
      if(w&&x1+ro+2+w<=lim){l='<span class="yl '+g.c+'" style="left:calc('+P(x1/TW*100)+' + '+ro+'px)">'+esc(g.label)+'</span>';edge=x1+ro+2+w}
      else if(w&&x0-lo-2-w>=edge+6&&x0-lo-2-w>=0){l='<span class="yl r '+g.c+'" style="right:calc('+P(100-x0/TW*100)+' + '+lo+'px)">'+esc(g.label)+'</span>';edge=Math.max(edge,x1+(g.dot?8:0))}
      else edge=Math.max(edge,x1);
      return g.html+l}).join('')})};
  let h='';
  for(const s of m.seasons){
    const all=s.G.map(c=>c.s),ready=s.S.ready,rx=ready>=a&&ready<=z?'<i class="rline" style="left:'+P(X(ready))+'"></i>':'';if(rx)SEEN.add('rl');
    let rows='';
    const mvRow=()=>{const R=E.filter(e=>e.key==='mv');if(R.length)rows+=row('Rajasthan move','To Punjab and Haryana',pack([{from:R.map(e=>e.from).sort()[0],to:R.map(e=>e.to).sort().pop(),html:R.map(seg).join(''),xs:R.map(ext),label:R.some(e=>e.st==='late')?late(s.mv.late):'',c:'xr'}]),'','',rx)};
    STEPS.forEach(k=>{if(k==='osm'&&s.mv)mvRow();   // the move happens between the parts and OSM
      const R=E.filter(e=>e.d.se===s.se&&e.d.k===k),by={};
      R.forEach(e=>{const q=e.d.L.join();(by[q]=by[q]||[]).push(e)});
      const G=Object.values(by).map(S=>{const L=S[0].d.L,top=S.slice().sort((p,q)=>YRANK[q.st]-YRANK[p.st])[0],C=s.G.filter(c=>L.includes(c.s));
        let st='';if(top.st==='late')st=k==='osm'?'ready '+late(Math.max(...C.map(c=>c.osm.lateReady))):late(Math.max(...C.map(c=>c.st[k].over?days(c.st[k].plan[1],T):c.st[k].late)));
        else if(top.st==='use')st='uses spare days';else if(top.st==='nc')st='not confirmed';else if(top.st==='now'&&k==='osm')st=C.reduce((n,c)=>n+(c.osm.n||0),0)+' of '+C.reduce((n,c)=>n+c.osm.m,0)+' done';else if(top.st==='now'&&k==='appr'&&C.length===1&&C[0].st.appr.with)st='with '+C[0].st.appr.with;
        const t=[L.length===all.length?'':nm(L),st].filter(Boolean).join(', ');
        const hold=k==='appr'?E.filter(e=>e.key.startsWith(s.se+'hold')&&L.some(q=>e.key.endsWith(q))):[];
        return {from:S.map(e=>e.from).sort()[0],to:S.map(e=>e.to).concat(hold.map(e=>e.to)).sort().pop(),html:S.map(seg).join('')+hold.map(e=>dot(e,'due')).join(''),xs:S.map(ext),dot:hold.length>0,label:cap(t),c:top.st==='late'?'xr':top.st==='use'?'xa':top.st==='done'?'mut':''}});
      let ex='',bg='';
      if(k==='osm'){const sp=E.find(e=>e.key===s.se+'spare');if(sp){SEEN.add('sp');const {f,t}=clip(sp);bg='<i class="yspare" style="left:'+P(X(f))+';width:'+P(Wd(f,t))+'"></i>'}}
      const lanes=pack(G);if(!lanes.length&&!ex)return;
      rows+=row(k==='osm'?'OSM':STEP[k],k==='osm'?'Off Season Maintenance':'',lanes,ex,'',bg+rx)});
    const sf=max(a,ready),st=s.S.end<z?s.S.end:z;
    if(sf<=st){const sw=Wd(sf,st),txt=s.short+' season',fits=tw(txt,F11)+14<TW*sw/100,ev=E.find(e=>e.key===s.se+'ready')||E.find(e=>e.key===s.se+'end');
      rows+=row('Season','Machines at work',['<button class="yseason" data-ev="'+(ev?ev.id:'')+'" style="left:'+P(X(sf))+';width:'+P(sw)+'" aria-label="'+s.name+' season, '+rng(ready,s.S.end)+'">'+(fits?'<span>'+txt+'</span>':'')+'</button>'],'','sea',rx)}
    if(!rows)continue;
    h+='<div class="yg"><div class="ygh"><h3>'+s.name+'</h3><span>'+seasonWho(s.se)+'</span>'+(s.phase==='work'?hl(s.health):s.phase==='before'?hl('none','Not started'):hl('done',s.phase==='over'?'Finished':'Season running'))+'<span class="mut">Ready by '+fdw(ready)+'</span></div>'+rows+'</div>';
  }
  const O=E.filter(e=>e.kind==='other'||['mp','mpo','rjb'].includes(e.key));
  if(O.length){const G=O.map(e=>{const pt=e.st==='pt'||e.from===e.to;return {from:e.from,to:e.to,dot:pt,html:pt?dot(e,'pt'):seg(e),xs:pt?[]:[ext(e)],label:e.d.x!=null?e.d.title:e.d.title.replace(/ go to parking spaces/,' to parking'),c:e.st==='done'?'mut':''}});
    h+='<div class="yg"><div class="ygh"><h3>Other items</h3><span>Our own items, moves and returns</span></div>'+row('Items','',pack(G),'','')+'</div>'}
  let mh='';for(let ym=a.slice(0,7);ym<=z.slice(0,7);ym=ymAdd(ym,1)){const f=ym+'-01',w=Wd(f,mEnd(ym)<z?mEnd(ym):z),lbl=w*TW/100>34?mName(ym).slice(0,3):mName(ym).slice(0,1);
    mh+='<button class="ym'+(T.slice(0,7)===ym?' cur':'')+'" data-ym="'+ym+'" style="left:'+P(X(f))+';width:'+P(w)+'" aria-label="Open '+mName(ym)+' '+ym.slice(0,4)+'">'+lbl+(ym.endsWith('-01')||ym===a.slice(0,7)?'<small>'+ym.slice(0,4)+'</small>':'')+'</button>'}
  return '<div class="yv'+(ph?' oc-ph':'')+'" style="--lw:'+lw+'px"><div class="yr yhead"><div class="yh"></div><div class="yt"><div class="yti">'+(today?'<span class="ttag" style="left:'+P(X(T))+'">Today, '+fd(T)+'</span>':'')+mh+'</div></div></div>'+h+'</div>'+yearKey(SEEN,!!today);
}
const yearKey=(S,today)=>'<p class="key yk">'+[['done','<span><i class="sw s-done"></i>Happened</span>'],['now','<span><i class="sw s-now"></i>Running</span>'],['exp','<span><i class="sw s-exp"></i>Expected</span>'],['nc','<span><i class="sw s-nc"></i>Not confirmed</span>'],['late','<span class="xr"><i class="sw s-late"></i>Late</span>'],['use','<span class="xa"><i class="sw s-use"></i>Spare days used</span>'],['sp','<span><i class="sw sp"></i>Spare days kept free</span>'],['due','<span class="xr"><i class="sw dia"></i>Last day to approve</span>'],['pt','<span><i class="sw pt"></i>One-day item</span>'],['rl','<span><i class="sw rl"></i>Ready date</span>']].filter(([k])=>S.has(k)).map(q=>q[1]).join('')+(today?'<span><i class="sw tl"></i>Today</span>':'')+'</p>';
let cx;const tw=(t,w)=>{cx=cx||document.createElement('canvas').getContext('2d');cx.font=w;return cx.measureText(t).width};

/* ---------- states: where each state stands, step by step ---------- */
const COLS=[['est','Parts estimate'],['appr','Approval'],['order','Order parts'],['parts','Parts arrive'],['osm','OSM'],['ready','Machines ready']];
function stepCell(m,s,c,k){
  const T=m.T,D=m.D;let mk,L=[],cls='';
  if(k==='ready'){const o=c.osm;
    if(o.state==='done'){mk='done';L=[['Ready '+fd(o.ready),''],[o.lateReady>0?late(o.lateReady)+' after the plan':'On time','mut']]}
    else if(o.lateReady>0){mk='bad';cls='bad';L=[['Ready '+fd(o.ready),'xr b'],[late(o.lateReady),'xr']]}
    else if(o.spare>0){mk='warn';cls='warn';L=[['Ready '+fd(o.ready),'b'],['Uses '+pl(o.spare,'spare day'),'xa']]}
    else{mk='ok';L=[['Ready '+fd(o.ready),'b'],['On time','mut']]}
    return {mk,L,cls}}
  const x=c.st[k];
  if(k==='osm'){
    if(x.state==='done'){mk='done';L=[['Done '+fd(x.to),''],[rng(x.from,x.to),'mut']]}
    else if(x.state==='now'){mk=x.lateReady>0?'late':'now';L=[[(x.n||0)+' of '+x.m+' done','b'],[x.on?(x.planN!=null?'Plan '+x.planN+' on '+fd(x.on):'Counted '+fd(x.on)):'No count yet','mut'],['Finishes '+fd(x.to),x.lateReady>0?'xr':'']];
      L.bar='<span class="pb" role="img" aria-label="'+(x.n||0)+' of '+x.m+' done"><i style="width:'+(100*(x.n||0)/x.m).toFixed(1)+'%"></i>'+(x.planN!=null?'<u style="left:'+(100*x.planN/x.m).toFixed(1)+'%"></u>':'')+'</span>'}
    else{mk=x.nc?'nc':'exp';L=[[rng(x.from,x.to),''],[x.nc?'Start not confirmed':'Expected, '+x.m+' machines','mut']]}
    return {mk,L,cls}}
  const done={est:'Done',appr:'Approved',order:'Ordered',parts:'Arrived'}[k];
  if(x.state==='done'){mk='done';L=[[done+' '+fd(x.to),''],[x.late>0?late(x.late):'On time','mut']]}
  else if(x.state==='now'&&x.nc){mk='nc';L=[['Not confirmed',''],['Was due '+fd(x.due),'mut']]}
  else if(x.state==='now'&&(x.over||(x.exp&&x.late>0))){mk='late';cls='bad';const n=x.over&&!x.exp?days(x.plan[1],T):x.late;L=[[late(n),'xr b']];
    if(x.with)L.push(['With '+x.with+' for '+dl(x.wait),'']);if(x.exp)L.push(['Now expected '+fd(x.exp),'']);else L.push(['Was due '+fd(x.plan[1]),'mut']);
    const hb=k==='appr'&&holdBy(D,s.se,c.s);if(hb)L.push(['Approve by '+fdw(hb)+' to keep '+fd(s.S.ready),'xr'])}
  else if(x.state==='now'){mk='now';L=[['Due '+fd(x.to),'b']];if(x.with)L.push(['With '+x.with+' for '+dl(x.wait),'']);else L.push([k==='parts'?'On the way':'Under way','mut'])}
  else{mk='exp';L=[[(x.to!==x.plan[1]?'Expected ':'Due ')+fd(x.to),''],[x.to!==x.plan[1]?'Plan '+fd(x.plan[1]):'Expected','mut']]}
  return {mk,L,cls};
}
const MK={done:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="var(--done)"/><path d="M5.4 9.3 7.8 11.6 12.6 6.6" stroke="var(--card)" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  now:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.2" fill="var(--card)" stroke="var(--accent)" stroke-width="2"/><circle cx="9" cy="9" r="3.2" fill="var(--accent)"/></svg>',
  late:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="1.5" y="1.5" width="15" height="15" rx="2.5" fill="var(--bad)"/><path d="M9 5v5M9 12.6v.1" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  exp:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="var(--card)" stroke="var(--mute)" stroke-width="1.6"/></svg>',
  nc:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="var(--card)" stroke="var(--mute)" stroke-width="1.6" stroke-dasharray="3 2.4"/></svg>',
  ok:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="var(--card)" stroke="var(--ok)" stroke-width="2"/><circle cx="9" cy="9" r="3" fill="var(--ok)"/></svg>',
  warn:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 1.8 16.6 15.6H1.4z" fill="var(--warn-mk)"/><path d="M9 6.8v4M9 13v.1" stroke="var(--card)" stroke-width="1.8" stroke-linecap="round"/></svg>',
  bad:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="1.5" y="1.5" width="15" height="15" rx="2.5" fill="var(--bad)"/><path d="M9 5v5M9 12.6v.1" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>'};
const MKW={done:'Happened',now:'Under way',late:'Late',exp:'Expected',nc:'Not confirmed',ok:'On time',warn:'Uses spare days',bad:'Late'};
function statesView(m,se,sz){
  const s=m.seasons.find(x=>x.se===se),ph=sz==='P'||sz==='T';
  const reg=(c,k)=>REG.push({se,k:k==='ready'?'osm':k,L:[c.s],title:k==='osm'||k==='ready'?'OSM (Off Season Maintenance)':STEP[k],where:c.name})-1;
  const SEEN=new Set(),rows=Gs(s).map(c=>{const cells=COLS.map(([k,t])=>{const x=stepCell(m,s,c,k);SEEN.add(x.mk);return {k,t,...x,id:reg(c,k)}});
    const ci=COLS.findIndex(([k])=>k===(c.cur==='ready'?'ready':c.cur)),head='<div class="sth"><b>'+c.name+'</b>'+(s.phase==='before'?hl('none','Not started'):hl(c.h))+'<small>'+c.osm.m+' machines</small></div>';
    if(ph)return '<div class="stc">'+head+'<ol class="vt">'+cells.map((x,i)=>'<li class="'+(i<ci?'past':i===ci?'cur':'fut')+' '+x.cls+'"><button data-ev="'+x.id+'" aria-label="'+x.t+', '+MKW[x.mk]+'">'+'<span class="mk2 m-'+x.mk+'">'+MK[x.mk]+'</span><span class="oc-sn">'+x.t+'</span><span class="sv">'+x.L.map(([t,c2])=>'<span class="'+c2+'">'+esc(t)+'</span>').join('')+(x.L.bar||'')+'</span></button></li>').join('')+'</ol></div>';
    return '<div class="str">'+head+cells.map((x,i)=>'<button class="stx '+(i<ci?'past':i===ci?'cur':'fut')+' '+x.cls+'" data-ev="'+x.id+'" aria-label="'+c.name+', '+x.t+', '+MKW[x.mk]+'"><span class="trk"><span class="mk2 m-'+x.mk+'">'+MK[x.mk]+'</span></span>'+x.L.map(([t,c2])=>'<span class="'+c2+'">'+esc(t)+'</span>').join('')+(x.L.bar||'')+'</button>').join('')+'</div>'}).join('');
  let mv='';if(s.mv){const v=s.mv,sp=m.D.set.rabi.split,id=REG.push({title:'Rajasthan moves to Punjab and Haryana',where:'Team and '+m.D.set.m.RJ+' machines',mv:1})-1;
    const vk=v.state==='done'?'done':v.late>0?'late':v.state==='now'?'now':'exp';SEEN.add(vk);
    mv='<button class="mvr" data-ev="'+id+'"><span class="mk2 m-'+vk+'">'+MK[vk]+'</span><b>Rajasthan move</b><span>'+(v.state==='done'?'Moved to Punjab and Haryana, '+fd(v.to):v.state==='now'?'Moving to Punjab and Haryana since '+fd(v.from)+', due '+fd(v.to)+(v.late>0?', <em class="xr">'+late(v.late)+'</em>':''):'Moves to Punjab and Haryana, '+rng(v.from,v.to))+'. Team and '+m.D.set.m.RJ+' machines. '+(sp.PB==null?'Split: Not set':sp.PB+' to Punjab, '+sp.HR+' to Haryana')+'</span></button>'}
  if(SEEN.has('bad'))SEEN.add('late');
  const key='<p class="key">'+['done','now','late','exp','nc','ok','warn'].filter(k=>SEEN.has(k)).map(k=>'<span'+(k==='late'?' class="xr"':k==='warn'?' class="xa"':'')+'>'+MK[k].replace(/width="18" height="18"/,'width="14" height="14"')+(k==='ok'?'Ready on time':k==='warn'?'Ready, using spare days':MKW[k])+'</span>').join('')+'<span class="mut">Click a step for its dates and history.</span></p>';
  if(ph)return '<div class="stv oc-ph">'+rows+mv+'</div>'+key;
  return '<div class="stv"><div class="str hd"><div class="sth">State</div>'+COLS.map(([k,t])=>'<div class="stx">'+t+(k==='osm'?'<small>Off Season Maintenance</small>':k==='ready'?'<small>by '+fd(s.S.ready)+'</small>':'')+'</div>').join('')+'</div>'+rows+mv+'</div>'+key;
}

/* ---------- the side sections ---------- */
const kvs=a=>'<dl class="oc-kv">'+a.map(([k,v,c])=>'<div><dt>'+k+'</dt><dd'+(c?' class="'+c+'"':'')+'>'+v+'</dd></div>').join('')+'</dl>';
const sec=(t,body,x,cls)=>'<section class="oc-card side-sec'+(cls?' '+cls:'')+'" aria-label="'+t+'"><div class="sh"><h2>'+t+'</h2>'+(x||'')+'</div><div class="sb">'+body+'</div></section>';
function lateItems(m,s){ // the late list's items for one season: [{key, html}]
  const R=[];if(s.phase!=='work')return R;const S=s.S;let key='';
  const it=(t,c,big,kv,mkk,note)=>{R.push({key,html:'<div class="li li-'+c+'"><div class="lh">'+shape(mkk||'bad')+'<h3>'+t+'</h3></div><p class="big '+c+'">'+big+'</p>'+kvs(kv)+(note?'<p class="lnote">'+note+'</p>':'')+'</div>'})};
    Gs(s).sort((a,b)=>b.osm.lateReady-a.osm.lateReady).forEach(c=>{const o=c.osm,a=c.st.appr;key='st:'+c.s;
      if(a.state==='now'&&a.late>0){const hb=holdBy(m.D,s.se,c.s),kv=[['With '+a.with,'for '+dl(a.wait)],['Was due',fdw(a.plan[1])]];
        if(a.exp)kv.push(['Now expected',fdw(a.exp)]);
        if(hb)kv.push([fd(S.ready)+' holds if approved by',fdw(hb),'xr b']);else kv.push(['If approved today','Ready '+fd(o.ready)]);
        it(c.name+' approval','xr',late(a.over?days(a.plan[1],m.T):a.late),kv,'bad',hb?'After that, OSM must go faster or the machines are ready late.':'')}
      else if(STEPS.some(k=>k!=='osm'&&c.st[k].exp&&c.st[k].late>0&&c.st[k].state==='now')){const x=STEPS.map(k=>c.st[k]).find(q=>q.exp&&q.late>0);it(c.name+': '+STEP[x.k].toLowerCase(),'xr',late(x.late),[['Was due',fdw(x.plan[1])],['Now expected',fdw(x.exp)],['Machines ready',fdw(c.osm.ready)]])}
      else if(c.h==='bad'){const kv=o.pace?[['Done',o.n+' of '+o.m+' (count of '+fd(o.on)+')'],['Speed now',f1(o.pace)+' machines a day']]:[['OSM starts',fdw(o.from)],['Finishes',fdw(o.to)]];
        if(o.need&&m.T<S.ready){kv.push(['Needed for '+fd(S.ready),f1(o.need)+' machines a day']);if(o.tech)kv.push(['Which means',o.techNeed+' technicians, not '+o.tech])}
        it(c.name+' OSM','xr','Ready '+fd(o.ready)+', '+late(o.lateReady),kv)}
      else if(c.h==='warn')it(c.name+' OSM','xa','Uses '+pl(o.spare,'spare day'),[...(o.pace?[['Done',o.n+' of '+o.m+' (count of '+fd(o.on)+')']]:[]),['Finishes',fdw(o.to)],['Machines ready',fdw(o.ready)+', on time']],'warn')});
    key='mv';if(s.mv&&s.mv.state==='now'&&s.mv.late>0)it('Rajasthan move','xr',late(s.mv.late),[['Was due',fdw(m.D.plan.moves[1])],['Now expected',fdw(s.mv.to)]]);
    Gs(s).forEach(c=>{const x=STEPS.map(k=>c.st[k]).find(q=>q.nc);if(x)R.push({key:'nc:'+c.s,html:'<div class="li"><div class="lh">'+ic('q',14)+'<h3>'+c.name+': '+(x.k==='parts'?'parts':STEP[x.k].toLowerCase())+'</h3></div><p class="big">Not confirmed. Was due '+fd(x.due||x.plan[0])+'</p></div>'})});
    const on=s.G.filter(c=>c.osm.on).map(c=>c.osm.on).sort()[0];if(on&&s.G.some(c=>c.osm.state==='now')&&days(on,m.T)>7)R.push({key:'old',html:'<div class="li"><div class="lh">'+ic('clock',14)+'<h3>Counts are getting old</h3></div><p class="big">Last count '+fdw(on)+', '+dl(days(on,m.T))+' ago</p></div>'});
  return R;
}
function lateSec(m){
  const I=[].concat(...m.seasons.map(s=>lateItems(m,s))),h=I.map(x=>x.html).join(''),n=I.length;
  return sec('Late or at risk',h||'<p class="none ok">'+hl('ok','Nothing is late or at risk')+'</p>',n?'<span class="cnt">'+n+'</span>':'','late-sec');
}
function nextSec(m,V){
  const T=m.T,U=V.filter(v=>v.d>T&&!/done|missed/.test(v.st)),soon=U.filter(v=>days(T,v.d)<=30),L=(soon.length?soon:U.slice(0,1)),dd=[...new Set(L.map(v=>v.d))].slice(0,4);
  const h=dd.map(d=>'<div class="nx"><div class="nd"><b>'+fdw(d)+'</b><span>'+rel(T,d)+'</span></div>'+L.filter(v=>v.d===d).map(evBtn).join('')+'</div>').join('');
  return sec('Next up',h||'<p class="none">Nothing else is planned this year.</p>','<span class="r">'+(soon.length?'Next 30 days':'')+'</span>');
}
function stateSec(m){
  const s=m.main,T=m.T;let h='';
  const track=c=>{const ci=c.cur==='est'&&c.st.est.state==='up'?-1:COLS.findIndex(([k])=>k===(c.cur==='ready'?'ready':c.cur));return '<span class="tr6" role="img" aria-label="'+(ci<0?'Not started':'Step '+Math.min(6,ci+1)+' of 6')+'">'+COLS.map(([k],i)=>'<i class="'+(i<ci||c.cur==='ready'&&c.osm.state==='done'?'p':i===ci?'c '+(c.h==='bad'?'bad':c.h==='warn'?'warn':''):'')+'"></i>').join('')+'</span>'};
  Gs(s).forEach(c=>{const o=c.osm,a=c.st.appr;let t;
    if(o.state==='now')t='OSM '+o.n+' of '+o.m+', ready '+fd(o.ready)+(o.lateReady>0?', <span class="xr">'+late(o.lateReady)+'</span>':o.spare>0?', <span class="xa">uses '+pl(o.spare,'spare day')+'</span>':'');
    else if(o.state==='done')t='All '+o.m+' machines ready since '+fd(o.ready);
    else if(c.cur==='appr'&&a.state==='now')t='Approval with '+a.with+' for '+dl(a.wait)+(a.late>0?', <span class="xr">'+late(a.over?days(a.plan[1],T):a.late)+'</span>':'');
    else if(c.cur==='parts')t='Parts due '+fd(c.st.parts.to);
    else if(c.cur==='osm')t='OSM starts '+fd(o.from);
    else t=STEP[c.cur]+' due '+fd(c.st[c.cur].to);
    h+='<button class="oc-sr" data-cset="view:states"><span class="srh"><b>'+c.name+'</b>'+(s.phase==='before'?hl('none','Not started'):hl(c.h))+'</span>'+track(c)+'<small>'+t+'</small></button>'});
  if(s.mv){const v=s.mv,sp=m.D.set.rabi.split;h+='<div class="oc-sr"><span class="srh"><b>Rajasthan</b></span><small>'+(v.state==='done'?'Moved to Punjab and Haryana':v.state==='now'?'Moving to Punjab and Haryana, due '+fd(v.to):'Moves '+rng(v.from,v.to))+'. Split: '+(sp.PB==null?'Not set':sp.PB+' to Punjab, '+sp.HR+' to Haryana')+'</small></div>'}
  return sec('States',h,'<span class="r">'+s.name+'</span>','st-sec');
}
function changeSec(m){const C=m.D.changes;return C.length?sec('Plan changes',C.slice().reverse().map(c=>'<div class="li"><h3>'+esc(c.what)+'</h3><p class="big">'+esc(c.now)+'</p><small class="mut">'+esc(c.was)+'. '+esc(c.why)+(c.who?', '+esc(c.who):'')+' ('+fd(c.on)+')</small></div>').join(''),'<span class="cnt q">'+C.length+'</span>'):''}
/* ---------- what the form shows ---------- */
const fld=(l,inner,hint)=>'<label class="fl"><span>'+l+'</span>'+inner+(hint?'<small>'+hint+'</small>':'')+'</label>';
const inp=(n,v,t,x)=>'<input id="f-'+n.replace('.','-')+'" data-f="'+n+'" type="'+(t||'text')+'" value="'+esc(v==null?'':v)+'"'+(t==='date'?' min="'+K.FIRST.slice(0,4)+'-01-01" max="'+K.LAST.slice(0,4)+'-12-31"':'')+' '+(x||'')+' autocomplete="off">';
const num=(n,v,l,ph)=>inp(n,v,'text','inputmode="numeric" maxlength="4" aria-label="'+l+'" placeholder="'+(ph||'')+'"');
const sel=(n,v,o)=>'<select id="f-'+n+'" data-f="'+n+'" data-re="1">'+o.map(([k,l])=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+l+'</option>').join('')+'</select>';
const chips=(se,on)=>'<fieldset class="fl"><legend>States</legend><div class="chips">'+statesOf(se).map(s=>'<label><input type="checkbox" id="f-st-'+s+'" data-st="'+s+'"'+(on.includes(s)?' checked':'')+'><span>'+STN[s]+'</span></label>').join('')+'</div></fieldset>';
const segs=(n,v,o)=>'<div class="seg2" role="group">'+o.map(([k,l])=>'<button type="button" data-pick="'+n+':'+k+'" aria-pressed="'+(k===v)+'">'+l+'</button>').join('')+'</div>';
const SEL=()=>[['kharif',K.SEASON.kharif.name],['rabi',K.SEASON.rabi.name]];
const seasonPick=F=>segs('se',F.se,SEL());
function formBody(D,F){
  if(F.type==='rec'){
    let h=segs('tab',F.tab,[['count','Machine counts'],['step','A step or a date']]);
    if(F.tab==='count'){const L=statesOf(F.se).filter(s=>D.fact[F.se][s].start&&!D.fact[F.se][s].done);
      if(!L.length){const s=model(D).seasons.find(x=>x.se===F.se);return h+'<p class="note">No state is in OSM now. '+(s.G.every(c=>c.osm.state==='done')?'All '+s.G.reduce((a,c)=>a+c.osm.m,0)+' machines are ready.':'OSM is planned to start '+fdw(s.G.map(c=>c.osm.from).sort()[0])+'. When it starts, record the start date and the counts open here.')+'</p>'}
      return h+fld('Count taken on',inp('on',F.on,'date'))+'<table class="ft"><thead><tr><th>State</th><th>Last count</th><th>Done so far</th></tr></thead><tbody>'+L.map(s=>{const C=D.fact[F.se][s].counts||[],c=C[C.length-1],m=machines(D,F.se,s);return '<tr><th>'+STN[s]+'</th><td>'+(c?c.n+'<small>on '+fd(c.on)+'</small>':'None yet')+'</td><td><span class="of">'+num('n.'+s,F.n[s],'Machines done so far in '+STN[s])+'<i>of '+m+'</i></span></td></tr>'}).join('')+'</tbody></table><p class="note">Type all machines done since OSM started. Leave a state empty if it has not reported.</p>'}
    const O=STEPS.map(k=>[k,k==='parts'?'Parts arrive':STEP[k]]);if(F.se==='rabi')O.push(['moves','Rajasthan move']);
    h+='<div class="f2">'+fld('Season',sel('se',F.se,SEL()))+fld('Step',sel('k',F.k,O))+'</div>';
    if(F.k!=='moves')h+=chips(F.se,F.st);
    if(F.k==='appr')h+='<div class="f2">'+fld('Business Head approved on',inp('bh',F.bh,'date'))+fld('Finance approved on',inp('done',F.done,'date'))+'</div>';
    else if(F.k==='osm')h+='<div class="f2">'+fld('OSM started on',inp('start',F.start,'date'))+fld('OSM finished on',inp('done',F.done,'date'),'Leave empty while it is running')+'</div>';
    else if(F.k==='moves')h+='<div class="f2">'+fld('Move started on',inp('start',F.start,'date'))+fld('Move finished on',inp('done',F.done,'date'))+'</div>';
    else h+=fld({est:'Estimate ready on',order:'Parts ordered on',parts:'Parts arrived on'}[F.k],inp('done',F.done,'date'));
    if(F.k!=='osm')h+=fld('Not done yet? Now expected on',inp('exp',F.exp,'date'));
    if(F.mix&&F.k!=='moves')h+='<p class="note">These states have different dates now. An empty box keeps them as they are.</p>';
    return h}
  if(F.type==='plan'){const O=STEPS.map(k=>[k,k==='parts'?'Parts arrive':STEP[k]]);if(F.se==='rabi')O.push(['moves','Rajasthan move']);
    return '<div class="f2">'+fld('Season',sel('se',F.se,SEL()))+fld('What changes',sel('k',F.k,O))+'</div>'+(F.k==='moves'?'':chips(F.se,F.st))+
      '<div class="f2">'+fld('New start',inp('from',F.from,'date'))+fld('New finish',inp('to',F.to,'date'))+'</div>'+(F.k==='moves'||F.k==='osm'?'':'<label class="ck"><input type="checkbox" id="f-shift" data-f="shift"'+(F.shift?' checked':'')+'><span>Move the later steps if they no longer fit</span></label>')+
      '<div class="f2">'+fld('Reason',inp('why',F.why,'text','maxlength="90"'))+fld('Changed by',inp('who',F.who,'text','maxlength="40"'))+'</div>'+(F.mix?'<p class="note">These states have different dates now. Saving gives all of them these dates.</p>':'')+'<p class="note">The first plan is kept, so the calendar can always show what moved.</p>'}
  if(F.type==='add')return fld('Name',inp('title',F.title,'text','maxlength="60"'))+'<div class="f2">'+fld('First day',inp('from',F.from,'date'))+fld('Last day',inp('to',F.to,'date'),'Leave empty for one day')+'</div><div class="f2">'+fld('For',sel('where',F.where,[['ALL','All 4 states'],['HO','Head office']].concat(ALL.map(s=>[s,STN[s]]))))+fld('Repeats',sel('rep',F.rep,[['0','Does not repeat'],['1','Every month'],['3','Every 3 months'],['12','Every year']]))+'</div>'+fld('Person responsible',inp('who',F.who,'text','maxlength="40"'));
  let h=seasonPick(F)+'<div class="f2">'+fld('Machines ready by',inp('ready',F.ready,'date'))+fld('Season’s last day',inp('end',F.end,'date'))+'</div><label class="ck"><input type="checkbox" id="f-move" data-f="move"'+(F.move?' checked':'')+'><span>If the ready date moves, move every step with it</span></label>'+
    '<table class="ft"><thead><tr><th>State</th><th>Machines</th><th>Technicians</th></tr></thead><tbody>'+statesOf(F.se).map(s=>'<tr><th>'+STN[s]+'</th><td>'+num('m.'+s,F.m[s],'Machines in '+STN[s])+'</td><td>'+num('t.'+s,F.t[s],'Technicians in '+STN[s],'Not set')+'</td></tr>').join('')+'</tbody></table>'+fld('Machines one technician finishes a day',num('rate',F.rate,'Machines one technician finishes a day','Not set'),'With this and the technicians, the OSM finish date is worked out from people');
  if(F.se==='rabi')h+='<h3 class="fh">Rajasthan’s '+D.set.m.RJ+' machines</h3><div class="f2">'+fld('To Punjab',num('sp.PB',F.sp.PB,'Rajasthan machines to Punjab','Not set'))+fld('To Haryana',num('sp.HR',F.sp.HR,'Rajasthan machines to Haryana','Not set'))+fld('Move starts',inp('mv0',F.mv0,'date'))+fld('Move finishes',inp('mv1',F.mv1,'date'))+'</div><h3 class="fh">Going back</h3><div class="f2">'+fld('Rajasthan machines go home',inp('rjBack',F.rjBack,'date'),F.rjBack?'':'Not set')+fld('MP machines leave parking',inp('mpOut',F.mpOut,'date'),F.mpOut?'':'Not set')+'</div>';
  return h;
}
const TITLE={rec:'Record an update',plan:'Change the plan',add:'Add an item',set:'Season settings'};
/* ready date before and after, for each state the change touches */
function effect(D0,F){
  const r=apply(D0,F);if(F.type==='add'&&!r.err)return '';if(r.err&&!r.soft)return '<p class="er" role="alert">'+esc(r.err)+'</p>';if(!r.saved&&!r.soft)return '<p class="note">Fill in a date or a number to see what it changes.</p>';
  const a=model(D0),b=model(r.D),R=[];b.seasons.forEach((s,i)=>s.G.forEach((c,j)=>{const o=a.seasons[i].G[j];if(c.osm.state==='done'&&o.osm.state==='done')return;
    const touched=F.se===s.se&&(F.type==='set'||F.type==='rec'&&F.tab==='count'?JSON.stringify(c)!==JSON.stringify(o):F.k!=='moves'&&(F.st||[]).includes(c.s));if(touched||o.osm.ready!==c.osm.ready)R.push([o,c])}));
  const rd=c=>fd(c.osm.ready)+(c.osm.lateReady>0?', <span class="xr">'+late(c.osm.lateReady)+'</span>':'');
  const h=R.length?'<table class="ft oc-fx"><thead><tr><th>Machines ready</th><th>Now</th><th>After saving</th></tr></thead><tbody>'+R.map(([o,c])=>'<tr><th>'+STN[c.s]+'</th><td>'+rd(o)+'</td><td>'+(o.osm.ready===c.osm.ready&&o.h===c.h?'No change':'<b>'+rd(c)+'</b>'+(o.h===c.h?'':' '+hl(c.h)))+'</td></tr>').join('')+'</tbody></table>':'';
  return (h||(r.soft?'':'<p class="note">This does not move any ready date.</p>'))+(r.soft?'<p class="note">'+esc(r.err)+'</p>':'');
}
function formHTML(D,F){return '<div class="sh"><h2>'+(F.x!=null?'Edit item':TITLE[F.type])+'</h2><button class="oc-btn i" data-close="1" aria-label="Close">'+ic('x')+'</button></div><form id="oc-frm" novalidate><div class="fb">'+formBody(D,F)+'<div id="oc-fx" aria-live="polite">'+effect(D,F)+'</div></div><div class="ff">'+(F.x!=null?'<button type="button" class="oc-btn" data-remove="'+F.x+'">Remove</button>':'')+'<button type="button" class="oc-btn" data-close="1" style="margin-left:auto">Cancel</button><button class="oc-btn pri" id="oc-sv">Save</button></div></form>'}

/* what a bar or a list line opens */
function detail(D,d){
  const m=model(D);let R=[['Where',d.where]],B=[];
  if(d.day){const L=dayEvents(m,items(m,false)).filter(v=>v.d===d.day);   // a day tapped on the phone
    return '<div class="sh"><h2>'+fdw(d.day)+'</h2><button class="oc-btn i" data-close="1" aria-label="Close">'+ic('x')+'</button></div><div class="dl">'+(L.length?L.map(v=>'<button class="ce '+v.kind+' '+v.st+'" data-ev="'+v.id+'">'+(v.st==='done'?tick:'<i></i>')+'<span><b>'+esc(v.t)+'</b>'+esc(v.w)+'</span></button>').join(''):'<p class="none">Nothing on this day.</p>')+'</div><div class="ff"><button class="oc-btn pri" data-form="add" data-o="'+esc(JSON.stringify({day:d.day}))+'">Add item</button></div>'}
  if(d.group){const s=m.seasons.find(x=>x.se===d.se),q=JSON.stringify({se:d.se,k:d.k,L:d.L});
    d.L.forEach(n=>{const c=s.G.find(x=>x.s===n),x=c.st[d.k];R.push([STN[n],d.k==='osm'?rng(x.from,x.to)+(x.lateReady>0?', ready '+late(x.lateReady):''):fdw(x.to)+(x.late>0&&x.state==='done'?', '+late(x.late):'')])});
    B.push(['rec','Record an update',q],['plan','Change plan',q])}
  else if(d.k){const s=m.seasons.find(x=>x.se===d.se),c=s.G.find(x=>x.s===d.L[0]),x=c.st[d.k],k=d.k,o=c.osm,by=p=>k==='osm'?rng(...p):'by '+fdw(p[1]);
    R.push(['Plan',by(x.plan)]);if(x.orig.join()!==x.plan.join())R.push(['First plan',by(x.orig)]);
    const bh=k==='appr'&&D.fact[d.se][c.s].bh;if(bh)R.push(['Business Head approved',fdw(bh)]);
    if(k==='osm'){if(o.state==='now'){R.push(['Started',fdw(o.from)]);if(o.on)R.push(['Done',o.n+' of '+o.m+' on '+fd(o.on)],['Speed now',f1(o.pace)+' machines a day']);else R.push(['Done','No count yet, '+o.m+' machines']);if(o.need&&o.lateReady>0)R.push(['Needed for '+fd(s.S.ready),f1(o.need)+' a day'])}else R.push(['Machines',d.L.map(q=>(d.L.length>1?q+' ':'')+machines(D,d.se,q)).join(', ')]);
      R.push([o.state==='done'?'Finished':'Finishes',fdw(o.to)],['Technicians',d.L.some(q=>s.S.tech[q])?d.L.map(q=>(d.L.length>1?q+' ':'')+(s.S.tech[q]||'not set')).join(', '):'Not set'])}
    else if(x.state==='done')R.push([k==='appr'?'Approved':k==='parts'?'Arrived':'Done',fdw(x.to)]);
    else if(x.nc)R.push(['Now','Not confirmed. Was due '+fd(x.due)]);
    else{if(k==='appr'&&x.with)R.push(['With',x.with+' for '+dl(x.wait)]);R.push([x.exp?'Now expected':'Expected',x.over&&!x.exp?'No new date yet':fdw(x.to)])}
        const n=k==='osm'?0:x.over?days(x.plan[1],m.T):x.late;R.push(['Against plan',k==='osm'?(o.lateReady>0?'Ready '+late(o.lateReady):o.spare>0?'Uses '+pl(o.spare,'spare day'):'On time'):n>0?late(n):'On time']);
    const q=JSON.stringify({se:d.se,k,L:d.L});if(m.T>=add(s.first,-60))B.push(['rec',k==='osm'&&o.state==='now'?'Record counts':'Record an update',k==='osm'&&o.state==='now'?JSON.stringify({se:d.se}):q]);B.push(['plan','Change plan',q])}
  else if(d.mv){const v=m.seasons[1].mv;R.push(['Plan',rng(...D.plan.moves)],['Now',v.state==='done'?'Finished '+fdw(v.to):v.state==='now'?'Moving since '+fdw(v.from):'Not started'],['Split',D.set.rabi.split.PB==null?'Not set':D.set.rabi.split.PB+' to Punjab, '+D.set.rabi.split.HR+' to Haryana']);B.push(['rec','Record an update','{"mv":1,"se":"rabi"}'],['set','Season settings','{"se":"rabi"}'])}
  else if(d.x!=null){const x=D.extra[d.x];R.push(['Date',x.from===x.to?fdw(x.from):rng(x.from,x.to)],['Repeats',{0:'No',1:'Every month',3:'Every 3 months',12:'Every year'}[x.rep]],['Person',x.who||'Not set']);B.push(['add','Edit item','{"x":'+d.x+'}'])}
  else{if(d.note)R.push(['Note',d.note]);if(d.set)B.push(['set','Season settings',JSON.stringify({se:d.se||'rabi'})])}
  if(d.dep)R=R.map(r=>r[1]&&(/^(Expected|Now expected|Finishes)$/.test(r[0])||(d.group&&Object.values(STN).includes(r[0])))?[r[0],r[1]+', '+d.dep]:r);   // dates that hold only if the late approval comes
  return '<div class="sh"><h2>'+esc(d.title)+'</h2><button class="oc-btn i" data-close="1" aria-label="Close">'+ic('x')+'</button></div>'+'<dl class="oc-kv">'+R.filter(r=>r[1]).map(([a,c])=>'<dt>'+a+'</dt><dd'+(/\d.*late$/.test(c)?' class="xr"':'')+'>'+esc(c)+'</dd>').join('')+'</dl>'+(B.length?'<div class="ff">'+B.map(([f,l,o],i)=>'<button class="oc-btn'+(i?'':' pri')+'" data-form="'+f+'" data-o="'+esc(o)+'">'+l+'</button>').join('')+'</div>':'');
}

/* ---------- the page ---------- */
const data = () => { if (MEMO.base !== S.base || MEMO.today !== S.today) MEMO = { base: S.base, today: S.today, D: S.base ? C.fromRows(S.base, S.today) : null }; return MEMO.D; };
const lo = T => T.slice(0, 7) < K.FIRST ? T.slice(0, 7) : K.FIRST, hi = T => T.slice(0, 7) > K.LAST ? T.slice(0, 7) : K.LAST;   // the month view also reaches today's month
const clampYw = ym => ym < K.FIRST ? K.FIRST : ym > ymAdd(K.LAST, -5) ? ymAdd(K.LAST, -5) : ym;
// The design's four widths (laptop, small laptop, tablet, phone), measured on the space Pace's menu leaves
const sizeOf = () => { const w = mainW(); return w >= 1144 ? 'L' : w >= 940 ? 'M' : w >= 568 ? 'T' : 'P'; };
const off = (t, p) => '<div class="oc"><div class="ocapp sz-' + sizeOf() + '"><header class="hdr"><div class="ttl"><h1>Operations calendar</h1></div></header><section class="oc-card offc"><h2>' + t + '</h2><p>' + p + '</p></section></div></div>';
function page() {
  const D = data();
  LAST = null;
  if (!D) return off('The calendar is not switched on yet', 'It starts once the calendar’s tabs are added to the Google Sheet. Every other page works as usual.');
  C.use(D); const p = C.problem(D);
  if (p) return off('The calendar can’t be drawn yet', 'Something it needs is missing in the Google Sheet: ' + esc(p));
  REG.length = 0; const m = model(D), T = m.T;
  S0.ym = S0.ym || T.slice(0, 7); S0.pick = S0.pick || T; S0.sse = S0.sse || m.main.se; S0.yw = S0.yw || clampYw(ymAdd(T.slice(0, 7), -1));
  const sz = SZ = sizeOf(), full = items(m, false), V = dayEvents(m, full);
  const btn = (f, i, l, c) => '<button class="oc-btn' + (c || '') + '" data-form="' + f + '">' + ic(i) + '<span>' + l + '</span></button>';
  const hdr = '<header class="hdr"><div class="ttl"><h1>Operations calendar</h1><p><span>' + fdl(T) + '</span><span class="lu">' + (D.updated ? 'Last update ' + fdw(D.updated) : 'No updates yet') + '</span></p></div><div class="oc-acts">' + btn('rec', 'edit', 'Record update', ' pri') + btn('plan', 'shift', 'Change plan') + btn('add', 'plus', 'Add item') + btn('set', 'gear', 'Season settings') + '</div></header>';
  const tabs = '<div class="tabs" role="group" aria-label="Calendar view">' + [['month', 'Month'], ['year', 'Year'], ['states', 'States']].map(([v, l]) => '<button data-cset="view:' + v + '" aria-pressed="' + (S0.view === v) + '">' + l + '</button>').join('') + '</div>';
  const nb = (k, n, dis, l) => '<button class="oc-btn i" data-' + k + '="' + n + '" aria-label="' + l + '"' + (dis ? ' disabled' : '') + '>' + ic(n < 0 ? 'l' : 'r') + '</button>';
  let title, nav = '';
  if (S0.view === 'month') { const ym = S0.ym; title = mName(ym) + ' ' + ym.slice(0, 4); nav = nb('go', -1, ym <= lo(T), 'Earlier month') + nb('go', 1, ym >= hi(T), 'Later month') + (ym === T.slice(0, 7) ? '' : '<button class="oc-btn sm" data-go="0">Today</button>'); }
  else if (S0.view === 'year') { if (sz === 'P') { const z = ymAdd(S0.yw, 5); title = mName(S0.yw).slice(0, 3) + ' ' + S0.yw.slice(0, 4) + ' to ' + mName(z).slice(0, 3) + ' ' + z.slice(0, 4); nav = nb('gy', -1, S0.yw <= K.FIRST, 'Earlier months') + nb('gy', 1, S0.yw >= ymAdd(K.LAST, -5), 'Later months'); } else title = 'The year, ' + mName(K.FIRST) + ' ' + K.FIRST.slice(0, 4) + ' to ' + mName(K.LAST) + ' ' + K.LAST.slice(0, 4); }
  else { title = 'Where each state stands'; nav = '<div class="oc-seg" role="group" aria-label="Season">' + m.seasons.map(s => '<button data-cset="sse:' + s.se + '" aria-pressed="' + (S0.sse === s.se) + '">' + s.name + '</button>').join('') + '</div>'; }
  const cal = '<section class="oc-card cal" aria-label="Calendar"><div class="ch"><h2>' + title + '</h2><div class="oc-nav' + (S0.view === 'states' ? ' wide' : '') + '">' + nav + '</div>' + tabs + '</div><div id="oc-cb" class="cb v-' + S0.view + '"></div></section>';
  const late = lateSec(m), rest = nextSec(m, V) + (S0.view === 'states' ? '' : stateSec(m)) + changeSec(m);
  // laptop: Late and Next up beside the calendar; States and Plan changes under it (in States only Plan changes, the board already shows the states)
  const under = (S0.view === 'states' ? '' : stateSec(m)) + changeSec(m);
  const body = sz === 'L' || sz === 'M' ? '<div class="body"><div class="calcol">' + cal + (under ? '<div class="under' + (under.split('<section').length > 2 ? ' two' : '') + '">' + under + '</div>' : '') + '</div><div class="oc-rail">' + late + nextSec(m, V) + '</div></div>' : '<div class="body">' + late + cal + '<div class="after">' + rest + '</div></div>';
  LAST = { m, V, sz };
  return '<div class="oc"><div class="ocapp sz-' + sz + '">' + hdr + facts(m, sz) + body + '</div></div>';
}
// The calendar's body needs its width (the year is drawn to scale), so it goes in once the page is on screen
function after() {
  const cb = document.getElementById('oc-cb');
  if (cb && LAST) { const { m, V, sz } = LAST; cb.innerHTML = S0.view === 'month' ? monthView(m, V, S0.ym, sz) : S0.view === 'year' ? yearView(m, cb.clientWidth - (sz === 'P' ? 24 : 28), sz) : statesView(m, S0.sse, sz); }
  const p = document.querySelector('#ocpop>.oc-pop');
  if (p && p.classList.contains('bottom') !== (SZ === 'P')) showPop();
  if (!FONTS && document.fonts) { FONTS = true; document.fonts.ready.then(() => { if (S.route.name === 'calendar') render(); }); }
}
let FONTS = false;
const redraw = keep => { render(); if (keep) { const el = document.querySelector('#app ' + keep + ':not([disabled])'); if (el) el.focus({ preventScroll: true }); } };

/* ---------- the dialogs: a step's details, a day on the phone, and the four forms ---------- */
function popRoot() { let r = document.getElementById('ocpop'); if (!r) { r = document.createElement('div'); r.id = 'ocpop'; r.className = 'oc'; document.body.appendChild(r); } return r; }
function showPop(focus) {
  const r = popRoot(), D = data(), open = !!(F || SHOWN) && !!D, anim = open && !WAS; WAS = open;
  if (!open) { r.innerHTML = ''; return; }
  r.innerHTML = '<div class="oc-pop' + (SZ === 'P' ? ' bottom' : '') + '" id="oc-pop">' + (F ? '<div role="dialog" aria-modal="true" aria-label="' + (F.x != null ? 'Edit item' : TITLE[F.type]) + '" class="oc-dlg frm' + (anim ? ' anim' : '') + '">' + formHTML(D, F) + '</div>' : '<div role="dialog" aria-modal="true" aria-label="' + esc(SHOWN.title || 'Day') + '" class="oc-dlg' + (anim ? ' anim' : '') + '">' + detail(D, SHOWN) + '</div>') + '</div>';
  if (F) okSave();
  if (focus) { const b = r.querySelector(focus) || r.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
}
const okSave = () => { const r = apply(data(), F), b = document.getElementById('oc-sv'); if (b) b.disabled = !!r.err || !r.saved; };
const reform = id => { const b = document.querySelector('#ocpop .fb'), t = b ? b.scrollTop : 0; showPop(); const n = document.querySelector('#ocpop .fb'); if (n) n.scrollTop = t; if (id) { const el = document.getElementById(id); if (el) el.focus({ preventScroll: true }); } };
const live = () => { document.getElementById('oc-fx').innerHTML = effect(data(), F); okSave(); };
const close = () => { F = SHOWN = null; showPop(); if (BACK && document.contains(BACK)) BACK.focus({ preventScroll: true }); BACK = null; };
const opened = f => { SEEN = clone(f); return f; };   // the form as it opened: boxes left as they were take the latest values when saved

// Saving goes through Pace's save(): shown at once, then sent to the Sheet, which applies it to the latest data
function sent(res) {
  F = SHOWN = null; BACK = null; showPop();
  toast(res.saved, { undo: () => save('calendarUndo', { rows: res.undo, what: res.saved }).then(() => {}, fail) });
  const u = document.querySelector('#toast .un'); if (u) u.focus({ preventScroll: true });
}
function submit() {
  const r = apply(data(), F); if (r.err || !r.saved) return;
  const form = Object.assign({}, F); delete form.t0;
  const b = document.getElementById('oc-sv'); if (b) b.disabled = true;
  save('calendar', { form, seen: SEEN }).then(sent, e => { if (b) b.disabled = false; fail(e); });
}
function removeItem(i) { const x = data().extra[i]; if (!x) return; save('calendar', { form: { type: 'remove', id: x.id, x: i } }).then(sent, fail); }

const inCal = e => e.target && e.target.closest && e.target.closest('.oc');
const modal = () => !!document.querySelector('dialog[open]');   // the passcode box is open: it has the keys
document.addEventListener('click', e => {
  if (!inCal(e) || modal()) return;
  if (e.target.id === 'oc-pop') { e.stopPropagation(); close(); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (!(d.form || d.ev !== undefined || d.day || d.pd || d.cset || d.go !== undefined || d.gy || d.ym || d.close || d.remove !== undefined || d.pick)) return;
  e.stopPropagation();
  if (!F && !SHOWN && (d.form || d.ev || d.day)) BACK = b;
  if (d.close) close();
  else if (d.remove !== undefined) removeItem(+d.remove);
  else if (d.form) { F = opened(openers[d.form](data(), d.o ? JSON.parse(d.o) : {})); if (F.type === 'plan' && !F.who) { F.who = S.who || ''; SEEN.who = F.who; } SHOWN = null; showPop('.fb input:not([type=checkbox]),.fb select,.fb button'); }
  else if (d.pick) { const [k, v] = d.pick.split(':'); if (k === 'tab') F.tab = v; else F = opened(openers.set(data(), { se: v })); reform(); const n = document.querySelector('#ocpop [data-pick="' + d.pick + '"]'); if (n) n.focus(); }
  else if (d.pd) { S0.pick = d.pd; redraw('[data-pd="' + d.pd + '"]'); }
  else if (d.cset) { const [k, v] = d.cset.split(':'); S0[k] = v; F = SHOWN = null; showPop(); redraw('[data-cset="' + d.cset + '"]'); if (k === 'view' && b.classList.contains('oc-sr')) { const c = document.querySelector('#app .cal'); if (c) c.scrollIntoView({ block: 'start' }); } }
  else if (d.go !== undefined) { const n = +d.go, T = data().today; S0.ym = n ? ymAdd(S0.ym, n) : T.slice(0, 7); S0.pick = n ? S0.ym + '-01' : null; redraw('[data-go="' + (n || 1) + '"]'); }
  else if (d.gy) { S0.yw = clampYw(ymAdd(S0.yw, 3 * d.gy)); redraw('[data-gy="' + d.gy + '"]'); }
  else if (d.ym) { S0.ym = d.ym; S0.pick = d.ym === data().today.slice(0, 7) ? null : d.ym + '-01'; S0.view = 'month'; redraw('[data-cset="view:month"]'); }
  else if (d.day) { SHOWN = { day: d.day, title: fdw(d.day) }; showPop('button'); }
  else if (d.ev !== undefined && d.ev !== '') {
    SHOWN = REG[+d.ev];
    if (SHOWN && SHOWN.k && SHOWN.L) { const L = SHOWN.L.slice().sort(byOrd); SHOWN = Object.assign({}, SHOWN, { L, where: nm(L), dep: SHOWN.dep != null ? SHOWN.dep : DEPK.has(SHOWN.k) ? depOf(model(data()), SHOWN.se, L[0]) : '' }); }   // one order of states, and say when dates hang on a late approval
    if (SHOWN) showPop('button');
  }
}, true);
document.addEventListener('input', e => {
  const x = e.target; if (!F || !x.closest || !x.closest('#ocpop')) return;
  if (x.dataset.st) { F.st = statesOf(F.se).filter(s => s === x.dataset.st ? x.checked : F.st.includes(s)); if (F.st.length) { const o = ['bh', 'start', 'done', 'exp', 'from', 'to'].filter(k => F.t0 && F.t0[k]).map(k => [k, F[k]]); if (F.type === 'rec') fillFacts(data(), F); else fillPlan(data(), F); o.forEach(([k, v]) => F[k] = v); return reform(x.id); } return live(); }
  const n = x.dataset.f; if (!n) return; const v = x.type === 'checkbox' ? x.checked : x.value, q = n.split('.'); if (q[1]) F[q[0]][q[1]] = v.trim(); else F[n] = v; (F.t0 = F.t0 || {})[n] = 1;   // what the person typed stays when the states change
  if (x.dataset.re) { F.t0 = null; if (n === 'se') { if (F.k === 'moves') F.k = 'osm'; F.st = statesOf(F.se).slice(); } if ((n === 'se' || n === 'k') && F.type === 'rec') fillFacts(data(), F); else if ((n === 'se' || n === 'k') && F.type === 'plan') fillPlan(data(), F); SEEN = clone(F); return reform(x.id); }
  live();
});
document.addEventListener('submit', e => { if (e.target.id !== 'oc-frm') return; e.preventDefault(); e.stopPropagation(); submit(); }, true);
document.addEventListener('keydown', e => {
  if (!(F || SHOWN) || modal()) return;
  e.stopPropagation();   // Pace's own shortcuts wait while a calendar dialog is open
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key === 'Tab') { const f = [...document.querySelectorAll('#ocpop button:not([disabled]),#ocpop input,#ocpop select')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
}, true);
addEventListener('hashchange', () => { if (F || SHOWN) { F = SHOWN = null; BACK = null; showPop(); } });

return { page, after, close: () => { F = SHOWN = null; showPop(); } };
})();
function viewCalendar() { return Cal.page(); }
