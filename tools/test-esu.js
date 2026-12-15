// v2.33.0 — TETTO ESU RIMOSSO (il resto resta): test funzionale di
// osCatalogWindows con catalogo Microsoft finto (HTML + DownloadDialog + HEAD).
// Verifica:
//  1) Win10 22H2 senza licenza: candidato gratuito KB5066791 ANCORA nel piano,
//     righe ESU (KB5143583) nel piano e ORA target normali delle macchine che
//     non ce l'hanno (gate licenza via); niente esuBlocked/esuTier;
//     prerequisito KB5072653 ancora con target solo a chi ha KB5066791+;
//  2) Win10 22H2 con __esu:1: comportamento identico (nessuna differenza);
//  3) Windows 11: invariato;
//  4) verdetto WUA offline (machWu): decide i target per le macchine che
//     l'hanno, l'euristica per le altre; nessun filtro licenza sui KB WUA.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-esu-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
obj.ensureBinaries = function () { };
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const G1 = '11111111-1111-1111-1111-111111111111'; // KB5143583 (dic 2026)
const G2 = '22222222-2222-2222-2222-222222222222'; // KB5066791 (ott 2025)
const G3 = '33333333-3333-3333-3333-333333333333'; // KB5068781 (nov 2025)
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
    + row(G2, '2025-10 Cumulative Update for Windows 10 Version 22H2 for x64-based Systems (KB5066791)', 'Security Updates', '10/14/2025')
    + '</table>';
const fget = async function (url) {
    const d = decodeURIComponent(String(url));
    if (d.indexOf('KB5069999') >= 0) { return Buffer.from(wuOnlyHtml); }
    if (d.indexOf('KB5066791') >= 0) { return Buffer.from(wuOnlyHtml); }
    if (d.indexOf('KB5072653') >= 0) { return Buffer.from(''); }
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
    // 1) Win10 22H2 senza licenza — il resto resta, il tetto no
    let r = await run('Windows 10 Pro', false);
    let pk = r.grp.updates.map((u) => u.package);
    chk('Win10: KB5066791 (candidato gratuito) ancora nel piano', pk.indexOf('KB5066791') >= 0);
    chk('Win10: KB5066791 target di m1 (m2 ce l\'ha gia), non di m2', ((r.grp.updates.find((u) => u.package == 'KB5066791').targets || {}).m1 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5066791').targets || {}).m2 == null));
    chk('Win10: KB5143583 (ESU dic 2026) nel piano', pk.indexOf('KB5143583') >= 0);
    chk('Win10: KB5143583 ORA e target di m1 e m2 (gate licenza via)', ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m1 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m2 === 1));
    chk('Win10: KB5068781 (stessa linea) non elencato', pk.indexOf('KB5068781') < 0);
    chk('Win10: niente esuBlocked ne esuTier sul gruppo', (r.grp.esuBlocked == null) && (r.grp.esuTier == null));
    chk('Win10: prereq KB5072653 ancora nel piano (query dedicata)', pk.indexOf('KB5072653') >= 0);
    chk('Win10: prereq KB5072653 target solo di m2 (ha KB5066791), non di m1', ((r.grp.updates.find((u) => u.package == 'KB5072653').targets || {}).m2 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5072653').targets || {}).m1 == null));
    chk('Win10: KB5072653 non e flagged esu', r.grp.updates.find((u) => u.package == 'KB5072653').esu !== true);

    // 2) Win10 22H2 con licenza: stesso piano (il gate non esiste piu')
    r = await run('Windows 10 Pro', true);
    pk = r.grp.updates.map((u) => u.package);
    chk('licensed: KB5143583 target di m1 e m2', (pk.indexOf('KB5143583') >= 0) && ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m1 === 1) && ((r.grp.updates.find((u) => u.package == 'KB5143583').targets || {}).m2 === 1));
    chk('licensed: KB5066791 ancora nel piano con target m1 (niente supersessione licenza)', (pk.indexOf('KB5066791') >= 0) && ((r.grp.updates.find((u) => u.package == 'KB5066791').targets || {}).m1 === 1));
    chk('licensed: nessun esuBlocked/esuTier', (r.grp.esuBlocked == null) && (r.grp.esuTier == null));

    // 3) Windows 11: invariato
    r = await run('Windows 11 Pro', false);
    pk = r.grp.updates.map((u) => u.package);
    chk('Win11: KB5143583 (riga piu recente) e candidata', pk.indexOf('KB5143583') >= 0);
    chk('Win11: nessun esuBlocked/esuTier', (r.grp.esuBlocked == null) && (r.grp.esuTier == null));

    const srcAll = fs.readFileSync(path.join(__dirname, '..', 'pkgmanager.js'), 'utf8');
    const src0 = srcAll.slice(srcAll.indexOf('*/') + 2); // solo codice, senza commento di testa
    chk('resta: fEsuGate/gatedByKey/machEsu nel codice', (src0.indexOf('fEsuGate') >= 0) && (src0.indexOf('gatedByKey') >= 0) && (src0.indexOf('machEsu') >= 0));
    chk('resta: prereq query KB5072653 + esenzione + etichetta', (src0.indexOf("qList.push('KB5072653')") >= 0) && (src0.indexOf("if (r.kb === 'KB5072653') { return false; }") >= 0) && (src0.indexOf('prerequisito ESU') >= 0));
    chk('tolto: niente esuBlocked/esuTier/esuCap nel codice', (src0.indexOf('esuBlocked') < 0) && (src0.indexOf('esuTier') < 0) && (src0.indexOf('esuCap') < 0));
    chk('tolto: niente «al tetto gratuito», TETTO ESU, badge ⚠ ESU nel codice', (src0.indexOf('al tetto gratuito') < 0) && (src0.indexOf('TETTO ESU') < 0) && (src0.indexOf('⚠ ESU') < 0));
    chk('tolto: fTgt senza condizioni di licenza', (src0.indexOf('(rowC.esu === true) && !((grp.machEsu') < 0) && (src0.indexOf('gatedByKey[kT] != null) && (grp.machEsu') < 0));
    chk('tolto: verdetto WUA senza gate licenza (niente isEsuW)', src0.indexOf('isEsuW') < 0);
    chk('resta: scan __esu (SoftwareLicensingProduct) e payload', (src0.indexOf('__esu:"') >= 0) && (src0.indexOf("Name like \\'%ESU%\\'") >= 0));

    // 4) v2.31.0: verdetto WUA offline (machWu) decide i target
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
        const kb5143583 = upW.find((u) => u.package == 'KB5143583');
        const kb5143000 = upW.find((u) => u.package == 'KB5143000');
        chk('WUA: KB5066791 target di m1 (verdetto) e m2 (euristica, senza verdetto)', (kb5066791 != null) && ((kb5066791.targets || {}).m1 === 1) && ((kb5066791.targets || {}).m2 === 1));
        chk('WUA: KB solo-WUA (KB5069999) aggiunto dal catalogo con target m1', (kb9999 != null) && ((kb9999.targets || {}).m1 === 1));
        chk('WUA: riga euristica non nel verdetto -> m1 non e target (KB5143583), m2 si', (kb5143583 != null) && ((kb5143583.targets || {}).m1 == null) && ((kb5143583.targets || {}).m2 === 1));
        chk('WUA: macchina senza verdetto (m2) resta sull euristica (KB5143000)', (kb5143000 != null) && ((kb5143000.targets || {}).m2 === 1) && ((kb5143000.targets || {}).m1 == null));
    }
    {
        const pr = obj.pkgOsWuScanParse('__wumiss:KB5066791|2025-10 Cumulative Update for Windows 10\n__wumiss:KB5072653|ESU prep\n__wumissdone:2');
        chk('WUA: parse __wumiss (2 KB, titoli)', (pr.missing.length === 2) && (pr.missing[0].kb === 'KB5066791') && (pr.missing[0].title.indexOf('Cumulative') >= 0) && (pr.done === true));
        chk('WUA: parse __wumisserr', obj.pkgOsWuScanParse('__wumisserr:boom\n__wumissdone:0').err === 'boom');
    }
    chk('WUA: exports pkgOsWuScan/pkgOsWuCab/pkgOsWuScanPoll/pkgOsWuScanParse', (obj.exports.indexOf('pkgOsWuScan') >= 0) && (obj.exports.indexOf('pkgOsWuCab') >= 0) && (obj.exports.indexOf('pkgOsWuScanPoll') >= 0) && (obj.exports.indexOf('pkgOsWuScanParse') >= 0));
    chk('WUA: server assicura wsusscn2.cab nello store (wuscab)', srcAll.indexOf("pluginaction == 'wuscab'") >= 0 && srcAll.indexOf('wsusscn2.cab') >= 0);
    chk('WUA: script AddScanPackageService + ServerSelection=3 + Search IsInstalled=0', (srcAll.indexOf('AddScanPackageService') >= 0) && (srcAll.indexOf('$se.ServerSelection=3') >= 0) && (srcAll.indexOf("$se.Search('IsInstalled=0')") >= 0));
    console.log(FAIL ? 'FAILED' : 'ALL OK');
    process.exit(FAIL);
})();
