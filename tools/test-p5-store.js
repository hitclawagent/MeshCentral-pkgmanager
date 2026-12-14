// v2.14.0 — PUNTO 5 (Mauro: «ho 3 cartelle di os-updates-windows una per
// ogni service pack, facciamone una unica, per sistema operativo»):
// T1: migrazione REALE su disco — file delle vecchie cartelle SP dentro
//     os-updates-windows/, vecchie cartelle rimosse, resto (linux, ISO,
//     file sciolti nella radice) intatto; IDEMPOTENTE alla seconda chiamata.
// T2: collisione stesso nome — vince il file PIU' GRANDE (coerente col gate
//     size: il piu' piccolo sarebbe «troncato»).
// T3: storeDirName windows UNICO (formula) + migrazione chiamata in
//     osPlanCompute + versione coerente. L'end-to-end vero col catalogo
//     reale lo fa tools/test-p1-rounds.js R1/R2/R3 (giornata 2026-12-14).
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p5-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const storePath = path.join(tmp, 'plugins', 'pkgmanager', 'store');
const uni = path.join(storePath, 'os-updates-windows');
const MB = 1024 * 1024;

// store con il vecchio layout: 3 cartelle SP + unified con ISO + linux + file sciolto
fs.mkdirSync(path.join(storePath, 'os-updates-windows-22h2'), { recursive: true });
fs.mkdirSync(path.join(storePath, 'os-updates-windows-1909'), { recursive: true });
fs.mkdirSync(path.join(storePath, 'os-updates-windows-21h2'), { recursive: true });
fs.mkdirSync(path.join(storePath, 'os-updates-windows'), { recursive: true });
fs.mkdirSync(path.join(storePath, 'os-updates-bookworm'), { recursive: true });
fs.writeFileSync(path.join(storePath, 'os-updates-windows-22h2', 'ssu22.msu'), Buffer.alloc(1 * MB, 1));
fs.writeFileSync(path.join(storePath, 'os-updates-windows-1909', 'ssu1909.msu'), Buffer.alloc(256 * 1024, 2));
fs.writeFileSync(path.join(storePath, 'os-updates-windows-1909', 'ssu22.msu'), Buffer.alloc(256 * 1024, 3)); // collisione: stesso nome, PIU' PICCOLO di quello 22h2
fs.writeFileSync(path.join(storePath, 'os-updates-windows-21h2', 'lcu21h2.msu'), Buffer.alloc(512 * 1024, 4));
fs.writeFileSync(path.join(uni, 'Win10_22H2_test.iso'), Buffer.alloc(1024 * 1024, 5)); // l'ISO resta dove e'
fs.writeFileSync(path.join(storePath, 'os-updates-bookworm', 'deb1.deb'), Buffer.alloc(1024, 6));
fs.writeFileSync(path.join(storePath, 'leggimi.txt'), Buffer.from('file sciolto nella radice'));

// ===== T1/T2: migrazione REALE =====
const moved = obj.osWinStoreMigrate();
chk('T1: migrazione eseguita e ritorna > 0 file spostati', moved >= 3);
chk('T1: ssu22.msu in os-updates-windows/', fs.existsSync(path.join(uni, 'ssu22.msu')));
chk('T2: collisione stesso nome — vince il PIU GRANDE (quello 22h2 da 1MB)', fs.statSync(path.join(uni, 'ssu22.msu')).size === 1 * MB);
chk('T1: ssu1909.msu migrato', fs.existsSync(path.join(uni, 'ssu1909.msu')));
chk('T1: lcu21h2.msu migrato', fs.existsSync(path.join(uni, 'lcu21h2.msu')));
chk('T1: ISO di upgrade INTATTA in os-updates-windows/', fs.existsSync(path.join(uni, 'Win10_22H2_test.iso')) && fs.statSync(path.join(uni, 'Win10_22H2_test.iso')).size === 1024 * 1024);
chk('T1: le TRE vecchie cartelle SP sono state rimosse', !fs.existsSync(path.join(storePath, 'os-updates-windows-22h2')) && !fs.existsSync(path.join(storePath, 'os-updates-windows-1909')) && !fs.existsSync(path.join(storePath, 'os-updates-windows-21h2')));
chk('T1: os-updates-bookworm (linux) NON toccato', fs.existsSync(path.join(storePath, 'os-updates-bookworm', 'deb1.deb')));
chk('T1: file sciolto nella radice NON toccato', fs.existsSync(path.join(storePath, 'leggimi.txt')));
chk('T1: IDEMPOTENTE — seconda chiamata, niente da spostare, nessuna perdita', obj.osWinStoreMigrate() === 0 && fs.existsSync(path.join(uni, 'ssu22.msu')) && fs.statSync(path.join(uni, 'ssu22.msu')).size === 1 * MB);

// ===== T3: sorgente =====
const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
chk('T3: storeDirName windows UNICO (formula piano)', /if \(grp\.os == 'windows'\) \{ grp\.storeDirName = 'os-updates-windows'; \}/.test(src));
chk('T3: nessuna formula -<displayVer> residua per windows', !/os-updates-windows' \+ \(\(grp\.displayVer/.test(src) && !/'\-\' \+ grp\.displayVer\.toLowerCase\(\) \+ '' \)/.test(src));
chk('T3: fallback osfetch unificato', /grp\.storeDirName \|\| 'os-updates-windows';/.test(src));
chk('T3: osPlanCompute chiama la migrazione', /obj\.osWinStoreMigrate\(\); \/\/ v2\.14\.0/.test(src));
chk('T3: versione coerente col codice', src.indexOf("return '" + obj.pkgClientVersion() + "'") >= 0);
console.log(FAIL ? 'P5: FAIL' : 'P5: TUTTI OK');
process.exit(FAIL);