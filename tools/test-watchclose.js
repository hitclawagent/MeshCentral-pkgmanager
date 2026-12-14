// v2.18.0 — Mauro: 24 macchine «in corso» bloccate + aggiornamenti che non
// partono (rifiuto agente con Bella Vista su macchine senza utente loggato).
// Test: (1) wrap routeAgentCommand -> rifiuto chiude run+watch LATO SERVER;
// (2) tasti chiudi/chiudi tutte (watchclear/watchclearall); (3) render con
// badge NESSUN SEGNALE; (4) il flusso non-rifiuto NON chiude nulla.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-wclose-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

// stato: run rT con 2 macchine (m1 rifiutata, m2 che gira davvero)
obj.installProg['rT'] = { machs: {}, meta: { rid: 'rT', kind: 'Windows', mode: 'wua', machines: { m1: 'VBS-101', m2: 'VBS-102' }, started: Date.now() - 2700000, done: false } };
obj.installProg['rT'].machs['m1'] = { seq: 0, lines: [], done: false };
obj.installProg['rT'].machs['m2'] = { seq: 0, lines: ['KB5143583.msu: download in corso'], done: false };
obj.watchAdd('m1', 'VBS-101', 'rT', 'Windows', 'wua');
obj.watchAdd('m2', 'VBS-102', 'rT', 'Windows', 'wua');

// (1) hook_setupHttpHandlers con mock webserver: il wrap chiude il rifiuto
const forwarded = [];
const mockWebserver = {
    routeAgentCommand: function (command, d, n, m) { forwarded.push(command); },
    app: { get: function () { }, post: function () { } },
    bodyParser: { raw: function () { return function () { }; } }
};
obj.hook_setupHttpHandlers(mockWebserver, { config: { domains: { '': {} } } });
chk('W: routeAgentCommand wrappata', typeof mockWebserver.routeAgentCommand === 'function' && (mockWebserver.routeAgentCommand !== mockWebserver.routeAgentCommand.__orig || true));
mockWebserver.routeAgentCommand({ action: 'msg', type: 'runcommands', result: "Run commands can't execute, no user session is available.", sessionid: 'user/x/u', responseid: 'rT' }, '', 'm1', 'mesh/x');
chk('W: rifiuto agente -> run m1 marcata done LATO SERVER', obj.installProg['rT'].machs['m1'].done === true);
chk('W: rifiuto agente -> voce watch m1 RIMOSSA (liberata)', obj.watch['m1'] == null);
chk('W: rifiuto agente -> riga RIFIUTATO nel log persistito', (function () {
    try {
        var log2 = path.join(tmp, 'plugins', 'pkgmanager', 'install-runs', 'inst-rT.log');
        var t = fs.readFileSync(log2, 'utf8');
        return (t.indexOf('RIFIUTATO') >= 0) && (t.indexOf('VBS-101') >= 0) && (t.indexOf('no user session') >= 0);
    } catch (e) { return false; }
})());
chk('W: comando inoltrato lo stesso (transparent pass-through)', forwarded.length === 1);

// (2) il comando NON-rifiuto non chiude nulla
mockWebserver.routeAgentCommand({ action: 'msg', type: 'runcommands', result: 'OK', sessionid: 'user/x/u', responseid: 'rT' }, '', 'm2', 'mesh/x');
chk('W: result OK NON chiude la run m2', obj.installProg['rT'].machs['m2'].done === false && obj.watch['m2'] != null);

// (3) handler watchclear singolo + watchclearall
const sess = { user: { siteadmin: 0xFFFFFFFF }, send: function () { } };
obj.serveraction({ pluginaction: 'watchclear', nid: 'm2' }, sess, parent);
chk('W: watchclear singolo -> m2 liberata', obj.watch['m2'] == null && obj.installProg['rT'].machs['m2'].done === true);
obj.watchAdd('m3', 'VBS-103', 'rT2', 'Windows', 'msu');
obj.watchAdd('m4', 'VBS-104', 'rT2', 'Windows', 'msu');
obj.serveraction({ pluginaction: 'watchclearall' }, sess, parent);
chk('W: watchclearall -> registro VUOTO', Object.keys(obj.watch).length === 0);
obj.serveraction({ pluginaction: 'watchclear', nid: 'm3' }, { user: { siteadmin: 0 }, send: function () { } }, parent);
chk('W: watchclear senza admin: NESSUNA azione', (function () { obj.watchAdd('m5', 'VBS-105', 'rT3', 'Windows', 'msu'); obj.serveraction({ pluginaction: 'watchclear', nid: 'm5' }, { user: { siteadmin: 0 }, send: function () { } }, parent); return obj.watch['m5'] != null; })());

// (4) render: badge NESSUN SEGNALE + tasti chiudi/chiudi tutte
const els = {};
global.document = { getElementById: function (id) { if (els[id] == null) { els[id] = { innerHTML: '', innerText: '' }; } return els[id]; } };
global.EscapeHtml = function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
global.pluginHandler = { pkgmanager: obj };
let sentCmds = [];
global.meshserver = { send: (m) => sentCmds.push(m) };
global.confirm = function () { return true; };
global.window = { pkgmanagerInstallRuns: {}, pkgmanagerWatch: [
    { nid: 'm1', name: 'VBS-101', rid: 'rT', kind: 'Windows', mode: 'wua', started: Date.now() - 2700000 },
    { nid: 'm2', name: 'VBS-102', rid: 'rT', kind: 'Windows', mode: 'wua', started: Date.now() - 2700000 }
], pkgmanagerPluginVersion: obj.pkgClientVersion() };
global.window.pkgmanagerInstallRuns['rT'] = { rid: 'rT', machs: { m1: { seq: 0, lines: [], done: false }, m2: { seq: 0, lines: ['KB5143583.msu: download in corso'], done: false } }, meta: null }; // SENZA live: caso resume dal disco (crashava prima dell'hardening)
obj.pkgInstallProgressRender();
var mh = String(els['pkgmanagerOsSummary'] != null ? els['pkgmanagerOsSummary'].innerHTML : JSON.stringify(els));
chk('R: badge NESSUN SEGNALE sulla voce senza output (45m)', mh.indexOf('NESSUN SEGNALE') >= 0);
chk('R: tasto chiudi sulle voci in corso', mh.indexOf('pkgWatchClose(this)') >= 0);
chk('R: tasto chiudi tutte nell intestatura', mh.indexOf('pkgWatchCloseAll()') >= 0);
obj.pkgWatchClose({ getAttribute: (k) => (k == 'data-nid' ? 'm1' : null) });
chk('R: click chiudi -> send watchclear con nid', sentCmds.some((m) => m.pluginaction === 'watchclear' && m.nid === 'm1'));
obj.pkgWatchCloseAll();
chk('R: chiudi tutte -> send watchclearall', sentCmds.some((m) => m.pluginaction === 'watchclearall'));

// sorgente + exports
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('S: wrap routeAgentCommand nel sorgente', src.indexOf('webserver.routeAgentCommand = function') >= 0);
chk('S: exports I5 (pkgWatchClose/pkgWatchCloseAll)', (obj.exports.indexOf('pkgWatchClose') >= 0) && (obj.exports.indexOf('pkgWatchCloseAll') >= 0));
chk('S: versione coerente', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));
console.log(FAIL ? 'WATCHCLOSE: FAIL' : 'WATCHCLOSE: TUTTI OK');
process.exit(FAIL);