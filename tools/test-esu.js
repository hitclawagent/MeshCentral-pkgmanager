// v2.29.0 — TETTO PER LICENZA ESU: test funzionale di osCatalogWindows con
// catalogo Microsoft finto (HTML + DownloadDialog + HEAD mockati).
// Verifica:
//  1) Win10 22H2 NON licenziata: candidato = KB5066791 (14/10/2025), NON
//     KB5143583 (12/2026, ESU-era) -> esuBlocked lo elenca;
//  2) WIN10 22H2 LICENZIATA (__esu:1): torna candidata KB5143583 e la riga
//     gratuita della stessa linea e' superata (non target);
//  3) Windows 11: nessun gate ESU (la riga piu' recente resta candidata).
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-esu-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const G1 = '11111111-1111-1111-1111-111111111111'; // KB5143583 (dic 2026)
const G2 = '22222222-2222-2222-2222-222222222222'; // KB5066791 (ott 2025)
const G3 = '33333333-3333-3333-3333-333333333333'; // KB5068781 (nov 2025 ESU)
const G4 = '44444444-4444-4444-4444-444444444444'; // SSU dic 2026
const G5 = '55555555-5555-5555-5555-555555555555'; // SSU set 2025
const G6 = '66666666-6666-6666-6666-666666666666'; // .NET CU dic 2026
const G7 = '77777777-7777-7777-7777-777777777777'; // .NET CU set 2025
const G8 = '88888888-8888-8888-8888-888888888888'; // KB5072653 ESU prep
const G9 = '99999999-9999-9999-9999-999999999999'; // KB5069999 (solo verdetto WUA)

function row(guid, title, kind, date) {
    return '<tr><td><input type=checkbox></td><td><a onclick="goToDetails(\'' + guid + '\')">' + title + '</a></td><td>Windows 10 Version 22H2</td><td>' + kind + '</td><td>' + date + '</td><td>n/a</td><td><span originalSize="1000">1 MB</span></td></tr>';
}
const cuHtml = '<table>'
    + row(G1, '2026-12 Cumulative Update for Windows 10 Version 22H2 for x64-based Systems (KB5143583)', 'Security Updates', '12/8/2026')
    + row(G3, '2025-11 Cumulative Update for Windows 10 Version 22H2 for x64-based Systems (KB5068781)', 'Security Updates', '11/11/2025')
    + row(G2, '2025-10 Cumulative Update for Windows 10 Version 22H2 for x64-based Systems (KB5066791)', 'Security Updates', '10/14/2025')
    + row(G6, '2026-12 Cumulative Update for .NET Framework 3.5 and 4.8 for Windows 10 Version 22H2 for x64-based Systems (KB5137288)', 'Updates', '12/8/2026')
    + row(G7, '2025-09 Cumulative Update for .NET Framework 3.5 and 4.8 for Windows 10 Version 22H2 for x64-based Systems (KB5064400)', 'Updates', '9/9/2025')
    + row(G8, '2025-11 Security Update for Windows 10 Version 22H2 for x64-based Systems (KB5072653)', 'Security Updates', '9/8/2026')
    + '</table>';
const ssuHtml = '<table>'
    + row(G4, '2026-12 Servicing Stack Update for Windows 10 Version 22H2 for x64-based Systems (KB5143000)', 'Updates', '12/8/2026')
    + row(G5, '2025-09 Servicing Stack Update for Windows 10 Version 22H2 for x64-based Systems (KB5064401)', 'Updates', '9/9/2025')
    + '</table>';

const filesFor = { [G1]: 'windows10.0-kb5143583-x64.msu', [G8]: 'windows10.0-kb5072653-x64.msu', [G9]: 'windows10.0-kb5069999-x64.msu', [G2]: 'windows10.0-kb5066791-x64.msu', [G3]: 'windows10.0-kb5068781-x64.msu', [G4]: 'windows10.0-kb5143000-x64.msu', [G5]: 'windows10.0-kb5064401-x64.msu', [G6]: 'windows10.0-kb5137288-x64.msu', [G7]: 'windows10.0-kb5064400-x64.msu' };
global.fetch = async function (url, opts) {
    if (opts != null && opts.method === 'HEAD') { return { headers: { get: () => '1000' } }; }
    const body = decodeURIComponent(String((opts != null) ? opts.body : ''));
    const m = /uidInfo":"([0-9a-f-]{36})/i.exec(body);
    const fn = (m != null && filesFor[m[1]] != null) ? filesFor[m[1]] : 'unknown.msu';
    const txt = "downloadInformation[0].files[0].url = 'http://test/dl/" + fn + "'";
    return { ok: true, status: 200, text: async () => txt };
};
const wuOnlyHtml = '<table>'
    + row(G9, '2025-10 Security Update for Windows 10 Version 22H2 for x64-based Systems (KB5069999)', 'Security Updates', '10/14/2025')
    + '</table>';
const fget = async function (url) {
    const d = decodeURIComponent(String(url));
    if (d.indexOf('KB5069999') >= 0) { return Buffer.from(wuOnlyHtml); }
    if (d.indexOf('Servicing Stack Update') >= 0) { return Buffer.from(ssuHtml); }
    if (d.indexOf('Cumulative Update') >= 0) { return Buffer.from(cuHtml); }
    return Buffer.from('<table></table>');
};
const mk = function (family, licensed) {
    return {
        os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (10.0.19045)', displayVer: '22H2',
        machines: { m1: 'vbs-101', m2: 'vbs-102' }, machKbs: { m1: { KB5134641: 1 }, m2: { KB5134641: 1, KB5066791: 1 } }, machEsu: { m1: licensed === true, m2: licensed === true }, updates: []
    };
};
const run = async function (family, licensed) {
    const gk = 'windows:' + family;
    const grp = mk(family, licensed);
    if (family.indexOf('11') >= 0) { grp.distro = 'Microsoft Windows 11 Pro'; grp.ver = '25H2 (10.0.26100)'; grp.displayVer = '25H2'; }
    const groupsBy = {}; groupsBy[gk] = grp;
    const skipped = [];
    await obj.osCatalogWindows(groupsBy, fget, skipped);
    return { grp, skipped };
};
(async () => {
    // 1) Win10 22H2 NON licenziata
    let r = await run('Windows 10 Pro', false);
    let pk = r.grp.updates.map((u) => u.package);
    chk('unlicensed: KB5066791 (ultimo CU gratuito) e nel piano', pk.indexOf('KB5066791') >= 0);
    // v2.29.1: le righe ESU restano VISIBILI e selezionabili, ma senza target (non «mancanti»)
    chk('unlicensed: KB5143583 (ESU dic 2026) e nel piano con badge esu', (pk.indexOf('KB5143583') >= 0) && (r.grp.updates.find((u) => u.package == 'KB5143583').esu === true));
    chk('unlicensed: KB5143583 NON e target di m1 (non conta tra i mancanti)', Object.keys(r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).length === 0);
    chk('unlicensed: KB5068781 (ESU nov 2025) non elencato (superato da KB5143583 sulla stessa linea)', pk.indexOf('KB5068781') < 0);
    chk('unlicensed: esuBlocked elenca KB5143583', (r.grp.esuBlocked != null) && r.grp.esuBlocked.some((b) => b.kb == 'KB5143583'));
    chk('unlicensed: esuTier dice "senza licenza ESU"', (r.grp.esuTier != null) && r.grp.esuTier.indexOf('senza licenza ESU') >= 0);
    chk('unlicensed: target di KB5066791 = m1 (m2 ce l\'ha gia)', (r.grp.updates.find((u) => u.package == 'KB5066791').targets || {}).m1 === 1 && (r.grp.updates.find((u) => u.package == 'KB5066791').targets || {}).m2 == null);
    // v2.30.0: prerequisito ESU — query dedicata + catena
    chk('prereq: KB5072653 e nel piano (query dedicata)', pk.indexOf('KB5072653') >= 0);
    chk('prereq: KB5072653 target SOLO di m2 (a KB5066791), non di m1 (a 2965)', ((r.grp.updates.find((u) => u.package == 'KB5072653').targets || {}).m2 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5072653').targets || {}).m1 == null));
    chk('prereq: KB5072653 NON e flagged esu', r.grp.updates.find((u) => u.package == 'KB5072653').esu !== true);

    // 2) Win10 22H2 LICENZIATA
    r = await run('Windows 10 Pro', true);
    pk = r.grp.updates.map((u) => u.package);
    chk('licensed: KB5143583 (ESU) e candidata con target', (pk.indexOf('KB5143583') >= 0) && (r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m1 === 1);
    chk('licensed: KB5066791 NON e target (superata dalla ESU piu recente)', (pk.indexOf('KB5066791') < 0));
    chk('licensed: nessun esuBlocked', (r.grp.esuBlocked == null) || (r.grp.esuBlocked.length === 0));

    // 3) Windows 11: nessun gate
    r = await run('Windows 11 Pro', false);
    pk = r.grp.updates.map((u) => u.package);
    chk('Win11: KB5143583 (riga piu recente) e candidata', pk.indexOf('KB5143583') >= 0);
    chk('Win11: nessun esuBlocked', (r.grp.esuBlocked == null) || (r.grp.esuBlocked.length === 0));

    const src0 = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
    chk('prereq: il catalogo Win10 22H2 fa la query KB5072653', src0.indexOf("qList.push('KB5072653')") >= 0);
    chk('prereq: fEsuGate esenta KB5072653', src0.indexOf("if (r.kb === 'KB5072653') { return false; }") >= 0);
    chk('prereq: client etichetta «prerequisito ESU»', src0.indexOf('prerequisito ESU') >= 0);

    // 3b) v2.31.0: verdetto WUA offline (machWu) decide i target
    {
        const grpW = {
            os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (10.0.19045)', displayVer: '22H2',
            machines: { m1: 'vbs-101', m2: 'vbs-102' }, machKbs: { m1: {}, m2: {} }, machEsu: { m1: false, m2: false },
            machWu: { m1: [{ kb: 'KB5066791', title: '2025-10 Cumulative Update' }, { kb: 'KB5069999', title: '2025-10 Security Update' }], m2: null }, updates: []
        };
        const gb = {}; gb['windows:Windows 10 Pro'] = grpW;
        await obj.osCatalogWindows(gb, fget, []);
        const upW = grpW.updates;
        const kb5066791 = upW.find((u) => u.package == 'KB5066791');
        const kb9999 = upW.find((u) => u.package == 'KB5069999');
        const kb4401 = upW.find((u) => u.package == 'KB5064401');
        chk('WUA: target di KB5066791 = m1 (m2 senza verdetto resta euristica -> target anche lui)', ((kb5066791.targets || {}).m1 === 1) && ((kb5066791.targets || {}).m2 === 1));
        chk('WUA: KB solo-WUA (KB5069999) aggiunto al piano dal catalogo con target m1', (kb9999 != null) && ((kb9999.targets || {}).m1 === 1));
        chk('WUA: riga heuristic NON nel verdetto -> m1 non e target (KB5064401 SSU)', (kb4401 == null) || ((kb4401.targets || {}).m1 == null));
        chk('WUA: macchina senza verdetto (m2) resta sull euristica', (upW.find((u) => u.package == 'KB5064401') != null) && ((kb4401.targets || {}).m2 === 1));
    }
    {
        // parse del verdetto WUA (client)
        const pr = obj.pkgOsWuScanParse('__wumiss:KB5066791|2025-10 Cumulative Update for Windows 10\n__wumiss:KB5072653|ESU prep\n__wumissdone:2');
        chk('WUA: parse __wumiss (2 KB, titoli)', (pr.missing.length === 2) && (pr.missing[0].kb === 'KB5066791') && (pr.missing[0].title.indexOf('Cumulative') >= 0) && (pr.done === true));
        chk('WUA: parse __wumisserr', obj.pkgOsWuScanParse('__wumisserr:boom\n__wumissdone:0').err === 'boom');
    }

    // 4) sorgente: scan chiede __esu e il payload lo porta
    const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
    chk('scan: comando PowerShell chiede __esu (SoftwareLicensingProduct)', src.indexOf('__esu:"') >= 0 && src.indexOf("Name like \\'%ESU%\\'") >= 0);
    chk('client: riquadro OLTRE IL TETTO nel render pacchetti', src.indexOf('OLTRE IL TETTO') >= 0);
    chk('client: stato macchina al tetto gratuito', src.indexOf('al tetto gratuito') >= 0);
    chk('payload: esu dalla scansione al server', src.indexOf('machEsu') >= 0);
    chk('WUA: exports pkgOsWuScan/pkgOsWuCab/pkgOsWuScanPoll/pkgOsWuScanParse', (obj.exports.indexOf('pkgOsWuScan') >= 0) && (obj.exports.indexOf('pkgOsWuCab') >= 0) && (obj.exports.indexOf('pkgOsWuScanPoll') >= 0) && (obj.exports.indexOf('pkgOsWuScanParse') >= 0));
    chk('WUA: server assicura wsusscn2.cab nello store (wuscab)', src.indexOf("pluginaction == 'wuscab'") >= 0 && src.indexOf('wsusscn2.cab') >= 0);
    chk('WUA: script AddScanPackageService + ServerSelection=3 + Search IsInstalled=0', (src.indexOf('AddScanPackageService') >= 0) && (src.indexOf('$se.ServerSelection=3') >= 0) && (src.indexOf("$se.Search('IsInstalled=0')") >= 0));
    console.log(FAIL ? 'FAILED' : 'ALL OK');
    process.exit(FAIL);
})();
