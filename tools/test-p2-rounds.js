// v2.11.0 — PUNTO 2, test ×3: (T1) registro NON-APPLICABILI dal ping REALE
// (handleStoreGet) + effetti sui target del piano REALE; (T2) verdetto
// «Aggiornata» end-to-end: NA copre i KB non applicabili, gli altri
// installati compaiono in Get-HotFix -> missing=0; (T3) auto-verifica
// one-shot a fine run (mai se un'altra run e' in volo, mai due volte).
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p2-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { }; // niente 5 retry da 19MB nei test
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const G22 = 'windows:Microsoft Windows 10 Pro';
const FMS = [
  { id: 'a1', name: 'PC22-A', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB5001712 Update'] }
];

async function runPlan(machs) {
  let sent = [];
  obj.serveraction({ pluginaction: 'osplan', machines: machs }, { user: { siteadmin: 0xFFFFFFFF }, send: (m) => sent.push(m) }, parent);
  let t0 = Date.now();
  while ((Date.now() - t0) < 300000) { if (sent.some((m) => m.method == 'pkgOsPlan')) break; await new Promise((r) => setTimeout(r, 500)); }
  const pm = sent.find((m) => m.method == 'pkgOsPlan');
  if (pm == null) { console.log('NESSUN PIANO'); process.exit(1); }
  return pm.plan;
}
function ping(line, mach) {
  const res = { status: (c) => ({ send: () => { }, end: () => { } }) };
  obj.handleStoreGet({ query: { op: 'instprog', rid: 'rid-test', t: obj.dlToken, m: mach, l: line } }, res);
}

(async () => {
  const t = process.argv[2];
  console.log('=== TEST ' + t + ' ===');

  if (t == '1') {
    // --- T1: NA dal ping -> non piu' target nel piano ---
    const plan = await runPlan(FMS);
    const g = plan.groups[G22];
    chk('T1: prima: 4 righe e a1 manca 4 (SSU+LCU+48+481)', g.updates.length === 4 && g.machUpd.a1.missing === 4);
    // ping REALE del wusa: NON APPLICABILE sull' SSU
    ping('KB5031539.msu: NON APPLICABILE (0x80240017) - gia coperto da build piu recente oppure riavvio in sospeso', 'PC22-A');
    const naJ = JSON.parse(fs.readFileSync(obj.naPath, 'utf8'));
    chk('T1: na.json ha PC22-A -> KB5031539', (naJ['PC22-A'] || {})['KB5031539'] != null);
    const plan2 = await runPlan(FMS);
    const g2 = plan2.groups[G22];
    chk('T1: dopo NA su SSU: a1 manca 3 (LCU+48+481)', g2.machUpd.a1.missing === 3);
    // ping REALE: gia installato sul file f2 (nome multi con DUE KB nel nome)
    ping('KB5139773_f2_windows10.0-kb5137285-x64-ndp481_ec424eeaad54167700c09cf52e3b9eda1311eb41.msu: gia installato', 'PC22-A');
    const naJ2 = JSON.parse(fs.readFileSync(obj.naPath, 'utf8'));
    chk('T1: na.json copre KB5139773 E KB5137285 (dal nome file multi)', (naJ2['PC22-A'] || {})['KB5139773'] != null && (naJ2['PC22-A'] || {})['KB5137285'] != null);
    const plan3 = await runPlan(FMS);
    const g3 = plan3.groups[G22];
    chk('T1: dopo NA su 481: a1 manca 2 (LCU+48)', g3.machUpd.a1.missing === 2);
    const rows = g3.updates.map((u) => u.package).join(',');
    chk('T1: righe rimaste = LCU+.NET48 (per a1)', rows === 'KB5143583,KB5137288');
  }

  if (t == '2') {
    // --- T2: verdetto Aggiornata end-to-end ---
    // copro SSU e 481 via NA (non installabili su a1)
    ping('KB5031539.msu: NON APPLICABILE (0x80240017) - gia coperto da build piu recente oppure riavvio in sospeso', 'PC22-A');
    ping('KB5139773_f2_windows10.0-kb5137285-x64-ndp481_ec424eeaad54167700c09cf52e3b9eda1311eb41.msu: gia installato', 'PC22-A');
    // registro watch: la macchina parte sotto aggiornamento, ping done la toglie
    obj.watchAdd('a1', 'PC22-A', 'rid-test', 'Windows', 'wusa');
    chk('T2: watch ha 1 voce', Object.keys(obj.watch).length === 1);
    ping('__pkgmInstallDone', 'PC22-A');
    chk('T2: ping __pkgmInstallDone -> watch vuota', Object.keys(obj.watch).length === 0);
    // ora LCU e .NET48 RESULTANO INSTALLATI (Get-HotFix post-install):
    const FMS2 = [{ id: 'a1', name: 'PC22-A', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB5001712 Update', 'KB5137288 Update', 'KB5143583 Security Update'] }];
    const plan = await runPlan(FMS2);
    const g = plan.groups[G22];
    chk('T2: missing==0 -> Aggiornata', g.machUpd.a1.missing === 0);
    chk('T2: righe piano = 0 (tutto coperto)', g.updates.length === 0);
    // render client del verdetto
    const els = {}; function mkEl() { const e = { style: {} }; let v = ''; Object.defineProperty(e, 'innerHTML', { set: (x) => { v = x; }, get: () => v }); e.innerText = ''; return e; }
    global.document = { getElementById: (id) => (els[id] == null ? (els[id] = mkEl()) : els[id]), querySelectorAll: () => [] };
    global.window = { pkgmanagerView: 'os', pkgmanagerOsPlan: plan, pkgmanagerOsPlanSel: G22, pkgmanagerOsScan: { rid: 'r', started: Date.now(), done: true, machs: { a1: { name: 'PC22-A', os: 'windows', info: ['Microsoft Windows 10 Pro', '22H2 (10.0.19045)'], items: [], got: true } } }, pkgmanagerOsMachSel: {} };
    global.EscapeHtml = (x) => String(x);
    global.pluginHandler = { pkgmanager: obj };
    obj.pkgOsMachinesRender();
    chk('T2: riga macchina dice Aggiornata', /Aggiornata/.test(els.pkgmanagerOsMachines.innerHTML) && !/Non Aggiornata/.test(els.pkgmanagerOsMachines.innerHTML));
  }

  if (t == '3') {
    // --- T3: auto-verifica one-shot, mai su altre run in volo ---
    const els = {}; function mkEl() { const e = { style: {} }; let v = ''; Object.defineProperty(e, 'innerHTML', { set: (x) => { v = x; }, get: () => v }); e.innerText = ''; return e; }
    global.document = { getElementById: (id) => (els[id] == null ? (els[id] = mkEl()) : els[id]), querySelectorAll: () => [] };
    let scans = 0, msgs = 0;
    const scan0 = obj.pkgOsScan, msg0 = obj.pkgMsg;
    global.window = { pkgmanagerView: 'os', pkgmanagerOsPlan: { groups: {} }, pkgmanagerOsScan: { rid: 'x' }, pkgmanagerInstallRuns: {
      r1: { rid: 'r1', finished: true, verified: true, machs: { m1: { done: true }, m2: { done: true } } },
      r2: { rid: 'r2', finished: false, machs: { x: { done: false } } }
    }, pkgmanagerWatch: [] };
    global.EscapeHtml = (x) => String(x);
    global.pluginHandler = { pkgmanager: { pkgmanager: obj, pkgInstallAutoVerify: obj.pkgInstallAutoVerify, pkgMsg: () => { msgs++; }, pkgOsScan: () => { scans++; } } };
    // pluginHandler.pkgmanager deve essere obj per la chiamata interna: ricostruisco
    const ph = { pkgmanager: obj };
    global.pluginHandler = ph;
    obj.pkgMsg = function () { msgs++; };
    obj.pkgOsScan = function () { scans++; };
    obj.pkgInstallAutoVerify('r1'); // r1 completata ma r2 IN VOLO -> niente
    chk('T3: run in volo -> NESSUNA scansione', scans === 0);
    // r2 completa ora
    window.pkgmanagerInstallRuns.r2.machs.x.done = true;
    window.pkgmanagerInstallRuns.r2.finished = false; // il poller la marca finita e chiama
    obj.pkgInstallAutoVerify('r2');
    chk('T3: fine dell ultima run -> UNA scansione (con messaggio)', scans === 1 && msgs >= 1);
    obj.pkgInstallAutoVerify('r2'); // gia' verificata
    obj.pkgInstallAutoVerify('r1');
    chk('T3: seconda chiamata -> niente (one-shot)', scans === 1);
    obj.pkgMsg = msg0; obj.pkgOsScan = scan0;
  }

  process.exit(FAIL);
})();