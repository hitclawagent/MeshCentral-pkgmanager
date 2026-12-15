// v2.23.0 — Diagnostica a SCALETTA A→B→C: un passo per runcommand, 45s
// ciascuno, avanzamento automatico a ogni risposta. A=canale puro,
// B=processo figlio (wusa), C=DISM in job con tetto 15s.
// Test: avvio -> solo passo A; risposta A -> parte B; risposta B -> parte C;
// risposta C -> SCALETTA COMPLETA; audit PS 5.1 su TUTTI i passi; card.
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

// ---- PASSO A: avvio
obj.pkgOsDiagnose();
chk('D: UNA sola macchina (la prima spuntata)', (sentCmds.length === 1) && (sentCmds[0].nodeids.length === 1) && (sentCmds[0].nodeids[0] === 'm1'));
chk('D: responseid passo A (pkgm-diag-A-)', (sentCmds[0].responseid || '').indexOf('pkgm-diag-A-') === 0);
chk('D: passo A = controlli istantanei, NESSUN processo figlio', (sentCmds[0].cmds.indexOf('PASSO A') >= 0) && (sentCmds[0].cmds.indexOf('SESSIONE') >= 0) && (sentCmds[0].cmds.indexOf('CURL.EXE') >= 0) && (sentCmds[0].cmds.indexOf('Start-Process') < 0) && (sentCmds[0].cmds.indexOf('Start-Job') < 0));
chk('D: nessuna spunta -> runAsUser 0 (come silent)', sentCmds[0].runAsUser === 0);
chk('D: scheda mostra PASSO A in attesa', (global.window.pkgmanagerDiagLog[0].text.indexOf('PASSO A') >= 0) && (els['pkgmanagerOsDiag'].innerHTML.indexOf('IN ATTESA') >= 0));
chk('D: nessun watchAdd/instprogbegin (la diagnosi non tocca il registro)', sentCmds.every((m) => m.pluginaction !== 'instprogbegin'));
chk('D: timeout agente 90s sul passo A', sentCmds[0].timeout === 90);

// ---- risposta A -> parte B
let msgs = [];
const oldMsg = obj.pkgMsg;
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'PASSO A: canale ok\nSESSIONE: Console — UTENTE: LAB\\admin\nPASSO A: fine' });
obj.pkgMsg = oldMsg;
chk('D: risposta A mostrata in chat con sessione/utente', msgs.some((m) => m.indexOf('PASSO A ARRIVATO') === 0 && m.indexOf('SESSIONE: Console') >= 0 && m.indexOf('LAB\\admin') >= 0));
chk('D: risposta A -> parte passo B con processo figlio wusa', (sentCmds.length === 2) && (sentCmds[1].responseid.indexOf('pkgm-diag-B-') === 0) && (sentCmds[1].cmds.indexOf('Start-Process wusa.exe') >= 0) && (sentCmds[1].cmds.indexOf('Stop-Process') >= 0) && (sentCmds[1].cmds.indexOf('Start-Job') < 0));

// ---- spunta Bella vista ON: il passo C eredita runAsUser 2
global.window.pkgmanagerOsVerbose = true;
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgD2Receive({ responseid: sentCmds[1].responseid, nodeid: 'm1', result: 'PASSO B: wusa VIVO dopo 2s\nPASSO B: fine' });
obj.pkgMsg = oldMsg;
chk('D: risposta B -> parte passo C con DISM in job (tetto 15s)', (sentCmds.length === 3) && (sentCmds[2].responseid.indexOf('pkgm-diag-C-') === 0) && (sentCmds[2].cmds.indexOf('Start-Job') >= 0) && (sentCmds[2].cmds.indexOf('Wait-Job $dJ -Timeout 15') >= 0));
chk('D: passi A-D SEMPRE runAsUser 0 anche con spunta (fork mai toccata, v2.28.4)', sentCmds.every((m) => m.runAsUser === 0));
chk('D: passo C in vista = comandi PURI (niente schtasks: la finestra torna naturale via fork)', (sentCmds[2].cmds.indexOf('schtasks') < 0) && (sentCmds[2].cmds.indexOf('Wait-Job $dJ -Timeout 15') >= 0));
chk('D: card popolata con PASSO A e PASSO B (nome macchina)', (els['pkgmanagerOsDiag'].innerHTML.indexOf('PASSO A') >= 0) && (els['pkgmanagerOsDiag'].innerHTML.indexOf('PASSO B') >= 0) && (els['pkgmanagerOsDiag'].innerHTML.indexOf('VBS-101') >= 0));

// ---- risposta C -> scaletta completa
obj.pkgMsg = function (m) { msgs.push(String(m)); };
obj.pkgD2Receive({ responseid: sentCmds[2].responseid, nodeid: 'm1', result: 'PASSO C: DISM ok — 42 pacchetti Installed\nPASSO C: fine' });
obj.pkgMsg = oldMsg;
chk('D: risposta C -> parte passo D (raggiungibilita HTTP dalla macchina)', (sentCmds.length === 4) && (sentCmds[3].responseid.indexOf('pkgm-diag-D-') === 0) && (sentCmds[3].cmds.indexOf('pkgstore.ashx') >= 0) && (sentCmds[3].cmds.indexOf('--connect-timeout 6') >= 0));
chk('D: PASSO D con token e interpretazione 400/403', (sentCmds[3].cmds.indexOf('pkgstore.ashx?t=') >= 0) && (sentCmds[3].cmds.indexOf("\$prD -eq '400'") >= 0) && (sentCmds[3].cmds.indexOf("\$prD -eq '403'") >= 0));
obj.pkgMsg = function (m) { msgs.push(String(m)); };
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[3].responseid, nodeid: 'm1', result: 'PASSO D: HTTP OK (codice 000)\nPASSO D: fine' });
obj.pkgMsg = oldMsg;
chk('D: risposta D -> parte PASSO E (test fork user-only)', (sentCmds.length === 5) && (sentCmds[4].responseid.indexOf('pkgm-diag-E-') === 0) && (sentCmds[4].cmds.indexOf('fork user-only') >= 0) && (sentCmds[4].cmds.indexOf('Start-Process') < 0));
chk('D: PASSO E = runAsUser 2 con timeout agente 20s', (sentCmds[4].runAsUser === 2) && (sentCmds[4].timeout === 20));
chk('D: PASSO E puro — NESSUNA finestra (il PASSO E e il test della fork)', (sentCmds[4].cmds.indexOf('schtasks') < 0) && (sentCmds[4].cmds.indexOf('FINESTRA DIAGNOSTICA') < 0));
obj.pkgMsg = function (m) { msgs.push(String(m)); };
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[4].responseid, nodeid: 'm1', result: 'PASSO E: fine — la fork user-only ha RISPOSTO\nSESSIONE: Console — UTENTE: LAB\\mauro' });
obj.pkgMsg = oldMsg;
chk('D: risposta E -> SCALETTA COMPLETA (fork viva)', (sentCmds.length === 5) && msgs.some((m) => m.indexOf('SCALETTA COMPLETA') === 0));

// ---- audit sistematico su TUTTI i passi
const allPs = sentCmds.map((m) => m.cmds).join('\n');
chk('D: PS 5.1-safe su TUTTI i passi (no !=null, no ternario )?\')', (allPs.indexOf('!=null') < 0) && (allPs.indexOf(")?'") < 0));
chk('D: timeout agente 90s su A-D e 20s su E', sentCmds.slice(0, 4).every((m) => m.timeout === 90) && sentCmds[4].timeout === 20);

// ---- secondo giro: la scaletta riparte pulita dal passo A
sentCmds = []; msgs = [];
global.window.pkgmanagerDiagLog = [];
global.window.pkgmanagerOsVerbose = false; // il secondo giro riparte SILENT
obj.pkgOsDiagnose();
chk('D: secondo avvio -> riparte dal passo A', (sentCmds.length === 1) && (sentCmds[0].responseid.indexOf('pkgm-diag-A-') === 0));
obj.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'PASSO A: canale ok' });
chk('D: secondo giro -> passo B parte di nuovo', (sentCmds.length === 2) && (sentCmds[1].responseid.indexOf('pkgm-diag-B-') === 0));

// ---- bella vista dal primo istante: PASSO E PRIMO, poi A-D via fork viva
sentCmds = []; msgs = [];
global.window.pkgmanagerDiagLog = [];
global.window.pkgmanagerOsVerbose = true;
global.window.pkgmanagerForkVerdict = {};
obj.pkgOsDiagnose();
chk('D: vista -> PASSO E PRIMO (test fork, tetto corto)', (sentCmds.length === 1) && (sentCmds[0].responseid.indexOf('pkgm-diag-E-') === 0) && (sentCmds[0].runAsUser === 2) && (sentCmds[0].timeout === 20));
obj.pkgMsg = function (m) { msgs.push(String(m)); };
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'PASSO E: fine — la fork user-only ha RISPOSTO' });
obj.pkgMsg = oldMsg;
chk('D: fork VIVA -> passo A parte con runAsUser 2 (finestra naturale)', (sentCmds.length === 2) && (sentCmds[1].responseid.indexOf('pkgm-diag-A-') === 0) && (sentCmds[1].runAsUser === 2) && (sentCmds[1].timeout === 90));
chk('D: verdetto fork VIVA registrato per la macchina', global.window.pkgmanagerForkVerdict['m1'] === 'alive');
obj.pkgD2Receive({ responseid: sentCmds[1].responseid, nodeid: 'm1', result: 'PASSO A: fine' });
chk('D: fork viva -> passo B pure via fork', (sentCmds.length === 3) && (sentCmds[2].runAsUser === 2));
global.window.pkgmanagerOsVerbose = false;
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[2].responseid, nodeid: 'm1', result: 'PASSO B: fine' });
chk('D: scaletta prosegue (posizione, non indice)', sentCmds.length === 4);

// ---- statici
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('S: bottone Diagnostica macchina nel render', src.indexOf('Diagnostica macchina') >= 0);
chk('S: exports I5 (pkgOsDiagnose + pkgOsDiagStep)', (obj.exports.indexOf('pkgOsDiagnose') >= 0) && (obj.exports.indexOf('pkgOsDiagStep') >= 0));
chk('S: silenzio 45s dichiarato nel codice', src.indexOf('SENZA risposta in 45s') >= 0);
chk('S: silenzio 25s del PASSO E = verdetto fork bloccata', (src.indexOf('(isE ? 25000 : 45000)') >= 0) && (src.indexOf('FORK USER-ONLY BLOCCATA') >= 0) && (src.indexOf("id: 'E', label: 'fork user-only") >= 0));
chk('S: E morto = scaletta PROSEGUE come SYSTEM (non chiusa)', (src.indexOf('runL.forkAlive = false;') >= 0) && (src.indexOf("window.pkgmanagerForkVerdict[nidE] = 'dead';") >= 0));
chk('S: ordine adattivo (E primo in vista, ultimo in silent)', (src.indexOf('order: ordD') >= 0) && (src.indexOf('[4, 0, 1, 2, 3]') >= 0));
chk('S: scheda in tema scuro (testo bianco, niente nero su nero)', (src.indexOf('id=\"pkgmanagerOsDiag\" style=\"font-size:12px;font-family:Consolas,monospace;height:160px;overflow:auto;white-space:pre-wrap;padding:6px 10px;color:#fff') >= 0) && (src.indexOf('color:#111') < 0) && (src.indexOf('border-bottom:1px dashed #666') >= 0));
chk('S: versione coerente con config.json', obj.version === (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).version));

// ==== BRIDGE SIMULATION (la lezione 2.23.1) ====
// MeshCentral refreshJS/prepExports: il browser riceve pluginHandlerBuilder che
// copia SOLE le funzioni in obj.exports via toString() dentro uno scope dove
// 'obj' e' il TOP-LEVEL (obj.pkgmanager = {}), con closure morte. Simuliamo
// ESATTAMENTE quello: se la scaletta funziona qui, funziona nel browser.
function bridgeSim(srcObj) {
    let src = 'return function() {\n  var obj = {};\n  obj.pkgmanager = {};\n';
    for (const name of srcObj.exports) { src += '  obj.pkgmanager.' + name + ' = ' + srcObj[name].toString() + ';\n'; }
    src += '  return obj;\n}';
    return new Function(src)();
}
const bridged = bridgeSim(obj)(); // builder + chiamata, come pluginHandler = new pluginHandlerBuilder()
chk('BR: bridge copia tutte le exports (pkgOsDiagStep inclusa)', (typeof bridged.pkgmanager.pkgOsDiagnose === 'function') && (typeof bridged.pkgmanager.pkgOsDiagStep === 'function') && (typeof bridged.pkgmanager.pkgD2Receive === 'function'));
sentCmds = []; msgs = [];
global.window.pkgmanagerDiagLog = [];
global.window.pkgmanagerOsVerbose = false;
global.pluginHandler.pkgmanager = bridged.pkgmanager; // le funzioni bridge chiamano pluginHandler.pkgmanager.*
global.window.pkgmanagerPluginVersion = bridged.pkgmanager.pkgClientVersion();
const oldBMsg = bridged.pkgmanager.pkgMsg; bridged.pkgmanager.pkgMsg = function (m) { msgs.push(String(m)); }; // spia sulla COPIA bridge
bridged.pkgmanager.pkgOsDiagnose();
chk('BR: pkgOsDiagnose bridge -> PASSO A inviato (il bug 2.23.0 e\' morto)', (sentCmds.length === 1) && (sentCmds[0].responseid.indexOf('pkgm-diag-A-') === 0));
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[0].responseid, nodeid: 'm1', result: 'PASSO A: canale ok' });
chk('BR: risposta A -> passo B via bridge', (sentCmds.length === 2) && (sentCmds[1].responseid.indexOf('pkgm-diag-B-') === 0));
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[1].responseid, nodeid: 'm1', result: 'PASSO B: wusa VIVO' });
chk('BR: risposta B -> passo C via bridge', (sentCmds.length === 3) && (sentCmds[2].responseid.indexOf('pkgm-diag-C-') === 0));
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[2].responseid, nodeid: 'm1', result: 'PASSO C: DISM ok' });
chk('BR: risposta C -> passo D via bridge (raggiungibilita)', (sentCmds.length === 4) && (sentCmds[3].responseid.indexOf('pkgm-diag-D-') === 0));
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[3].responseid, nodeid: 'm1', result: 'PASSO D: HTTP OK' });
chk('BR: risposta D -> PASSO E via bridge (test fork)', (sentCmds.length === 5) && (sentCmds[4].responseid.indexOf('pkgm-diag-E-') === 0) && (sentCmds[4].runAsUser === 2));
global.pluginHandler.pkgmanager.pkgD2Receive({ responseid: sentCmds[4].responseid, nodeid: 'm1', result: 'PASSO E: fine' });
chk('BR: risposta E -> SCALETTA COMPLETA via bridge', msgs.some((m) => m.indexOf('SCALETTA COMPLETA') === 0));
chk('BR: nessun TypeError nel bridge', !msgs.some((m) => m.indexOf('not a function') >= 0));

console.log(FAIL ? 'DIAG: FAIL' : 'DIAG: TUTTI OK');
process.exit(FAIL);
