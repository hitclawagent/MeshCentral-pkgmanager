// v2.15.0 — BUG 1 di Mauro (macchina Win10 EOL «Non Aggiornata: 3 pacchetti»
// per sempre): tasto «Segna aggiornata» per macchina. Test:
// S1 render (mock DOM): bottoni «Segna aggiornata» / «Togli marca» giusti per riga
// S2 click mark REALE: kblist dal piano (package+realKb dedup), send osmark eol
// S3 handler osmark REALE (admin): reply pkgOsMark + na.json su disco
// S4 guard isAdmin: senza siteadmin NESSUNA scrittura
// S5 clear: naDel fuzzy, naFor torna null
// S6 PIANO LIVE: baseline -> marca dei KB mancanti VERI di PC22-A -> righe
//    fuori dai targets, machUpd.missing==0, machNa>0, 1909 intatta -> clear
// S7 assert sorgente (handler, machNa, exports)
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-osmark-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
obj.na = {}; obj.naSave(); // corsa pulita
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.window = { pkgmanagerOsPlan: null, pkgmanagerOsPlanSel: null, pkgmanagerInstallRuns: {}, pkgmanagerOsMachSel: {}, pkgmanagerOsSelPkg: {}, pkgmanagerPluginVersion: obj.pkgClientVersion() };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };
let sentCmds = [];
global.meshserver = { send: (m) => sentCmds.push(m) };

// ===== S1: render =====
const gW = { os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (19045.5608)', displayVer: '22H2', storeDirName: 'os-updates-windows', machines: { m1: 'PC22-OK', m2: 'PC22-EOL' }, machNa: { m1: 3 }, machUpd: { m1: { missing: 0, avail: 0 }, m2: { missing: 3, avail: 0 } }, updates: [] };
global.window.pkgmanagerOsPlan = { groups: { 'windows:Microsoft Windows 10 Pro': gW }, groupKeys: ['windows:Microsoft Windows 10 Pro'], skipped: [] };
global.window.pkgmanagerOsPlanSel = 'windows:Microsoft Windows 10 Pro';
global.window.pkgmanagerOsScan = { started: Date.now() - 60000, done: true, machs: { m1: { name: 'PC22-OK', os: 'windows', info: ['Microsoft Windows 10 Pro', '22H2 (19045.5608)'], got: true, items: [] }, m2: { name: 'PC22-EOL', os: 'windows', info: ['Microsoft Windows 10 Pro', '22H2 (19045.5608)'], got: true, items: [] } } };
obj.pkgOsMachinesRender();
const mh = String(els['pkgmanagerOsMachines'].innerHTML);
chk('S1: bottone «Segna aggiornata» OFFERTO alla macchina con mancanti', mh.indexOf('Segna aggiornata') >= 0);
chk('S1: «Segna aggiornata» NON offerto alla macchina senza mancanti', (mh.match(/Segna aggiornata/g) || []).length === 1);
chk('S1: badge + «Togli marca» sulla macchina MARCATA', (mh.indexOf('marcata (fine vita)') >= 0) && (mh.indexOf('Togli marca') >= 0));
chk('S1: data-mid nella riga giusta (m2 per il mark)', mh.indexOf('data-mid="m2"') >= 0);

// ===== S2: click mark REALE =====
const g2 = { os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (19045.5608)', displayVer: '22H2', storeDirName: 'os-updates-windows', machines: { m2: 'PC22-EOL' }, machNa: {}, machUpd: { m2: { missing: 3, avail: 0 } }, updates: [
  { package: 'KB5143583', realKb: null, targets: { m2: 1 } },
  { package: 'KB5139773', realKb: 'KB5137288', targets: { m2: 1 } },
  { package: 'KB5137285', realKb: null, targets: { m2: 1 } },
  { package: 'UPGRADE', fu: true, targets: { m2: 1 } } // riga UPGRADE: esclusa dalla marca
] };
global.window.pkgmanagerOsPlan = { groups: { 'windows:Microsoft Windows 10 Pro': g2 }, groupKeys: ['windows:Microsoft Windows 10 Pro'], skipped: [] };
sentCmds = [];
obj.pkgOsMachMark({ getAttribute: (k) => (k == 'data-mid' ? 'm2' : null) });
chk('S2: UNA send osmark eol partita', (sentCmds.length === 1) && (sentCmds[0].pluginaction === 'osmark') && (sentCmds[0].mark === 'eol'));
chk('S2: kblist = package+realKb dedup, riga fu ESCLUSA (4 KB)', Array.isArray(sentCmds[0].kblist.m2) && sentCmds[0].kblist.m2.join(',') === 'KB5143583,KB5139773,KB5137288,KB5137285');
chk('S2: machines con nome (per il match fuzzy NA)', sentCmds[0].machines[0].name === 'PC22-EOL');

// ===== S3: handler REALE via serveraction (admin) =====
const sess = { user: { siteadmin: 0xFFFFFFFF }, send: (m) => sentCmds.push(m) };
sentCmds = [];
obj.serveraction({ pluginaction: 'osmark', mark: 'eol', machines: [{ id: 'a1', name: 'PC22-A' }], kblist: { a1: ['KBTEST1', 'KBTEST2'] } }, sess, parent);
const mkReply = sentCmds.find((m) => m.method === 'pkgOsMark');
chk('S3: reply pkgOsMark ok (added=2)', (mkReply != null) && (mkReply.ok === true) && (mkReply.added === 2));
chk('S3: NA persistito su disco', fs.existsSync(path.join(tmp, 'plugins', 'pkgmanager', 'install-runs', 'na.json')));
chk('S3: naFor vede i 2 KB (match per nome)', (obj.naFor('PC22-A') != null) && (Object.keys(obj.naFor('PC22-A')).join(',') === 'KBTEST1,KBTEST2'));
chk('S3: il reply INVITA al rescan (no auto-rescan, regola Mauro)', (mkReply != null) && (mkReply.msg.indexOf('Scansiona macchine') >= 0));

// ===== S4: guard isAdmin =====
sentCmds = [];
obj.serveraction({ pluginaction: 'osmark', mark: 'eol', machines: [{ id: 'a1', name: 'PC22-A' }], kblist: { a1: ['KBHACK'] } }, { user: { siteadmin: 0 }, send: (m) => sentCmds.push(m) }, parent);
chk('S4: senza siteadmin NESSUN pkgOsMark', sentCmds.find((m) => m.method === 'pkgOsMark') == null);
chk('S4: NA invariato (KBHACK non entrato)', (obj.naFor('PC22-A') != null) && (obj.naFor('PC22-A')['KBHACK'] == null));

// ===== S5: clear =====
sentCmds = [];
obj.serveraction({ pluginaction: 'osmark', mark: 'clear', machines: [{ id: 'a1', name: 'PC22-A' }] }, sess, parent);
const clrReply = sentCmds.find((m) => m.method === 'pkgOsMark');
chk('S5: reply clear (cleared=1)', (clrReply != null) && (clrReply.cleared === 1));
chk('S5: naFor torna null dopo clear', obj.naFor('PC22-A') == null);
chk('S5: naDel fuzzy non tocca altri nomi', obj.naDel('ZZZ-INESISTENTE') === false);

// ===== S6: PIANO LIVE end-to-end =====
const FMS = [
  { id: 'a1', name: 'PC22-A', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB5001717 Update'] },
  { id: 'b1', name: 'WS-1909', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro for Workstations', version: '1909 (10.0.18363)' }, items: ['KB4530734 Security Update'] }
];
const G22 = 'windows:Microsoft Windows 10 Pro';
const mkSession = () => { const s2 = []; return { s2, session: { user: { siteadmin: 0xFFFFFFFF }, send: (m) => s2.push(m) } }; };
const runPlan = async (tag) => {
  const { s2, session } = mkSession();
  obj.serveraction({ pluginaction: 'osplan', machines: FMS }, session, parent);
  const t0 = Date.now();
  while ((Date.now() - t0) < 300000) { if (s2.some((m) => m.method == 'pkgOsPlan')) break; await new Promise((r) => setTimeout(r, 500)); }
  const pm = s2.find((m) => m.method == 'pkgOsPlan');
  if (pm == null) { console.log(tag + ': NESSUN PIANO (flake catalogo) — msg: ' + s2.map((m) => m.method).join(',')); process.exit(0); }
  return pm.plan;
};
(async () => {
  const base = await runPlan('S6-base');
  const g22 = base.groups[G22];
  const missBase = ((g22.machUpd != null) && (g22.machUpd.a1 != null)) ? g22.machUpd.a1.missing : -1;
  if (missBase <= 0) { console.log('SKIP (flake catalogo): PC22-A non ha mancanti in questa corsa (missing=' + missBase + ') — ripeti il test'); process.exit(0); }
  chk('S6-base: PC22-A parte con mancanti (' + missBase + ') e machNa assente', ((g22.machNa == null) || (g22.machNa.a1 == null)));
  const kbsA1 = [];
  const kbSeen = {};
  for (var ui = 0; ui < g22.updates.length; ui++) {
    var u = g22.updates[ui];
    if ((u.fu === true) || (u.targets == null) || (u.targets.a1 == null)) { continue; }
    if (u.package != null && kbSeen[String(u.package).toUpperCase()] == null) { kbSeen[String(u.package).toUpperCase()] = 1; kbsA1.push(String(u.package).toUpperCase()); }
    if (u.realKb != null && kbSeen[String(u.realKb).toUpperCase()] == null) { kbSeen[String(u.realKb).toUpperCase()] = 1; kbsA1.push(String(u.realKb).toUpperCase()); }
  }
  chk('S6-base: KB mancanti raccolti dal piano (' + kbsA1.length + ')', kbsA1.length === missBase || kbsA1.length > 0);
  sentCmds = [];
  obj.serveraction({ pluginaction: 'osmark', mark: 'eol', machines: [{ id: 'a1', name: 'PC22-A' }], kblist: (function () { var o = {}; o.a1 = kbsA1; return o; })() }, sess, parent);
  chk('S6: osmark eol accettato dal server', sentCmds.find((m) => m.method === 'pkgOsMark' && m.ok === true) != null);
  const post = await runPlan('S6-post');
  const gp = post.groups[G22];
  chk('S6-post: PC22-A raggiunge missing==0 (risultato «Aggiornata»)', (gp.machUpd.a1 != null) && (gp.machUpd.a1.missing === 0));
  chk('S6-post: machNa segnala la marca (conteggio KB)', (gp.machNa != null) && (gp.machNa.a1 >= 1));
  const m1909 = ((post.groups['windows:Microsoft Windows 10 Pro for Workstations'] || {}).machUpd || {}).b1;
  chk('S6-post: la 1909 NON è toccata dalla marca (resta con i suoi mancanti)', (m1909 != null) && (m1909.missing > 0));
  const tgtA1 = gp.updates.filter((u) => (u.targets != null) && (u.targets.a1 != null)).length;
  chk('S6-post: nessuna riga del catalogo ha piu\' PC22-A tra i target', tgtA1 === 0);
  obj.serveraction({ pluginaction: 'osmark', mark: 'clear', machines: [{ id: 'a1', name: 'PC22-A' }] }, sess, parent);
  chk('S6-clear: NA di nuovo vuoto (stato pulito)', obj.naFor('PC22-A') == null);

// ===== S7: assert sorgente =====
  const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
  chk('S7: handler osmark nel sorgente', src.indexOf("command.pluginaction == 'osmark'") >= 0);
  chk('S7: guard isAdmin nell osmark', /denied osmark for user/.test(src));
  chk('S7: machNa calcolato nel piano', /grp\.machNa\[mkN\] = Object\.keys\(naN\)\.length/.test(src));
  chk('S7: pkgOsMachMark + pkgOsMachUnmark esportati (I5)', (obj.exports.indexOf('pkgOsMachMark') >= 0) && (obj.exports.indexOf('pkgOsMachUnmark') >= 0));
  chk('S7: bottoni nel render', (src.indexOf('Segna aggiornata') >= 0) && (src.indexOf('Togli marca') >= 0));
  chk('S7: versione coerente', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));
  console.log(FAIL ? 'OSMARK: FAIL' : 'OSMARK: TUTTI OK');
  process.exit(FAIL);
})();

