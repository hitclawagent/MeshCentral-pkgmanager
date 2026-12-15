// v2.32.0 — TETTO ESU RIMOSSO: test funzionale di osCatalogWindows con
// catalogo Microsoft finto (HTML + DownloadDialog + HEAD mockati).
// Verifica il ritorno al comportamento pre-2.29.0:
//  1) Win10 22H2: candidato = riga PIU' RECENTE per linea (KB5143583,
//     ESU-era) con target su TUTTE le macchine che non ce l'hanno, nessun
//     gate di licenza, nessun esuBlocked/esuTier, nessun flag esu;
//  2) KB5066791 (CU gratuito) non e' piu' nel piano (superato sulla linea);
//  3) KB5072653 (ESU prep) non e' nel piano: niente query dedicata;
//  4) Windows 11: comportamento invariato (riga piu' recente candidata);
//  5) verdetto WUA offline (machWu): decide i target per le macchine che
//     l'hanno, l'euristica per le altre.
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
    + '</table>';
const ssuHtml = '<table>'
    + row(G4, '2026-12 Servicing Stack Update for Windows 10 Version 22H2 for x64-based Systems (KB5143000)', 'Updates', '12/8/2026')
    + row(G5, '2025-09 Servicing Stack Update for Windows 10 Version 22H2 for x64-based Systems (KB5064401)', 'Updates', '9/9/2025')
    + '</table>';

const filesFor = { [G1]: 'windows10.0-kb5143583-x64.msu', [G9]: 'windows10.0-kb5069999-x64.msu', [G2]: 'windows10.0-kb5066791-x64.msu', [G3]: 'windows10.0-kb5068781-x64.msu', [G4]: 'windows10.0-kb5143000-x64.msu', [G5]: 'windows10.0-kb5064401-x64.msu', [G6]: 'windows10.0-kb5137288-x64.msu', [G7]: 'windows10.0-kb5064400-x64.msu' };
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
    + row(G2, '2025-10 Cumulative Update for Windows 10 Version 22H2 for x64-based Systems (KB5066791)', 'Security Updates', '10/14/2025')
    + '</table>';
const fget = async function (url) {
    const d = decodeURIComponent(String(url));
    if (d.indexOf('KB5069999') >= 0) { return Buffer.from(wuOnlyHtml); }
    if (d.indexOf('KB5066791') >= 0) { return Buffer.from(wuOnlyHtml); }
    if (d.indexOf('Servicing Stack Update') >= 0) { return Buffer.from(ssuHtml); }
    if (d.indexOf('Cumulative Update') >= 0) { return Buffer.from(cuHtml); }
    return Buffer.from('<table></table>');
};
const mk = function (family) {
    return {
        os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (10.0.19045)', displayVer: '22H2',
        machines: { m1: 'vbs-101', m2: 'vbs-102' }, machKbs: { m1: { KB5134641: 1 }, m2: { KB5134641: 1, KB5066791: 1 } }, updates: []
    };
};
const run = async function (family) {
    const gk = 'windows:' + family;
    const grp = mk(family);
    if (family.indexOf('11') >= 0) { grp.distro = 'Microsoft Windows 11 Pro'; grp.ver = '25H2 (10.0.26100)'; grp.displayVer = '25H2'; }
    const groupsBy = {}; groupsBy[gk] = grp;
    const skipped = [];
    await obj.osCatalogWindows(groupsBy, fget, skipped);
    return { grp, skipped };
};
(async () => {
    // 1) Win10 22H2: tornato il comportamento pre-2.29.0 — nessun tetto ESU
    let r = await run('Windows 10 Pro');
    let pk = r.grp.updates.map((u) => u.package);
    chk('Win10: KB5143583 (riga piu recente) e candidata con target', (pk.indexOf('KB5143583') >= 0) && ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m1 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m2 === 1));
    chk('Win10: KB5066791 (CU gratuito) NON e nel piano (superato sulla linea)', pk.indexOf('KB5066791') < 0);
    chk('Win10: KB5068781 (riga vecchia stessa linea) non elencata', pk.indexOf('KB5068781') < 0);
    chk('Win10: nessun esuBlocked/esuTier sul gruppo', (r.grp.esuBlocked == null) && (r.grp.esuTier == null));
    chk('Win10: nessuna riga con flag esu', r.grp.updates.every((u) => (u.esu == null) && (u.esu !== true)));
    chk('Win10: KB5072653 (ESU prep) NON e nel piano (niente query dedicata)', pk.indexOf('KB5072653') < 0);
    chk('Win10: SSU piu recente (KB5143000) candidata per entrambe', (pk.indexOf('KB5143000') >= 0) && ((r.grp.updates.find((u) => u.package == 'KB5143000').targets || {}).m1 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5143000').targets || {}).m2 === 1));

    // 2) Windows 11: comportamento invariato
    r = await run('Windows 11 Pro');
    pk = r.grp.updates.map((u) => u.package);
    chk('Win11: KB5143583 (riga piu recente) e candidata', pk.indexOf('KB5143583') >= 0);
    chk('Win11: nessun esuBlocked/esuTier', (r.grp.esuBlocked == null) && (r.grp.esuTier == null));

    const srcAll0 = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
    const src0 = srcAll0.slice(srcAll0.indexOf('*/') + 2); // solo il codice, senza il commento di testa
    chk('gate rimosso: nessun fEsuGate/gatedByKey/machEsu/esuBlocked/esuTier', (src0.indexOf('fEsuGate') < 0) && (src0.indexOf('gatedByKey') < 0) && (src0.indexOf('machEsu') < 0) && (src0.indexOf('esuBlocked') < 0) && (src0.indexOf('esuTier') < 0));
    chk('gate rimosso: niente query dedicata KB5072653', src0.indexOf("qList.push('KB5072653')") < 0);
    chk('gate rimosso: niente __esu nello scan', (src0.indexOf('__esu:') < 0) && (src0.indexOf('SoftwareLicensingProduct') < 0));
    chk('gate rimosso: niente badge/etichette ESU nella UI', (src0.indexOf('prerequisito ESU') < 0) && (src0.indexOf('TETTO ESU') < 0) && (src0.indexOf('al tetto gratuito') < 0));

    // 3) v2.31.0: verdetto WUA offline (machWu) decide i target
    {
        const grpW = {
            os: 'windows', distro: 'Microsoft Windows 10 Pro', ver: '22H2 (10.0.19045)', displayVer: '22H2',
            machines: { m1: 'vbs-101', m2: 'vbs-102' }, machKbs: { m1: {}, m2: {} },
            machWu: { m1: [{ kb: 'KB5066791', title: '2025-10 Cumulative Update' }, { kb: 'KB5069999', title: '2025-10 Security Update' }], m2: null }, updates: []
        };
        const gb = {}; gb['windows:Windows 10 Pro'] = grpW;
        await obj.osCatalogWindows(gb, fget, []);
        const upW = grpW.updates;
        const kb5066791 = upW.find((u) => u.package == 'KB5066791');
        const kb9999 = upW.find((u) => u.package == 'KB5069999');
        const kb5143583 = upW.find((u) => u.package == 'KB5143583');
        const kb5143000 = upW.find((u) => u.package == 'KB5143000');
        chk('WUA: KB5066791 solo-WUA aggiunto dal catalogo, target m1', (kb5066791 != null) && ((kb5066791.targets || {}).m1 === 1) && ((kb5066791.targets || {}).m2 == null));
        chk('WUA: KB solo-WUA (KB5069999) aggiunto al piano dal catalogo con target m1', (kb9999 != null) && ((kb9999.targets || {}).m1 === 1));
        chk('WUA: riga euristica non nel verdetto -> m1 non e target (KB5143583)', (kb5143583 != null) && ((kb5143583.targets || {}).m1 == null) && ((kb5143583.targets || {}).m2 === 1));
        chk('WUA: macchina senza verdetto (m2) resta sull euristica (KB5143000)', (kb5143000 != null) && ((kb5143000.targets || {}).m2 === 1) && ((kb5143000.targets || {}).m1 == null));
    }

    // 4) parse del verdetto WUA (client) + sorgente WUA intatto
    {
        const pr = obj.pkgOsWuScanParse('__wumiss:KB5066791|2025-10 Cumulative Update for Windows 10\n__wumiss:KB5072653|ESU prep\n__wumissdone:2');
        chk('WUA: parse __wumiss (2 KB, titoli)', (pr.missing.length === 2) && (pr.missing[0].kb === 'KB5066791') && (pr.missing[0].title.indexOf('Cumulative') >= 0) && (pr.done === true));
        chk('WUA: parse __wumisserr', obj.pkgOsWuScanParse('__wumisserr:boom\n__wumissdone:0').err === 'boom');
    }
    const src = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
    chk('WUA: exports pkgOsWuScan/pkgOsWuCab/pkgOsWuScanPoll/pkgOsWuScanParse', (obj.exports.indexOf('pkgOsWuScan') >= 0) && (obj.exports.indexOf('pkgOsWuCab') >= 0) && (obj.exports.indexOf('pkgOsWuScanPoll') >= 0) && (obj.exports.indexOf('pkgOsWuScanParse') >= 0));
    chk('WUA: server assicura wsusscn2.cab nello store (wuscab)', src.indexOf("pluginaction == 'wuscab'") >= 0 && src.indexOf('wsusscn2.cab') >= 0);
    chk('WUA: script AddScanPackageService + ServerSelection=3 + Search IsInstalled=0', (src.indexOf('AddScanPackageService') >= 0) && (src.indexOf('$se.ServerSelection=3') >= 0) && (src.indexOf("$se.Search('IsInstalled=0')") >= 0));
    console.log(FAIL ? 'FAILED' : 'ALL OK');
    process.exit(FAIL);
})();
