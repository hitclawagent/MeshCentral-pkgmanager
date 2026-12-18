// v2.12.0 — PUNTO 3 (Mauro): upgrade di sistema OFFLINE da ISO.
// T1: server — osFuCompute (riga UPGRADE solo dove serve) + osIsoFind
//     (dir RELATIVA, size gate >100MB, sha384 VERO) su store reale su disco.
// T2: client — pkgOsPkgsRender REALE (mock DOM): box UPGRADE separato con
//     bottone pkgOsFuInstall quando l'ISO c'e', avviso quando manca; le
//     righe fu NON entrano nelle checkbox del piano (niente download .msu).
// T3: client — pkgOsFuInstall REALE (entry del bottone): gating (no fu, ISO
//     assente, nessuna selezionata) e, con target selezionata e online,
//     runcommands con setup.exe /auto upgrade + Mount-DiskImage + sha384;
//     pkgOsPlanInstall NON tocca l'ISO (le fu non passano da wusa); export.
const fs = require('fs'), path = require('path'), osm = require('os'), crypto = require('crypto');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p3-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

// store REALE su disco (percorsi del plugin)
const storePath = path.join(tmp, 'plugins', 'pkgmanager', 'store');
fs.mkdirSync(path.join(storePath, 'os-updates-windows'), { recursive: true });

// ================= T1: SERVER =================
const grp1909 = { os: 'windows', distro: 'Microsoft Windows 10 Pro for Workstations', displayVer: '1909', ver: '1909', storeDirName: 'os-updates-windows-1909', machines: { m1: 'WS1909' }, machVer: { m1: '1909' }, updates: [] };
const grp22h2 = { os: 'windows', distro: 'Microsoft Windows 10 Pro', displayVer: '22H2', ver: '22H2', storeDirName: 'os-updates-windows-22h2', machines: { m2: 'PRO22H2', m3: 'PRO22H2b' }, machVer: { m2: '22H2', m3: '22H2' }, updates: [] };
const grpSrv = { os: 'windows', distro: 'Microsoft Windows Server 2019', displayVer: '1809', ver: '1809', machines: { m4: 'SRV' }, machVer: { m4: '1809' }, updates: [] };
obj.osFuCompute(grp22h2);
chk('T1: 22H2 (ultima release) -> NESSUNA riga upgrade', grp22h2.updates.length === 0);
obj.osFuCompute(grpSrv);
chk('T1: Windows Server -> NESSUNA riga upgrade', grpSrv.updates.length === 0);
obj.osFuCompute(grp1909);
chk('T1: 1909 -> 1 riga UPGRADE', grp1909.updates.length === 1 && grp1909.updates[0].fu === true);
const r0 = grp1909.updates[0];
chk('T1: target = Windows 10 22H2 (finale famiglia)', r0.version === '22H2');
chk('T1: targets = solo la macchina 1909', Object.keys(r0.targets).length === 1 && r0.targets.m1 === 1);
chk('T1: ISO assente dallo store -> inStore=false, file=null', r0.inStore === false && r0.file == null && r0.sha384 == null);
chk('T1: riga UPGRADE con titolo esplicito in-place', String(r0.title || '').indexOf('in-place') >= 0);

// ISO VERA nel subdir (>100MB richiesto dal gate) — sha384 calcolato dal plugin
const isoName = 'Win10_22H2_Business_x64_Italian.iso';
const isoBuf = Buffer.alloc(105 * 1024 * 1024, 7);
fs.writeFileSync(path.join(storePath, 'os-updates-windows', isoName), isoBuf);
const grpA = JSON.parse(JSON.stringify(grp1909)); grpA.updates = [];
obj.osFuCompute(grpA);
const rA = grpA.updates[0];
chk('T1: ISO trovata -> inStore=true + nome file', rA.inStore === true && rA.file === isoName);
chk('T1: dir RELATIVA = os-updates-windows (p=<dir>/ client)', rA.isoDir === 'os-updates-windows');
chk('T1: size VERA dal disco', rA.size === isoBuf.length);
chk('T1: sha384 VERO (ricalcolo indipendente)', rA.sha384 === crypto.createHash('sha384').update(isoBuf).digest('hex'));

// ISO nella RADICE dello store -> dir vuota (p= senza dir)
fs.writeFileSync(path.join(storePath, 'win10_22h2_test.iso'), isoBuf);
const grpB = JSON.parse(JSON.stringify(grp1909)); grpB.updates = [];
obj.osFuCompute(grpB);
chk('T1: ISO in RADICE store -> dir = "" e nome preso', grpB.updates[0].isoDir === '' && grpB.updates[0].file === 'win10_22h2_test.iso');

// ISO microscopica (<100MB) NON conta (gate anti-file-finto)
fs.writeFileSync(path.join(storePath, 'os-updates-windows', 'win10_fake_small.iso'), Buffer.alloc(1024));
const grpC = JSON.parse(JSON.stringify(grp1909)); grpC.updates = [];
obj.osFuCompute(grpC);
chk('T1: ISO <100MB ignorata (gate size)', grpC.updates[0].file !== 'win10_fake_small.iso');

// ================= T2: RENDER (mock DOM minimale) =================
const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.window = { pkgmanagerOsPlan: null, pkgmanagerOsPlanSel: null, pkgmanagerOsSelPkg: {}, pkgmanagerPluginVersion: obj.pkgClientVersion(), pkgmanagerInstallRuns: {}, pkgmanagerToken: 'TOK', pkgmanagerOsMachSel: {} };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };
const msuRow = { package: 'KB5005412', version: '1909', title: '2021-08 SSU 1909 x64', file: 'windows10.0-kb5005412-x64_f18f14f5a2e21a64.msu', size: 5 * 1024 * 1024, sha384: 'a'.repeat(96), inStore: true, targets: { m1: 1 } };
const fuOk = { fu: true, package: 'UPGRADE', version: '22H2', title: 'Upgrade di sistema: Microsoft Windows 10 Pro for Workstations → Windows 10 22H2 (in-place da ISO, riavvio manuale)', file: isoName, isoDir: 'os-updates-windows', size: isoBuf.length, sha384: crypto.createHash('sha384').update(isoBuf).digest('hex'), inStore: true, targets: { m1: 1 } };
global.window.pkgmanagerOsPlan = { groups: { k1909: { os: 'windows', distro: grp1909.distro, displayVer: '1909', ver: '1909', storeDirName: 'os-updates-windows-1909', machines: { m1: 'WS1909' }, updates: [msuRow, fuOk] } }, groupKeys: ['k1909'], skipped: [] };
global.window.pkgmanagerOsPlanSel = 'k1909';
obj.pkgOsPkgsRender();
const html = String(els['pkgmanagerOsPkgs'].innerHTML);
chk('T2: box UPGRADE DI SISTEMA renderizzato', html.indexOf('UPGRADE DI SISTEMA (offline)') >= 0);
chk('T2: bottone «Installa upgrade offline (ISO)» presente', html.indexOf('pkgOsFuInstall') >= 0 && html.indexOf('Installa upgrade offline (ISO)') >= 0);
chk('T2: nome ISO visibile nel box', html.indexOf(isoName) >= 0);
chk('T2: la riga fu NON sta tra le checkbox del piano', (global.window.pkgmanagerOsPkgsRows || []).length === 1 && global.window.pkgmanagerOsPkgsRows[0].name === 'KB5005412');
chk('T2: ISO assente -> avviso con percorso atteso', (function () { const f2 = JSON.parse(JSON.stringify(fuOk)); f2.inStore = false; f2.file = null; const g = JSON.parse(JSON.stringify(global.window.pkgmanagerOsPlan.groups.k1909)); g.updates = [f2]; global.window.pkgmanagerOsPlan.groups.k1909 = g; obj.pkgOsPkgsRender(); const h2 = String(els['pkgmanagerOsPkgs'].innerHTML); global.window.pkgmanagerOsPlan.groups.k1909.updates = [msuRow, fuOk]; return h2.indexOf('ISO assente') >= 0 && h2.indexOf('store/os-updates-windows/') >= 0; })());

// ================= T3: ENTRY REALE pkgOsFuInstall + esclusione wusa =================
global.location = { origin: 'https://mc.example' };
global.nodes = { m1: { _id: 'm1', conn: 1 }, m9: { _id: 'm9', conn: 1 } };
const sent = [];
global.meshserver = { send: function (x) { sent.push(x); } };
let msgs = [];
const msg0 = obj.pkgMsg; obj.pkgMsg = function (m) { msgs.push(String(m)); };
let scans = 0;
const scan0 = obj.pkgOsScan; obj.pkgOsScan = function () { scans++; };

// gruppo senza riga fu (22H2) -> rifiuto
global.window.pkgmanagerOsPlanSel = null; global.window.pkgmanagerOsPlan = { groups: { k22: grp22h2 }, groupKeys: ['k22'] }; global.window.pkgmanagerOsPlanSel = 'k22';
sent.length = 0; obj.pkgOsFuInstall();
chk('T3: gruppo senza upgrade -> nessun comando', sent.length === 0 && msgs.length >= 1 && msgs[msgs.length - 1].indexOf('Nessun upgrade') >= 0);

// gruppo 1909: ISO NON in store -> rifiuto con percorso
const fuNoIso = JSON.parse(JSON.stringify(fuOk)); fuNoIso.inStore = false; fuNoIso.file = null; fuNoIso.sha384 = null;
global.window.pkgmanagerOsPlan = { groups: { k1909: { os: 'windows', distro: grp1909.distro, displayVer: '1909', ver: '1909', storeDirName: 'os-updates-windows-1909', machines: { m1: 'WS1909' }, updates: [fuNoIso] } }, groupKeys: ['k1909'] };
global.window.pkgmanagerOsPlanSel = 'k1909'; sent.length = 0; msgs = [];
obj.pkgOsFuInstall();
chk('T3: ISO assente -> rifiuto con percorso store', sent.length === 0 && msgs.length >= 1 && msgs[msgs.length - 1].indexOf('store/os-updates-windows/') >= 0);

// ISO ok ma nessuna macchina spuntata -> rifiuto
global.window.pkgmanagerOsPlan.groups.k1909.updates = [fuOk]; global.window.pkgmanagerOsMachSel = {};
sent.length = 0; msgs = [];
obj.pkgOsFuInstall();
chk('T3: nessuna macchina spuntata -> rifiuto', sent.length === 0 && msgs[msgs.length - 1].indexOf('Nessuna macchina target') >= 0);

// selezionata e online -> runcommands vero
global.window.pkgmanagerOsMachSel = { m1: true };
sent.length = 0; msgs = [];
obj.pkgOsFuInstall();
const rc = sent.filter(function (x2) { return (x2 != null) && (x2.action === 'runcommands'); });
chk('T3: runcommands emesso (1)', rc.length === 1);
const c3 = rc[0];
chk('T3: nodeids = [m1], type 2 PowerShell, timeout 4h', c3.nodeids.join(',') === 'm1' && c3.type === 2 && c3.timeout === 14400);
const ps3 = String(c3.cmds);
chk('T3: setup.exe /auto upgrade con flag ufficiali + airgap', ps3.indexOf("'/auto upgrade /quiet /noreboot /eula accept /dynamicupdate disable'") >= 0);
chk('T3: montaggio Mount-DiskImage + Get-Volume', ps3.indexOf('Mount-DiskImage') >= 0 && ps3.indexOf('Get-Volume -DiskImage') >= 0);
chk('T3: NESSUN commento // nello script PS generato (v2.38.4)', ps3.split('\n').every(function (l) { return l.trim().indexOf('//') !== 0; }));
chk('T3: base con p=os-updates-windows%2F (dir ISO)', ps3.indexOf("'https://mc.example/pkgstore.ashx?t=TOK&p=os-updates-windows%2F'") >= 0);
chk('T3: ISO nello script, VERIFICA IMPRONTA RIMOSSA (v2.38.2: ISO vecchia/nuova accettata, sha384 solo informativo)', ps3.indexOf("$iso='" + isoName + "'") >= 0 && ps3.indexOf("$sha='") < 0 && ps3.indexOf('sha384 non corrisponde') < 0);
chk('T3: ping instprog con rid della run', ps3.indexOf('op=instprog') >= 0 && ps3.indexOf("rid='+[uri]::EscapeDataString($rid)") >= 0);
chk('T3: marker __pkgmInstallDone sempre emesso', ps3.indexOf("'__pkgmInstallDone'") >= 0);
chk('T3: run registrata mode fu + Windows', (function () { const rr = global.window.pkgmanagerInstallRuns[c3.responseid]; return (rr != null) && (rr.mode === 'fu') && (rr.kind === 'Windows') && (rr.machs.m1 != null); })());

// pkgOsPlanInstall: la ISO NON entra nel flusso .msu (wusa) — solo i .msu veri
global.window.pkgmanagerOsPlan.groups.k1909.updates = [msuRow, fuOk]; // .msu VERO + riga fu
sent.length = 0; msgs = [];
obj.pkgOsPlanInstall();
const rcI = sent.filter(function (x3) { return (x3 != null) && (x3.action === 'runcommands'); });
chk('T3: pkgOsPlanInstall emette runcommands', rcI.length === 1);
const psI = String(rcI[0].cmds);
chk('T3: l ISO NON passa da wusa', psI.indexOf(isoName) < 0 && psI.indexOf('setup.exe') < 0);
chk('T3: il .msu invece sì (KB5005412 via wusa /quiet /norestart)', psI.indexOf('wusa.exe') >= 0 && psI.indexOf(msuRow.file) >= 0);

// export + niente auto-scan
obj.pkgMsg = msg0; obj.pkgOsScan = scan0;
chk('T3: pkgOsFuInstall negli exports', obj.exports.indexOf('pkgOsFuInstall') >= 0);
chk('T3: NESSUNA scansione automatica partita', scans === 0);
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('T3: osfetch server salta le righe fu', /var u2p = grp2\.updates\[ui2\]; if \(u2p\.fu === true\) \{ continue; \}/.test(src));
chk('T3: versione coerente col codice', src.indexOf("return '" + obj.pkgClientVersion() + "'") >= 0);
console.log(FAIL ? 'P3: FAIL' : 'P3: TUTTI OK');
process.exit(FAIL);