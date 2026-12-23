// The operations calendar's rule cases, on the made-up demo data in site/sample-data.js.
// Written against an engine E (openers, apply, model, clone, items, add), so the same cases can be run on
// site/season.js and on the design's own engine. Their answers are in test/season.expect.json.
// Each case runs a form on made-up data and reads back what changed. E is the rules engine.
function cases(E, D1) {
  const out = {}, put = (n, v) => { out[n] = v; };
  const G = (D, se, s) => E.model(D).seasons[se === 'rabi' ? 1 : 0].G.find(x => x.s === s);
  const go = (D, t, o, ch) => { const F = E.openers[t](D, o || {}); if (ch) ch(F); return E.apply(D, F); };
  const step = (D, today, t, o, ch) => { D = E.clone(D); D.today = today; const r = go(D, t, o, ch); if (r.err || !r.saved) throw new Error('setup step failed on ' + today + ': ' + (r.err || 'nothing saved')); return r.D; };
  // Day 2, 12 May: approvals, orders and parts all in, OSM running everywhere, a count from 10 May
  let D2 = D1;
  D2 = step(D2, '2027-03-24', 'rec', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.done = '2027-03-23'; });
  D2 = step(D2, '2027-03-27', 'rec', { se: 'kharif', k: 'order', L: ['MP'] }, F => { F.done = '2027-03-26'; });
  D2 = step(D2, '2027-03-27', 'rec', { se: 'kharif', k: 'parts', L: ['HR'] }, F => { F.done = '2027-03-25'; });
  D2 = step(D2, '2027-04-12', 'rec', { se: 'kharif', k: 'osm', L: ['PB'] }, F => { F.start = '2027-04-12'; });
  D2 = step(D2, '2027-04-14', 'rec', { se: 'kharif', k: 'osm', L: ['HR'] }, F => { F.start = '2027-04-13'; });
  D2 = step(D2, '2027-04-15', 'rec', { se: 'kharif', k: 'parts', L: ['RJ'] }, F => { F.done = '2027-04-14'; });
  D2 = step(D2, '2027-04-16', 'rec', { se: 'kharif', k: 'osm', L: ['RJ'] }, F => { F.start = '2027-04-16'; });
  D2 = step(D2, '2027-04-17', 'rec', { se: 'kharif', k: 'parts', L: ['MP'] }, F => { F.done = '2027-04-16'; });
  D2 = step(D2, '2027-04-19', 'rec', { se: 'kharif', k: 'osm', L: ['MP'] }, F => { F.start = '2027-04-19'; });
  D2 = step(D2, '2027-05-10', 'rec', {}, F => { F.on = '2027-05-10'; F.n.MP = '150'; F.n.HR = '80'; F.n.PB = '70'; F.n.RJ = '60'; });
  D2 = E.clone(D2); D2.today = '2027-05-12';
  // Day 3, 6 Sep: kharif finished, rabi parts ordered, the Rajasthan move under way
  let D3 = D2;
  D3 = step(D3, '2027-05-30', 'rec', {}, F => { F.on = '2027-05-29'; F.n.MP = '360'; F.n.HR = '130'; F.n.PB = '90'; F.n.RJ = '120'; });
  D3 = step(D3, '2027-08-09', 'rec', { se: 'rabi', k: 'est', L: ['PB', 'HR'] }, F => { F.done = '2027-08-07'; });
  D3 = step(D3, '2027-08-17', 'rec', { se: 'rabi', k: 'appr', L: ['PB'] }, F => { F.bh = '2027-08-10'; F.done = '2027-08-13'; });
  D3 = step(D3, '2027-08-17', 'rec', { se: 'rabi', k: 'appr', L: ['HR'] }, F => { F.bh = '2027-08-11'; F.done = '2027-08-16'; });
  D3 = step(D3, '2027-08-20', 'rec', { se: 'rabi', k: 'order', L: ['PB', 'HR'] }, F => { F.done = '2027-08-19'; });
  D3 = step(D3, '2027-08-31', 'rec', { mv: 1, se: 'rabi' }, F => { F.start = '2027-08-30'; });
  D3 = E.clone(D3); D3.today = '2027-09-06';
  const days = [D1, D2, D3];

  // Opening a form and saving it unchanged saves nothing
  days.forEach((D, i) => ['rec', 'plan', 'add', 'set'].forEach(t => ['kharif', 'rabi'].forEach(se => { const r = go(D, t, { se }); put('untouched day' + (i + 1) + ' ' + t + ' ' + se, [!!r.saved, r.err]); })));
  // Record: Finance approves Madhya Pradesh today, and the steps after it move
  let r = go(D1, 'rec', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.done = '2027-03-19'; });
  put('approval today', [r.err, G(r.D, 'kharif', 'MP').st.appr.state, G(r.D, 'kharif', 'MP').st.order.to, G(r.D, 'kharif', 'MP').st.parts.to, G(r.D, 'kharif', 'MP').osm.from, G(r.D, 'kharif', 'MP').osm.ready]);
  r = go(D1, 'rec', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.done = '2027-03-20'; }); put('a date after today is refused', r.err);
  r = go(D1, 'rec', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.exp = '2027-04-02'; }); put('expected approval moves the ready date', [r.err, G(r.D, 'kharif', 'MP').osm.ready, G(r.D, 'kharif', 'MP').osm.lateReady, G(r.D, 'kharif', 'MP').h]);
  r = go(D1, 'rec', { se: 'kharif', k: 'order', L: ['MP'] }, F => { F.done = '2027-03-18'; }); put('order before approval', r.err);
  r = go(D1, 'rec', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.done = '2027-03-05'; }); put('Finance before Business Head', r.err);
  // Counts
  r = go(D2, 'rec', {}, F => { F.on = '2027-05-12'; F.n.MP = '170'; }); put('count', [r.err, G(r.D, 'kharif', 'MP').osm.n, G(D2, 'kharif', 'MP').osm.n, G(r.D, 'kharif', 'MP').osm.ready]);
  r = go(D2, 'rec', {}, F => { F.on = '2027-05-12'; F.n.MP = '140'; }); put('count lower than before', r.err);
  r = go(D2, 'rec', {}, F => { F.n.MP = '361'; }); put('count above the machines', r.err);
  r = go(D2, 'rec', {}, F => { F.n.PB = '90'; }); put('all machines done', [r.err, G(r.D, 'kharif', 'PB').osm.state]);
  r = go(D2, 'rec', {}, F => { F.n.PB = '7a'; }); put('count with letters', r.err);
  // Plan changes
  r = go(D2, 'plan', { se: 'kharif', k: 'osm', L: ['HR'] }, F => { F.to = '2027-05-31'; }); put('a plan change needs a reason', [r.err, r.soft]);
  r = go(D1, 'plan', { se: 'kharif', k: 'appr', L: ['MP'] }, F => { F.from = '2027-02-26'; F.to = '2027-03-26'; F.why = 'Finance closes the year'; });
  put('approval moved later shifts the steps after it', [r.err, r.D.plan.kharif.MP.osm, r.D.plan.kharif.HR.osm, r.D.orig.kharif.MP.osm, r.D.changes.length - D1.changes.length]);
  put('the shifted plan', [G(r.D, 'kharif', 'MP').osm.ready, G(r.D, 'kharif', 'MP').h, r.D.plan.kharif.MP.order, r.D.plan.kharif.MP.parts]);
  r = go(D1, 'plan', { se: 'kharif', k: 'appr', L: ['PB'] }, F => { F.from = '2027-02-26'; F.to = '2027-03-06'; F.why = 'x'; }); put('spare days absorb a small move', [r.err, r.D.plan.kharif.PB.osm]);
  r = go(D1, 'plan', { se: 'kharif', k: 'order', L: ['PB'] }, F => { F.from = '2027-03-02'; F.to = '2027-03-03'; F.why = 'x'; }); put('a step cannot start before the one before it', r.err);
  // Season settings
  r = go(D1, 'set', { se: 'kharif' }, F => { F.ready = '2027-06-07'; }); put('ready date a week later', [r.err, r.D.plan.kharif.MP.osm, r.D.set.kharif.ready]);
  r = go(D1, 'set', { se: 'kharif' }, F => { F.t.MP = '6'; F.rate = '2'; }); put('technicians and rate', [r.err, G(r.D, 'kharif', 'MP').osm.dur, G(r.D, 'kharif', 'HR').osm.dur]);
  r = go(D1, 'set', { se: 'rabi' }, F => { F.sp = { PB: '100', HR: '40' }; }); put('Rajasthan split must add up', r.err);
  r = go(D1, 'set', { se: 'rabi' }, F => { F.sp = { PB: '50', HR: '70' }; }); put('Rajasthan split', [r.err, G(r.D, 'rabi', 'PB').osm.m, G(r.D, 'rabi', 'HR').osm.m]);
  r = go(D1, 'set', { se: 'rabi' }, F => { F.rjBack = '2028-01-10'; F.mpOut = '2028-03-01'; }); put('return dates', [r.err, r.D.set.rjBack, r.D.set.mpOut]);
  // Items
  r = go(D1, 'add', {}, F => { F.title = 'Audit'; F.from = '2027-04-30'; F.rep = '1'; }); put('add an item', [r.err, r.D.extra.length]);
  r = go(D1, 'add', {}, F => { F.from = '2027-04-30'; }); put('an item needs a name', r.err);
  // The Rajasthan move, and a step recorded for two states at once
  r = go(D3, 'rec', { mv: 1, se: 'rabi' }, F => { F.exp = '2027-09-15'; }); put('move expected late', [r.err, E.model(r.D).seasons[1].mv.late]);
  r = go(D3, 'rec', { se: 'kharif', k: 'osm', L: ['MP', 'HR'] }, F => { F.start = '2027-04-20'; }); put('two states keep their own dates', [r.err, r.D.fact.kharif.MP.done || '', r.D.fact.kharif.HR.done || '', r.D.fact.kharif.HR.start, r.D.fact.kharif.MP.start]);

  // The forecast on each day and on dates around the year
  const dig = m => m.seasons.map(s => [s.se, s.phase, s.health, s.left, s.G.map(c => [c.s, c.h, c.cur, c.st.appr.state, c.st.appr.to, c.st.appr.late, c.st.parts.to, c.osm.from, c.osm.to, c.osm.ready, c.osm.spare, c.osm.lateReady])]);
  days.forEach((D, i) => put('forecast day' + (i + 1), dig(E.model(D))));
  ['2026-12-23', '2027-01-15', '2027-02-10', '2027-07-05', '2027-11-20', '2028-02-10', '2028-05-01'].forEach(d => { const D = E.clone(D1); D.today = d; put('forecast on ' + d, dig(E.model(D))); });
  days.forEach((D, i) => put('calendar items day' + (i + 1), E.items(E.model(D), false).filter(e => e.from >= E.add(D.today, -10) && e.from <= E.add(D.today, 30)).map(e => [e.key, e.st, e.from, e.to, e.labels[0]])));
  return { out, days };
}
module.exports = { cases };
