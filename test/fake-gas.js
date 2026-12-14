// A fake Google Sheet and Apps Script services, enough to run Code.gs in Node (tests and the local end-to-end server).
const fs = require('fs'), vm = require('vm');
function fakeSheet(name) {
  const s = { name, data: [], frozen: 0 };
  const ensure = (r, c) => { while (s.data.length < r) s.data.push([]); s.data.forEach(row => { while (row.length < c) row.push(''); }); };
  s.getLastRow = () => { let n = 0; s.data.forEach((r, i) => { if (r.some(v => v !== '' && v !== null)) n = i + 1; }); return n; };
  s.getRange = (r, c, nr = 1, nc = 1) => {
    ensure(r + nr - 1, c + nc - 1);
    const rg = {
      setValues(v) { s.writes = (s.writes || 0) + v.length; v.forEach((row, i) => row.forEach((x, j) => { s.data[r - 1 + i][c - 1 + j] = x; })); return rg; },
      setValue(v) { s.data[r - 1][c - 1] = v; return rg; },
      clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) s.data[r - 1 + i][c - 1 + j] = ''; return rg; },
      getValues() { return s.data.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc)); },
      setFontWeight() { return rg; }, setNumberFormat() { return rg; }, setNumberFormats() { return rg; }
    };
    return rg;
  };
  s.getDataRange = () => ({ getValues: () => { s.reads = (s.reads || 0) + 1; const n = s.getLastRow(); const w = Math.max(0, ...s.data.map(r => r.length)); return s.data.slice(0, n).map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; }); } });
  s.setFrozenRows = n => { s.frozen = n; };
  s.getLastColumn = () => Math.max(0, ...s.data.map(r => { let n = 0; r.forEach((v, i) => { if (v !== '' && v !== null) n = i + 1; }); return n; }));
  s.clearContents = () => { s.data = []; return s; };
  s.appendRow = row => { const n = s.getLastRow(); ensure(n + 1, row.length); row.forEach((v, j) => { s.data[n][j] = v; }); return s; };
  return s;
}
function makeEnv(TODAY) {
  TODAY = TODAY || process.env.TODAY || '2027-03-19';
  const sheets = { Sheet1: fakeSheet('Sheet1') };
  const props = {};
  const triggers = [];
  const cache = {};
  const ss = {
    getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = fakeSheet(n)),
    getSheets: () => Object.values(sheets), deleteSheet: s => { delete sheets[s.name]; },
    getSpreadsheetTimeZone: () => 'Asia/Kolkata'
  };
  const pad = n => String(n).padStart(2, '0');
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getActive: () => ss },
    PropertiesService: { getScriptProperties: () => ({ setProperty: (k, v) => { props[k] = v; }, getProperty: k => props[k] ?? null, getProperties: () => Object.assign({}, props) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, getAll: ks => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; }, putAll: o => { Object.assign(cache, o); }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger() {}, newTrigger: h => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => triggers.push({ getHandlerFunction: () => h }) }) }) }) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    Utilities: {
      formatDate: (d, tz, f) => (d.__day ? d.__day : TODAY),
      parseDate: (s) => { const d = vm.runInContext('new Date(' + JSON.stringify(s + 'T00:00:00Z') + ')', ctx); d.__day = s; return d; }
    },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
  return { ctx, sheets, props, cache };
}
module.exports = { makeEnv, fakeSheet };
