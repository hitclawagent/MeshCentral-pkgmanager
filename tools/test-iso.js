// v2.17.0 — BUG di Mauro: «non viene rilevata la iso di windows 10 22H2».
// A) firma «w10» riconosciuta (prima W10_22H2.iso NON matchava)
// B) .iso cercata in OGNI sub-cartella dello store (prima: solo store/ e os-updates-windows/)
// C) ISO presente ma nome non riconosciuto -> DIAGNOSI esplicita nel piano + nel box UI
// D) file piccoli (<100MB) scartati; dir relativa reale (store/mie-iso/x.iso -> 'mie-iso')
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-iso-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };
const mkIso = function (rel, mb) {
    var full = path.join(obj.storePath, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, Buffer.alloc(1));
    fs.truncateSync(full, (mb || 150) * 1024 * 1024); // sparse: 1 blocco reale, lunghezza logica grande
};
const rmIso = function (rel) { try { fs.unlinkSync(path.join(obj.storePath, rel)); } catch (e) { } };
const cleanStore = function () {
    try { fs.rmSync(obj.storePath, { recursive: true, force: true }); } catch (e) { }
    fs.mkdirSync(obj.storePath, { recursive: true });
};

// A: firma w10
cleanStore();
mkIso('os-updates-windows/W10_22H2_Italian_x64.iso');
var fA = obj.osIsoFind('10');
chk('A: W10_22H2_Italian_x64.iso RICONOSCIUTA (firma w10, prima falliva)', (fA != null) && (fA.name === 'W10_22H2_Italian_x64.iso') && (fA.dir === 'os-updates-windows') && ((fA.sha384 || '').length === 96));
chk('A: la ISO e\' raggiungibile dal client (p=os-updates-windows/)', fA != null && fA.dir === 'os-updates-windows');

// B: sub-cartella arbitraria
cleanStore();
mkIso('mie-iso/win10_22h2.iso');
var fB = obj.osIsoFind('10');
chk('B: .iso in store/mie-iso/ TROVATA (prima spariva)', (fB != null) && (fB.dir === 'mie-iso') && (fB.name === 'win10_22h2.iso'));

// C: nome non riconosciuto -> osIsoList + isoHint nel piano
cleanStore();
mkIso('mie-iso/22H2-x64-Italiano.iso');
chk('C: osIsoFind NON matcha il nome strano', obj.osIsoFind('10') == null);
var listC = obj.osIsoList();
chk('C: osIsoList elenca il .iso presente (dir relativa reale)', (listC.length === 1) && (listC[0].dir === 'mie-iso') && (listC[0].name === '22H2-x64-Italiano.iso'));
var gC = { os: 'windows', distro: 'Microsoft Windows 10 Pro for Workstations', machines: { m1: 'WS-1909' }, machVer: { m1: '1909' }, updates: [] };
obj.osFuCompute(gC);
var fuC = gC.updates.filter(function (u) { return u.fu === true; })[0];
chk('C: riga UPGRADE creata anche senza ISO (target 1909)', (fuC != null) && (fuC.inStore === false));
chk('C: isoHint nomina il file esatto da rinominare', (fuC != null) && (String(fuC.isoHint).indexOf('mie-iso/22H2-x64-Italiano.iso') >= 0));

// D: file piccoli scartati
cleanStore();
mkIso('small.iso', 50);
chk('D: file .iso < 100 MB scartato', (obj.osIsoFind('10') == null) && (obj.osIsoList().length === 0));

// E: ISO buona -> riga UPGRADE con inStore true
cleanStore();
mkIso('os-updates-windows/win10.iso');
var gE = { os: 'windows', distro: 'Microsoft Windows 10 Pro for Workstations', machines: { m1: 'WS-1909' }, machVer: { m1: '1909' }, updates: [] };
obj.osFuCompute(gE);
var fuE = gE.updates.filter(function (u) { return u.fu === true; })[0];
chk('E: win10.iso -> riga UPGRADE inStore (pronta all install)', (fuE != null) && (fuE.inStore === true) && (fuE.file === 'win10.iso') && (fuE.isoDir === 'os-updates-windows') && (fuE.isoHint == null));
chk('E: gruppo gia\' 22H2: NESSUN upgrade (by design, per lui l ISO serve alla 1909)', (function () { var g = { os: 'windows', distro: 'Microsoft Windows 10 Pro', machines: { m2: 'PC-22H2' }, machVer: { m2: '22H2' }, updates: [] }; obj.osFuCompute(g); return g.updates.length === 0; })());

// Render: box DIAGNOSI quando isoHint, box ISO quando inStore
const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };
global.window = { pkgmanagerOsPlan: null, pkgmanagerOsPlanSel: 'g1', pkgmanagerInstallRuns: {}, pkgmanagerOsMachSel: {}, pkgmanagerOsSelPkg: {}, pkgmanagerPluginVersion: obj.pkgClientVersion() };
const fuWithHint = { fu: true, package: 'UPGRADE', version: '22H2', title: 'Upgrade', file: null, isoDir: 'os-updates-windows', size: 0, sha384: null, inStore: false, isoHint: 'mie-iso/22H2-x64-Italiano.iso', targets: { m1: 1 } };
global.window.pkgmanagerOsPlan = { groups: { 'g1': { os: 'windows', distro: 'Microsoft Windows 10 Pro for Workstations', machines: { m1: 'WS' }, updates: [fuWithHint] } }, groupKeys: ['g1'], skipped: [] };
obj.pkgOsPkgsRender();
var mh = String(els['pkgmanagerOsPkgs'] != null ? els['pkgmanagerOsPkgs'].innerHTML : JSON.stringify(els));
chk('R: box DIAGNOSI con il nome del file da rinominare', mh.indexOf('22H2-x64-Italiano.iso') >= 0 && mh.indexOf('DIAGNOSI') >= 0);
const fuOk = { fu: true, package: 'UPGRADE', version: '22H2', title: 'Upgrade', file: 'win10.iso', isoDir: 'os-updates-windows', size: 5500000000, sha384: 'a'.repeat(96), inStore: true, isoHint: null, targets: { m1: 1 } };
global.window.pkgmanagerOsPlan.groups['g1'].updates = [fuOk];
obj.pkgOsPkgsRender();
mh = String(els['pkgmanagerOsPkgs'] != null ? els['pkgmanagerOsPkgs'].innerHTML : JSON.stringify(els));
chk('R: box ISO in store quando riconosciuta', mh.indexOf('ISO in store') >= 0 && mh.indexOf('win10.iso') >= 0);

// Sorgente: firma w10 + osIsoDirs + osIsoList + exports no-op
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('S: firma regex con w10', src.indexOf("(win(?:dows)?|w)[\\\\s_.\\\\-]*") >= 0);
chk('S: osIsoDirs + osIsoList presenti', (src.indexOf('obj.osIsoDirs = function') >= 0) && (src.indexOf('obj.osIsoList = function') >= 0));
chk('S: versione coerente', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));
console.log(FAIL ? 'ISO: FAIL' : 'ISO: TUTTI OK');
process.exit(FAIL);