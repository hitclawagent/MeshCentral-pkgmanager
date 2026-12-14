// v2.14.1 — fix Mauro: «il tasto di installazione online fa partire ancora lo
// script con tutte le macchine da tenere d'occhio». Il pick dei QUATTRO tasti
// di installazione deve SALTARE le macchine gia' sotto aggiornamento (registro
// watch, run in corso) e dirlo a parole nei messaggi. Test FUNZIONALE del pick
// WUA dal vero (window/plan/msel/watch/nodes/meshserver mock, entry-point
// reale pkgOsWuaInstall), + helper pkgWatchSkip, + assert sorgente sui 4 loop.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-wwatch-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

// ---- helper pkgWatchSkip ----
chk('W: pkgWatchSkip esportato', obj.exports.indexOf('pkgWatchSkip') >= 0);
global.window = { pkgmanagerWatch: [{ nid: 'm2', name: 'M2', rid: 'rW', kind: 'Windows', started: Date.now() }] };
chk('W: pkgWatchSkip mappa la macchina in corso', obj.pkgWatchSkip()['m2'] === 1 && Object.keys(obj.pkgWatchSkip()).length === 1);
global.window.pkgmanagerWatch = [];
chk('W: pkgWatchSkip vuoto con registro vuoto', Object.keys(obj.pkgWatchSkip()).length === 0);
delete global.window.pkgmanagerWatch;
chk('W: pkgWatchSkip regge registro assente', Object.keys(obj.pkgWatchSkip()).length === 0);

// ---- pick WUA funzionale: m1 libera, m2 IN CORSO (registro), m3 non spuntata ----
const grp = () => ({ os: 'windows', name: 'Windows 10 Pro', machines: { m1: 'M1-libera', m2: 'M2-in-corso', m3: 'M3-non-sel' }, updates: [] });
let sent = [], msgs = [];
global.window = {
  pkgmanagerOsPlan: { groups: { 'g1': grp() } },
  pkgmanagerOsPlanSel: 'g1',
  pkgmanagerPluginVersion: obj.pkgClientVersion(),
  pkgmanagerOsMachSel: { m1: true, m2: true, m3: false },
  pkgmanagerToken: 'TOK',
  pkgmanagerWatch: [{ nid: 'm2', name: 'M2-in-corso', rid: 'rW', kind: 'Windows', started: Date.now() }]
};
global.nodes = { m1: { _id: 'm1', conn: 1 }, m2: { _id: 'm2', conn: 1 }, m3: { _id: 'm3', conn: 1 } };
global.location = { origin: 'http://test' };
global.meshserver = { send: (m) => sent.push(m) };
global.d2runBegin = (ids) => 'rT';
global.pluginHandler = { pkgmanager: obj };
const msg0 = obj.pkgMsg;
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgOsMachGroupAutoSwitch = function () { return null; }; // non auto-commutare: gruppo fisso
// v2.18.1: pkgInstallRunBegin REALE (niente stub): asserisco il payload
// instprogbegin — SOLO le macchine della run, MAI il gruppo intero.
const ipb = () => sent.filter((m) => (m != null) && (m.pluginaction === 'instprogbegin'));
const ipbKeys = () => ipb().map((m) => Object.keys(m.machines || {}).join(','));
const rcs = () => sent.filter((m) => (m != null) && (m.action === 'runcommands'));

obj.pkgOsWuaInstall();
chk('W: UNA sola runcommands partita', rcs().length === 1);
chk('W: nodeids SOLO m1 (m2 in registro SALTATA, m3 non selezionata)', (rcs().length === 1) && (rcs()[0].nodeids.length === 1) && (rcs()[0].nodeids[0] === 'm1'));
chk('W: registro run riceve SOLO m1 (mode wua)', (ipb().length === 1) && (ipb()[0].machines['m1'] === 'M1-libera') && (ipb()[0].machines['m2'] == null) && (ipb()[0].mode === 'wua'));
chk('W: v2.18.1 instprogbegin NON manda il gruppo (bug fantasma di Mauro)', ipbKeys()[0] === 'm1');
chk('W: messaggio finale nomina M2 come GIA\' IN CORSO', msgs.some((m) => ((m.indexOf('M2-in-corso') >= 0) && (m.indexOf('IN CORSO') >= 0))));

// ---- tutte spuntate ma TUTTE in registro: nessuna run, rifiuto esplicito ----
sent = []; msgs = [];
global.window.pkgmanagerOsMachSel = { m1: true, m2: true, m3: true };
global.window.pkgmanagerWatch = [
  { nid: 'm1', name: 'M1', rid: 'rA', kind: 'Windows', started: Date.now() },
  { nid: 'm2', name: 'M2', rid: 'rB', kind: 'Windows', started: Date.now() },
  { nid: 'm3', name: 'M3', rid: 'rC', kind: 'Windows', started: Date.now() }
];
obj.pkgOsWuaInstall();
chk('W: tutte in corso -> NESSUNA runcommands', rcs().length === 0);
chk('W: tutte in corso -> NESSUNA run registrata', ipb().length === 0);
chk('W: rifiuto dice GIA\' IN CORSO + i tre nomi', msgs.some((m) => ((m.indexOf('IN CORSO') >= 0) && (m.indexOf('M1') >= 0) && (m.indexOf('M2') >= 0) && (m.indexOf('M3') >= 0))));

// ---- registro vuoto: comportamento classico (m1+m2 partono) ----
sent = []; msgs = [];
global.window.pkgmanagerOsMachSel = { m1: true, m2: true };
global.window.pkgmanagerWatch = [];
obj.pkgOsWuaInstall();
chk('W: registro vuoto -> m1 E m2 partono (nessuna regressione)', (rcs().length === 1) && (rcs()[0].nodeids.length === 2) && (ipb().length === 1) && (ipbKeys()[0] === 'm1,m2'));
obj.pkgMsg = msg0;

// ---- assert sorgente: il guard e' in TUTTI e QUATTRO i pick ----
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('W: guard wMap in 4 punti (WUA+airgap+linux+ISO)', src.split('var wMap = pluginHandler.pkgmanager.pkgWatchSkip();').length === 5);
chk('W: skip nel loop windows (x2)', (src.match(/if \(wMap\[nid\] != null\) \{ skippedWatch\.push\(grp\.machines\[nid\]\); continue; \}/g) || []).length === 2);
chk('W: skip nel loop linux', /if \(wMap\[nid3\] != null\) \{ skippedWatch\.push\(grp\.machines\[nid3\]\); continue; \}/.test(src));
chk('W: skip nel loop ISO (nm alias)', /if \(wMap\[nid\] != null\) \{ skippedWatch\.push\(nm\); continue; \}/.test(src));

// ==== v2.24.0: il RESULT chiude il watch — verdetto che non dipende dai ping ====
global.fetch = (u) => { fFetched.push(String(u)); };
let fFetched = [];
global.pluginHandler.pkgmanager = obj;
global.window.pkgmanagerInstallRuns = {};
global.window.pkgmanagerD2 = {};
global.window.pkgmanagerOsScan = { machs: { m1: { name: 'M1-libera' } } };
global.document = { getElementById: () => null };
global.EscapeHtml = (x) => String(x == null ? '' : x);
obj.pkgInstallRunBegin('inst-t1', 'Windows', ['m1'], { m1: 'M1-libera' }, null);
chk('W24: run registrata (inst-t1, m1)', (global.window.pkgmanagerInstallRuns['inst-t1'] != null) && (global.window.pkgmanagerInstallRuns['inst-t1'].machs['m1'] != null));
obj.pkgD2Receive({ responseid: 'inst-t1', nodeid: 'm1', result: 'KB123.msu: installazione in corso...' });
chk('W24: primo chunk NON chiude (wusa ancora al lavoro)', global.window.pkgmanagerInstallRuns['inst-t1'].machs['m1'].done !== true);
obj.pkgD2Receive({ responseid: 'inst-t1', nodeid: 'm1', result: 'KB123.msu: OK\nKB123: CONFERMATO Installed (DISM)\n__pkgmInstallDone' });
chk('W24: chunk col marker CHIUDE la macchina (done)', global.window.pkgmanagerInstallRuns['inst-t1'].machs['m1'].done === true);
chk('W24: done-ping dal browser verso il registro server (pkgstore instprog)', fFetched.some((u) => (u.indexOf('/pkgstore.ashx') >= 0) && (u.indexOf('op=instprog') >= 0) && (u.indexOf('__pkgmInstallDone') >= 0) && (u.indexOf('inst-t1') >= 0)));
obj.pkgD2Receive({ responseid: 'inst-t1', nodeid: 'm1', result: "Run commands can't execute, no user session is available." });
chk('W24: refusal -> ping di chiusura (2: marker + refusal; doppio watchDelByHost = no-op)', fFetched.length === 2);

// poll summary: conta i FINITI con verdetti
global.window.pkgmanagerD2['inst-t1'] = { nodes: ['m1'], results: { m1: 'x' } };
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgD2PollSummary('inst-t1', Date.now(), 'Installazione Windows completata', 2040000);
chk('W24: poll con TUTTE finite -> messaggio immediato con verdetto OK', msgs.some((m) => (m.indexOf('1/1 macchine hanno FINITO') >= 0) && (m.indexOf('OK: 1') >= 0)));
msgs = [];
global.window.pkgmanagerInstallRuns['inst-t2'] = { rid: 'inst-t2', started: Date.now(), machs: { m1: { name: 'A', done: true, lines: ['a: OK'], live: [] }, m2: { name: 'B', done: false, lines: ['b: installazione in corso...'], live: [] } } };
global.window.pkgmanagerD2['inst-t2'] = { nodes: ['m1', 'm2'], results: {} };
obj.pkgD2PollSummary('inst-t2', Date.now(), 'Installazione Windows completata', 2040000);
chk('W24: poll con 1 su 2 finite -> NESSUN messaggio (continua a sondare)', msgs.length === 0);
obj.pkgMsg = msg0;
const src24 = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('W24: exports pkgWatchDonePing', obj.exports.indexOf('pkgWatchDonePing') >= 0);
chk('W25: pkgMachBase usa l override storeUrl se presente', (function () { global.window.pkgmanagerStoreUrl = 'http://192.168.1.50:8090'; var r1 = obj.pkgMachBase(); global.window.pkgmanagerStoreUrl = null; var r2 = obj.pkgMachBase(); return (r1 === 'http://192.168.1.50:8090') && (r2 === 'http://test'); })());
chk('W25: exports pkgMachBase', obj.exports.indexOf('pkgMachBase') >= 0);
msgs = []; fFetched = [];
global.window.pkgmanagerInstallRuns['inst-t1'].machs['m1'].done = false; // reset: la macchina era stata chiusa dal test W24
obj.pkgMsg = function (m) { msgs.push(String(m)); }; // spia attiva per lo scream
obj.pkgD2Receive({ responseid: 'inst-t1', nodeid: 'm1', result: 'In riga:1 car:346 Token \'!=null\' imprevisto nell\'espressione' });
chk('W26: parse error SENZA marker -> macchina chiusa (script mai partito)', global.window.pkgmanagerInstallRuns['inst-t1'].machs['m1'].done === true);
chk('W26: SCRIPT-ERR urlato in chat', msgs.some((m) => (m.indexOf('MAI PARTITO') >= 0) && (m.indexOf('In riga:1') >= 0)));
chk('W26: registry rilasciata (ping browser; 2 ping innocui: deadScript + transizione)', fFetched.length === 2);
obj.pkgMsg = msg0;
chk('W26: riga SCRIPT-ERR sempre visibile nel filtro pannello', (function () { var src26 = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8'); return (src26.indexOf("t.indexOf('SCRIPT-ERR:') === 0") >= 0) && (src26.indexOf("live.push('SCRIPT-ERR: '") >= 0); })());
chk('W24: niente piu\' «macchine hanno restituito output» come messaggio di completamento', src24.indexOf("macchine hanno restituito output'") < 0);

process.exit(FAIL);