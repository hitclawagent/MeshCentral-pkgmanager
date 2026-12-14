// Harness v2.10.2 — PUNTO 1: piano REALE (catalogo Microsoft vero) per i
// due gruppi Windows reali di Mauro, poi download reale e ri-verifica.
const fs = require('fs'), path = require('path'), osm = require('os');
const tmp = fs.mkdtempSync(path.join(osm.tmpdir(), 'pkgm-p1-'));
const parent = { fs, path, parent: { datapath: tmp, config: { settings: { plugins: {} } } }, db: { getPlugins: (cb) => cb(null, []) } };
const obj = require(path.join(__dirname, '..', 'pkgmanager.js')).pkgmanager(parent);

const FMS = [
  // Gruppo reale 22H2 di Mauro (25 macchine — qui bastano 3 finte, stesso OS)
  { id: 'a1', name: 'PC22-A', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB2267602 Security Update', 'KB5001717 Update', 'KB5031356 Security Update'] },
  { id: 'a2', name: 'PC22-B', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5034441 Security Update', 'KB5030211 Security Update'] },
  { id: 'a3', name: 'PC22-C', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro', version: '22H2 (10.0.19045)' }, items: ['KB5001717 Update'] },
  // Gruppo reale Workstations 1909 (la macchina sola di Mauro)
  { id: 'b1', name: 'WS-1909', os: 'windows', osInfo: { name: 'Microsoft Windows 10 Pro for Workstations', version: '1909 (10.0.18363)' }, items: ['KB4530734 Security Update'] }
];

(async () => {
  const round = process.argv[2] || '1';
  console.log('=== ROUND ' + round + ' ===');
  // --- osplan reale ---
  let sent = [];
  const session = { user: { siteadmin: 0xFFFFFFFF }, send: (m) => sent.push(m) };
  await new Promise((res) => { obj.serveraction({ pluginaction: 'osplan', machines: FMS }, session, parent); setTimeout(res, 10); });
  // aspetta il messaggio pkgOsPlan
  let t0 = Date.now();
  while ((Date.now() - t0) < 600000) { if (sent.some((m) => m.method == 'pkgOsPlan')) break; await new Promise((r) => setTimeout(r, 500)); }
  const planMsg = sent.find((m) => m.method == 'pkgOsPlan');
  if (planMsg == null) { console.log('NESSUN PIANO. Messaggi:', sent.map((m) => m.method).join(',')); process.exit(1); }
  const plan = planMsg.plan;
  console.log('groupKeys:', plan.groupKeys);
  for (const gk of plan.groupKeys) {
    const g = plan.groups[gk];
    console.log('\nGRUPPO ' + gk + ' — storeDir=' + g.storeDirName + ' — machines=' + Object.keys(g.machines).length);
    for (const u of g.updates) {
      console.log('  ' + u.package + ' | file=' + u.file + ' | size=' + u.size + ' | targets=' + Object.keys(u.targets || {}).length + ' | inStore=' + u.inStore + ' | title=' + (u.title || '').slice(0, 60));
    }
    console.log('  machUpd:', JSON.stringify(g.machUpd));
  }
  console.log('\nskipped:', JSON.stringify(plan.skipped || []).slice(0, 1500));

  // --- verifica store dopo eventuale round di download ---
  for (const gk of plan.groupKeys) {
    const g = plan.groups[gk];
    const dir = path.join(obj.storePath, g.storeDirName);
    try { console.log('STORE ' + g.storeDirName + ': ' + fs.readdirSync(dir).join(', ')); } catch (e) { console.log('STORE ' + g.storeDirName + ': assente'); }
  }
  process.exit(0);
})();