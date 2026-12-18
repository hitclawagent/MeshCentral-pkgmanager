// test-seed.js — v2.38.3: «Macchine scansionate» seminata da MeshCentral senza scansione.
// Verifica: seed da nodes (solo online), famiglia OS da agent.id/os_title,
// render senza placeholder, machsOfSel senza piano = tutte, merge scan-wins,
// guard piano onesta, esportazione salta le seminate.
const fs = require('fs');
const obj = require('../pkgmanager.js').pkgmanager({ fs, path: require('path'), parent: { datapath: '/tmp', config: {}, db: { getPlugins: (cb) => cb(null, []) } } });
let pass = 0, fail = 0;
const chk = (name, c) => { if (c) { pass++; console.log('ok   ' + name); } else { fail++; console.error("FAIL " + name); } };

global.meshserver = { send: () => {}, connectstate: 2 };
global.pluginHandler = { pkgmanager: obj };
global.EscapeHtml = (x) => String(x);
const els = {};
let lastHtml = null;
global.document = { getElementById: (id) => { if (els[id] == null) { const o = {}; els[id] = o; Object.defineProperty(o, 'innerHTML', { get: () => o.__html, set: (v) => { o.__html = v; lastHtml = v; } }); } return els[id]; } };
global.window = {};
obj.pkgMsg = () => {};

global.nodes = [
  { _id: 'win1', conn: 1, name: 'vbs-101', agent: { id: 4 }, os_title: 'Microsoft Windows 10 Pro for Workstations' },
  { _id: 'lin1', conn: 1, name: 'srv-ubuntu', agent: { id: 33 }, os_title: 'Ubuntu 24.04' },
  { _id: 'off1', conn: 0, name: 'spegnuta', agent: { id: 4 }, os_title: 'Windows' },
];

chk('S1: seed parte senza pkgmanagerOsScan', obj.pkgOsMachinesSeed() === 2);
const run = global.window.pkgmanagerOsScan;
chk('S1: run creato seeded (running=false, done=false)', run && run.machs && run.running === false && run.done === false);
chk('S1: solo macchine ONLINE (off1 esclusa)', run.machs['off1'] == null && run.machs['win1'] != null && run.machs['lin1'] != null);
chk('S1: famiglia OS da MeshCentral (win + linux)', run.machs['win1'].os === 'windows' && run.machs['lin1'].os === 'linux');
chk('S1: stringa OS presa dal nodo', run.machs['win1'].info[0] === 'Microsoft Windows 10 Pro for Workstations');
chk('S1: meshOnly, non nel piano', run.machs['win1'].meshOnly === true && run.machs['win1'].got === false);

// render SENZA placeholder
obj.pkgOsMachinesRender();
const machHtml = els['pkgmanagerOsMachines'].__html || '';
if (machHtml.indexOf('vbs-101') < 0) { console.log('MACHHTML: ' + machHtml.slice(0, 500)); }
chk('S2: render mostra le macchine senza premere niente', machHtml.indexOf('vbs-101') >= 0 && machHtml.indexOf('srv-ubuntu') >= 0);
chk('S2: niente più «Premi «Scansiona macchine»»', machHtml.indexOf('Premi «Scansiona') < 0);
chk('S2: stato onesto «da scansionare»', machHtml.indexOf('da scansionare') >= 0);
chk('S2: stringa OS MeshCentral nella riga', machHtml.indexOf('Microsoft Windows 10 Pro for Workstations') >= 0);

// merge: risultato scansione VINCE sul seed
run.machs['win1'].got = true; run.machs['win1'].items = ['x']; run.machs['win1'].meshOnly = false;
obj.pkgOsMachinesSeed();
chk('S3: il risultato scansione resta (seed non sovrascrive)', run.machs['win1'].got === true && run.machs['win1'].meshOnly === false);

// machsOfSel senza piano = tutte
const all = obj.pkgOsMachsOfSel();
chk('S4: senza piano machsOfSel = tutte le macchine', Object.keys(all).length === Object.keys(run.machs).length);
global.window.pkgmanagerOsPlan = { groups: { g1: { machines: { win1: 1 }, machUpd: { win1: { missing: 0, avail: 0 } } } }, groupKeys: ['g1'] };
const sel = obj.pkgOsMachsOfSel();
chk('S4: con piano+gruppo selezionato = solo gruppo (v2.10.1 invariata)', Object.keys(sel).length === 1 && sel['win1'] != null);

// esportazione: salta le seminate
try {
  global.window.pkgmanagerOsScan.done = true;
  let exported = null;
  const saveBlob = global.Blob; global.Blob = class { constructor(parts) { exported = JSON.parse(parts[0]); } };
  const saveUrl = global.URL; global.URL = { createObjectURL: () => 'blob:x' };
  const saveDate = global.Date;
  try { obj.pkgOsScanExport(); } catch (e) { }
  chk('S5: export senza le macchine seminate', exported != null && exported.machines.every((m) => m.id !== 'lin1') && exported.machines.some((m) => m.id === 'win1'));
  global.Blob = saveBlob; global.URL = saveUrl;
} catch (eE) { chk(false, 'S5: export senza le macchine seminate (' + eE + ')'); }

// guard piano onesta
global.window.pkgmanagerOsScan.done = false; global.window.pkgmanagerOsScan.running = false;
let lastMsg = null; const saveMsg = obj.pkgMsg; obj.pkgMsg = (t) => { lastMsg = t; };
obj.pkgOsPlanRequest();
chk('S6: piano richiesto con solo seminate -> messaggio onesto (non «in corso»)', lastMsg != null && lastMsg.indexOf('Nessuna macchina scansionata') >= 0);
obj.pkgMsg = saveMsg;

console.log('=== RISULTATO: ' + (fail === 0 ? 'TUTTI OK' : 'FALLITI ' + fail) + ' ===');
process.exit(fail === 0 ? 0 : 1);
