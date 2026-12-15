// v2.16.0 — SPUNTA «bella vista» (Mauro): installazioni silent oppure in
// bella vista. Test funzionale dei QUATTRO flussi dal vero (entry-point
// client con mock window/plan/meshserver/d2runBegin, stub pkgInstallRunBegin
// perché il render usa il DOM):
//   WUA  : silent = coda senza MB ; vista = coda con size MB ; runAsUser 0 sempre
//   .msu : silent = wusa con /quiet + runAsUser 0 ; vista = SENZA /quiet + runAsUser 2
//   linux: silent = senza set -x ; vista = con set -x ; runAsUser 0 sempre
//   ISO  : silent = setup con /quiet + runAsUser 0 ; vista = SENZA /quiet + runAsUser 2
//   rifiuto agente («can't execute») -> run done + ping done al server (watch libero)
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-verbose-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };
let sentCmds = [], sentPing = [];
global.meshserver = { send: (m) => sentCmds.push(m) };
global.nodes = { m1: { _id: 'm1', conn: 1 } };
global.location = { origin: 'http://test' };
global.d2runBegin = (ids) => 'rT';
global.fetch = function (u) { sentPing.push(String(u)); return Promise.resolve({ catch: function () { } }); };
let regBegin = [];
obj.pkgInstallRunBegin = function (rid, kind, ids, machs, mode) { regBegin.push({ rid: rid, mode: mode }); };
obj.pkgOsMachGroupAutoSwitch = function () { return null; };

const gWin = function () {
    return { os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (19045)', displayVer: '22H2', storeDirName: 'os-updates-windows', machines: { m1: 'PC1' }, machNa: {}, machUpd: { m1: { missing: 1, avail: 1 } }, updates: [
        { package: 'KB5143583', realKb: null, file: 'KB5143583.msu', url: 'http://c/x.msu', size: 100, sha384: 'a'.repeat(96), inStore: true, targets: { m1: 1 } }
    ] };
};
const gLin = function () {
    return { os: 'linux', distro: 'Debian GNU/Linux', ver: '12', displayVer: '12', codename: 'bookworm', storeDirName: 'os-updates-bookworm', machines: { m1: 'DEB1' }, updates: [
        { package: 'curl', version: '1:1', file: 'curl_1_amd64.deb', url: 'http://s/curl.deb', size: 100, sha384: 'b'.repeat(96), inStore: true, targets: { m1: 1 } }
    ] };
};
const gFu = function () {
    var g = gWin();
    g.updates.push({ fu: true, package: 'UPGRADE', version: '23H2', title: 'Upgrade', file: 'win10.iso', isoDir: 'os-updates-windows', size: 5000000000, sha384: 'c'.repeat(96), inStore: true, targets: { m1: 1 } });
    return g;
};
const setWindow = function (g, os, verbose) {
    global.window = { pkgmanagerOsPlan: { groups: { 'g1': g }, groupKeys: ['g1'], skipped: [] }, pkgmanagerOsPlanSel: 'g1', pkgmanagerOsMachSel: { m1: true }, pkgmanagerToken: 'TOK', pkgmanagerInstallRuns: {}, pkgmanagerOsScan: { machs: { m1: { name: 'PC1', os: os, info: [], got: true, items: [] } } }, pkgmanagerPluginVersion: obj.pkgClientVersion() };
    if (verbose != null) { global.window.pkgmanagerOsVerbose = verbose; }
};
const rc = () => sentCmds.filter((m) => (m != null) && (m.action === 'runcommands'));
const clear = () => { sentCmds = []; sentPing = []; regBegin = []; };

// ===== WUA =====
setWindow(gWin(), 'windows', false); clear(); obj.pkgOsWuaInstall();
chk('WUA silent: runAsUser 0', rc().length === 1 && rc()[0].runAsUser === 0);
chk('WUA silent: coda SENZA MB', rc()[0].cmds.indexOf('MaxDownloadSize') < 0);
setWindow(gWin(), 'windows', true); clear(); obj.pkgOsWuaInstall();
chk('WUA vista: coda CON size MB', rc().length === 1 && rc()[0].cmds.indexOf('MaxDownloadSize') >= 0);
chk('WUA vista: runAsUser resta 0 (COM senza finestre)', rc()[0].runAsUser === 0);

// ===== .msu airgap =====
setWindow(gWin(), 'windows', false); clear(); obj.pkgOsPlanInstall();
chk('.msu silent: wusa con /quiet', rc().length === 1 && rc()[0].cmds.indexOf('/quiet /norestart') >= 0);
chk('.msu silent: runAsUser 0', rc()[0].runAsUser === 0);
chk('.msu silent: verifica DISM dello stato installato (Get-Packages)', rc()[0].cmds.indexOf('Get-Packages') >= 0);
chk('.msu silent: verifica DISM in job con tetto 30s (non blocca la run)', rc()[0].cmds.indexOf('Wait-Job $vJ -Timeout 30') >= 0);
chk('.msu silent: PROBE di raggiungibilita a inizio script', rc()[0].cmds.indexOf('$probeOk=$true') >= 0);
chk('.msu silent: PROBE fallita -> messaggio PROBLEMA DI RETE + skip', rc()[0].cmds.indexOf('PROBLEMA DI RETE') >= 0);
chk('.msu silent: download curl con tetto 600s', rc()[0].cmds.indexOf('--connect-timeout 8 --max-time 600') >= 0);
chk('.msu silent: BITS in job con tetto 120s', rc()[0].cmds.indexOf('Wait-Job $bJ -Timeout 120') >= 0);
chk('.msu silent: script MULTI-RIGA + bilanciamento (semantica PS)', (rc()[0].cmds.split('\n').length > 10) && psBalance(rc()[0].cmds));
chk('.msu silent: download curl SILENZIATO (2>$null) senza spunta', rc()[0].cmds.indexOf('-o $o $u 2>$null; if($LASTEXITCODE -eq 0)') >= 0);
chk('.msu silent: lista KB del file per il match DISM (campo k)', rc()[0].cmds.indexOf(";k='KB5143583'") >= 0);
chk('.msu silent: NESSUN tail log (solo vista)', rc()[0].cmds.indexOf('Tail 12') < 0);
setWindow(gWin(), 'windows', true); clear(); obj.pkgOsPlanInstall();
chk('.msu vista: verdetto ignoto -> launcher via FORK (finestra visibile, come 2.27)', (rc()[0].runAsUser === 2) && (rc()[0].cmds.indexOf('Start-Process powershell.exe') >= 0) && (rc()[0].cmds.indexOf('-NoExit') >= 0) && (rc()[0].cmds.indexOf('FromBase64String') >= 0));
chk('.msu vista: launcher fork bilanciato (semantica PS)', psBalance(rc()[0].cmds));
setWindow(gWin(), 'windows', true); global.window.pkgmanagerForkVerdict = { m1: 'dead' }; clear(); obj.pkgOsPlanInstall();
chk('.msu vista: verdetto fork DEAD -> launcher via ATTIVITA PIANIFICATA SYSTEM', (rc()[0].runAsUser === 0) && (rc()[0].cmds.indexOf('schtasks.exe /Create') >= 0) && (rc()[0].cmds.indexOf('/RU SYSTEM') >= 0) && (rc()[0].cmds.indexOf('dichiarata BLOCCATA') >= 0));
const psWinDec = (function () { var mB = /\$b='([A-Za-z0-9+/=]+)'/.exec(rc()[0].cmds); try { return Buffer.from(mB[1], 'base64').toString('utf8'); } catch (eB64) { return ''; } })();
chk('.msu vista: script decodificato contiene il titolo della finestra', psWinDec.indexOf('PKG Manager') >= 0);
chk('.msu vista: wusa /quiet /norestart /log ANCHE in vista (wizard SYSTEM-interattivo non completa)', (psWinDec.indexOf('/quiet /norestart /log:') >= 0) && (psWinDec.indexOf('$wsi.Arguments=$wArgs') >= 0));
chk('.msu vista: wusa via ProcessStartInfo VERBATIM (Start-Process wusa eliminato)', (psWinDec.indexOf('UseShellExecute=$false') >= 0) && (psWinDec.indexOf('WaitForExit()') >= 0) && (psWinDec.indexOf('$wArgs') >= 0));
chk('.msu vista: script decodificato ping di sessione/utente all avvio', psWinDec.indexOf('SESSIONNAME') >= 0);
chk('.msu vista: script decodificato tail del log wusa nel pannello', psWinDec.indexOf('Tail 60') >= 0);
chk('.msu vista: script decodificato DISM verifica con tetto 30s', psWinDec.indexOf('Wait-Job $vJ -Timeout 30') >= 0);
chk('.msu vista: script decodificato marker finale', psWinDec.indexOf('__pkgmInstallDone') >= 0);
function psBalance(src) {
  let inQ = false, cb = 0, cp = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQ) { if (ch === String.fromCharCode(39)) { if (src[i+1] === String.fromCharCode(39)) { i++; } else { inQ = false; } } continue; }
    if (ch === String.fromCharCode(39)) { inQ = true; continue; }
    if (ch === '{') cb++; if (ch === '}') cb--; if (ch === '(') cp++; if (ch === ')') cp--;
  }
  return (cb === 0) && (cp === 0) && (inQ === false);
}
chk('.msu vista: script decodificato MULTI-RIGA (blocchi su righe vere)', psWinDec.split('\n').length > 10);
chk('.msu vista: bilanciamento graffe/parentesi (semantica PS) su script finestra', psBalance(psWinDec));

// ===== v2.29.1: filtro install — target + spunta manuale =====
(function () {
  var g = gWin();
  g.updates = [
    { package: 'KB5066791', file: 'KB5066791.msu', sha384: 'a'.repeat(96), inStore: true, targets: { m1: 1 }, title: 'CU gratuito' },
    { package: 'KB5143583', file: 'KB5143583.msu', sha384: 'b'.repeat(96), inStore: true, targets: {}, esu: true, title: 'ESU' }
  ];
  setWindow(g, 'windows', false); clear(); obj.pkgOsPlanInstall();
  var c = rc()[0].cmds;
  chk('install: include il target KB5066791', c.indexOf("n='KB5066791.msu'") >= 0);
  chk('install: file ESU in store non spuntato NON parte', c.indexOf("n='KB5143583.msu'") < 0);
  global.window.pkgmanagerOsSelPkg = { 'os-updates-windows/KB5143583.msu': true };
  clear(); obj.pkgOsPlanInstall();
  c = rc()[0].cmds;
  chk('install: riga ESU spuntata a mano -> parte', c.indexOf("n='KB5143583.msu'") >= 0);
})();

// ===== linux =====
setWindow(gLin(), 'linux', false); clear(); obj.pkgOsPlanInstall();
chk('linux silent: senza set -x, runAsUser 0', rc().length === 1 && rc()[0].cmds.indexOf('set -x;') < 0 && rc()[0].runAsUser === 0);
setWindow(gLin(), 'linux', true); clear(); obj.pkgOsPlanInstall();
chk('linux vista: con set -x (output completo)', rc().length === 1 && rc()[0].cmds.indexOf('set -x;') === 0);
chk('linux vista: runAsUser resta 0 (sudo -n da agente)', rc()[0].runAsUser === 0);

// ===== ISO =====
setWindow(gFu(), 'windows', false); clear(); obj.pkgOsFuInstall();
chk('ISO silent: setup con /quiet, runAsUser 0', rc().length === 1 && rc()[0].cmds.indexOf("/auto upgrade /quiet /noreboot") >= 0 && rc()[0].runAsUser === 0);
setWindow(gFu(), 'windows', true); clear(); obj.pkgOsFuInstall();
chk('ISO vista: setup SENZA /quiet (wizard visibile) nello script del runcommand', (rc().length === 1) && (rc()[0].cmds.indexOf('/quiet') < 0) && (rc()[0].cmds.indexOf('/auto upgrade /noreboot') >= 0));
chk('ISO vista: script bilanciato (semantica PS)', psBalance(rc()[0].cmds));
chk('ISO vista: verdetto ignoto -> runcommand via FORK (wizard visibile, come 2.27)', (rc()[0].runAsUser === 2) && (rc()[0].timeout === 14400) && (rc()[0].cmds.indexOf('schtasks') < 0));
setWindow(gFu(), 'windows', true); global.window.pkgmanagerForkVerdict = { m1: 'dead' }; clear(); obj.pkgOsFuInstall();
chk('ISO vista: verdetto fork DEAD -> launcher via ATTIVITA PIANIFICATA SYSTEM', (rc()[0].runAsUser === 0) && (rc()[0].cmds.indexOf('schtasks.exe /Create') >= 0) && (rc()[0].cmds.indexOf('FromBase64String') >= 0));

// ===== v2.31.0: scansione WUA offline (wsusscn2.cab) =====
setWindow(gWin(), 'windows', false); clear();
global.window.pkgmanagerOsScan.machs.m1.os = 'windows';
obj.pkgOsWuScan();
chk('WUA scan: click -> richiesta wuscab al server', sentCmds.some((m) => (m != null) && (m.pluginaction === 'wuscab')));
clear(); obj.pkgOsWuCab({}, { state: 'ready', size: 705496632 });
var rcw = rc()[0];
chk('WUA scan: runcommands type 2, runAsUser 0, timeout 3600', (rcw != null) && (rcw.type === 2) && (rcw.runAsUser === 0) && (rcw.timeout === 3600));
chk('WUA scan: script AddScanPackageService + ServerSelection=3 + Search IsInstalled=0', (rcw != null) && (rcw.cmds.indexOf('AddScanPackageService') >= 0) && (rcw.cmds.indexOf('$se.ServerSelection=3') >= 0) && (rcw.cmds.indexOf("$se.Search('IsInstalled=0')") >= 0));
chk('WUA scan: script stampa __wumiss e __wumissdone', (rcw != null) && (rcw.cmds.indexOf('__wumiss:') >= 0) && (rcw.cmds.indexOf('__wumissdone:') >= 0));
chk('WUA scan: cab scaricato dallo store se manca/size diversa', (rcw != null) && (rcw.cmds.indexOf("$env:TEMP 'wsusscn2.cab'") >= 0) && (rcw.cmds.indexOf('705496632') >= 0));
obj.pkgD2Receive({ responseid: rcw.responseid, nodeid: 'm1', result: '__wumiss:KB5066791|2025-10 Cumulative Update\r\n__wumissdone:1' });
obj.pkgOsWuScanPoll();
chk('WUA scan: verdetto nel run base (wuMissing KB5066791)', (global.window.pkgmanagerOsScan.machs.m1.wuMissing || []).length === 1 && global.window.pkgmanagerOsScan.machs.m1.wuMissing[0].kb === 'KB5066791');
chk('WUA scan: piano ricalcolato col verdetto', sentCmds.some((m) => (m != null) && (m.pluginaction === 'osplan')));

// ===== rifiuto agente -> run chiusa + ping done (watch libero) =====
setWindow(gWin(), 'windows', true); clear();
obj.pkgInstallRunBegin('rT', 'Windows', ['m1'], { m1: 'PC1' }, 'wua');
const ir = global.window.pkgmanagerInstallRuns['rT'] = { rid: 'rT', machs: {}, meta: null };
ir.machs['m1'] = { seq: 0, lines: [], done: false };
obj.pkgD2Receive({ responseid: 'rT', nodeid: 'm1', result: "Run commands can't execute, no user session is available." });
chk('rifiuto agente: run chiusa nel pannello', ir.machs['m1'].done === true);
chk('rifiuto agente: ping done al server (watch rilasciato)', sentPing.some((u) => u.indexOf('op=instprog&rid=rT') >= 0 && u.indexOf('m=PC1') >= 0 && u.indexOf('l=__pkgmInstallDone') >= 0));

// ===== toggle + sorgente =====
obj.pkgOsVerboseToggle({ checked: true });
chk('toggle ON: window flag true', global.window.pkgmanagerOsVerbose === true);
obj.pkgOsVerboseToggle({ checked: false });
chk('toggle OFF: window flag false (default sicuro)', global.window.pkgmanagerOsVerbose === false);
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('S281: assegnazione store linux PRIMA del continue (bug resolute)', src.indexOf("if (grp.os == 'linux') { grp.storeDirName = 'os-updates-' + String(grp.codename || 'linux'); }") < src.indexOf("if (grp.storeDirName == null) { continue; } // v2.2.10"));
chk('S281: paracadute storeDirName nel loop download osfetch', src.indexOf('store non configurato per questo gruppo') >= 0);
chk('S282: osfetch summary con DETTAGLIO saltati in chat', src.indexOf("skipDetail = ' DETTAGLIO: '") >= 0);
chk('S283: stato download persistente (handler osfetchstate + fetchState)', (src.indexOf("pluginaction == 'osfetchstate'") >= 0) && (src.indexOf('obj.fetchState = { running: true') >= 0) && (src.indexOf('obj.pkgOsFetchState = function') >= 0));
chk('S: checkbox nel render (pkgmanagerOsVerboseBox)', src.indexOf('pkgmanagerOsVerboseBox') >= 0);
chk('S: box ripristina lo stato (checked dal flag)', src.indexOf("(window.pkgmanagerOsVerbose === true) ? ' checked' : ''") >= 0);
chk('S: exports I5 (pkgOsVerboseToggle)', obj.exports.indexOf('pkgOsVerboseToggle') >= 0);
chk('S: diag usa asU adattivo (fork viva = 2, morta/ignota = 0)', (src.indexOf('var asU = (isE ? 2 : ((runL.forkAlive === true) ? 2 : 0));') >= 0) && (src.indexOf('runAsUser: asU') >= 0));
chk('S: tail wusa in UTF-16 + filtro stampabili', (src.indexOf('-Encoding Unicode') >= 0) && (src.indexOf("[^\\\\x20-\\\\x7E]") >= 0));
chk('S: DISM fallback su wusa 0x80240020 (bypass WU)', ((src.split('DISM /Add-Package').length - 1) >= 1) && (src.indexOf('-2145124320') >= 0));
chk('S: installazione sceglie la via col VERDETTO fork (fiI/fiF)', (src.indexOf("window.pkgmanagerForkVerdict[picked[fiI]] === 'dead'") >= 0) && (src.indexOf("window.pkgmanagerForkVerdict[picked[fiF]] === 'dead'") >= 0) && (src.indexOf("window.pkgmanagerForkVerdict[message.nodeid] = 'alive'") >= 0) && (src.indexOf('cmds: launcher, runAsUser: 0') >= 0) && (src.indexOf('cmds: ps, runAsUser: 0, reply: true, responseid: responseid, timeout: 1800') >= 0));
chk('S: ordine adattivo della scaletta (E primo in vista, ultimo in silent)', (src.indexOf('order: ordD') >= 0) && (src.indexOf('[4, 0, 1, 2, 3]') >= 0) && (src.indexOf('[0, 1, 2, 3, 4]') >= 0));
chk('S: niente schtasks nella DIAGNOSI (la finestra della diag torna naturale via fork)', src.indexOf('FINESTRA DIAGNOSTICA') < 0);
chk('S: installazione in vista = finestra CON -NoExit (resta aperta)', src.indexOf("Bypass -NoExit -File '+$f") >= 0);
chk('S: 0x80240020 nella mappa dei verdetti con rimedio esplicito', src.indexOf('INSTALLAZIONE NON CONSENTITA: riavvio in sospeso o Windows Update occupato') >= 0);
chk('S: pre-check riavvio in sospeso (3 chiavi) prima dei .msu', (src.indexOf('WindowsUpdate\\\\Auto Update\\\\RebootRequired') >= 0) && (src.indexOf('Component Based Servicing\\\\RebootPending') >= 0) && (src.indexOf('PendingFileRenameOperations') >= 0) && (src.indexOf('RIAVVIO IN SOSPESO su questa macchina') >= 0));
chk('S: diag PASSO E con tetto 20s/25s dichiarati', (src.indexOf('timeout: (isE ? 20 : 90)') >= 0) && (src.indexOf("(isE ? '25' : '45')") >= 0) && (src.indexOf('FORK USER-ONLY BLOCCATA') >= 0));
chk('S: versione coerente', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));
console.log(FAIL ? 'VERBOSE: FAIL' : 'VERBOSE: TUTTI OK');
process.exit(FAIL);