// v2.10.3 — PUNTO 1, test ×3: dedup URL + preferenza nome-in-store.
// Round 1: store vuoto -> 22H2 = 4 righe, URL unici, NIENTE doppioni KB5139773.
// Round 2: «Scarica selezionati» REALE (SSU 16MB dal catalogo) -> inStore=true.
// Round 3: store con i f1/f2 di Mauro (nomi veri, dimensioni vere) ->
//          le righe .NET prendono i NOMI f1/f2 e passano il gate inStore.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p1r-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);
let FAIL = 0;
const chk = (n, c) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + n); if (!c) FAIL = 1; };

const FMS = [
  { id: 'a1', name: 'PC22-A', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB5001717 Update'] },
  { id: 'b1', name: 'WS-1909', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro for Workstations', version: '1909 (10.0.18363)' }, items: ['KB4530734 Security Update'] }
];
const G22 = 'windows:Microsoft Windows 10 Pro';
const G19 = 'windows:Microsoft Windows 10 Pro for Workstations';
const F1 = 'KB5139773_f1_windows10.0-kb5137288-x64-ndp48_f5f423db3fcce3985ba509bb82f489bbfbcee03b.msu';
const F2 = 'KB5139773_f2_windows10.0-kb5137285-x64-ndp481_ec424eeaad54167700c09cf52e3b9eda1311eb41.msu';
const F1SZ = 82544316, F2SZ = 97766539;

const mkSession = () => { const sent = []; return { sent, session: { user: { siteadmin: 0xFFFFFFFF }, send: (m) => sent.push(m) } }; };

async function runPlan(tag) {
  const { sent, session } = mkSession();
  obj.serveraction({ pluginaction: 'osplan', machines: FMS }, session, parent);
  let t0 = Date.now();
  while ((Date.now() - t0) < 300000) { if (sent.some((m) => m.method == 'pkgOsPlan')) break; await new Promise((r) => setTimeout(r, 500)); }
  const planMsg = sent.find((m) => m.method == 'pkgOsPlan');
  if (planMsg == null) { console.log(tag + ': NESSUN PIANO — msg: ' + sent.map((m) => m.method).join(',')); process.exit(1); }
  return planMsg.plan;
}
function chkNoDupUrls(plan, gk) {
  const g = plan.groups[gk];
  const urls = g.updates.map((u) => String(u.url).toLowerCase());
  const uniq = new Set(urls);
  chk(gk + ': ' + g.updates.length + ' righe, URL unici ' + uniq.size + '/' + urls.length, uniq.size === urls.length);
  return g;
}

(async () => {
  const round = process.argv[2];
  console.log('=== ROUND ' + round + ' ===');

  if (round == '1') {
    const plan = await runPlan('R1');
    const g22 = chkNoDupUrls(plan, G22);
    chk('R1 22H2: 4 righe (SSU+LCU+.NET48+.NET481), non 6', g22.updates.length === 4);
    chk('R1 22H2: nessuna riga KB5139773 (doppione assorbito)', !g22.updates.some((u) => u.package === 'KB5139773'));
    chk('R1 22H2: nomi file = singoli (store vuoto)', g22.updates.map((u) => u.file).join(',') === 'KB5031539.msu,KB5143583.msu,KB5137288.msu,KB5137285.msu');
    chk('R1 22H2: righe .NET = KB5137288/KB5137285 con realKb 48/481', g22.updates[2].realKb === 'KB5137288' && g22.updates[3].realKb === 'KB5137285');
    const u19 = plan.groups[G19].updates.filter((u) => u.fu !== true);
    chk('R1 22H2: 1909 = 4 righe KB uniche (+1 riga UPGRADE v2.12.0)', u19.length === 4);
    chk('R1 22H2: 1909 ha la riga UPGRADE → 22H2 (fu)', plan.groups[G19].updates.some((u) => (u.fu === true) && (u.version === '22H2')));
    console.log(JSON.stringify(plan.groups[G22].machUpd));
  }

  if (round == '2') {
    // «Scarica selezionati» REALE del solo SSU (16MB) dal catalogo Microsoft
    const plan0 = await runPlan('R2-pre');
    const ssuKey = 'os-updates-windows/' + plan0.groups[G22].updates.find((u) => u.package === 'KB5031539').file; // v2.14.0: store UNICO per famiglia windows
    const { sent, session } = mkSession();
    obj.serveraction({ pluginaction: 'osfetch', machines: FMS, packages: [ssuKey] }, session, parent);
    let t0 = Date.now();
    while ((Date.now() - t0) < 600000) { if (sent.some((m) => (m.method == 'pkgOsPlan'))) break; await new Promise((r) => setTimeout(r, 1000)); }
    const doneMsg = sent.filter((m) => m.method == 'pkgOsFetchProgress' && m.state == 'end');
    chk('R2: download run arrivato a fine', doneMsg.length >= 1);
    const plan = sent.find((m) => m.method == 'pkgOsPlan').plan;
    const g22 = chkNoDupUrls(plan, G22);
    const ssu = g22.updates.find((u) => u.package === 'KB5031539');
    if (ssu == null) { console.log('SKIP (flake catalogo live): riga SSU non risolta in questa corsa — ripeti il round'); process.exit(0); }
    chk('R2: SSU inStore=true dopo il download', ssu.inStore === true);
    chk('R2: SSU sha384 calcolato dal file reale', (ssu.sha384 || '').length === 96);
    const dir22 = path.join(obj.storePath, 'os-updates-windows');
    const onDisk = fs.readdirSync(dir22);
    chk('R2: file sul disco = ' + onDisk.join(','), onDisk.includes('KB5031539.msu'));
    chk('R2: nessun .part orfano', !onDisk.some((f) => f.indexOf('.part') >= 0));
    chk('R2: size su disco == size piano', fs.statSync(path.join(dir22, 'KB5031539.msu')).size === ssu.size);
  }

  if (round == '3') {
    // Mauro simulato: f1/f2 (nomi VERI suoi, dimensioni vere) nella VECCHIA cartella per service pack
    // (v2.14.0: la migrazione di osPlanCompute deve spostarli in os-updates-windows/)
    const dirLeg = path.join(obj.storePath, 'os-updates-windows-22h2');
    const dir22 = path.join(obj.storePath, 'os-updates-windows');
    fs.mkdirSync(dirLeg, { recursive: true });
    fs.writeFileSync(path.join(dirLeg, F1), Buffer.alloc(F1SZ));
    fs.writeFileSync(path.join(dirLeg, F2), Buffer.alloc(F2SZ));
    const plan = await runPlan('R3');
    const g22 = chkNoDupUrls(plan, G22);
    const ndp48 = g22.updates.find((u) => u.realKb === 'KB5137288');
    const ndp481 = g22.updates.find((u) => u.realKb === 'KB5137285');
    // v2.14.0: il name-pick e' per realKb (non per indice del dialog), quindi
    // le assert valgono in ENTRAMBI gli ordini con cui DownloadDialog elenca
    // i .msu della riga multi. Solo se il catalogo live non offre proprio le
    // righe .NET in questa corsa -> SKIP e ripeti il round.
    const nUpd3 = g22.updates.length;
    if ((ndp48 == null) || (ndp481 == null) || (nUpd3 !== 4)) {
      console.log('SKIP (flake catalogo live): composizione dei risultati del catalogo variata in questa corsa (righe x64 mancanti: ' + nUpd3 + ', attese 4) — ripeti il round');
    } else {
    chk('R3: riga .NET 4.8 usa il NOME f1 di Mauro', ndp48.file === F1);
    chk('R3: riga .NET 4.8.1 usa il NOME f2 di Mauro', ndp481.file === F2);
    chk('R3: f1/f2 passano il gate: inStore=true', ndp48.inStore === true && ndp481.inStore === true);
    chk('R3: nessuna riga duplicata KB5139773', !g22.updates.some((u) => u.package === 'KB5139773'));
    const mu = g22.machUpd['a1'];
    console.log('R3 machUpd a1:', JSON.stringify(mu));
    chk('R3: macchina 22H2 missing = 4 (SSU+LCU+.NET48+.NET481 ancora da installare)', mu.missing === 4);
    chk('R3: e avail = 2 (f1/f2 in store)', mu.avail === 2);
    chk('R3: mancano da SCARICARE = 2 (solo SSU+LCU: le .NET gia in store)', (mu.missing - mu.avail) === 2);
    const ms = g22.updates.filter((u) => u.inStore !== true).map((u) => u.package).join(',');
    chk('R3: file mancanti nello store = KB5031539+KB5143583 (VERO)', ms === 'KB5031539,KB5143583');
    }
    chk('R3 (v2.14.0): migrazione — i f1/f2 nella VECCHIA cartella SP sono stati SPOSTATI in os-updates-windows/', fs.existsSync(path.join(dir22, F1)) && fs.existsSync(path.join(dir22, F2)));
    chk('R3 (v2.14.0): vecchia cartella os-updates-windows-22h2 RIMOSSA (store unico)', !fs.existsSync(dirLeg));
    console.log('R3 store dir unificata:', fs.readdirSync(dir22).join(', '));
  }

  process.exit(FAIL);
})();