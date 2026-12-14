// v2.11.1 — PUNTO 2 / T3: a fine run SOLO l'avviso manuale, MAI auto-rescan
// (preferenza di Mauro: «la premo io il tasto, basta che funzioni»).
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p2t3-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

let scans = 0, msgs = [];
global.window = { pkgmanagerView: 'os', pkgmanagerOsPlan: { groups: {} }, pkgmanagerOsScan: { rid: 'x' }, pkgmanagerInstallRuns: {
  r1: { rid: 'r1', finished: true, machs: { m1: { done: true }, m2: { done: true } } }
}, pkgmanagerWatch: [] };
global.EscapeHtml = (x) => String(x);
global.pluginHandler = { pkgmanager: obj };
const msg0 = obj.pkgMsg, scan0 = obj.pkgOsScan;
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgOsScan = function () { scans++; }; // non deve MAI partire da solo
obj.pkgInstallRunCompleted('r1');
chk('T3: fine run -> 1 messaggio di avviso', msgs.length === 1);
chk('T3: l\'avviso dice di premere «Scansiona macchine»', msgs[0].indexOf('Scansiona macchine') >= 0);
chk('T3: NESSUNA scansione automatica', scans === 0);
obj.pkgMsg = msg0; obj.pkgOsScan = scan0;
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('T3: pkgInstallAutoVerify rimosso dal codice', !/obj\.pkgInstallAutoVerify\s*=/.test(src));
chk('T3: pkgInstallRunCompleted esportato', /'pkgInstallRunCompleted'/.test(src));
chk('T3: poller chiama pkgInstallRunCompleted', /pluginHandler\.pkgmanager\.pkgInstallRunCompleted\(ridA\)/.test(src));
process.exit(FAIL);