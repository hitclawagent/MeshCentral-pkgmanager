// v2.20.0 — «Diagnostica macchina»: runcommand minima che risponde in CHAT
// (prefix pkgm-diag-). Test: selezione 1 macchina, runAsUser coerente con la
// spunta (2 vista / 0 silent), script con i controlli chiave, result -> pkgMsg.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-diag-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };
const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.EscapeHtml = function (x) { return String(x == null ? '' : x); };
global.pluginHandler = { pkgmanager: obj };
let sentCmds = [];
global.meshserver = { send: (m) => sentCmds.push(m) };
global.nodes = { m1: { _id: 'm1', conn: 1 }, m2: { _id: 'm2', conn: 1 } };
global.location = { origin: 'http://test' };
global.window = { pkgmanagerOsScan: { machs: { m1: { name: 'VBS-101', os: 'windows', got: true, info: [], items: [] }, m2: { name: 'VBS-102', os: 'windows', got: true, info: [], items: [] } } }, pkgmanagerOsMachSel: { m1: true, m2: true }, pkgmanagerPluginVersion: obj.pkgClientVersion() };

obj.pkgOsDiagnose();
chk('D: UNA sola macchina (la prima spuntata), non tutte', (sentCmds.length === 1) && (sentCmds[0].nodeids.length === 1) && (sentCmds[0].nodeids[0] === 'm1'));
chk('D: responseid con prefix pkgm-diag-', (sentCmds[0].responseid || '').indexOf('pkgm-diag-') === 0);
chk('D: scheda mostra IN ATTESA subito dopo l avvio', (global.window.pkgmanagerDiagLog != null) && (global.window.pkgmanagerDiagLog[0].text.indexOf('IN ATTESA') >= 0) && (els['pkgmanagerOsDiag'].innerHTML.indexOf('IN ATTESA') >= 0));
chk('D: vista? nessuna spunta -> runAsUser 0 (come silent)', sentCmds[0].runAsUser === 0);
chk('D: script con i controlli chiave (sessione, curl, wusa, DISM, GUI)', ['SESSIONE', 'CURL.EXE', 'WUSA PRESENTE', 'DISM: OK', 'TEST LANCIO GUI'].every((k) => sentCmds[0].cmds.indexOf(k) >= 0));
chk('D: nessun watchAdd/instprogbegin (la diagnosi non tocca il registro)', sentCmds.every((m) => m.pluginaction !== 'instprogbegin'));
chk('D: PS 5.1-safe (nessun ternario !=null nello script generato)', sentCmds[0].cmds.indexOf('!=null') < 0);
chk('D: PS 5.1-safe (nessun ternario )?\' nello script generato)', sentCmds[0].cmds.indexOf(")?'" ) < 0);
chk('D: DISM limitato a 25s (job, non blocca il canale)', sentCmds[0].cmds.indexOf('Wait-Job $dJ -Timeout 25') >= 0);
chk('D: durata stampata in FINE DIAGNOSI', sentCmds[0].cmds.indexOf('FINE DIAGNOSI — durata ') >= 0);

global.window.pkgmanagerOsVerbose = true; sentCmds = [];
global.window.pkgmanagerDiagLog = []; // reset: conto le voci di QUESTA diagnosi
obj.pkgOsDiagnose();
chk('D: con spunta -> runAsUser 2 (stesso percorso di Bella vista)', sentCmds[0].runAsUser === 2);

// result in CHAT (pkgD2Receive con prefix pkgm-diag-)
let msgs = [];
const oldMsg = obj.pkgMsg;
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'CANALE: runcommands arrivato\nSESSIONE: Console — UTENTE: LAB\\admin' });
obj.pkgMsg = oldMsg;
chk('D: result diagnostico mostrato in chat con sessione/utente', msgs.some((m) => m.indexOf('DIAGNOSI') === 0 && m.indexOf('SESSIONE: Console') >= 0 && m.indexOf('LAB\\admin') >= 0));
chk('D: scheda Diagnostica popolata (log last-10, monospace)', (function () {
    var elD = els['pkgmanagerOsDiag'];
    if ((elD == null) || (elD.innerHTML.length == 0)) { return false; }
    var ok = (elD.innerHTML.indexOf('SESSIONE: Console') >= 0) && (elD.innerHTML.indexOf('VBS-101') >= 0);
    return ok;
})());
chk('D: log memorizzato in window (IN ATTESA + risposta = 2 voci)', (global.window.pkgmanagerDiagLog != null) && (global.window.pkgmanagerDiagLog.length === 2));
obj.pkgD2RenderCheck = els['pkgmanagerOsDiag'].innerHTML;
obj.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'SECONDA diagnosi' });
chk('D: due diagnosi (attesa+risposta = 3 voci) -> la risposta piu recente sopra la prima', (global.window.pkgmanagerDiagLog.length === 3) && (els['pkgmanagerOsDiag'].innerHTML.indexOf('SECONDA diagnosi') < els['pkgmanagerOsDiag'].innerHTML.indexOf('CANALE: runcommands')));
chk('D: result NON-diag NON va in chat (nessuno spam)', (function () { msgs = []; obj.pkgMsg = function (m) { msgs.push(String(m)); }; obj.pkgD2Receive({ responseid: 'rX', nodeid: 'm1', result: 'test' }); obj.pkgMsg = oldMsg; return msgs.length === 0; })());

const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('S: bottone Diagnostica macchina nel render', src.indexOf('Diagnostica macchina') >= 0);
chk('S: exports I5 (pkgOsDiagnose)', obj.exports.indexOf('pkgOsDiagnose') >= 0);
chk('S: versione coerente', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));
console.log(FAIL ? 'DIAG: FAIL' : 'DIAG: TUTTI OK');
process.exit(FAIL);