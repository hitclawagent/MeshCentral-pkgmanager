// v2.13.0 — PUNTO 4 (Mauro): niente service pack/build nel menu a tendina
// «Aggiornamenti OS» (e nell'etichetta [gruppo:] delle righe): il filtro e'
// il NOME del sistema operativo; le specifiche per macchina (versione/build)
// restano in «Scansiona macchine». Linux conserva ver+codename (identita'
// della release). Render REALE via pkgOsPlanRender/pkgOsMachinesRender con
// mock DOM, estrazione label dal <option>, assert negativi su SP/build.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p4-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.window = { pkgmanagerOsPlan: null, pkgmanagerOsPlanSel: null, pkgmanagerInstallRuns: {}, pkgmanagerOsMachSel: {}, pkgmanagerOsSelPkg: {}, pkgmanagerPluginVersion: obj.pkgClientVersion() };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };

// gruppi REALISTICI: ver Windows = SP+build mutabili; linux = release
const gWin = { os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (19045.5608)', displayVer: '22H2', codename: null, storeDirName: 'os-updates-windows-22h2', machines: { m1: 'PRO1', m2: 'PRO2' }, updates: [] };
const gLin = { os: 'linux', distro: 'Debian GNU/Linux', ver: '12', displayVer: '12', codename: 'bookworm', storeDirName: 'os-updates-bookworm', machines: { m3: 'DEB1' }, updates: [] };
const gMac = { os: 'macos', distro: 'macOS', ver: '14.5', displayVer: '14.5', codename: null, storeDirName: 'os-updates-macos', machines: { m4: 'MAC1' }, updates: [] };
global.window.pkgmanagerOsPlan = { groups: { 'windows:Microsoft Windows 10 Pro': gWin, 'linux:Debian GNU/Linux': gLin, 'macos:macOS': gMac }, groupKeys: ['windows:Microsoft Windows 10 Pro', 'linux:Debian GNU/Linux', 'macos:macOS'], skipped: [] };
global.window.pkgmanagerOsPlanSel = 'windows:Microsoft Windows 10 Pro';

// ===== dropdown =====
obj.pkgOsPlanRender();
const selHtml = String(els['pkgmanagerPlanSelWrap'].innerHTML);
const opts = []; const re = /<option value="([^"]*)"[^>]*>([^<]+)<\/option>/g; let mo;
while ((mo = re.exec(selHtml)) != null) { opts.push({ key: mo[1], label: mo[2] }); }
chk('P4: 3 option nel menu a tendina', opts.length === 3);
const oWin = opts.filter(function (o) { return o.key == 'windows:Microsoft Windows 10 Pro'; })[0];
const oLin = opts.filter(function (o) { return o.key == 'linux:Debian GNU/Linux'; })[0];
const oMac = opts.filter(function (o) { return o.key == 'macos:macOS'; })[0];
chk('P4: label windows = SOLO nome OS + conteggio', oWin != null && oWin.label == 'Microsoft Windows 10 Pro — 2 macchina/e');
chk('P4: label windows SENZA service pack', oWin.label.indexOf('22H2') < 0);
chk('P4: label windows SENZA build', oWin.label.indexOf('19045') < 0 && oWin.label.indexOf('(') < 0);
chk('P4: label linux CONSERVA ver+codename (identita release)', oLin != null && oLin.label == 'Debian GNU/Linux 12 (bookworm) — 1 macchina/e');
chk('P4: label macos senza ver mutabile', oMac != null && oMac.label == 'macOS — 1 macchina/e');

// ===== hint [gruppo:] nelle righe macchine + specifiche per macchina =====
global.window.pkgmanagerOsScan = { started: Date.now() - 60000, done: true, machs: { m1: { name: 'PRO1', os: 'windows', info: ['Microsoft Windows 10 Pro', '22H2 (19045.5608)'], got: true, items: [] } } };
obj.pkgOsMachinesRender();
const mh = String(els['pkgmanagerOsMachines'].innerHTML);
chk('P4: hint gruppo = solo nome OS', mh.indexOf('[gruppo: Microsoft Windows 10 Pro]') >= 0);
chk('P4: hint gruppo SENZA SP/build', mh.indexOf('[gruppo: Microsoft Windows 10 Pro 22H2') < 0);
chk('P4: specifica per macchina (versione) resta nella riga', mh.indexOf('22H2 (19045.5608)') >= 0);

// ===== il resto non cambia: chiavi gruppo intatte, catalogo usa displayVer =====
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('P4: formula label con gate per famiglia (solo linux con ver)', /var label = g\.distro \+ \(\(g\.os != 'linux'\) \? '' :/.test(src));
chk('P4: gLbl stessa regola del menu', /gLbl = \(\(gM\.distro \|\| ''\) \+ \(\(gM\.os == 'linux'\)/.test(src));
const VER = String((JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')) || {}).version || '');
chk('P4: versione del config presente nel sorgente', (VER !== '') && (src.indexOf("return '" + VER + "'") >= 0));
console.log(FAIL ? 'P4: FAIL' : 'P4: TUTTI OK');
process.exit(FAIL);