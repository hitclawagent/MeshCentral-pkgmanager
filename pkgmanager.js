/**
 * MeshCentral Package Manager plugin ("pkgmanager") — v2.0.3.
 *
 *     v2.35.0 RIPARTENZA DA v2.28.10 (Mauro: «ripristina la versione
 *     precedente, così come è, senza applicare le modifiche dette
 *     prima»): il codice torna ESATTAMENTE a v2.28.10 — l'ultima versione
 *     PRIMA del tetto ESU. Fuori tutto il blocco 2.29.x-2.34.x (tetto
 *     licenza ESU, righe ESU, prerequisito KB5072653, scansione WUA
 *     offline wsusscn2.cab). Avanza solo il numero di versione per
 *     consentire l'aggiornamento del plugin. Una modifica per volta da qui.
 *
 *     v2.38.0 SCANSIONE DETACHED + SCHEDA STATO (Mauro: «il servizio di
 *     scansione wsus non deve frizzare gli agenti, adesso ho 22 macchine
 *     frizzate»): la scansione WUA NON gira piu' dentro la runcommand
 *     dell'agente (era la causa del freeze: Search COM senza tetto agganciato
 *     al figlio dell'agente). Ora la runcommand e' un lanciatore di 2-3s che
 *     lancia un worker PowerShell DETACHED (ver .ps1, solo ASCII): il worker
 *     scarica il cab a 3 vie (curl max-time 1800) e fa la Search in un JOB
 *     con tetto 25 min (Wait-Job -Timeout) — se WUA si incastra il job muore,
 *     il verdetto e' "timeout" e la macchina resta viva. Il client legge
 *     status/result.txt con mini-runcommands ogni 10s: la scheda «Avanzamento
 *     aggiornamenti» diventa «Stato» con feedback REALE per macchina (fase,
 *     via del cab, percentuale, eta' dell'ultima risposta) al posto del solo
 *     timer. Lotti di 4 macchine sfalsati di 45s.
 *
 *     v2.37.0 CONSEGNA CAB A 3 VIE (idea di Mauro, approvata [m:7697]): niente
 *     piu' 705 MB copiati su OGNI macchina quando evitabile. Il plugin ora
 *     serve wsusscn2.cab in 3 modi, con guard automatici e messaggio in chat
 *     su quale via e' stata usata e perche':
 *       1) URL DIRETTO Microsoft (https://catalog.s.download.windowsupdate.com/...)
 *          — il client prova con curl SENZA -k: se il certificato e' attendibile
 *          e la rete arriva a Microsoft, la via e' la piu' pulita;
 *       2) SERVER HTTP del PLUGIN (modulo http nativo di Node, nessuna
 *          dipendenza esterna, porta effimera del processo server) — serve il
 *          cab dallo store del server con il token in query; WinHTTP/WUA puo'
 *          puntare a un URL di questo tipo;
 *       3) FALLBACK COPIA via pkgstore.ashx + curl -k — il comportamento di
 *          oggi: garantito sempre (token valido, niente verifica certificato),
 *          copia su ogni macchina una tantum.
 *     WUA scarica il cab UNA volta per macchina e lo mette in cache: le
 *     scansioni successive sono locali. L'URL del server interno viene
 *     composto dall'IP LAN reale dell'agente (il server si scopre da solo,
 *     senza override di configurazione).
 *
 *     v2.36.0 SCANSIONE WUA OFFLINE su base 2.28.10 (Passo 1 concordato con
 *     Mauro dopo la diagnosi del 15/12: gli agenti erano congelati, il
 *     plugin no): il Windows Update Agent valuta l'applicabilita' SUL
 *     dispositivo usando il cab Microsoft firmato wsusscn2.cab
 *     (AddScanPackageService, ServerSelection=3/ssOthers, ServiceID,
 *     Search("IsInstalled=0")), senza rete. Il server assicura wsusscn2.cab
 *     nello store (os-updates-windows/, lo scarica dal link ufficiale MS,
 *     ~705 MB) e ORA mostra il PROGRESSO del download (percentuale + MB,
 *     ogni 3s); nuovo bottone «Aggiorna catalogo Windows (wsuscab2)» nel
 *     riquadro «Pacchetti rilevati» per aggiornare il cab senza lanciare la
 *     scansione; bottone «Scansione WUA offline» nella riga comandi. Il
 *     client esegue lo script sulle macchine Windows e raccoglie i KB
 *     mancanti (__wumiss:KB|title); osPlanCompute usa il verdetto per i
 *     target (machWu) e aggiunge al piano i KB WUA non gia' presenti (query
 *     catalogo per KB), SENZA nessun gate licenza. Fallback: euristica.
 *
 *     v2.2.24 DELTA FILTER + AUTO RESCAN: catalog rows titled "Delta" are
 *     excluded (they cannot install standalone -> wusa exit 2
 *     ERROR_FILE_NOT_FOUND); small positive exit codes are Win32 errors
 *     (the "OK (codice WU 2)" mislabel), only >= 0x240000 are WU
 *     successes; when every machine completes, an automatic re-scan
 *     verifies the outcome and shrinks the missing list.
 *
 *     v2.2.23 WUSA EXIT CODE MAP: 2359302 = 0x240006 WU_S_REBOOT_REQUIRED
 *     (SUCCESS + reboot needed) was misclassified as error — the whole
 *     fleet "ERR" was actually a completed install pending reboot. Map:
 *     0 OK, 3010 reboot, 2359302 reboot (WU), 2359297 already installed,
 *     any positive = WU success code, negative = real failure (hex shown).
 *
 *     v2.2.22 PS IF-CHAIN FIX: the generated PowerShell joins lines with
 *     "; " — an elseif on its own statement is a CommandNotFound error
 *     ("Termine 'elseif' non riconosciuto") that fires AFTER wusa already
 *     ran, masking the real exit code. The if/elseif/else chain is now a
 *     single statement.
 *
 *     v2.11.1 NO AUTO-RESCAN (Mauro: «puoi anche lasciare che prema io
 *     il tasto per il rescan, basta che funzioni») — the one-shot
 *     auto-rescan of v2.11.0 (itself one-shot and run-gated) is OUT: at
 *     run completion the client only REMEMBERS to press «Scansiona
 *     macchine» for the fresh verdict. The manual flow is complete (incremental plan on answers,
 *     NA-registry coverage from v2.11.0).
 *
 *     v2.11.0 NA-REGISTRY + AUTO-VERIFY (Mauro, punto 2: le macchine
 *     «fanno tutti i passaggi ma risultano sempre non aggiornate»).
 *     Two roots: (1) a KB wusa refuses — NON APPLICABILE 0x80240017 (the
 *     .NET 4.8.1 CU on machines without that runtime) or GIA' INSTALLATO
 *     2359297 — never appears in Get-HotFix, so the plan row stayed
 *     «mancante» forever and the machine never turned «Aggiornata».
 *     The instprog ping now records the covered KBs per machine
 *     (install-runs/na.json) and osCatalogWindows skips them as targets.
 *     (2) The verdict is computed from the plan, and the plan from the
 *     inventory scan — nothing recomputed it after the install, so it
 *     stayed frozen. When a run completes on ALL its machines (and no
 *     other run is still in flight), the client triggers ONE re-scan —
 *     one-shot per run, unlike the removed ghost-generating autoRescan.
 *
 *     v2.10.3 SAME-URL DEDUP (Mauro: «anche se scarico i pacchetti di
 *     aggiornamento dice sempre che mancano»): two catalog rows can offer
 *     the SAME .msu under two expected names — KB5137288 (single «.NET 3.5
 *     and 4.8» row) and KB5139773_f1 (file #1 of the multi «3.5, 4.8 and
 *     4.8.1» row) share one byte-identical URL (as do KB5137285/_f2). The
 *     plan used to carry BOTH rows: download under one name left the other
 *     row «mancante» forever (Mauro's eternal-missing), with the same bits
 *     downloaded twice. osCatalogWindows now dedupes per URL, merges the
 *     per-machine targets, and keeps as file name the one ALREADY present
 *     and whole in the store (f1/f2 stay valid). The packages view shows
 *     the expected path+name on missing rows (tooltip) for self-check.
 *
 *     v2.10.2 DROPDOWN WIRED (Mauro: «cambio la selezione del sistema
 *     operativo e non cambia nulla»): pkgOsPlanSelChange (the «Sistema
 *     operativo» onchange) previously re-rendered ONLY the dropdown itself —
 *     machines and packages stayed frozen; and pkgOsPkgsRender built rows
 *     from ALL groups, so packages were never group-filtered in the first
 *     place. Now onchange re-renders packages AND machines after the plan,
 *     and pkgOsPkgsRender scopes to the selected group (default: first).
 *     «Seleziona tutte le mancanti» follows the filtered rows.
 *
 *     v2.10.1 GROUP-SCOPED VIEW (Mauro: «quando seleziono il sistema
 *     operativo cambino anche i pacchetti e le macchine di quel sistema —
 *     non lasciami tutto mischiato»): «Macchine scansionate» now shows ONLY
 *     the machines of the group picked in the «Sistema operativo» dropdown
 *     (the panel header counts that group), «tutte» selects only that
 *     group's machines, and switching the selector switches machines,
 *     counts and checkboxes together. The packages panel already filtered
 *     per group — now the whole view agrees with the selector.
 *
 *     v2.10.0 WATCH REGISTRY (Mauro: «facciamo un nostro registro interno:
 *     quando parte l'aggiornamento di una macchina segniamo data/ora/
 *     macchina, e quando termina o risulta aggiornata la voce esce dal
 *     registro — così sappiamo sempre quali sono le macchine da tenere
 *     d'occhio»): the multi-run resume panel is REPLACED by a simple
 *     machine watch registry, server-side and persisted (install-runs/
 *     watch.json). Entries are added when an install starts (one per
 *     machine, newest run wins), removed when the machine's run ends
 *     (done-marker ping) or when the plan says Aggiornata (missing==0,
 *     pruned at plan compute and after downloads). «Avanzamento
 *     aggiornamenti» now renders THE REGISTRY (machine, start time,
 *     elapsed) with live lines only for runs started in THIS page; no
 *     client-side run resume anymore (that's what made ghosts), and the
 *     automatic post-install rescan (the «seconda scansione che non
 *     completa mai») is GONE — rescan is manual.
 *
 *     v2.9.6 RESUME VISIBLE (Mauro: «continuo a non vedere niente», log
 *     con 3 run riprese dal disco): the liveness check of pkgInstallState
 *     iterated the PROGRESS LINES (machs) — a run resumed from disk whose
 *     pings all 403'd during a token rotation has an EMPTY machs map, so
 *     anyLive stayed false and the client DISCARDED the run: panel empty
 *     although the server had resumed it. The check now walks the META
 *     machines (joined by NAME — the ping registry keys by hostname):
 *     never-heard = live. Machines never heard from get the freeze clock
 *     too (lastAt falls back to run.started), so silent machines show
 *     «⚠ nessun progresso da Xm» instead of an eternal «in attesa».
 *
 *     v2.9.5 PING AUTH BY RUN-ID (Mauro: «continuo a non vedere niente»):
 *     the persisted token only helps FUTURE boots — the run already in
 *     flight still embeds the token of the boot it started under, which
 *     was never written anywhere: every ping 403s and the panel stays
 *     mute. The ping (op=instprog) now authenticates with the RUN ID as
 *     a second factor: a ping passes if the token matches OR the rid is
 *     a known run in the (disk-persisted) registry — rids are random and
 *     only installed scripts carry them. Real artifact downloads stay
 *     token-only. So runs survive ANY token rotation, including the
 *     one that already happened.
 *
 *     v2.9.4 PERSISTENT DOWNLOAD TOKEN + CLIENT-SIDE PROGRESS (Mauro:
 *     «il tuo sistema a quanto pare non funziona» + «cerca nella
 *     manualistica WSUS un comando per l'avanzamento lato client»):
 *     (1) dlToken was regenerated at EVERY server start — in-flight
 *     install scripts kept pinging with the embedded OLD token -> 403 on
 *     every ping forever: the resume repopulated the panel but nothing new
 *     arrived. The token now persists on disk (dlToken.txt, 48 hex) and is
 *     reused across restarts, so machine pings survive server reboots.
 *     (2) WUApi has no status poller and COM events are unreliable through
 *     the agent, so real-time client progress comes from the client-side
 *     sources (the «WSUS client manual»): a background job polls
 *     %windir%\SoftwareDistribution\Download total bytes every 10s during
 *     WUA downloads («download WU in corso: X MB»), and CBS.log (the
 *     servicing engine log) growth every 15s during installs («CBS.log +X
 *     KB negli ultimi 15s - servicing ATTIVO») — proof-of-life that also
 *     feeds the freeze clock, for both airgap wusa and WUA paths. Jobs are
 *     stopped on exit paths; all PS stays ASCII.
 *
 *     v2.9.3 MULTI-RUN INSTALL PANEL (Mauro: «se metto ad aggiornare piu'
 *     macchine in tempi diversi, le prime spariscono dagli Avanzamenti»):
 *     the client tracked ONE run (window.pkgmanagerInstallRun) — a new
 *     «Aggiorna» REPLACED it and the earlier machines vanished from the
 *     panel. Runs now live in window.pkgmanagerInstallRuns[rid] (cap 20,
 *     oldest finished drop), ONE global 2s poll serves every unfinished
 *     run, d2 feed and pkgInstallProg route per rid, the panel renders ALL
 *     runs (newest first, completed ones stay marked «terminata»), and the
 *     resume (pkgInstallState) restores EVERY unfinished run from the
 *     server, not just the newest.
 *
 *     v2.9.2 MACHUPD AFTER DOWNLOAD (Mauro: «i file ci sono entrambi,
 *     byte-perfect, ma la riga dice mancano»): osfetch mutates inStore=true
 *     on the plan object while downloading, but machUpd (the per-machine
 *     {missing, avail} counts) was computed ONCE inside osPlanCompute
 *     BEFORE the downloads — so the plan sent at download end kept the
 *     pre-download counts and the machine row said «N pacchetti mancanti»
 *     (red) with the files complete in the store. machUpd is now computed by
 *     obj.osMachUpdCompute(grp), called both at plan-compute and at osfetch
 *     end (after downloads, before the plan is sent).
 *
 *     v2.9.1 STORE GATE REASON (Mauro: «i file ci sono entrambi ma mi
 *     dice mancanti»): when a file IS on disk but fails the size gate the
 *     plan now carries the WHY — storeState=truncated (X bytes on Y
 *     expected: download was interrupted) — shown in «Pacchetti rilevati»
 *     as a red "✗ troncato X/Y MB" cell instead of a generic KB count, so
 *     present-but-incomplete files are diagnosed at a glance. Expected size
 *     unknown (HEAD failed): >512KB files pass. NB: verified live today —
 *     KB5139773 real sizes 97766539 + 82544316 = 180310855 = the row sum,
 *     and complete files DO pass the gate (pipeline test).
 *
 *     v2.9.0 PERSISTENT INSTALL RUNS (Mauro: «avevo un aggiornamento in
 *     corso, ho aggiornato il plugin, ora non so piu' a che punto era»):
 *     the progress registry was RAM-only — a server/plugin restart (plugin
 *     update) lost the panel and every trace. Runs are now persisted:
 *     install-runs/inst-<rid>.json (meta: kind/mode/machines/started/done)
 *     + inst-<rid>.log (one JSON line per pinged progress line). The client
 *     registers the run meta at start (instprogbegin) and, when the OS view
 *     opens, asks for the active runs (instprogstate -> pkgInstallState) and
 *     RESUMES the newest unfinished one: panel repopulated with the pinged
 *     lines saved on disk, idle clock and 2s poll reattached. Completed runs
 *     are marked done on disk (TTL 24h) and not resumed. NB: the PS script on
 *     the machine keeps pinging its rid after the server restarts, so new
 *     steps still stream in (lines pinged while the server was down are
 *     fire-and-forget and lost).
 *
 *     v2.8.0 MULTIFILE CATALOG (Mauro: «lo scarico, dice scaricato, ma il
 *     piano continua a dirlo mancante, anche dopo il riavvio»): KB5139773
 *     is the ".NET Framework 3.5+4.8+4.8.1" CU whose DownloadDialog offers
 *     TWO files (481 93.2 MiB + 48 78.7 MiB) while the catalog row says
 *     originalSize = 172.0 MiB = THE SUM of both. The plan downloaded only
 *     files[0] but gated the store check against the row size — the file
 *     could never be "complete" -> missing forever, download loop. Now:
 *     every dialog file becomes its own update entry (file
 *     KB..._f<n>_<realname>.msu), size per file is the REAL one via HEAD
 *     (not the row sum), and the per-machine target check ALSO matches the
 *     file's REAL KB (kb5137285/... — what Get-HotFix registers after
 *     install) so an installed flavor drops out of the targets on rescan.
 *
 *     v2.7.2 DOWNLOAD LOCK (Mauro: ENOENT rename .part -> .msu): two
 *     concurrent osfetch runs raced on the SAME .part path — the first to
 *     finish renamed it, the second got ENOENT (and left nothing usable).
 *     Triple fix: the client refuses a second «Scarica selezionati» while
 *     one download runs; the server osfetch has a fetchBusy re-entry lock
 *     (released in finally); each download writes a UNIQUE temp
 *     (file.part-<pid>-<rnd>) cleaned up on error, plus a pre-check that
 *     skips files already complete in the store (two groups can share one
 *     storeDirName). Write-stream errors (ENOSPC...) now fail cleanly
 *     instead of hanging on a drain that never comes.
 *
 *     v2.7.1 GROUP AUTO-SWITCH (Mauro: «seleziono la macchina, do
 *     aggiorna e mi dice che non ho selezionato nessuna macchina»): the
 *     install buttons acted on the OS group chosen in the «Sistema
 *     operativo» dropdown (default: the FIRST) — a checked machine living
 *     in a different group was reported as "not selected" and nothing ran.
 *     Now «Aggiorna online» and «Installa da store locale» auto-switch the
 *     selector to the group that owns the checked machines (the one with
 *     the most picks if they span groups), and say so; machines in other
 *     groups are listed as excluded. Machine rows show a subtle
 *     "[gruppo: ...]" hint when the plan has more than one group.
 *
 *     v2.7.0 REAL-TIME INSTALL PROGRESS (Mauro: «mi serve sapere in tempo
 *     reale se le macchine si frizzano o se gli aggiornamenti danno errori
 *     non visibili»): the MeshCentral agent BUFFERS the whole command
 *     output and delivers it only when the command ends — so the per-KB
 *     "in corso" lines never streamed live. New channel, independent of the
 *     agent: the install scripts PING the server over HTTP (pkgstore.ashx
 *     op=instprog, same token as the .msu/.deb downloads, curl --max-time
 *     5) at EVERY step — download start, sha check, wusa start, per-KB
 *     outcome, dpkg phases, done marker — the server keeps a per-rid log
 *     and the client polls it every 2s (pluginaction instprog -> method
 *     pkgInstallProg). The panel now renders LIVE lines (final agent dump
 *     still wins when it arrives), a per-file dedup, and an idle clock per
 *     machine: "attiva Xm Ys" that turns into a red "⚠ nessun progresso da
 *     Xm" after 3 minutes of silence — freeze now visible. Windows airgap,
 *     Windows Update (WUA) and Linux dpkg paths all ping. Cleanup: rid
 *     registry deleted on run end (instprogclear) or after 4h TTL.
 *
 *     v2.6.2 INCREMENTAL PLAN (Mauro: «una macchina bloccata non deve
 *     bloccare le altre»): the plan no longer waits for every machine to
 *     answer (or the 180s cap) — as soon as machines answer, a PARTIAL plan
 *     is computed with just those, and it is recomputed automatically each
 *     time a NEW machine answers (2s debounce). Machines that never
 *     answered are excluded from the plan (an empty inventory would make
 *     them target everything) and stay "in attesa…" in the row. You can
 *     download/install for the answered machines while the straggler hangs.
 *
 *     v2.6.1 SUPERSESSION (Mauro: "queste verifiche deve farle il
 *     plugin, cosi' da evitare di scaricare cose inutili"): the Windows
 *     catalog lists EVERY monthly LCU and the plan used to download them
 *     ALL (cap 30) — ~1 GB each, refused by wusa with 0x80240017 once the
 *     build is newer. LCUs are CUMULATIVE: the plan now keeps ONLY the
 *     newest row per product line (key = title without "YYYY-MM" month
 *     prefix and without the KB number; newer wins by Version column,
 *     falling back to catalog date — Win10 rows have no Version). A
 *     machine that already has a NEWER row of the same line is COVERED
 *     (not a target), even if its KB number never matches. Also removed
 *     the windowsInstalled UNION skip that dropped a package for the whole
 *     group when ANY single machine had it. wusa -2145124329 (0x80240017)
 *     is now decoded as NON APPLICABILE (covered by a newer build OR a
 *     pending reboot) instead of a red ERR.
 *
 *     v2.6.0 MACHINE UPDATE STATE (Mauro): the "Macchine scansionate"
 *     rows no longer show inventory entries — per machine: "Aggiornata"
 *     (green) / "Non Aggiornata" (red) from the plan, and at the row end
 *     the counts: green "pacchetti disponibili" (missing AND already in
 *     store, ready to install) / red "pacchetti mancanti" (still to
 *     download). Windows plan targets are now REAL per-machine (machKbs
 *     set per machine, targets = machines lacking that KB); linux targets
 *     were already real. Server computes grp.machUpd {missing, avail}
 *     after the store check; the machines panel header shows
 *     "X/Y aggiornate".
 *
 *     v2.5.0 REAL-TIME PROGRESS (Mauro): (1) server osfetch downloads are
 *     now STREAMED (chunked, no 1GB buffers) with 'prog' events every
 *     ~1.5s carrying received/total bytes — the client shows a live
 *     per-file bar with MB and %; (2) the bottom panel is DEDICATED to
 *     install progress (the missing-summary is gone: it lives in
 *     "Pacchetti rilevati"; dpkg audit warning moved to the Machines
 *     panel); (3) the Windows install script emits
 *     "<file>.msu: installazione in corso..." BEFORE wusa runs and the
 *     renderer dedupes per file, so each KB shows live state
 *     (in corso -> OK/RIAVVIO/gia installato/ERR).
 *
 *     v2.3.0 WINDOWS UPDATE REWORK — root cause of the failed fleet run
 *     (vbs-127, exit 2 x9 + 0x80242017): the catalog query "<family>
 *     Version <dv>" returns DYNAMIC UPDATES (kind "Critical Updates",
 *     .cab downloads that share the LCU KB number) but NOT the real
 *     LCUs; the KB dedup "first row wins" then picked DU rows and the
 *     downloader saved their .cab payload as KBxxxx.msu -> wusa exit 2.
 *     The ESU prep package failed 0x80242017 =
 *     WU_E_UH_NEW_SERVICING_STACK_REQUIRED. Fixes: (1) targeted quoted
 *     queries "Cumulative Update" / "Servicing Stack Update" + EXACT
 *     kind filter (Security Updates/Update Rollups, fallback Updates) +
 *     explicit Dynamic Update exclusion; (2) download URL must end
 *     .msu; (3) SSU-first install ordering; (4) store files with size 0
 *     are re-downloaded; (5) exit-code table: 2 = file non valido/non
 *     applicabile, 0x80242017 = richiede SSU piu recente; (6) NEW
 *     "Aggiorna online (Windows Update)" mode: Windows Update Agent COM
 *     API on the machine — search/download/install EVERYTHING Windows
 *     itself deems applicable (the complete online update, no catalog
 *     guessing), per-update results, RebootRequired, __pkgmInstallDone
 *     marker so the existing progress UI + auto-rescan work unchanged.
 *
 *     v2.2.21 VERSION GATE ON INSTALL: opening the OS view re-requests the
 *     catalog (pkgList -> handshake -> one-shot auto-reload), and
 *     pkgOsPlanInstall refuses to run when the in-memory client code is
 *     older than the server, with a clear reload hint instead of running
 *     obsolete logic.
 *
 *     v2.2.20 WINDOWS DOWNLOADER FIX: Invoke-WebRequest (.NET
 *     HttpWebRequest) fails against the modern Node TLS stack with
 *     "Connessione sottostante chiusa ... operazione di invio" — the
 *     per-KB download now uses curl.exe (native since Win10 1809),
 *     falls back to BITS, then throws with the precise tool+exit code
 *     (curl(35)=TLS, curl(7)=connect ...) so failures are diagnosable
 *     from the progress section.
 *
 *     v2.2.19 INSTALL PROGRESS SECTION: the bottom section becomes
 *     "Avanzamento aggiornamenti" — per-machine state (waiting/running/
 *     done) fed by pkgD2Receive, per-KB outcome lines for Windows
 *     (OK/RIAVVIO/gia installato/ERR), global progress bar; commands end
 *     with a __pkgmInstallDone marker. No active run -> falls back to
 *     the missing-packages summary.
 *
 *     v2.2.18 SELF-CONTAINED INSTALL: the Windows install flow is inlined
 *     inside pkgOsPlanInstall (no cross-function call) — a version-skewed
 *     browser can no longer hit "pkgOsInstallWindows is not a function".
 *
 *     v2.2.17 CLIENT/SERVER VERSION HANDSHAKE: after an update+restart the
 *     browser keeps running the OLD plugin client code (the SPA never
 *     re-fetches pluginHandler.js) -> mysterious "not a function" errors
 *     with a NEW server version. pkgList now compares message.pluginVersion
 *     with pkgClientVersion() (literal baked into the serialized source)
 *     and forces exactly ONE page reload per target version.
 *
 *     v2.2.16 EXPORTS REGRESSION FIX: pkgOsInstallWindows was missing from
 *     obj.exports (same class of bug as v2.2.2) -> "not a function" on the
 *     browser. New invariant enforced by tools/test-exports.js: every
 *     obj.pkg* function AND every pluginHandler.pkgmanager.* reference
 *     must be in exports.
 *
 *     v2.2.15 WINDOWS INSTALL VIA STORE: pkgOsInstallWindows — for the
 *     checked+online machines of the group, fetch the .msu files from
 *     pkgstore.ashx (sha384 verified on the machine), run wusa /quiet
 *     /norestart (no automatic reboot), per-KB outcome lines
 *     (OK/3010 reboot/2359302 already installed/ERR). PS runcommands
 *     type 2, same d2 dialog flow as Linux.
 *
 *     v2.2.14 MACHINE SELECTION FOR INSTALL: checkboxes in «Macchine
 *     scansionate» (default UNCHECKED, tutte/nessuna links, live counter)
 *     drive «Installa aggiornamenti»: only checked+online machines get
 *     the runcommands — no accidental fleet-wide updates.
 *
 *     v2.2.13 MISSING ROW CLOSE: the flex row wrapping Macchine/Pacchetti
 *     was never closed, so Riassunto and the message div became flex
 *     children (summary showed up on the left). Row is closed now; a
 *     div-balance check guards the view markup.
 *
 *     v2.2.12 EXACT GRID: left = Macchine full-height column (600px);
 *     right column split in half — top Pacchetti rilevati (300px), bottom
 *     Avanzamento download fills the remainder (flex:1); Riassunto full
 *     width underneath everything.
 *
 *     v2.2.11 PLAN SECTION REMOVED: the "Piano aggiornamenti" group table
 *     is gone (the unified packages pane + summary replace it); the group
 *     selector stays on top, the dpkg-audit warning moved into the
 *     summary, install actions keep working off the plan data.
 *
 *     v2.2.10 STORE CHECK FOR ALL OS + LAYOUT TWEAK: inStore/sha384 now
 *     computed for windows groups too (the check previously skipped any
 *     non-linux group, so .msu files were re-downloaded even when already
 *     in the store); explicit ack when everything selected is already in
 *     the store; layout: Macchine (left, full height) | right column =
 *     Pacchetti (310px) + Avanzamento download (240px, scroll).
 *
 *     v2.2.9 PAGE-LEVEL SCROLL: the plugin page itself scrolls
 *     (max-height calc(100vh - 130px), overflow-y auto) so every
 *     section/report stays reachable regardless of core container styles.
 *
 *     v2.2.8 SIDE-BY-SIDE TOP PANES: Macchine scansionate and Pacchetti
 *     rilevati go back to a flex row (1 : 1.5), as two fixed sections;
 *     the rest of the v2.2.7 stack is unchanged.
 *
 *     v2.2.7 FIXED SECTIONS + DOWNLOAD PROGRESS: the OS view is a stack of
 *     fixed-height sections (dropdown on top, then Macchine, Pacchetti,
 *     NEW Avanzamento download, Piano, Riassunto at the bottom), each with
 *     its own internal scroll; page scroll stays free. osfetch now reports
 *     per-file progress (pkgOsFetchProgress: start/ok/fail/end + total).
 *
 *     v2.2.6 SUMMARY BAR + SCROLLABLE LISTS: fixed "Riassunto mancanti"
 *     strip at the bottom of the OS view (per release: machines, missing,
 *     bytes to download, in-store, selected) updated on every plan/select
 *     change; machines box and plan table now scroll (max-height 420px).
 *
 *     v2.2.5 WINDOWS IN THE UNIFIED PLAN: Microsoft Update Catalog per
 *     windows group (query "<family> Version <displayVer>") -> missing =
 *     catalog KB not installed on any machine of the group -> same fields
 *     as Linux (package/version/file/url/size/targets), resolved download
 *     URL via DownloadDialog, store dir os-updates-windows-<ver>, osfetch
 *     and checkboxes identical. Catalog cap: 30 most recent per group.
 *     Install for Windows (.msu push+wusa) NOT yet wired.
 *
 *     v2.2.4 HONEST EMPTY PLAN: with only windows/macos machines the
 *     right pane said "tutte le macchine sono aggiornate" and still
 *     showed the download button — wrong, the plan only covers Linux.
 *     Empty plan now points to "Esporta downloader"; button hidden at
 *     zero rows; machine rows say "voci inventario" not "mancanti".
 *
 *     v2.2.3 SCAN-TABLE REMOVED: the per-machine "Scansione aggiornamenti
 *     OS" table is gone; version OS, inventory count and status live in
 *     the "Macchine scansionate" rows now (pkgOsScanRender forwards).
 *
 *     v2.2.2 EXPORTS FIX: every client function a view calls MUST be in
 *     obj.exports or MeshCentral never serializes it to the browser
 *     (pkgOsMachinesRender, PkgsRender, PkgsToggle, PkgsSelAll were missing - empty
 *     panes on any browser).
 *
 *     v2.2.1 OS TWO-PANE VIEW: machines pane (left) vs detected packages
 *     pane (right, unique per release + dedup across machines) with
 *     checkboxes and "Scarica selezionati" (osfetch packages filter);
 *     top "Scarica i mancanti sul server" removed.
 *
 *     v2.2.0 DOWNLOAD TAB + PLUGIN LOG: dedicated "Download plugin" tab
 *     (version/update, plugin downloader binaries with retry + last error,
 *     core agentbuilds clearly separated, log tail). plog() replaces the
 *     plugin's server console.log lines: same console output plus an
 *     in-memory ring (500 lines) and pkgmanager.log in datapath (1 MB
 *     rotation). Server actions: binstatus, binretry, plogtail (admin).
 *
 *     v2.1.12 UPDATE-CHECK CACHE-BUSTER: raw POPs served divergent copies
 *     (check could read a stale js and answer "already updated" for
 *     minutes). pluginupdate-check now fetches a unique query-string URL.
 *
 *     v2.1.11 ENSURE-BINARIES FIX: the downloader-binary bootstrap used the
 *     external `unzip` command (missing on minimal containers -> silent
 *     permanent failure) and never retried extraction errors. Now:
 *     yauzl-based extraction (core dependency resolved via server
 *     parentpath), unified retries, last error surfaced to the UI banner.
 *
 *     v2.1.10 HANDLER SIGNATURE FIX: server-sent plugin methods are invoked
 *     by the UI as handler[method](server, message) (default.handlebars).
 *     pkgAgentBuild took (message) and got the server object -> panel stuck
 *     on the placeholder. Same convention as pkgUpdateInfo/pkgOsPlan/etc.
 *
 *     v2.1.9 AGENT BINARY PANEL: serveraction "agentbuildinfo" (admin-only)
 *     surfaces parent.parent.agentDefaults.status() — the core tracks every
 *     default agent file with status/received/size — plus a disk scan of
 *     agentbuilds/ (verified cache) and agents/ (overrides). The plugin tab
 *     renders it with progress bars and auto-refreshes while anything is
 *     downloading. Graceful on cores without agentDefaults (core=null).
 *
 *     v2.1.8 RESTART BUTTON: admin-only "Riavvia server" button in the
 *     plugin view (serverrestart serveraction) — schedules a clean
 *     launcher-channel restart in 2s.
 *
 *     v2.1.7 AUTO-RESTART EVERYWHERE: the v2.1.6 check shipped inside the
 *     NEW code, but after a screen-install the OLD cached module keeps
 *     running and never saw it. Now: 60s poll (guarded, unref'd) notices a
 *     different config.json version on disk; self-update (online/file
 *     buttons) aligns config.json and auto-restarts by default
 *     (pkgmanagerAutoRestart:false to opt out); all restarts use the
 *     launcher channel ("Server restart..." on stdout, clean relaunch in
 *     500ms) instead of a bare exit(0) that the launcher reads as a crash.
 *     Stand-down: after reloadplugin the superseded module stops
 *     scheduling (globalThis.__pkgmanagerActiveVersion sentinel).
 *
 *     v2.1.6 AUTO-RESTART: server_startup detects an on-disk config.json
 *     version different from the running one (happens right after an
 *     install/update, where require() returns the cached old module) and
 *     schedules a graceful server restart via the launcher channel
 *     ("Server restart..." on stdout). Opt-out: autoRestartOnUpdate:false.
 *
 *     v2.1.5 STORE LIST RENDER FIX: pkgOsStoreList stored the array where
 *     the render expected { store: [...] } — the downloaded-packages
 *     section stayed empty on every render.
 *
 *     v2.1.4 VERSION COMPARATOR: verDebCmp — full dpkg version algorithm
 *     (epoch, ~ ordering, digit runs) in pure JS; the OS plan no longer
 *     depends on the server having dpkg (string fallback compared
 *     "4.10" < "4.9" -> phantom updates + reinstall loop).
 *
 *     v2.1.3 GHOST-PACKAGE FIX: Linux inventory = only actually-installed
 *     packages (dpkg-query Status-Abbrev filtered to installed states) —
 *     removed-but-not-purged ghosts no longer trigger phantom updates;
 *     plan shows the scan timestamp (staleness hint after installs).
 *
 *     v2.1.2 PLAN REASONS + BROKEN-STATE DETECTION: the OS-update plan shows
 *     WHY each package is there (update vs new dependency of an updated
 *     package — explains count differences vs apt upgrade); the Linux scan
 *     also runs dpkg --audit and warns about machines with unsatisfied
 *     dependencies.
 *
 *     v2.1.1 LEGACY STORE DIR: osstorelist also lists 'os-updates'
 *     (pre-2.0.7 downloads, no codename suffix) — previously invisible.
 *
 *     v2.1.0 STORE MANAGEMENT VIEW: "Gestione aggiornamenti OS" lists the
 *     downloaded store packages per release (osstorelist) with per-file
 *     delete, OS filter in the OS view, refresh button; airgap bundle
 *     import section unchanged.
 *
 *     v2.0.9 GROUP MACHINE SELECTION + EXPORT BUTTON: checkbox machine
 *     picker per OS group (staged updates: install only the picked machines),
 *     «Esporta downloader…» back in the OS view (airgap flow).
 *
 *     v2.0.8 OS-VIEW REDESIGN: plan-driven OS-updates view — per-OS
 *     dropdown, package list with installed/candidate versions and server
 *     store status, download-missing-only (osfetch), direct install from
 *     the plan (no catalog bundles). Server: osPlanCompute shared by
 *     osplan/osfetch; catalog bundles only via airgap manifest import.
 *
 *     v2.0.7 OS-BUNDLE REWORK: one bundle PER DISTRO RELEASE with
 *     per-package max-version union (machines at different update levels
 *     converge to the newest); single dpkg -i install; bundle contents
 *     visible per OS (admin + OS view); catalog save mutex (concurrent
 *     bundle saves no longer lose each other).
 *
 *     v2.0.6 SCAN INFO FIXES: Windows version column shows the real
 *     release (registry DisplayVersion) instead of the Windows API version
 *     (10.0.x even on Windows 11); Linux os-release values are
 *     quote-stripped (VERSION_ID arrives quoted, codename goes into the
 *     vendor repo URLs).
 *
 *     v2.0.5 SCAN FIX: pkgOsScan silently died since v2.0.2 (pkgD2Pending
 *     called before allids existed + dead d2runPending reference) — the
 *     scan button did nothing at all. Regression test: tools/test-client.js.
 *
 *     v2.0.4 CONFIG-URL INVARIANT GUARD: at startup the plugin force-aligns
 *     its local config.json (and the DB record) to the canonical
 *     self-referencing raw URLs and verifies the remote config.json too,
 *     logging a loud error on any future bad release (a configUrl field
 *     mismatch kills Node 24 on the official plugins screen).
 *
 *     v2.0.3 UPDATE SOURCE REPOINT: updateSrcUrl (self-update check) and
 *     binariesUrl (downloader binaries auto-install) still pointed at the
 *     archived fork branch (v2.0.0) — the update check always reported the
 *     plugin as current. Both now point at this repo's main/release.
 *
 *     v2.0.2 SELF-CONTAINED REPLY PLUMBING: the OS-update scanner and the
 *     batch/single installs depended on the d2run* machinery (d2runBegin/
 *     d2runPending/d2runResponseId + reply handlers) that only exists in the
 *     patched fork UI — on an OFFICIAL MeshCentral the scan stayed "waiting"
 *     forever because nothing collected the runcommands replies. The plugin
 *     now wraps meshserver.onMessage once (idempotent) and routes its own
 *     replies into window.pkgmanagerD2; on the forked UI it coexists with the
 *     dialog (install still opens it when present, otherwise a summary is
 *     reported via the message line).
 *
 *     v2.0.1 OS CLASSIFICATION FIX: machines are now classified by AGENT TYPE
 *     (node.agent.id — always present) before falling back to the os_title/os
 *     text. Previously a Windows machine with a missing/empty os_title was
 *     silently treated as Linux (the default), breaking inventory and installs.
 *
 * Design: the catalog lives server-side (catalog.json next to this file).
 * The plugin pages are TABS IN THE TOP GRAY BAR (their own
 * #pkgmanagerMenuSpan row next to #MainSubMenuSpan — the span that renders
 * the per-device General/Desktop/Terminal/Files tabs — with the same
 * topbar_td style3x classes; the active tab carries the same fullselect
 * class go() toggles on the core tabs). The row is ALWAYS visible as the
 * plugin top menu (v0.7.1): it is hidden ONLY while a device sub-view owns
 * the gray bar (x 9..19, the General/Desktop/... row), so the three
 * entries are discoverable right after login):
 *   - "Installa/Elimina pacchetti" (everyone, renamed in v1.2.0): packages
 *     are CHECKBOX-SELECTABLE (no per-row buttons) and ONE "Installa
 *     selezionati" + ONE "Elimina selezionati" button runs the whole batch:
 *     every selected package x every selected machine, one runcommands per
 *     OS|type group with the per-package commands concatenated (the results
 *     dialog shows one combined output per machine). "Elimina" runs the new
 *     MANDATORY per-OS "uninstall" command (v1.2.1: required exactly like
 *     the install command — both the client save and the server save
 *     reject a def without it), auto-generated by the preset where the
 *     artifact extension allows (.deb/.rpm/.apk -> dpkg -r/rpm -e/apk del,
 *     .msi -> msiexec /x, .pkg -> pkgutil --forget, .app -> rm -rf
 *     /Applications), with an explicit note when it cannot be automated.
 *     The per-device tab keeps its per-row Install.
 *     package table + target machine checkboxes on the right; the list
 *     auto-filters by the OSes of the selected machines; installs run on
 *     EVERY selected machine and the output comes back into ONE results
 *     dialog (runcommands reply).
 *   - "Gestione pacchetti" (full site admins only): catalog management —
 *     add / edit / delete packages and upload / delete airgap artifacts
 *     straight from the UI.
 *   - "Creazione pacchetti" (full site admins only): the GUIDED PACKAGE
 *     BUILDER (v0.9.0) — ONE single form with an OS dropdown (like the
 *     other options): switching OS swaps artifact/type/timeout/command
 *     fields and a per-OS draft in memory never loses anything. Airgap
 *     v1.9.1 STICKY VIEW: when the control websocket drops (network blip,
 *     laptop sleep, server restart) the CORE bounces to the disconnection
 *     panel (go(0)) and silently re-lands on the main page (go(1)) after
 *     the reconnect — killing any open plugin view. goPageStart now SAVES
 *     the active plugin view into sessionStorage on every go(0) (the one
 *     go() a user can never fire by hand) and pkgList REOPENS it by itself
 *     once the catalog arrives after the bounce (only when the core landed
 *     on page 1 and no plugin view is active; the marker is consumed on
 *     read). A user-initiated navigation away (any other go(x)) never arms
 *     the marker — the sticky restore only ever follows a real disconnect.
 *     v1.9.2 STAY-IN-VIEW + PLATFORM DROPDOWN: diagnosed LIVE (probe stack)
 *     the scan bounce root cause: the core's mainUpdate() naggle timer ends
 *     with gotoStartViewPage(), which fires go(1) whenever xxcurrentView ==
 *     -1 — and the plugin views USE -1 as their convention, so every event
 *     flood during a scan (or a WS re-landing) tears the plugin view down.
 *     goPageStart now distinguishes user navigation (every real click passes
 *     `event`) from SPONTANEOUS core navigation (event == null): the latter
 *     is re-asserted right after the core's go() completes (setTimeout 0,
 *     same view->open mapping as the sticky restore). go(0) still tears down
 *     and arms the sticky marker (a reload may follow). «Esporta downloader…»
 *     now shows an inline DROPDOWN (7 compiled platforms + py) instead of the
 *     typed prompt; confirmation via pkgOsExportGo().
 *     v1.9.3 ZERO-FLICKER NEUTRALIZATION: v1.9.2's deferred re-assert still
 *     let the core's go(1) body SHOW panel p1 for one frame before hiding it
 *     again — every event flood (serverstats, agent state, ...) flickered
 *     the page while a plugin view was open. Root insight: go() checks
 *     `if (xxcurrentView == x) return;` AFTER the goPageStart hook, so the
 *     hook now sets xxcurrentView = x for SPONTANEOUS go()s (event == null,
 *     x !== 0, plugin view active) and the core's body becomes a no-op —
 *     no panel is ever shown or hidden. gotoStartViewPage then short-
 *     circuits on its own (xxcurrentView != -1). User navigation (event)
 *     tears down as before, restoring xxcurrentView = -1 first so the same
 *     core body really shows the requested panel (no blank main area).
 *     v1.9.4 OS FILTER ON «GESTIONE PACCHETTI»: dropdown above the target-
 *     machines list (Tutti/Linux/Windows/macOS, remembered in
 *     window.pkgmanagerOsFilterVal — NOT pkgmanagerOsFilter: elements with an
 *     id become window properties, the id-global would shadow the state). pkgDevListRender() renders the device rows
 *     with data-os and hides non-matching ones (count shown); pkgDevOsFilter()
 *     re-renders ONLY that list. pkgDevSelectAll() respects the filter — but
 *     only on the install view (the select exists there; the OS view keeps
 *     unfiltered select-all). Checked machines survive filter changes: the
 *     filter is visual, the selection is the install target.
 *     v1.9.5 OS FILTER ON «GESTIONE PACCHETTI» (the CATALOG view with the
 *     Modifica/Elimina buttons): second dropdown (Tutti/Linux/Windows/macOS)
 *     showing only packages that HAVE a definition for the chosen OS, with a
 *     "mostrati X di Y" count. State in window.pkgmanagerAdminOsVal (select
 *     id pkgmanagerAdminOsSel — again avoiding the id-global trap). The OS
 *     bundles bar («Gestione aggiornamenti») stays unfiltered, as requested.
 *     v1.9.6 PLUGIN SELF-UPDATE (the last manual step, now automated): two
 *     admin buttons in «Gestione pacchetti». ONLINE: the SERVER fetches
 *     pkgmanager.js from obj.updateSrcUrl (raw GitHub of this fork,
 *     overridable via settings.plugins.pkgmanagerUpdateUrl), compares
 *     versions, hashes sha384, and installs. AIRGAP: «Aggiorna plugin
 *     (file)» POSTs the picked .js to /pkgstore.ashx?op=plugupd ->
 *     .update-pending.js, then the server verifies (vm syntax check, version
 *     >= running, sha384) and installs. Both paths: backup to
 *     pkgmanager.js.bak-<version> before overwrite; the new version
 *     activates on MeshCentral restart — automatic (process.exit after 3s)
 *     ONLY with settings.plugins.pkgmanagerAutoRestart === true (needs a
 *     service manager like systemd).
 *     v1.9.8 AUTO-INSTALL OF THE DOWNLOADER BINARIES: the official plugin
 *     package ships CODE ONLY (50KB) — the compiled per-OS downloader
 *     binaries are an instance asset. 15s after startup the plugin checks
 *     bin/ for all 7 platforms and, if any is missing, downloads the full
 *     package from obj.binariesUrl (GitHub release asset of this fork,
 *     overridable via settings.plugins.pkgmanagerBinariesUrl) and extracts
 *     pkgmanager/bin/* with unzip (childProcess) + exec permissions, then
 *     re-verifies. Up to 5 attempts, 15min between failures; airgap servers
 *     just keep using py or copy bin/ manually.
 *     v1.9.9 USER NOTICE WHILE BINARIES ARE PENDING: every pkgList reply
 *     carries binMissing/binBusy/binAttempts; the client shows an amber
 *     banner on top of the install, OS-updates and catalog views until all
 *     7 binaries are present ("downloading in background — export limited
 *     to py" / after 5 failed attempts: "not available — copy bin/
 *     manually or configure pkgmanagerBinariesUrl"). The banner disappears
 *     automatically once all binaries are in place.
 *     v1.9.0 COMPILED PER-PLATFORM DOWNLOADER: like the meshagents, the
 *     downloader ships COMPILED, one binary per OS — plugins/pkgmanager/
 *     bin/meshos-downloader-<platform> (win-x64, win-x86, linux-x64,
 *     linux-arm64, linux-arm, macos-x64, macos-arm64; Go source in
 *     tools/meshos-downloader/, stdlib only). «Esporta downloader…» asks the
 *     platform (auto-detected from the admin browser), the SERVER patches the
 *     scan inventory into the binary's embedded slot (byte-for-byte, like the
 *     meshagent .msh patch: __MESHOS_INVENTORY_START__ + 2MB + __END__) and
 *     serves it over /pkgstore.ashx (LAN download, admin-only). Run it on ANY
 *     machine with internet (zero args; --max N to cap), copy os-updates/ into
 *     the store (My Files), «Importa manifest…». 'py' in the platform prompt
 *     keeps the v1.8.0 stand-alone Python script as the fallback.
 *     v1.8.0 EXPORTABLE PYTHON DOWNLOADER: «Esporta downloader…» (admin,
 *     OS view) — the plugin GENERATES meshos-downloader.py with the scan
 *     inventory ALREADY EMBEDDED and hands it out through MeshCentral
 *     itself (LAN download): zero arguments, zero config, Python stdlib
 *     only (urllib/gzip/hashlib; dpkg version compare when available).
 *     THE flow for an AIRGAP server: run it on any machine with internet
 *     -> copy os-updates/ into the store (My Files) -> «Importa manifest…».
 *     «Scarica aggiornamenti» stays as the fast path for a server WITH
 *     internet; its errors/skips are now VISIBLE client-side (pkgList
 *     renders message.error — previously silent) and every message points
 *     to «Esporta downloader…» for airgap servers.
 *     v1.7.0 OS-TAB REMOVAL + INTEGRATED DOWNLOADER: OS updates can NOT be
 *     hand-created — the «Creazione aggiornamenti» tab is GONE (the OS bar
 *     keeps Aggiornamenti OS · Gestione aggiornamenti), the package wizard
 *     no longer offers the OS category and «Gestione aggiornamenti» keeps
 *     only Modifica/Elimina/Importa manifest (no manual Add): OS bundles
 *     come ONLY from the scan pipeline. NEW «Scarica aggiornamenti»
 *     (admin-only, OS view): sends the completed scan inventory to the
 *     SERVER, which fetches the Ubuntu vendor indexes (security+updates,
 *     main+universe), computes the missing updates per Linux machine
 *     (delta + dependency closure, dpkg version compare when available),
 *     downloads the .deb files DIRECTLY into store/<bundle-id>/ and re-
 *     enters the v1.6.1 import path (files re-verified, kind:'os' bundle
 *     built+saved, admin-guarded). Managed machines stay AIRGAP — only the
 *     server talks to the vendor mirrors; installs keep flowing from the
 *     LAN store. Windows/macOS machines are reported as skipped (best
 *     effort — meshos-fetch.js --kb/--macos stays as the documented
 *     fallback for a server without internet). Store-filename charset
 *     extended to [a-zA-Z0-9._+~:-] (Debian epochs / +dfsg versions).
 *     v1.6.1 IMPORT MANIFEST: «Importa manifest…» in Gestione aggiornamenti —
 *     the client reads a meshos-fetch manifest.json (file picker), the
 *     server verifies EVERY file already sits in store/<bundle-id>/, builds
 *     the kind:'os' bundle (artifacts[] + per-extension install commands
 *     with {{url:N}}/{{sha384:N}} placeholders) and saves it through the
 *     existing save path (admin-only, kind-aware guards).
 *     v1.6.0 OS-UPDATE SCANNER: «Scansiona macchine» in the OS view sends
 *     a per-OS inventory command to EVERY online machine (Linux dpkg-query,
 *     Windows Get-HotFix + build, macOS sw_vers + softwareupdate history)
 *     through the same reply channel used by Run Commands — no modal — and
 *     renders a per-machine table (OS, level, item count). «Esporta report
 *     (.json)» downloads the full inventory (machines, OS info, package/KB
 *     lists) that the external downloader consumes to fetch only the
 *     missing updates. For kind:'os' bundles the uninstall command becomes
 *     OPTIONAL (security patches are often non-removable); apps keep the
 *     v1.2.1 mandatory-uninstall rule everywhere.
 *     v1.5.0 SEPARATE GRAY BARS: each sidebar menu gets its OWN top bar —
 *     the packages icon opens the packages bar (Installa/Elimina pacchetti
 *     · Gestione pacchetti · Creazione pacchetti), the OS icon opens the OS
 *     bar (Aggiornamenti OS · Gestione aggiornamenti · Creazione
 *     aggiornamenti). The OS-side management/creation views filter on
 *     kind:'os' (pkgIsOsView) and the OS wizard forces Categoria=os.
 *     v1.4.0 SEPARATE OS-UPDATES VIEW: OS updates are managed SEPARATELY
 *     from software packages — a second sidebar icon (shield emoji
 *     «Aggiornamenti OS») opens its OWN tab + view that lists ONLY
 *     kind:'os' update bundles; the package views («Installa/Elimina»,
 *     «Gestione», per-device tab) show ONLY apps. A «Categoria» field in
 *     both forms (Applicazione / Aggiornamento OS) sets pkg.kind, carried
 *     per-OS in def.kind and persisted by sanitizeDef + the server save;
 *     every view filters on it. Install/delete mechanics UNCHANGED, shared.
 *     v1.3.0 OS-UPDATE BUNDLES (airgap): a package can carry MULTIPLE
 *     store files per OS (space/comma separated list in the artifact field):
 *     every file gets its own LAN download + SHA-384 verification line with
 *     an INDEXED placeholder ({{url:N}}/{{sha384:N}}); the preset chains all
 *     downloads + installers (.deb/.rpm/.apk, .msi/.msu/.cab, .pkg/.app) in
 *     one command and generates the multi-file uninstall where automatable.
 *     presets per artifact extension, {{url}}/{{sha384}} insertion at the
 *     cursor, artifact upload, live ID check. Save MERGES: drafted defs +
 *     defs already saved for that ID (the wizard never silently drops a
 *     saved OS). Catalog replies only update hints/acks, never re-render
 *     the form. v0.9.1: the management Add/Edit form uses the SAME
 *     single-form pattern (OS dropdown + its own per-OS drafts + merge
 *     save) — "Modifica" no longer shows one section per OS.
 *   - "My Files" shows the store as a NAVIGABLE FOLDER (v1.1.0, user
 *     request: "come la voce MyFiles/Public che ha di default"): a
 *     symlink "Pacchetti (pkgmanager)" -> store is created inside the My
 *     Files area of every FULL SITE ADMIN at server startup (junction
 *     type: works on Windows too without admin rights). The core file
 *     tree follows symlinks (readFilesRec uses statSync), so admins
 *     browse/download artifacts with ZERO core changes; non-admins never
 *     get the link and stale links are cleaned up. Deleting the link
 *     non-recursively removes just the link; the plugin recreates both
 *     the store dir and the link at every startup.
 * The sidebar box opens the main page directly (no dropdown), and the
 * per-device "Plugins" tab (p19) keeps a single-device entry point.
 *
 * AIRGAP (v0.4.0+): packages install WITHOUT internet. Artifacts are dropped
 * on the server in <datapath>/plugins/pkgmanager/store/<pkg-id>/<file> — or
 * uploaded from the management page — and served to the AGENT over the LAN by
 * this plugin via /pkgstore.ashx (GET download: per-process token; POST
 * upload/delete: session-authenticated full site admin). The device downloads
 * the artifact from THIS server and installs locally (dpkg -i / msiexec /
 * installer -pkg / plain script). Catalog "cmd" supports the {{url}} and
 * {{sha384}} placeholders (server-computed hash -> device-side verification).
 *
 * Server surface: serveraction "list" (catalog + token + artifact enrichment)
 * and "save"/"delete" (full site admins only); hook_setupHttpHandlers
 * registers /pkgstore.ashx GET+POST. Installs go through the core runcommands
 * path (device rights enforced).
 *
 * Client functions listed in obj.exports are stringified into the browser by
 * pluginHandler.prepExports() and run in page context: they must not reference
 * this closure — only page globals (meshserver, currentNode, nodes, userinfo,
 * Q, EscapeHtml, d2runBegin...) and pluginHandler.pkgmanager.*.
 */
        // v2.1.4: confronto versioni Debian in JS PURO (fallback quando il
// server MeshCentral NON ha dpkg — es. container Alpine). Il vecchio
// fallback (String >= String) confrontava '4.10' < '4.9' -> phantom
// update + loop di reinstallazione (caso xxd di Mauro).
var verOrder = function (c) { var cc = c.charCodeAt(0); if (cc === 126) { return -1; } if (/^[A-Za-z]$/.test(c)) { return cc; } return cc + 256; };
var verrevcmp = function (a, b) {
    var i = 0, j = 0;
    while ((i < a.length) || (j < b.length)) {
        while (((i < a.length) && !/[0-9]/.test(a[i])) || ((j < b.length) && !/[0-9]/.test(b[j]))) {
            var ac = (i < a.length) ? a.charCodeAt(i) : 0;
            var bc = (j < b.length) ? b.charCodeAt(j) : 0;
            if (ac !== bc) { return ((ac == 0) ? 0 : verOrder(String.fromCharCode(ac))) - ((bc == 0) ? 0 : verOrder(String.fromCharCode(bc))); }
            i++; j++;
        }
        while ((i < a.length) && (a[i] == '0')) { i++; }
        while ((j < b.length) && (b[j] == '0')) { j++; }
        var s1 = i, s2 = j;
        while ((i < a.length) && /[0-9]/.test(a[i])) { i++; }
        while ((j < b.length) && /[0-9]/.test(b[j])) { j++; }
        if ((i - s1) !== (j - s2)) { return (i - s1) - (j - s2); }
        var n1 = a.slice(s1, i), n2 = b.slice(s2, j);
        if (n1 !== n2) { return (parseInt(n1, 10) - parseInt(n2, 10)); }
    }
    return 0;
};
const verDebCmp = function (A, B) {
    A = String(A); B = String(B);
    var ea = A.indexOf(':'), eb = B.indexOf(':');
    var e1 = (ea >= 0) ? (parseInt(A.slice(0, ea), 10) || 0) : 0;
    var e2 = (eb >= 0) ? (parseInt(B.slice(0, eb), 10) || 0) : 0;
    if (e1 !== e2) { return (e1 - e2); }
    var a = (ea >= 0) ? A.slice(ea + 1) : A, b = (eb >= 0) ? B.slice(eb + 1) : B;
    var ra = a.lastIndexOf('-'), rb = b.lastIndexOf('-');
    var uc = verrevcmp((ra >= 0) ? a.slice(0, ra) : a, (rb >= 0) ? b.slice(0, rb) : b);
    if (uc !== 0) { return uc; }
    return verrevcmp((ra >= 0) ? a.slice(ra + 1) : '', (rb >= 0) ? b.slice(rb + 1) : '');
};

module.exports.verDebCmp = verDebCmp;

module.exports.pkgmanager = function (parent) {
    var crypto = require('crypto');
    var zlib = require('zlib');
    var childProcess = null; try { childProcess = require('child_process'); } catch (e) { }
    var vmMod = null; try { vmMod = require('vm'); } catch (e) { }
    var obj = {};
    // v2.2.17: versione CATALOGATA nel codice CLIENT — il browser puo' tenere
    // in memoria il pluginHandler vecchio dopo un update+restart del server
    // (la pagina non ri-scarica pluginHandler.js da sola). pkgList confronta
    // message.pluginVersion con questa costante e forza UN solo reload.
    obj.pkgClientVersion = function () { return '2.38.3'; };
    obj.version = '2.38.3';
        globalThis.__pkgmanagerActiveVersion = obj.version; // v2.1.7: versione ATTIVA (il vecchio modulo in cache dopo un install resta a ZONA, il reloadplugin la aggiorna)
    obj.fs = parent.fs;
    obj.path = parent.path;
    obj.catalogPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'catalog.json');
    // v1.9.6: sorgente di aggiornamento del plugin (online); sovrascrivibile
    // da settings.plugins.pkgmanagerUpdateUrl. Il file caricato via airgap
    // atterra su .update-pending.js nella stessa cartella.
    obj.updateSrcUrl = 'https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/pkgmanager.js';
    try { var _pu = parent.parent.config.settings.plugins; if ((_pu != null) && (_pu.pkgmanagerUpdateUrl != null)) { obj.updateSrcUrl = String(_pu.pkgmanagerUpdateUrl); } } catch (e) { }
    obj.updatePendingPath = parent.path.join(parent.path.dirname(obj.catalogPath), '.update-pending.js');

    // v1.9.8: AUTO-INSTALL DEI BINARI del downloader in background. Il
    // pacchetto ufficiale del plugin contiene SOLO il codice: i binari
    // compilati per-OS sono un asset dell'istanza. Se mancano, 15s dopo
    // l'avvio il plugin scarica lo zip completo dalla release e estrae
    // pkgmanager/bin/* con unzip (niente toolchain Go sul target).
    // v2.2.0: LOGGER DEL PLUGIN — righe in memoria (coda 500) + file
    // pkgmanager.log in datapath/plugins/pkgmanager (rotazione a 1 MB).
    // plog sostituisce i console.log server del plugin: stesso output su
    // console/journal E traccia locale visibile dalla UI (sezione Log).
    obj.plogBuf = [];
    obj.plogCount = 0;
    obj.plog = function (msg) {
        var line = new Date().toISOString() + ' ' + String(msg);
        try { console.log('pkgmanager[server]: ' + String(msg)); } catch (e0) { }
        obj.plogBuf.push(line);
        if (obj.plogBuf.length > 500) { obj.plogBuf.splice(0, obj.plogBuf.length - 500); }
        try {
            if (obj.logPath == null) { obj.logPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'pkgmanager.log'); }
            parent.fs.appendFileSync(obj.logPath, line + '\n');
            obj.plogCount++;
            if ((obj.plogCount % 100) == 0) {
                var stl = parent.fs.statSync(obj.logPath);
                if (stl.size > 1048576) {
                    try { parent.fs.unlinkSync(obj.logPath + '.old'); } catch (e4) { }
                    parent.fs.renameSync(obj.logPath, obj.logPath + '.old');
                }
            }
        } catch (e3) { }
        return line;
    };

    obj.downloaderPlatforms = ['linux-x64', 'linux-arm64', 'linux-arm', 'win-x64', 'win-x86', 'macos-x64', 'macos-arm64'];
    obj.binariesUrl = 'https://github.com/hitclawagent/MeshCentral-pkgmanager/releases/download/v2.0.2/pkgmanager-full-2.0.2.zip';
    try { var _pbin = parent.parent.config.settings.plugins; if ((_pbin != null) && (_pbin.pkgmanagerBinariesUrl != null)) { obj.binariesUrl = String(_pbin.pkgmanagerBinariesUrl); } } catch (e) { }
    try { var _pset2 = parent.parent.config.settings.plugins; if ((_pset2 != null) && (_pset2.pkgmanagerStoreUrl != null)) { obj.storeUrlOverride = String(_pset2.pkgmanagerStoreUrl); } } catch (e) { } // v2.25.0: URL base raggiungibile dalle MACCHINE (pings + download .msu)
    obj.binDir = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'bin');
    obj.binariesMissing = function () {
        var miss = [];
        for (var i in obj.downloaderPlatforms) {
            var plat = obj.downloaderPlatforms[i];
            var f = parent.path.join(obj.binDir, 'meshos-downloader-' + plat + ((plat.indexOf('win') === 0) ? '.exe' : ''));
            try { if (parent.fs.statSync(f).size < 1000000) { miss.push(plat); } } catch (e) { miss.push(plat); }
        }
        return miss;
    };
    obj.binariesLastError = null;
    // v2.1.11: estrazione zip in puro Node con yauzl (gia' dipendenza core).
    obj.extractZip = function (zipPath, outDir, func) {
        var done = false;
        var fin = function (e) { if (!done) { done = true; try { func(e); } catch (e2) { } } };
        var loadYauzl = function () {
            try { return require('yauzl'); } catch (e1) { }
            // Il plugin vive in datapath (fuori da node_modules): risolvi yauzl
            // dal parentpath del server (cwd del figlio di MeshCentral).
            var roots = [];
            try { roots.push(parent.parent.parentpath); } catch (e2) { }
            try { roots.push(process.cwd()); } catch (e3) { }
            for (var r in roots) {
                try { return require(parent.path.join(roots[r], 'node_modules', 'yauzl')); } catch (e4) { }
            }
            return null;
        };
        try {
            var yauzl = (parent.yauzl != null) ? parent.yauzl : loadYauzl();
            if (yauzl == null) { throw new Error('yauzl non disponibile su questo server'); }
            yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, function (eZ, zipfile) {
                if (eZ != null) { fin(eZ); return; }
                try { parent.fs.rmSync(outDir, { recursive: true, force: true }); } catch (eR) { }
                zipfile.readEntry();
                zipfile.on('entry', function (entry) {
                    if (/\/$/.test(entry.fileName)) { try { parent.fs.mkdirSync(parent.path.join(outDir, entry.fileName), { recursive: true }); } catch (eD) { fin(eD); return; } zipfile.readEntry(); return; }
                    zipfile.openReadStream(entry, function (eR2, rs) {
                        if (eR2 != null) { fin(eR2); return; }
                        var out = parent.path.join(outDir, entry.fileName);
                        try { parent.fs.mkdirSync(parent.path.dirname(out), { recursive: true }); } catch (eD2) { fin(eD2); return; }
                        var w = parent.fs.createWriteStream(out);
                        w.on('error', function (eW) { fin(eW); });
                        rs.on('end', function () { zipfile.readEntry(); });
                        rs.pipe(w);
                    });
                });
                zipfile.on('error', function (eY) { fin(eY); });
                zipfile.on('end', function () { fin(null); });
            });
        } catch (e) { fin(e); }
    };
    obj.ensureBinariesBusy = false;
    obj.ensureBinariesAttempts = 0;
    obj.ensureBinaries = function () {
        try {
            if (obj.ensureBinariesBusy) return;
            var miss = obj.binariesMissing();
            if (miss.length == 0) { if (obj.ensureBinariesAttempts == 0) { obj.plog('binari del downloader presenti (' + obj.downloaderPlatforms.length + '/' + obj.downloaderPlatforms.length + ' piattaforme).'); } return; }
            if (obj.ensureBinariesAttempts >= 5) { obj.plog('ensureBinaries rinuncia dopo 5 tentativi (url: ' + obj.binariesUrl + ') — airgap: copia bin/ a mano o usa py.'); return; }
            obj.ensureBinariesBusy = true;
            obj.ensureBinariesAttempts++;
            obj.plog('ensureBinaries -> mancano ' + miss.length + '/7 binari (' + miss.join(', ') + '), scarico da ' + obj.binariesUrl + ' (tentativo ' + obj.ensureBinariesAttempts + ')...');
            var tmpZip = parent.path.join(parent.path.dirname(obj.catalogPath), '.binaries-pending.zip');
            Promise.resolve().then(function () { return fetch(obj.binariesUrl); }).then(function (r) {
                if (!r.ok) { throw new Error('HTTP ' + r.status); }
                return r.arrayBuffer();
            }).then(function (ab) {
                var buf = Buffer.from(ab);
                parent.fs.writeFileSync(tmpZip, buf);
                obj.plog('ensureBinaries -> scaricato ' + Math.round(buf.length / 1048576) + 'MB, estrazione...');
                var tmpDir = parent.path.join(parent.path.dirname(obj.catalogPath), '.binaries-extract');
                // v2.1.11: estrazione con yauzl (dipendenza di MeshCentral) —
                // niente comando esterno 'unzip', assente nei container minimi
                // (LXC): era la causa del fallimento silenzioso.
                obj.extractZip(tmpZip, tmpDir, function (eU) {
                    try {
                        if (eU != null) { throw new Error('estrazione: ' + eU); }
                        var srcBin = parent.path.join(tmpDir, 'pkgmanager', 'bin');
                        parent.fs.mkdirSync(obj.binDir, { recursive: true });
                        var names = parent.fs.readdirSync(srcBin);
                        for (var i in names) {
                            var from = parent.path.join(srcBin, names[i]);
                            var to = parent.path.join(obj.binDir, names[i]);
                            try { parent.fs.unlinkSync(to); } catch (e6) { }
                            parent.fs.renameSync(from, to);
                            try { parent.fs.chmodSync(to, 0o755); } catch (e7) { }
                        }
                        try { parent.fs.unlinkSync(tmpZip); } catch (e8) { }
                        try { parent.fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e9) { }
                        obj.binariesLastError = null;
    // v2.1.11: estrazione zip in puro Node con yauzl (gia' dipendenza core).
    obj.extractZip = function (zipPath, outDir, func) {
        var done = false;
        var fin = function (e) { if (!done) { done = true; try { func(e); } catch (e2) { } } };
        var loadYauzl = function () {
            try { return require('yauzl'); } catch (e1) { }
            // Il plugin vive in datapath (fuori da node_modules): risolvi yauzl
            // dal parentpath del server (cwd del figlio di MeshCentral).
            var roots = [];
            try { roots.push(parent.parent.parentpath); } catch (e2) { }
            try { roots.push(process.cwd()); } catch (e3) { }
            for (var r in roots) {
                try { return require(parent.path.join(roots[r], 'node_modules', 'yauzl')); } catch (e4) { }
            }
            return null;
        };
        try {
            var yauzl = (parent.yauzl != null) ? parent.yauzl : loadYauzl();
            if (yauzl == null) { throw new Error('yauzl non disponibile su questo server'); }
            yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, function (eZ, zipfile) {
                if (eZ != null) { fin(eZ); return; }
                try { parent.fs.rmSync(outDir, { recursive: true, force: true }); } catch (eR) { }
                zipfile.readEntry();
                zipfile.on('entry', function (entry) {
                    if (/\/$/.test(entry.fileName)) { try { parent.fs.mkdirSync(parent.path.join(outDir, entry.fileName), { recursive: true }); } catch (eD) { fin(eD); return; } zipfile.readEntry(); return; }
                    zipfile.openReadStream(entry, function (eR2, rs) {
                        if (eR2 != null) { fin(eR2); return; }
                        var out = parent.path.join(outDir, entry.fileName);
                        try { parent.fs.mkdirSync(parent.path.dirname(out), { recursive: true }); } catch (eD2) { fin(eD2); return; }
                        var w = parent.fs.createWriteStream(out);
                        w.on('error', function (eW) { fin(eW); });
                        rs.on('end', function () { zipfile.readEntry(); });
                        rs.pipe(w);
                    });
                });
                zipfile.on('error', function (eY) { fin(eY); });
                zipfile.on('end', function () { fin(null); });
            });
        } catch (e) { fin(e); }
    };
    obj.ensureBinariesBusy = false; obj.binariesLastError = null;
                        var left = obj.binariesMissing();
                        obj.plog('ensureBinaries -> estratti ' + names.length + ' binari; mancanti ora: ' + left.length + ((left.length > 0) ? (' (' + left.join(', ') + ')') : ''));
                        if (left.length > 0) { setTimeout(function () { try { obj.ensureBinaries(); } catch (e10) { } }, 60000); }
                    } catch (e11) {
                        obj.binariesLastError = null;
    // v2.1.11: estrazione zip in puro Node con yauzl (gia' dipendenza core).
    obj.extractZip = function (zipPath, outDir, func) {
        var done = false;
        var fin = function (e) { if (!done) { done = true; try { func(e); } catch (e2) { } } };
        var loadYauzl = function () {
            try { return require('yauzl'); } catch (e1) { }
            // Il plugin vive in datapath (fuori da node_modules): risolvi yauzl
            // dal parentpath del server (cwd del figlio di MeshCentral).
            var roots = [];
            try { roots.push(parent.parent.parentpath); } catch (e2) { }
            try { roots.push(process.cwd()); } catch (e3) { }
            for (var r in roots) {
                try { return require(parent.path.join(roots[r], 'node_modules', 'yauzl')); } catch (e4) { }
            }
            return null;
        };
        try {
            var yauzl = (parent.yauzl != null) ? parent.yauzl : loadYauzl();
            if (yauzl == null) { throw new Error('yauzl non disponibile su questo server'); }
            yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, function (eZ, zipfile) {
                if (eZ != null) { fin(eZ); return; }
                try { parent.fs.rmSync(outDir, { recursive: true, force: true }); } catch (eR) { }
                zipfile.readEntry();
                zipfile.on('entry', function (entry) {
                    if (/\/$/.test(entry.fileName)) { try { parent.fs.mkdirSync(parent.path.join(outDir, entry.fileName), { recursive: true }); } catch (eD) { fin(eD); return; } zipfile.readEntry(); return; }
                    zipfile.openReadStream(entry, function (eR2, rs) {
                        if (eR2 != null) { fin(eR2); return; }
                        var out = parent.path.join(outDir, entry.fileName);
                        try { parent.fs.mkdirSync(parent.path.dirname(out), { recursive: true }); } catch (eD2) { fin(eD2); return; }
                        var w = parent.fs.createWriteStream(out);
                        w.on('error', function (eW) { fin(eW); });
                        rs.on('end', function () { zipfile.readEntry(); });
                        rs.pipe(w);
                    });
                });
                zipfile.on('error', function (eY) { fin(eY); });
                zipfile.on('end', function () { fin(null); });
            });
        } catch (e) { fin(e); }
    };
    obj.ensureBinariesBusy = false; obj.binariesLastError = String(e11);
                        obj.plog('ensureBinaries errore installazione: ' + e11);
                        // v2.1.11: riprova anche per errori di estrazione (prima: nessun retry)
                        setTimeout(function () { try { obj.ensureBinaries(); } catch (e12) { } }, 60000);
                    }
                });
            }).catch(function (err) {
                obj.binariesLastError = null;
    // v2.1.11: estrazione zip in puro Node con yauzl (gia' dipendenza core).
    obj.extractZip = function (zipPath, outDir, func) {
        var done = false;
        var fin = function (e) { if (!done) { done = true; try { func(e); } catch (e2) { } } };
        var loadYauzl = function () {
            try { return require('yauzl'); } catch (e1) { }
            // Il plugin vive in datapath (fuori da node_modules): risolvi yauzl
            // dal parentpath del server (cwd del figlio di MeshCentral).
            var roots = [];
            try { roots.push(parent.parent.parentpath); } catch (e2) { }
            try { roots.push(process.cwd()); } catch (e3) { }
            for (var r in roots) {
                try { return require(parent.path.join(roots[r], 'node_modules', 'yauzl')); } catch (e4) { }
            }
            return null;
        };
        try {
            var yauzl = (parent.yauzl != null) ? parent.yauzl : loadYauzl();
            if (yauzl == null) { throw new Error('yauzl non disponibile su questo server'); }
            yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, function (eZ, zipfile) {
                if (eZ != null) { fin(eZ); return; }
                try { parent.fs.rmSync(outDir, { recursive: true, force: true }); } catch (eR) { }
                zipfile.readEntry();
                zipfile.on('entry', function (entry) {
                    if (/\/$/.test(entry.fileName)) { try { parent.fs.mkdirSync(parent.path.join(outDir, entry.fileName), { recursive: true }); } catch (eD) { fin(eD); return; } zipfile.readEntry(); return; }
                    zipfile.openReadStream(entry, function (eR2, rs) {
                        if (eR2 != null) { fin(eR2); return; }
                        var out = parent.path.join(outDir, entry.fileName);
                        try { parent.fs.mkdirSync(parent.path.dirname(out), { recursive: true }); } catch (eD2) { fin(eD2); return; }
                        var w = parent.fs.createWriteStream(out);
                        w.on('error', function (eW) { fin(eW); });
                        rs.on('end', function () { zipfile.readEntry(); });
                        rs.pipe(w);
                    });
                });
                zipfile.on('error', function (eY) { fin(eY); });
                zipfile.on('end', function () { fin(null); });
            });
        } catch (e) { fin(e); }
    };
    obj.ensureBinariesBusy = false; obj.binariesLastError = String(err);
                obj.plog('ensureBinaries fallito (' + err + ') — riprovo tra 15 minuti.');
                setTimeout(function () { try { obj.ensureBinaries(); } catch (e12) { } }, 15 * 60 * 1000);
            });
        } catch (e) { obj.ensureBinariesBusy = false; obj.plog('ensureBinaries errore: ' + e); }
    };
    setTimeout(function () { try { obj.ensureBinaries(); } catch (e) { obj.plog('ensureBinaries errore: ' + e); } }, 15000);

    // ---- Client-side (stringified into the browser) ----
    obj.exports = ['onWebUIStartupEnd', 'pkgSidebarInject', 'pkgRequestList', 'pkgList', 'pkgCompose', 'pkgTableHtml', 'pkgTargetOs', 'pkgDevToggle', 'pkgDevSelectAll', 'pkgDevOsFilter', 'pkgDevListRender', 'pkgSelectedNodes', 'pkgSidebarOpen', 'pkgSidebarRenderDevices', 'pkgSidebarRender', 'pkgPkgToggle', 'pkgPkgSelectAll', 'pkgPkgSummary', 'pkgBatchRun', 'pkgOsScan', 'pkgOsImportManifest', 'pkgOsExportDownloader', 'pkgOsExportGo', 'pkgDownloaderReady', 'pkgOsScanPoll', 'pkgOsScanParse', 'pkgOsScanRender', 'pkgOsScanExport', 'pkgOsSidebarOpen', 'pkgOsRender', 'pkgOsMachinesRender', 'pkgOsPkgsRender', 'pkgOsPkgsToggle', 'pkgOsPkgsSelAll', 'pkgOsTable', 'pkgOsKind', 'pkgOsAdminOpen', 'pkgIsOsView', 'pkgInstall', 'pkgRunOn', 'goPageStart', 'pkgMsg', 'pkgTabSetActive', 'pkgAdminOpen', 'pkgAdminRender', 'pkgCreateOpen', 'pkgCreateRender', 'pkgCreateCurOs', 'pkgCreateDefaultType', 'pkgCreateFieldSync', 'pkgCreateDraftSync', 'pkgCreateOsChange', 'pkgCreateOsHint', 'pkgCreateUpload', 'pkgCreateArtifactDel', 'pkgCreatePreset', 'pkgCreateInsert', 'pkgCreateSave', 'pkgCreateCheckId', 'pkgCreateCatalogArrived', 'pkgAdminAdd', 'pkgAdminEdit', 'pkgAdminForm', 'pkgAdminCurOs', 'pkgAdminFieldSync', 'pkgAdminDraftSync', 'pkgAdminOsChange', 'pkgAdminOsHint', 'pkgAdminSave', 'pkgAdminDelete', 'pkgAdminUpload', 'pkgAdminUploadDo', 'pkgAdminArtifactDel', 'pkgAdminStatus', 'pkgAdminRefresh', 'pkgAdminOsFilter', 'pkgBinBanner', 'pkgOsPluginOpen', 'pkgOsPluginRender', 'pkgUpdateOnline', 'pkgUpdateFile', 'pkgRestartNow', 'pkgAgentBuild', 'pkgAgentBuildRequest', 'pkgBinStatus', 'pkgBinStatusRequest', 'pkgBinRetry', 'pkgLogTail', 'pkgLogTailRequest', 'pkgUpdateUpload', 'pkgUpdateInfo', 'pkgUpdateApplied', 'pkgDenied', 'pkgD2WrapOnMessage', 'pkgD2Pending', 'pkgD2Receive', 'pkgD2PollSummary', 'pkgWatchDonePing', 'pkgMachBase', 'pkgB64u', 'pkgOsPlan', 'pkgOsPlanRender', 'pkgOsPlanSelChange', 'pkgOsSummaryRender', 'pkgOsMachCountRefresh', 'pkgOsMachToggle', 'pkgOsMachSelAll', 'pkgOsFetchProgress', 'pkgOsFetchState', 'pkgOsFetchStateRequest', 'pkgClientVersion', 'pkgInstallRunBegin', 'pkgInstallProgressRender', 'pkgInstallProg', 'pkgInstallStateRequest', 'pkgInstallState', 'pkgInstallRunCompleted', 'pkgAutoRestartCheck', 'pkgConfigInvariantCheck', 'pkgArtifactInfo', 'pkgDownloaderBin', 'pkgOsFetchProgRender', 'pkgOsPlanRequest', 'pkgOsPlanDownload', 'pkgOsDiagnose', 'pkgOsDiagStep', 'pkgOsDiagRender', 'pkgOsMachMark', 'pkgOsMachUnmark', 'pkgOsVerboseToggle', 'pkgOsPlanInstall', 'pkgWatchSkip', 'pkgWatchClose', 'pkgWatchCloseAll', 'pkgOsWuaInstall', 'pkgOsFuInstall', 'pkgOsMachGroupFor', 'pkgOsMachGroupAutoSwitch', 'pkgOsMachsOfSel', 'pkgOsPlanMachToggle', 'pkgOsPlanMachSelAll', 'pkgOsStoreRequest', 'pkgOsStoreList', 'pkgOsStoreSelChange', 'pkgOsStoreDel', 'pkgOsWuScan', 'pkgOsWuCab', 'pkgOsWuScanPoll', 'pkgOsWuScanParse', 'pkgOsWuCabUpdate', 'pkgFileServerStart', 'pkgFileServerUrl', 'pkgOsWuScanRun', 'pkgOsWuStatusParse', 'pkgOsMachinesSeed'];

    obj.onWebUIStartupEnd = function () {
        try {
            // v2.0.2: reply plumbing SELF-CONTAINED. Sul MeshCentral ufficiale
            // manca il machinery d2run* del fork (d2runBegin/d2runPending +
            // handler delle risposte): qui wrappiamo meshserver.onMessage una
            // volta sola e instradiamo le risposte runcommands del plugin in
            // window.pkgmanagerD2. Sul fork coesiste senza conflitti (rid diversi).
            pluginHandler.pkgmanager.pkgD2WrapOnMessage();
            pluginHandler.registerPluginTab({ tabId: 'pkgmanagerTab', tabTitle: 'Packages' });
            var d = document.getElementById('pkgmanagerTab');
            if (d != null) { d.innerHTML = '<div style="padding:12px;font-family:Arial,Helvetica,sans-serif">Loading package catalog…</div>'; }
            console.log('pkgmanager: startup hook');
            pluginHandler.pkgmanager.pkgSidebarInject();
            pluginHandler.pkgmanager.pkgRequestList();
        } catch (e) { console.log('pkgmanager startup failed: ' + e); }
    };

    // v2.0.2: wrap idempotente di meshserver.onMessage (page context).
    obj.pkgD2WrapOnMessage = function () {
        try {
            if ((typeof meshserver != 'object') || (meshserver == null) || (meshserver.onMessage == null)) { return; }
            if (meshserver.onMessage.pkgmanagerWrapped === true) { return; }
            var prev = meshserver.onMessage;
            var wrapped = function (server, message) {
                try { pluginHandler.pkgmanager.pkgD2Receive(message); } catch (e2) { }
                prev(server, message);
            };
            wrapped.pkgmanagerWrapped = true;
            meshserver.onMessage = wrapped;
        } catch (e) { }
    };

    // v2.0.2: pending del plugin (responseid -> risultati per nodo), indipendente
    // dal fork (d2runPending) e dall'ufficiale (nulla).
    obj.pkgD2Pending = function (nodeids) {
        if (window.pkgmanagerD2 == null) { window.pkgmanagerD2 = {}; }
        var rid = 'pkgm-' + Date.now() + '-' + Math.floor(Math.random() * 1000000);
        window.pkgmanagerD2[rid] = { nodes: nodeids.slice(0), results: {} };
        return rid;
    };

    // v2.0.2: ricezione risposte runcommands. Due canali:
    // - action 'runcommands' con responseid e SENZA nodeid = errore immediato
    //   del server ("Agent not connected", "Access denied", ...): attribuito al
    //   primo nodo senza risultato (stessa semantica del fork);
    // - msg type 'runcommands' con nodeid = chunk di output del comando.
    // I chunk consecutivi dello stesso nodo vengono CONCATENATI.
    obj.pkgD2Receive = function (message) {
        try {
            if (message == null) { return; }
            // v2.2.19: feed dell'avanzamento installazione (indipendente dal
            // pending d2: deve funzionare anche se il registro d2 e' vuoto)
            try {
                var ir = ((window.pkgmanagerInstallRuns != null) && (message.responseid != null)) ? window.pkgmanagerInstallRuns[message.responseid] : null; // v2.9.3: feed MULTI-RUN per rid
                if ((ir == null) && (window.pkgmanagerInstallRun != null) && (message.responseid != null) && (message.responseid == window.pkgmanagerInstallRun.rid)) { ir = window.pkgmanagerInstallRun; }
                if ((ir != null) && (message.responseid != null) && (message.responseid == ir.rid)) {
                    var nidIR = message.nodeid;
                    if ((nidIR == null) && (window.pkgmanagerD2 != null) && (window.pkgmanagerD2[message.responseid] != null)) { var p0 = window.pkgmanagerD2[message.responseid]; for (var i0 in p0.nodes) { if (p0.results[p0.nodes[i0]] == null) { nidIR = p0.nodes[i0]; break; } } }
                    if ((nidIR != null) && (ir.machs[nidIR] != null)) {
                        var txt0 = String((message.result == null) ? '' : message.result);
                        var wasDone0 = (ir.machs[nidIR].done === true);
                        ir.machs[nidIR].lines.push(txt0);
                        ir.machs[nidIR].lastAt = Date.now(); // v2.7.0: attivita' = viva
                        if (ir.machs[nidIR].lines.join('\n').indexOf('__pkgmInstallDone') >= 0) { ir.machs[nidIR].done = true; }
                        // v2.26.0: SCRIPT MORTO GIOVANE — l'agente bufferizza: il
                        // result arriva solo a fine script; se NON contiene il
                        // marker ma contiene un errore di parse PS («In riga:… car:»)
                        // lo script non e' mai partito: urlarlo in chat, metterlo
                        // nel pannello (riga visibile SCRIPT-ERR) e chiudere la run
                        // — prima questo testo finiva in p.results e spariva.
                        var deadScript0 = ((txt0.indexOf('__pkgmInstallDone') < 0) && ((txt0.indexOf('In riga:') >= 0) || (txt0.indexOf('termine non riconosciuto') >= 0) || (txt0.indexOf('not recognized as the name of a cmdlet') >= 0) || (txt0.indexOf('ParseException') >= 0)));
                        if (deadScript0 && (wasDone0 !== true)) {
                            ir.machs[nidIR].done = true;
                            ir.machs[nidIR].live.push('SCRIPT-ERR: ' + txt0.replace(/\r?\n/g, ' | ').slice(0, 300));
                            try { pluginHandler.pkgmanager.pkgWatchDonePing(message.responseid, nidIR); } catch (eDS0) { }
                            try { pluginHandler.pkgmanager.pkgMsg('⚠ SCRIPT di installazione MAI PARTITO su ' + (ir.machs[nidIR].name || nidIR) + ' — errore PowerShell: ' + txt0.replace(/\r?\n/g, ' | ').slice(0, 400)); } catch (eDS1) { }
                        }
                        // v2.24.0: quando la macchina FINISCE (marker nel chunk del
                        // result — il canale D2), il client rilascia la voce nel
                        // registro server-side con un ping fatto dal BROWSER: il
                        // ping della macchina puo' non arrivare mai.
                        if ((ir.machs[nidIR].done === true) && (wasDone0 !== true)) { try { pluginHandler.pkgmanager.pkgWatchDonePing(message.responseid, nidIR); } catch (eWP0) { } }
                        // v2.16.0: RIFIUTO dell'agente («Run commands can't execute,
                        // no user session is available.» con la bella vista, o
                        // «Run commands failed»): niente script, niente ping HTTP
                        // — la run resterebbe aperta per sempre. Qui: run chiusa
                        // nel pannello + ping done al server (watch rilasciato).
                        if ((txt0.indexOf("can't execute") >= 0) || (txt0.indexOf('Run commands failed') >= 0)) {
                            ir.machs[nidIR].done = true;
                            try { pluginHandler.pkgmanager.pkgWatchDonePing(message.responseid, nidIR); } catch (ePD) { }
                        }
                        pluginHandler.pkgmanager.pkgInstallProgressRender();
                    }
                }
            } catch (eIR) { }
            if (message.responseid == null) { return; }
            // v2.20.0: result della DIAGNOSTICA mostrato direttamente in chat
            // (non solo nel pannello): il motivo dell'errore invisibile si vede.
            try {
                if (String(message.responseid).indexOf('pkgm-diag-') === 0) {
                    var pDg = null;
                    try { pDg = window.pkgmanagerD2[message.responseid]; if (pDg != null) { pDg.answered = true; } } catch (eDgA) { }
                    var resDg = String((message.result == null) ? '(nessun output)' : message.result);
                    var isLadderDg = (pDg != null) && (pDg.ladder === true);
                    // v2.23.0: scaletta A->B->C — ogni risposta avanza la scaletta
                    try {
                        if (isLadderDg && (window.pkgmanagerDiagRun != null) && (window.pkgmanagerDiagRun.active === true) && (window.pkgmanagerDiagSteps != null) && (window.pkgmanagerDiagSteps[pDg.step] != null)) {
                            var stDg = window.pkgmanagerDiagSteps[pDg.step];
                            pluginHandler.pkgmanager.pkgMsg('PASSO ' + stDg.id + ' ARRIVATO \u2713 — ' + resDg.replace(/\r?\n/g, ' | ').slice(0, 500));
                            // v2.28.6: il verdetto della fork resta per macchina e
                            // l'installazione in bella vista lo usa per scegliere la via
                            if (stDg.id == 'E') { if (window.pkgmanagerDiagRun != null) { window.pkgmanagerDiagRun.forkAlive = true; } if ((window.pkgmanagerForkVerdict != null) && (message.nodeid != null)) { window.pkgmanagerForkVerdict[message.nodeid] = 'alive'; } }
                            var posDg = (pDg.pos != null) ? pDg.pos : pDg.step;
                            if ((posDg + 1) < window.pkgmanagerDiagRun.order.length) { window.pkgmanagerDiagRun.step = posDg + 1; pluginHandler.pkgmanager.pkgOsDiagStep(); }
                            else { window.pkgmanagerDiagRun.active = false; pluginHandler.pkgmanager.pkgMsg('SCALETTA COMPLETA (' + window.pkgmanagerDiagRun.mode + '): canale, processo figlio e DISM hanno risposto TUTTI — il canale runcommands e\' SANO. Se l\'installazione vera resta muta, il problema non e\' il canale: si va a guardare lo script di installazione.'); }
                        } else {
                            pluginHandler.pkgmanager.pkgMsg('DIAGNOSI ' + String((message.nodeid != null) ? message.nodeid : '') + ': ' + resDg.replace(/\r?\n/g, ' | ').slice(0, 600));
                        }
                    } catch (eDgN) { }
                    // la diagnosi vive ANCHE nella scheda «Diagnostica»
                    try {
                        if (window.pkgmanagerDiagLog == null) { window.pkgmanagerDiagLog = []; }
                        var nDg = String((message.nodeid != null) ? message.nodeid : '');
                        var nmDg = nDg;
                        if (isLadderDg && (window.pkgmanagerDiagRun != null)) { nmDg = String(window.pkgmanagerDiagRun.mach); }
                        else if ((window.pkgmanagerOsScan != null) && (window.pkgmanagerOsScan.machs != null) && (window.pkgmanagerOsScan.machs[nDg] != null)) { nmDg = String(window.pkgmanagerOsScan.machs[nDg].name || nDg); }
                        var tagDg = (isLadderDg && (pDg != null) && (window.pkgmanagerDiagSteps != null) && (window.pkgmanagerDiagSteps[pDg.step] != null)) ? ('PASSO ' + window.pkgmanagerDiagSteps[pDg.step].id + ' -> ') : '';
                        window.pkgmanagerDiagLog.unshift({ t: Date.now(), node: nmDg, text: tagDg + resDg });
                        if (window.pkgmanagerDiagLog.length > 12) { window.pkgmanagerDiagLog.length = 12; }
                        pluginHandler.pkgmanager.pkgOsDiagRender();
                    } catch (eDgL) { }
                }
            } catch (eDgM) { }
            if (window.pkgmanagerD2 == null) { return; }
            var p = window.pkgmanagerD2[message.responseid];
            if (p == null) { return; }
            var nid = message.nodeid;
            if (nid == null) { for (var i in p.nodes) { if (p.results[p.nodes[i]] == null) { nid = p.nodes[i]; break; } } }
            if (nid == null) { return; }
            var txt = String((message.result == null) ? '' : message.result);
            p.results[nid] = ((p.results[nid] == null) ? '' : (String(p.results[nid]) + '\n')) + txt;

        } catch (e) { }
    };

    // v2.27.0: base64 UTF-8 (browser + node) per il launcher della finestra
    // PowerShell visibile (bella vista CLI).
    obj.pkgB64u = function (str) {
        try { return btoa(unescape(encodeURIComponent(String(str)))); } catch (eB0) { }
        try { return Buffer.from(String(str), 'utf8').toString('base64'); } catch (eB1) { }
        return '';
    };

    // v2.25.0: URL base raggiungibile dalle MACCHINE (pings + download .msu).
    // L'origin che il BROWSER usa puo' non essere raggiungibile dalle VM
    // (DNS/proxy): le macchine restano mute e i download muoiono. Override:
    // settings.plugins.pkgmanagerStoreUrl nel config.json del server.
    obj.pkgMachBase = function () {
        try { if ((typeof window != 'undefined') && (window != null) && (window.pkgmanagerStoreUrl != null)) { return String(window.pkgmanagerStoreUrl); } } catch (eM0) { }
        if (typeof location == 'undefined') { return ''; }
        return location.origin;
    };

    // v2.24.0: ping «done» fatto dal BROWSER per rilasciare la voce nel
    // registro server-side (watch.json). Il canale ping della macchina (curl
    // dal client verso il server) puo' essere morto (rete/DNS/token): il
    // verdetto arriva comunque col result della runcommand — e la chiusura
    // del registro NON puo' dipendere dal canale morto.
    obj.pkgWatchDonePing = function (rid, nid) {
        try {
            var nmW = null;
            var rW = ((window.pkgmanagerInstallRuns != null) && (window.pkgmanagerInstallRuns[rid] != null) && (window.pkgmanagerInstallRuns[rid].machs != null) && (window.pkgmanagerInstallRuns[rid].machs[nid] != null) && (window.pkgmanagerInstallRuns[rid].machs[nid].name != null)) ? window.pkgmanagerInstallRuns[rid].machs[nid].name : null;
            if (rW != null) { nmW = String(rW); }
            else { var sW = window.pkgmanagerOsScan; if ((sW != null) && (sW.machs != null) && (sW.machs[nid] != null) && (sW.machs[nid].name != null)) { nmW = String(sW.machs[nid].name); } }
            if (nmW == null) { nmW = String(nid); }
            if (typeof location == 'undefined') { return; }
            var purlW = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken || '') + '&op=instprog&rid=' + encodeURIComponent(rid) + '&m=' + encodeURIComponent(nmW) + '&l=' + encodeURIComponent('__pkgmInstallDone');
            try { fetch(purlW, { method: 'GET' }); } catch (ePW) { }
        } catch (eW2) { }
    };

    // v2.0.2: attesa sintetica per gli install su UI ufficiale (senza dialogo
    // d2run del fork): riporta via pkgMsg quando tutte le macchine hanno
    // risposto o allo scadere del cap.
    obj.pkgD2PollSummary = function (rid, started, label, cap) {
        try {
            // v2.24.0: «hanno restituito output» contava le macchine che avevano
            // INIZIATO a rispondere (primo chunk in 40s) e lo stampava come
            // «completata» mentre wusa lavorava ancora: bug segnalato da Mauro.
            // Ora conta le macchine che hanno FINITO (marker __pkgmInstallDone
            // nel registro della run) e i verdetti; a cap tempo lo dice onestamente.
            var rI = (window.pkgmanagerInstallRuns != null) ? window.pkgmanagerInstallRuns[rid] : null;
            var p = ((window.pkgmanagerD2 != null) && (window.pkgmanagerD2[rid] != null)) ? window.pkgmanagerD2[rid] : null;
            var done = 0, total = 0, okC = 0, rbC = 0, errC = 0;
            if ((rI != null) && (rI.machs != null)) {
                for (var i1 in rI.machs) {
                    total++;
                    var m1 = rI.machs[i1];
                    var tx1 = ((m1.lines != null) && (m1.lines.length > 0)) ? m1.lines.join('\n') : (((m1.live != null) && Array.isArray(m1.live)) ? m1.live.join('\n') : '');
                    if (m1.done === true) { done++; }
                    if (/RIAVVIO: RICHIESTO/.test(tx1)) { rbC++; }
                    if (/: ERR/.test(tx1)) { errC++; }
                    if (/: OK/.test(tx1)) { okC++; }
                }
            } else if (p != null) { for (var i2 in p.nodes) { total++; if (p.results[p.nodes[i2]] != null) { done++; } } }
            var allDone = (total > 0) && (done >= total);
            if ((!allDone) && ((Date.now() - started) < (cap || 420000))) { setTimeout(function () { pluginHandler.pkgmanager.pkgD2PollSummary(rid, started, label, cap); }, 5000); return; }
            try { delete window.pkgmanagerD2[rid]; } catch (e2) { }
            var verdI = (total > 0) ? (' — ✓ OK: ' + okC + ' · ↻ RIAVVIO: ' + rbC + ' · ✗ ERR: ' + errC) : '';
            if (allDone) { pluginHandler.pkgmanager.pkgMsg(label + ': ' + done + '/' + total + ' macchine hanno FINITO lo script' + verdI + ' — verdetto completo nel pannello «Macchine da tenere d\'occhio».'); }
            else { pluginHandler.pkgmanager.pkgMsg(label.replace('completata', 'a cap tempo') + ': ' + done + '/' + total + ' finite, ' + (total - done) + ' ancora in corso (wusa sui cumulativi puo\' mettere 10-60 min; il pannello segue e il verdetto arriva a fine script)' + verdI); }
        } catch (e) { }
    };

    // "Packages" entry in the LEFT SIDEBAR (classic + default3 render #page_leftbar;
    // mobile has none, the injection skips there). Clicking it opens the main
    // page directly (no dropdown). The plugin pages are TABS IN THE TOP GRAY
    // BAR (see the injection below). The per-device "Plugins" tab from
    // registerPluginTab keeps working as a second entry point.
    obj.pkgSidebarInject = function () {
        try {
            if (document.getElementById('LeftMenuPackages') != null) return;
            var lb = document.getElementById('page_leftbar');
            if (lb == null) { console.log('pkgmanager: no sidebar in this template, entry skipped'); return; }
            var b = document.createElement('div');
            b.id = 'LeftMenuPackages';
            b.className = 'lbbutton';
            b.title = 'Installa/Elimina pacchetti';
            b.setAttribute('tabindex', '0');
            b.setAttribute('onmouseup', 'pluginHandler.pkgmanager.pkgSidebarOpen()');
            // Icon sized to match the other sidebar entries (.lbtg is 62x62).
            b.innerHTML = '<div style="position:absolute;top:8px;left:0;width:100%;text-align:center;font-size:46px;line-height:58px">📦</div>';
            lb.appendChild(b);
            // v1.4.0: SECOND sidebar entry — OS updates managed SEPARATELY.
            var b2 = document.createElement('div');
            b2.id = 'LeftMenuOsUpdates';
            b2.className = 'lbbutton';
            b2.title = 'Aggiornamenti e gestione del sistema operativo (airgap)';
            b2.setAttribute('tabindex', '0');
            b2.setAttribute('onmouseup', 'pluginHandler.pkgmanager.pkgOsSidebarOpen()');
            // v1.9.14: icona SVG «due frecce che si rincorrono» (archi spessi
            // e verdi, stile sync) al posto dell'emoji — resa identica su
            // tutte le piattaforme e colore controllato.
            b2.innerHTML = '<div style="position:absolute;top:10px;left:0;width:100%;text-align:center">'
                + '<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="#34a853" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                + '<polyline points="23 4 23 10 17 10"></polyline>'
                + '<polyline points="1 20 1 14 7 14"></polyline>'
                + '<path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>'
                + '</svg></div>';
            lb.appendChild(b2);
            var col = document.getElementById('column_l');
            if (col == null) return;
            var page = document.createElement('div');
            page.id = 'pkgmanagerMainWrap';
            page.style.display = 'none';
            // v2.2.9: la PAGINA INTERA della vista e' scrollabile (max-height
            // sul viewport): le sezioni interne restano a altezza fissa, ma
            // l'utente puo' scorrere l'intera pagina per leggere i report.
            page.innerHTML = '<div id="pkgmanagerMain" style="padding:12px;font-family:Arial,Helvetica,sans-serif;max-height:calc(100vh - 130px);overflow-y:auto"></div>';
            col.appendChild(page);
            // TOP GRAY BAR: the classic template HIDES #MainMenuSpan and shows
            // the per-device tabs (General/Desktop/Files) in #MainSubMenuSpan.
            // Render the plugin tabs in the SAME place and style: our own
            // #pkgmanagerMenuSpan div + table (topbar_td style3x) as a sibling
            // of #MainSubMenuSpan, shown while a plugin page is open and hidden
            // by goPageStart on every go(). "Gestione pacchetti" starts hidden
            // and is shown by pkgTabSetActive() once userinfo is known (admins).
            var sub = document.getElementById('MainSubMenuSpan') || document.getElementById('MainMenuSpan');
            var span = document.createElement('div');
            span.id = 'pkgmanagerMenuSpan';
            span.style.display = 'none';
            if ((sub != null) && (sub.parentNode != null)) {
                // v0.7.2: full-width row like the core device tab row (the core CSS width:100% on
                // #MainSubMenuSpan/#MainSubMenu does not cover this plugin span -> inline on both)
                // + padded entries (16px, like the core nonenglish tabs) so they are not glued.
                span.style.width = '100%';
                // v1.5.0: TWO separate gray bars — one per sidebar menu.
                span.innerHTML = '<table id="pkgmanagerMenuTable" cellpadding=0 cellspacing=0 class="style1" style="width:100%"><tr>'
                    + '<td tabindex=0 id="MainTabPackages" class="topbar_td style3x" style="padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgSidebarOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgSidebarOpen()">Installa/Elimina pacchetti</td>'
                    + '<td tabindex=0 id="MainTabPkgMgmt" class="topbar_td style3x" style="display:none;padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgAdminOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgAdminOpen()">Gestione pacchetti</td>'
                    + '<td tabindex=0 id="MainTabPkgCreate" class="topbar_td style3x" style="display:none;padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgCreateOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgCreateOpen()">Creazione pacchetti</td>'
                    + '<td class="topbar_td_end style3">&nbsp;</td>'
                    + '</tr></table>';
                var span2 = document.createElement('div');
                span2.id = 'osmanagerMenuSpan';
                span2.style.display = 'none';
                span2.style.width = '100%';
                span2.innerHTML = '<table id="osmanagerMenuTable" cellpadding=0 cellspacing=0 class="style1" style="width:100%"><tr>'
                    + '<td tabindex=0 id="MainTabOsUpdates" class="topbar_td style3x" style="padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgOsSidebarOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgOsSidebarOpen()">Aggiornamenti OS</td>'
                    + '<td tabindex=0 id="MainTabOsMgmt" class="topbar_td style3x" style="display:none;padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgOsAdminOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgOsAdminOpen()">Gestione aggiornamenti OS</td>'
                    + '<td tabindex=0 id="MainTabOsPlugin" class="topbar_td style3x" style="display:none;padding-left:16px;padding-right:16px" onmouseup="pluginHandler.pkgmanager.pkgOsPluginOpen()" onkeypress="if (event.key == \'Enter\') pluginHandler.pkgmanager.pkgOsPluginOpen()">Info</td>'
                    + '<td class="topbar_td_end style3">&nbsp;</td>'
                    + '</tr></table>';
                sub.parentNode.insertBefore(span, sub.nextSibling);
                sub.parentNode.insertBefore(span2, sub.nextSibling);
            } else {
                var tb2 = document.getElementById('topbar');
                if (tb2 != null) { tb2.appendChild(span); }
            }
            // The tab row is the plugin TOP MENU: visible right away (v0.7.1),
            // not only after a plugin page is opened.
            pluginHandler.pkgmanager.pkgTabSetActive(null, false);
            console.log('pkgmanager: sidebar entry + top bar tabs injected (gray bar only on plugin pages)');
        } catch (e) { console.log('pkgmanager sidebar inject failed: ' + e); }
    };

    // Top gray bar tab state: our #pkgmanagerMenuSpan row shows while a plugin
    // page is open (like #MainSubMenuSpan does while a device is selected);
    // goPageStart (-> null) hides it. Highlight the ACTIVE plugin tab with the
    // same class go() toggles on the core tabs (fullselect), keep "Gestione
    // pacchetti" visible to full site admins only (userinfo.siteadmin), and
    // reserve the submenu row height on column_l exactly like go() does
    // (room4submenu) so the page does not slide under the bar.
    obj.pkgTabSetActive = function (which, hideRow) {
        try {
            var spanA = document.getElementById('pkgmanagerMenuSpan'); // packages bar
            var spanB = document.getElementById('osmanagerMenuSpan'); // OS bar
            if ((spanA == null) && (spanB == null)) return;
            var t1 = document.getElementById('MainTabPackages');
            var t2 = document.getElementById('MainTabPkgMgmt');
            var t3 = document.getElementById('MainTabPkgCreate');
            var o1 = document.getElementById('MainTabOsUpdates');
            var o2 = document.getElementById('MainTabOsMgmt');
            var o3 = document.getElementById('MainTabOsPlugin');
            var adm = ((typeof userinfo != 'undefined') && (userinfo != null) && (userinfo.siteadmin === 0xFFFFFFFF));
            if (t2 != null) { t2.style.display = adm ? '' : 'none'; }
            if (t3 != null) { t3.style.display = adm ? '' : 'none'; }
            if (o2 != null) { o2.style.display = adm ? '' : 'none'; }
            if (o3 != null) { o3.style.display = adm ? '' : 'none'; }
            // v1.5.0: each sidebar menu shows ONLY its own gray bar (v1.4.1
            // rule kept: both hide on every core page; goPageStart -> which null).
            var osBar = ((which == 'os') || (which == 'osadmin') || (which == 'osplugin'));
            if (spanA != null) { spanA.style.display = ((which != null) && (!osBar) && (hideRow !== true)) ? '' : 'none'; }
            if (spanB != null) { spanB.style.display = ((osBar) && (hideRow !== true)) ? '' : 'none'; }
            var ts = [t1, t2, t3, o1, o2, o3];
            for (var i = 0; i < ts.length; i++) { if (ts[i] != null) { ts[i].classList.remove('fullselect'); } }
            // v1.9.11: indicatore di voce attiva nel menu laterale (le voci
            // core usano lbbuttonsel2 — il bottone si allarga e tocca la
            // pagina). pkgTabSetActive e' chiamato sia all'apertura delle
            // viste plugin sia da goPageStart(null) al ritorno su una pagina
            // core, quindi qui la classe viene aggiunta E rimossa.
            var sb1 = document.getElementById('LeftMenuPackages');
            var sb2 = document.getElementById('LeftMenuOsUpdates');
            var sbs = [sb1, sb2];
            for (var s = 0; s < sbs.length; s++) {
                if (sbs[s] != null) { sbs[s].classList.remove('lbbuttonsel'); sbs[s].classList.remove('lbbuttonsel2'); }
            }
            // v1.9.12: apertura di una vista plugin -> pulisce ANCHE la
            // selezione delle voci core (menu sinistro + barra top), altrimenti
            // l'ultima pagina default visitata resta evidenziata accanto al
            // trattino del plugin (il core pulisce le sue classi solo dentro
            // go(), che il click sulla voce plugin non attraversa).
            if (which != null) {
                var coreLeft = ['LeftMenuMyDevices', 'LeftMenuMyAccount', 'LeftMenuMyEvents', 'LeftMenuMyFiles', 'LeftMenuMyUsers', 'LeftMenuMyServer'];
                var coreTop = ['MainMenuMyDevices', 'MainMenuMyAccount', 'MainMenuMyEvents', 'MainMenuMyFiles', 'MainMenuMyUsers', 'MainMenuMyServer'];
                for (var c4 = 0; c4 < coreLeft.length; c4++) {
                    var el = document.getElementById(coreLeft[c4]);
                    if (el != null) { el.classList.remove('lbbuttonsel'); el.classList.remove('lbbuttonsel2'); }
                    var el2 = document.getElementById(coreTop[c4]);
                    if (el2 != null) { el2.classList.remove('fullselect'); el2.classList.remove('semiselect'); }
                }
            }
            if (which != null) {
                var a = { install: t1, admin: t2, create: t3, os: o1, osadmin: o2, osplugin: o3 }[which];
                if (a != null) { a.classList.add('fullselect'); }
                var sbSel = (osBar) ? sb2 : sb1;
                if (sbSel != null) { sbSel.classList.add('lbbuttonsel2'); }
                try { QC('column_l').add('room4submenu'); } catch (e) { }
            } else {
                try { QC('column_l').remove('room4submenu'); } catch (e) { }
            }
        } catch (e) { }
    };

    // go() calls this hook on EVERY navigation — but BEFORE its own modal guard
    // (`if (xxdialogMode) return;`): a go() fired while a modal is open (e.g. the
    // async startup-view re-entry the template runs on a server event) is a NO-OP
    // for the core, yet would tear this page down. Mirror the core guard: with a
    // modal open keep the plugin page; a real navigation (modal closed) still
    // tears it down.
    obj.goPageStart = function (x, event) {
        try {
            if ((typeof xxdialogMode !== 'undefined') && xxdialogMode) return; // core would no-op this go()
            // v1.9.1 sticky view: x == 0 e' il PANNELLO DI DISCONNESSIONE —
            // il core rimbalza li' a ogni caduta della websocket di controllo
            // e riatterra in silenzio su go(1) dopo la riconnessione,
            // uccidendo la vista plugin aperta. Salvala ORA (un utente non
            // puo' mai sparare go(0) a mano) cosi' pkgList la riapre quando
            // il catalogo torna dopo il bounce.
            var curV = window.pkgmanagerView;
            if ((x === 0) && (curV != null)) {
                try { sessionStorage.setItem('pkgmanagerStickyView', String(curV)); } catch (e2) { }
                console.log('pkgmanager: sticky view armata per il bounce: ' + String(curV));
            }
            // v1.9.3: un go() SENZA evento e' navigazione SPONTANEA del core
            // (gotoStartViewPage dopo ogni flood di eventi — scansione,
            // serverstats, stato agenti — o la riatterrata della websocket):
            // gotoStartViewPage scatta proprio perche' le viste plugin usano
            // xxcurrentView == -1, che per il core significa "nessuna vista".
            // NON e' una scelta dell'utente (ogni click reale passa `event`).
            // v1.9.2 la riasseriva DOPO il go() — ma il corpo di go() mostra
            // p1 per un frame prima: flicker a ogni flood. Il corpo di go()
            // pero' esce subito con "if (xxcurrentView == x) return" — quindi
            // qui impostiamo xxcurrentView = x: il corpo diventa un NO-OP,
            // nessun pannello viene mostrato o nascosto. ZERO flicker; e dal
            // flood dopo, gotoStartViewPage esce da solo (xx != -1).
            if ((event == null) && (x !== 0) && (curV != null)) {
                if ((typeof x === 'number') && (typeof xxcurrentView === 'number') && (xxcurrentView !== x)) { xxcurrentView = x; }
                console.log('pkgmanager: go(' + String(x) + ') spontaneo neutralizzato: vista ' + curV + ' resta');
                return;
            }
            // navigazione UTENTE (event != null) o go(0): teardown come prima.
            // Riprimo xxcurrentView a -1 SOLO se era stato neutralizzato (>= 0):
            // cosi' il corpo di go(x) non fa l'early-return e mostra davvero il
            // pannello richiesto (niente area principale vuota).
            if ((curV != null) && (typeof xxcurrentView === 'number') && (xxcurrentView >= 0)) { xxcurrentView = -1; }
            window.pkgmanagerView = null;
            pluginHandler.pkgmanager.pkgTabSetActive(null, ((typeof x == 'number') && (x >= 9) && (x < 20)));
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w != null) w.style.display = 'none';
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '';
            var bo = document.getElementById('LeftMenuOsUpdates');
            if (bo != null) bo.style.opacity = '';
        } catch (e) { }
    };

    obj.pkgSidebarOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            // Hide the current core panel and reset the view tracker so any later
            // go(x) fully restores the normal panel (no same-view early return).
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'install';
            pluginHandler.pkgmanager.pkgTabSetActive('install');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '1';
            pluginHandler.pkgmanager.pkgSidebarRenderDevices();
        } catch (e) { console.log('pkgmanager open failed: ' + e); }
    };

    // ---- "Gestione pacchetti" (full site admins) ----
    // ---- v1.5.0: OS-side admin/create views (opened from the OS gray bar) ----
    obj.pkgIsOsView = function () {
        return ((window.pkgmanagerView == 'os') || (window.pkgmanagerView == 'osadmin'));
    };

    // v1.9.13: scheda «Aggiorna plugin» — i due tasti di aggiornamento
    // (online e file airgap) con la sintesi della versione corrente.
    obj.pkgOsPluginOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'osplugin';
            window.pkgmanagerAdminMsg = '';
            pluginHandler.pkgmanager.pkgTabSetActive('osplugin');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '';
            var bo = document.getElementById('LeftMenuOsUpdates');
            if (bo != null) bo.style.opacity = '1';
            pluginHandler.pkgmanager.pkgOsPluginRender();
            try { if (typeof userinfo != 'undefined' && userinfo != null && userinfo.siteadmin === 0xFFFFFFFF) { pluginHandler.pkgmanager.pkgBinStatusRequest(); pluginHandler.pkgmanager.pkgLogTailRequest(); pluginHandler.pkgmanager.pkgInstallStateRequest(); pluginHandler.pkgmanager.pkgOsFetchStateRequest(); } } catch (e2) { } // v2.9.0: resume installazioni attive + v2.28.3: stato download persistente
        } catch (e) { console.log('pkgmanager osplugin open failed: ' + e); }
    };

    obj.pkgOsPluginRender = function () {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var adm = ((typeof userinfo != 'undefined') && (userinfo != null) && (userinfo.siteadmin === 0xFFFFFFFF));
            var ver = ((window.pkgmanagerPluginVersion != null) ? String(window.pkgmanagerPluginVersion) : null);
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>Info</b></div>' + pluginHandler.pkgmanager.pkgBinBanner();
            x += '<div style="margin-bottom:10px">Versione corrente del plugin: <b style="font-size:15px">v' + EscapeHtml((ver != null) ? ver : '?') + '</b>' + ((ver == null) ? ' <span style="color:#888">(si aggiorna al primo caricamento del catalogo)</span>' : '') + '</div>';
            if (adm) {
                x += '<div style="margin-bottom:10px"><input type=button value="Aggiorna plugin (online)" title="Il SERVER scarica la nuova versione del plugin dal sorgente configurato, la verifica (sha384) e la installa con backup: serve il riavvio di MeshCentral per attivarla" onclick="pluginHandler.pkgmanager.pkgUpdateOnline()"> <input type=button value="Aggiorna plugin (file)" title="VIA AIRGAP: carica il pkgmanager.js nuovo da un file locale; il server lo verifica (JavaScript valido, versione, sha384), fa il backup e lo installa — serve il riavvio di MeshCentral per attivarla" onclick="pluginHandler.pkgmanager.pkgUpdateFile()"> <input type=button value="Riavvia server" title="Riavvia MeshCentral tramite il canale del launcher (riavvio pulito)" onclick="pluginHandler.pkgmanager.pkgRestartNow()"></div>';
            } else {
                x += '<div style="color:#888">La gestione degli aggiornamenti del plugin è riservata agli amministratori completi del server.</div>';
            }
            x += '<div id="pkgmanagerMsg" style="margin-top:10px;color:#888"></div>';
            if (adm) {
                // v2.2.0: SEZIONE 1 — BINARI DOWNLOADER (del PLUGIN)
                var bs = window.pkgmanagerBinStatus;
                var bx = '<div style="margin-top:12px"><b>Binari del downloader</b> <span style="color:#888;font-size:12px">(compilati, per «Esporta downloader» — airgap senza Python)</span> <input type=button value="Verifica/ritenta" onclick="pluginHandler.pkgmanager.pkgBinStatusRequest()"> <input type=button value="Ritenta installazione" onclick="pluginHandler.pkgmanager.pkgBinRetry()" title="Azzera il contatore tentativi e rilancia il download/estrazione"></div>';
                if (bs == null) {
                    bx += '<div style="color:#888;font-size:12px;margin-top:4px">Stato non ancora caricato — premi «Verifica/ritenta».</div>';
                } else {
                    var miss = (bs.missing || []);
                    bx += '<div style="font-size:13px;margin-top:4px">' + (bs.busy ? '<b>download/estrazione in corso…</b>' : '') + 'Piattaforme presenti: <b>' + (7 - miss.length) + '/7</b>' + ((miss.length > 0) ? ' — mancanti: ' + EscapeHtml(miss.join(', ')) : ' ✓') + ((bs.attempts > 0) ? (' — tentativi: ' + bs.attempts) : '') + '</div>';
                    if (bs.lastError != null) { bx += '<div style="color:#b00;font-size:12px;margin-top:2px">Ultimo errore: ' + EscapeHtml(bs.lastError) + '</div>'; }
                    bx += '<div style="color:#888;font-size:12px;margin-top:2px">Sorgente: ' + EscapeHtml(bs.url || '') + '</div>';
                    bx += '<div style="color:#888;font-size:12px">Cartella: ' + EscapeHtml(bs.dir || '') + '/ (' + ((bs.files || []).length) + ' file)</div>';
                    if ((bs.files != null) && (bs.files.length > 0)) {
                        bx += '<table style="width:100%;font-size:12px;border-collapse:collapse;margin-top:4px">';
                        for (var bi = 0; bi < bs.files.length; bi++) {
                            var bf = bs.files[bi];
                            bx += '<tr><td style="padding:1px 6px">' + EscapeHtml(bf.name) + '</td><td style="padding:1px 6px;text-align:right;color:#888">' + Math.round((bf.size || 0) / 1048576) + ' MiB</td></tr>';
                        }
                        bx += '</table>';
                    }
                }
                x += '<div style="border:1px solid #eee;border-radius:6px;padding:8px 10px;margin-top:12px">' + bx + '</div>';
                // SEZIONE 2 — LOG PLUGIN (al posto dei binari agente, v2.4.1)
                var lt = window.pkgmanagerLogTail;
                var logX = '<div style="margin-top:12px"><b>Log plugin</b> <span style="color:#888;font-size:12px">(ultime righe; file completo: pkgmanager.log in datapath/plugins/pkgmanager)</span> <input type=button value="Aggiorna" onclick="pluginHandler.pkgmanager.pkgLogTailRequest()"></div>';
                logX += '<pre style="background:#111;color:#cde;font-size:11px;padding:8px;border-radius:6px;max-height:320px;overflow:auto;margin-top:6px">' + (((lt != null) && (lt.lines != null)) ? EscapeHtml(lt.lines.join('\n')) : 'Premi «Aggiorna» per caricare le ultime righe.') + '</pre>';
                x += logX;
            }
            x += '<div style="margin-top:14px;color:#888;font-size:12px">Canali di aggiornamento: <b>online</b> (il server scarica dal sorgente configurato in config.json) oppure <b>file</b> (airgap: carichi il pkgmanager.js nuovo da qui). In alternativa la scheda «Plugins» di My Server gestisce l\'upgrade dallo zip dichiarato in downloadUrl.</div>';
            m.innerHTML = x;
        } catch (e) { console.log('pkgmanager osplugin render failed: ' + e); }
    };

    obj.pkgOsAdminOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'osadmin';
            window.pkgmanagerAdminMsg = '';
            pluginHandler.pkgmanager.pkgTabSetActive('osadmin');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '';
            var bo = document.getElementById('LeftMenuOsUpdates');
            if (bo != null) bo.style.opacity = '1';
            pluginHandler.pkgmanager.pkgAdminRender();
            pluginHandler.pkgmanager.pkgOsStoreRequest(); // v2.1.0
        } catch (e) { console.log('pkgmanager os admin open failed: ' + e); }
    };

    // v2.1.0: STORE VIEW — elenco, filtro ed eliminazione dei file scaricati
    // (store/os-updates-<codename>/). Delete: POST /pkgstore.ashx?op=del
    // (già esistente, admin-only) + refresh lista.
    obj.pkgOsStoreRequest = function () {
        try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osstorelist' }); } catch (e) { }
    };
    obj.pkgOsStoreList = function (server, message) {
        try {
            if ((message != null) && (message.store != null)) { window.pkgmanagerOsStore = { store: message.store }; } // v2.1.5: il render legge .store
            if (window.pkgmanagerView == 'osadmin') { pluginHandler.pkgmanager.pkgAdminRender(); }
        } catch (e) { console.log('pkgmanager osstorelist recv failed: ' + e); }
    };
    obj.pkgOsStoreSelChange = function () {
        try { var s2 = document.getElementById('pkgmanagerOsStoreSel'); if (s2 != null) { window.pkgmanagerOsStoreSel = s2.value; } pluginHandler.pkgmanager.pkgAdminRender(); } catch (e) { }
    };
    obj.pkgOsStoreDel = function (dir, file) {
        try {
            if (!confirm('Eliminare ' + file + ' dallo store? I bundle che lo referenziano lo segnaleranno come mancante.')) { return; }
            fetch('/pkgstore.ashx?op=del&p=' + encodeURIComponent(dir + '/' + file), { method: 'POST' })
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    if (j.ok) { pluginHandler.pkgmanager.pkgOsStoreRequest(); window.pkgmanagerAdminMsg = 'File eliminato: ' + file; }
                    else { pluginHandler.pkgmanager.pkgAdminStatus('Eliminazione negata: ' + EscapeHtml(String(j.error || ''))); }
                })
                .catch(function (e2) { pluginHandler.pkgmanager.pkgAdminStatus('Eliminazione fallita: ' + e2); });
        } catch (e) { }
    };

    // v1.6.1: «Importa manifest…» — reads a meshos-fetch manifest.json in the
    // browser, asks the bundle id (the store folder the files were copied
    // into) and sends it to the server, which verifies every file and
    // builds+ saves the kind:'os' bundle through the normal save path.
    obj.pkgOsImportManifest = function () {
        try {
            var inp = document.getElementById('pkgOsManifestFile');
            if (inp == null) {
                inp = document.createElement('input');
                inp.type = 'file';
                inp.id = 'pkgOsManifestFile';
                inp.style.display = 'none';
                inp.accept = '.json,application/json';
                document.body.appendChild(inp);
                inp.addEventListener('change', function () { pluginHandler.pkgmanager.pkgOsImportManifest(); });
            }
            if (inp.value == '') { inp.click(); return; }
            var f = (inp.files != null) ? inp.files[0] : null;
            inp.value = '';
            if (f == null) return;
            f.text().then(function (txt) {
                var man = null;
                try { man = JSON.parse(txt); } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Manifest non JSON: ' + e); return; }
                if ((man == null) || (Array.isArray(man.files) !== true) || (man.files.length === 0)) { pluginHandler.pkgmanager.pkgAdminStatus('Manifest non valido: serve files[] non vuoto (generato da meshos-fetch).'); return; }
                var pid = prompt('ID del bundle OS (cartella dello store in cui hai copiato i file, es. os-updates):', 'os-updates');
                if ((pid == null) || (String(pid).trim() == '')) { pluginHandler.pkgmanager.pkgAdminStatus('Import annullato.'); return; }
                var nm = prompt('Nome del bundle (mostrato nelle liste):', 'Aggiornamenti OS importati');
                if ((nm == null) || (String(nm).trim() == '')) nm = 'Aggiornamenti OS';
                meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'importmanifest', pkgid: String(pid).trim(), name: String(nm).trim(), manifest: man });
                pluginHandler.pkgmanager.pkgAdminStatus('Import manifest: ' + man.files.length + ' file — verifica file nello store e salvataggio in corso…');
            });
        } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Import fallito: ' + e); }
    };

    obj.pkgAdminOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'admin';
            window.pkgmanagerAdminMsg = '';
            pluginHandler.pkgmanager.pkgTabSetActive('admin');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '1';
            pluginHandler.pkgmanager.pkgAdminRender();
        } catch (e) { console.log('pkgmanager admin open failed: ' + e); }
    };

    obj.pkgAdminRefresh = function () {
        try {
            window.pkgmanagerAdminMsg = '';
            pluginHandler.pkgmanager.pkgRequestList();
            pluginHandler.pkgmanager.pkgAdminStatus('Ricarico catalogo…');
        } catch (e) { }
    };

    // ---- "Creazione pacchetti" (full site admins) ----
    // ENTRY ONLY for now (user request): the guided package builder lands in
    // a later version; the tab opens a placeholder page so the flow exists
    // end-to-end and the label sits in the gray bar as requested.
    obj.pkgCreateOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'create';
            // v1.5.0: entering the packages wizard with a pending OS draft
            // would prefill Categoria=os — start clean instead.
            if ((window.pkgmanagerDraftBase != null) && (window.pkgmanagerDraftBase.kind === 'os')) { window.pkgmanagerDraft = {}; window.pkgmanagerDraftBase = null; }
            window.pkgmanagerAdminMsg = '';
            if (window.pkgmanagerCatalog == null) { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'list' }); }
            pluginHandler.pkgmanager.pkgTabSetActive('create');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '1';
            pluginHandler.pkgmanager.pkgCreateRender();
        } catch (e) { console.log('pkgmanager create open failed: ' + e); }
    };

    obj.pkgCreateRender = function () {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var isOsC = pluginHandler.pkgmanager.pkgIsOsView();
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>' + (isOsC ? 'Creazione aggiornamenti OS' : 'Creazione pacchetti') + '</b> — wizard guidato</div>';
            x += '<div style="color:#888;padding:4px 0 10px 0">Costruisci un pacchetto airgap da un\'unica maschera: scegli il sistema operativo dal menu a discesa come le altre opzioni, carica l\'artefatto e genera il comando con i preset (download dal server in LAN + verifica SHA-384 + installazione locale). Il device non usa internet. Le definizioni salvate per gli altri OS restano nel pacchetto.</div>';
            x += '<div style="border:1px solid #ccc;border-radius:6px;padding:10px;margin-bottom:10px">';
            x += '<table style="border-collapse:collapse">';
            x += '<tr><td style="padding:4px">ID</td><td style="padding:4px"><input type=text id=pkgfId style=width:280px oninput="pluginHandler.pkgmanager.pkgCreateCheckId();pluginHandler.pkgmanager.pkgCreateDraftSync()"> <span id=pkgfIdHint style="color:#888"></span></td></tr>';
            x += '<tr><td style="padding:4px">Nome</td><td style="padding:4px"><input type=text id=pkgfName style=width:280px oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"></td></tr>';
            x += '<tr><td style="padding:4px">Descrizione</td><td style="padding:4px"><input type=text id=pkgfDesc style=width:420px oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"></td></tr>';
            x += '<tr><td style="padding:4px">Categoria</td><td style="padding:4px"><select id=pkgfKind style=width:280px onchange="pluginHandler.pkgmanager.pkgCreateDraftSync()"><option value="">Applicazione (gestione pacchetti)</option></select> <span style="color:#888;font-size:12px">gli aggiornamenti OS non si creano a mano: nascono dalla scansione con «Scarica aggiornamenti» (voce «Aggiornamenti OS»)</span></td></tr>';
            x += '<tr><td style="padding:4px">Sistema operativo</td><td style="padding:4px"><select id=pkgfOs onchange="pluginHandler.pkgmanager.pkgCreateOsChange()"><option value=linux selected>Linux</option><option value=windows>Windows</option><option value=macos>macOS</option></select> <span id=pkgfOsHint style="color:#888"></span></td></tr>';
            x += '<tr><td style="padding:4px">Artefatto (file nello store)</td><td style="padding:4px"><input type=text id=pkgfArt style=width:280px oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"> <input type=button value="Carica artefatto…" onclick="pluginHandler.pkgmanager.pkgCreateUpload()"> <input type=button value="Elimina artefatto" onclick="pluginHandler.pkgmanager.pkgCreateArtifactDel()"></td></tr>';
            x += '<tr><td style="padding:4px">Tipo comando</td><td style="padding:4px"><select id=pkgfType onchange="pluginHandler.pkgmanager.pkgCreateDraftSync()"><option value=3>Shell (Linux/macOS)</option><option value=1>cmd.exe (Windows)</option><option value=2>PowerShell (Windows)</option></select> · Timeout (s): <input type=text id=pkgfTo style=width:70px value=300 oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"></td></tr>';
            x += '</table>';
            x += '<div style="padding:4px 0">Comando: <input type=button value="Preset airgap" onclick="pluginHandler.pkgmanager.pkgCreatePreset()"> <input type=button value="Inserisci {{url}}" onclick="pluginHandler.pkgmanager.pkgCreateInsert(\'url\')"> <input type=button value="Inserisci {{sha384}}" onclick="pluginHandler.pkgmanager.pkgCreateInsert(\'sha384\')"></div>';
            x += '<textarea id="pkgfCmd" style="width:640px;height:80px;font-family:monospace" oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"></textarea>';
            x += '<div style="padding:4px 0">Comando di disinstallazione (' + (pluginHandler.pkgmanager.pkgIsOsView() ? 'consigliata, opzionale per gli aggiornamenti OS — generata dal preset quando automatizzabile' : 'obbligatoria — generata dal preset o scritta a mano') + '; eseguita dal tasto «Elimina selezionati»):</div>';
            x += '<textarea id="pkgfUn" style="width:640px;height:50px;font-family:monospace" oninput="pluginHandler.pkgmanager.pkgCreateDraftSync()"></textarea></div>';
            x += '<div style="margin-top:6px"><input type=button value="Salva pacchetto" onclick="pluginHandler.pkgmanager.pkgCreateSave()"> <input type=file id="pkgfFile" style="display:none"></div>';
            x += '<div id="pkgadminStatus" style="margin-top:6px;color:#888"></div>';
            m.innerHTML = x;
            // Restore the draft: tab re-open re-renders, typed data lives in memory.
            var db = window.pkgmanagerDraftBase;
            if (db != null) { Q('pkgfId').value = db.id || ''; Q('pkgfName').value = db.name || ''; Q('pkgfDesc').value = db.desc || ''; Q('pkgfKind').value = db.kind || ''; }
            var osCur = window.pkgmanagerDraftOs || 'linux';
            Q('pkgfOs').value = osCur;
            var dd = ((window.pkgmanagerDraft != null) ? window.pkgmanagerDraft[osCur] : null);
            Q('pkgfArt').value = ((dd != null) ? (dd.art || '') : '');
            Q('pkgfType').value = ((dd != null) && (dd.type != null)) ? dd.type : pluginHandler.pkgmanager.pkgCreateDefaultType(osCur);
            Q('pkgfTo').value = ((dd != null) && (dd.to != null)) ? dd.to : '300';
            Q('pkgfCmd').value = ((dd != null) && (dd.cmd != null)) ? dd.cmd : '';
            Q('pkgfUn').value = ((dd != null) && (dd.un != null)) ? dd.un : '';
            pluginHandler.pkgmanager.pkgCreateCheckId();
            pluginHandler.pkgmanager.pkgCreateOsHint();
        } catch (e) { console.log('pkgmanager create render failed: ' + e); }
    };

    // ---- v0.9.0 single-form wizard state ----
    // The OS dropdown swaps artifact/type/timeout/command fields; a per-OS
    // draft in window.pkgmanagerDraft (plus window.pkgmanagerDraftBase for
    // id/name/desc) means switching OS — or leaving the page and coming
    // back — never loses what was typed. Every input syncs the draft.
    obj.pkgCreateCurOs = function () { try { return String(Q('pkgfOs').value || 'linux'); } catch (e) { return 'linux'; } };
    obj.pkgCreateDefaultType = function (os) { return (os == 'windows') ? '1' : '3'; };
    obj.pkgCreateFieldSync = function (os) {
        try {
            if (window.pkgmanagerDraft == null) { window.pkgmanagerDraft = {}; }
            window.pkgmanagerDraft[os] = { art: Q('pkgfArt').value.trim(), type: String(Q('pkgfType').value), to: Q('pkgfTo').value.trim(), cmd: Q('pkgfCmd').value, un: Q('pkgfUn').value, kind: Q('pkgfKind').value };
        } catch (e) { }
    };
    // Sync base fields + the current-OS draft. Wizard-only: a no-op in the
    // management view (its form shares the pkgf* ids but must NOT pollute
    // the wizard draft).
    obj.pkgCreateDraftSync = function () {
        try {
            if (window.pkgmanagerView !== 'create') return;
            pluginHandler.pkgmanager.pkgCreateFieldSync(pluginHandler.pkgmanager.pkgCreateCurOs());
            window.pkgmanagerDraftBase = { id: Q('pkgfId').value.trim(), name: Q('pkgfName').value, desc: Q('pkgfDesc').value, kind: Q('pkgfKind').value };
        } catch (e) { }
    };
    obj.pkgCreateOsChange = function () {
        try {
            var prev = window.pkgmanagerDraftOs || 'linux';
            pluginHandler.pkgmanager.pkgCreateFieldSync(prev);
            var os = pluginHandler.pkgmanager.pkgCreateCurOs();
            var d = ((window.pkgmanagerDraft != null) ? window.pkgmanagerDraft[os] : null);
            Q('pkgfArt').value = ((d != null) ? (d.art || '') : '');
            Q('pkgfType').value = ((d != null) && (d.type != null)) ? d.type : pluginHandler.pkgmanager.pkgCreateDefaultType(os);
            Q('pkgfTo').value = ((d != null) && (d.to != null)) ? d.to : '300';
            Q('pkgfCmd').value = ((d != null) && (d.cmd != null)) ? d.cmd : '';
            Q('pkgfUn').value = ((d != null) && (d.un != null)) ? d.un : '';
            window.pkgmanagerDraftOs = os;
            pluginHandler.pkgmanager.pkgCreateOsHint();
        } catch (e) { }
    };
    obj.pkgCreateOsHint = function () {
        try {
            var h = document.getElementById('pkgfOsHint');
            if (h == null) return;
            var pid = Q('pkgfId').value.trim();
            var saved = {};
            var cat = window.pkgmanagerCatalog;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) { if (cat.packages[i].id == pid) { var p = cat.packages[i]; if (p.linux != null) { saved.linux = 1; } if (p.windows != null) { saved.windows = 1; } if (p.macos != null) { saved.macos = 1; } break; } }
            var parts = [];
            var oses = [['linux', 'Linux'], ['windows', 'Windows'], ['macos', 'macOS']];
            for (var k = 0; k < oses.length; k++) {
                var os = oses[k][0];
                if ((window.pkgmanagerDraft != null) && (window.pkgmanagerDraft[os] != null) && (window.pkgmanagerDraft[os].cmd != null) && (window.pkgmanagerDraft[os].cmd != '')) { parts.push(oses[k][1] + ': bozza'); }
                else if (saved[os] != null) { parts.push(oses[k][1] + ': salvato'); }
            }
            h.innerText = parts.length ? ('Definizioni: ' + parts.join(' · ')) : '';
        } catch (e) { }
    };
    obj.pkgCreateUpload = function () {
        try {
            var f = document.getElementById('pkgfFile');
            if (f == null) return;
            f.value = '';
            var os = pluginHandler.pkgmanager.pkgCreateCurOs();
            f.onchange = function () { pluginHandler.pkgmanager.pkgAdminUploadDo(os); };
            f.click();
        } catch (e) { }
    };
    obj.pkgCreateArtifactDel = function () {
        try { pluginHandler.pkgmanager.pkgAdminArtifactDel(pluginHandler.pkgmanager.pkgCreateCurOs()); } catch (e) { }
    };
    // Single-form save: MERGE, never replace. Payload = every drafted OS
    // def + every def already saved in the catalog for this ID (untouched
    // OSes must survive: the server-side save replaces the whole record).
    obj.pkgCreateSave = function () {
        try {
            var pid = Q('pkgfId').value.trim();
            if (!/^[a-zA-Z0-9._-]+$/.test(pid)) { pluginHandler.pkgmanager.pkgAdminStatus('ID non valido (lettere, numeri, . _ -).'); return; }
            var name = Q('pkgfName').value.trim();
            if (name == '') { pluginHandler.pkgmanager.pkgAdminStatus('Nome mancante.'); return; }
            var os = pluginHandler.pkgmanager.pkgCreateCurOs();
            pluginHandler.pkgmanager.pkgCreateFieldSync(os);
            window.pkgmanagerDraftBase = { id: pid, name: name, desc: Q('pkgfDesc').value };
            var pkg = { id: pid, name: name, description: Q('pkgfDesc').value, kind: Q('pkgfKind').value };
            for (var k in window.pkgmanagerDraft) {
                var d = window.pkgmanagerDraft[k];
                if ((k == 'linux') || (k == 'windows') || (k == 'macos')) {
                    if ((d != null) && (d.cmd != null) && (d.cmd.trim() != '')) {
                        var def = { type: (parseInt(d.type) || pluginHandler.pkgmanager.pkgCreateDefaultType(k)), cmd: d.cmd.trim() };
                        var to = parseInt(d.to); if (to > 0) { def.timeout = to; }
                        if ((d.art != null) && (d.art.trim() != '')) {
                            // v1.3.0: a multi-name field builds a bundle list.
                            var an = d.art.trim().split(/[\s,]+/).filter(function (x) { return x != ''; });
                            if (an.length > 1) { def.artifacts = an; } else { def.artifact = an[0]; }
                        }
                        if ((d.un != null) && (d.un.trim() != '')) { def.uninstall = d.un.trim(); }
                        if ((d.kind != null) && (String(d.kind).trim() != '')) { def.kind = String(d.kind).trim(); }
                        pkg[k] = def;
                    }
                }
            }
            var cat = window.pkgmanagerCatalog;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) {
                if (cat.packages[i].id == pid) {
                    var oses2 = ['linux', 'windows', 'macos'];
                    for (var j = 0; j < oses2.length; j++) {
                        var o2 = oses2[j];
                        if ((pkg[o2] == null) && (cat.packages[i][o2] != null)) { pkg[o2] = cat.packages[i][o2]; }
                    }
                    break;
                }
            }
            if ((pkg.linux == null) && (pkg.windows == null) && (pkg.macos == null)) { pluginHandler.pkgmanager.pkgAdminStatus('Compila il comando per il sistema operativo selezionato prima di salvare.'); return; }
            var osesChk = ['linux', 'windows', 'macos'];
            for (var c2 = 0; c2 < osesChk.length; c2++) {
                var d2 = pkg[osesChk[c2]];
                if ((d2 != null) && (d2.uninstall == null) && (String(d2.kind || '') != 'os')) { pluginHandler.pkgmanager.pkgAdminStatus('Comando di disinstallazione mancante per ' + osesChk[c2] + ' — generane uno col preset o scrivilo a mano (è obbligatorio come l\'installazione).'); return; }
            }
            // v1.9.10: al catalogo che conferma il salvataggio il wizard si
            // azzera (campi + draft) — pronto per un pacchetto nuovo senza
            // ritrovarsi l'ID gia esistente. Se il server risponde con errore
            // i campi restano compilati.
            window.pkgmanagerCreateSaved = pid;
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'save', pkg: pkg });
            pluginHandler.pkgmanager.pkgAdminStatus('Salvataggio…');
            pluginHandler.pkgmanager.pkgCreateOsHint();
        } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Errore: ' + e); }
    };

    // Airgap command preset for one OS, chosen by the artifact extension:
    // download from THIS server over LAN ({{url}}), SHA-384 verification
    // ({{sha384}}), then the local install step. The generated command is a
    // starting point — the admin can edit it before saving.
    // v1.3.0: bundle preset — the artifact field accepts a space/comma
    // separated list of store files (OS-update bundles: multiple .deb/.rpm,
    // .msu/.cab, .pkg). Every file gets its own LAN download + SHA-384
    // verification with an INDEXED placeholder ({{url:N}}/{{sha384:N}});
    // single-file packages also keep the legacy {{url}}/{{sha384}} (= N 1).
    // Installers run chained in one command; the per-extension uninstall
    // covers every file where it is automatable.
    obj.pkgCreatePreset = function (os) {
        try {
            if (os == null) { os = pluginHandler.pkgmanager.pkgCreateCurOs(); }
            var field = Q('pkgfArt').value.trim();
            var names = field.split(/[\s,]+/).filter(function (x) { return x != ''; });
            if (names.length == 0) { names = ['pacchetto']; }
            var parts = [], insts = [], uns = [], manualUn = false;
            for (var i = 0; i < names.length; i++) {
                var a = names[i];
                var dot = a.lastIndexOf('.');
                var b = ((dot > 0) ? a.slice(0, dot) : a);
                var e = ((dot > 0) ? a.slice(dot + 1).toLowerCase() : '');
                var idx = i + 1;
                if (os == 'linux') {
                    parts.push("curl -kfsSL -o /tmp/" + a + " '{{url:" + idx + "}}' && echo '{{sha384:" + idx + "}}  /tmp/" + a + "' | sha384sum -c -");
                    if (e == 'deb') { insts.push('sudo -n dpkg -i /tmp/' + a); uns.push('sudo -n dpkg -r ' + b); }
                    else if (e == 'rpm') { insts.push('sudo -n rpm -Uvh --force /tmp/' + a); uns.push('sudo -n rpm -e ' + b); }
                    else if (e == 'apk') { insts.push('sudo -n apk add --allow-untrusted /tmp/' + a); uns.push('sudo -n apk del ' + b); }
                    else { insts.push('sh /tmp/' + a); manualUn = true; }
                } else if (os == 'windows') {
                    var dst = '"%TEMP%\\' + a + '"';
                    parts.push('curl -kfsSL -o ' + dst + ' "{{url:' + idx + '}}" && certutil -hashfile ' + dst + ' SHA384 | findstr /i "{{sha384:' + idx + '}}"');
                    if (e == 'msi') { insts.push('msiexec /i ' + dst + ' /qn'); uns.push('msiexec /x ' + dst + ' /qn'); }
                    else if (e == 'msu') { insts.push('wusa ' + dst + ' /quiet /norestart'); uns.push('wusa ' + dst + ' /uninstall /quiet /norestart'); }
                    else if (e == 'cab') { insts.push('dism /Online /Add-Package /PackagePath:' + dst + ' /NoRestart /Quiet'); manualUn = true; }
                    else { insts.push(dst + ' /S'); manualUn = true; }
                } else {
                    parts.push("curl -kfsSL -o /tmp/" + a + " '{{url:" + idx + "}}' && echo '{{sha384:" + idx + "}}  /tmp/" + a + "' | shasum -a 384 -c -");
                    if (e == 'pkg') { insts.push('sudo -n installer -pkg /tmp/' + a + ' -target /'); uns.push('sudo -n pkgutil --forget ' + b); }
                    else if (e == 'app') { insts.push('cp -R /tmp/' + a + ' /Applications/'); uns.push('sudo -n rm -rf "/Applications/' + b + '.app"'); }
                    else { insts.push('sh /tmp/' + a); manualUn = true; }
                }
            }
            var cmd = parts.join(' && ') + ' ; echo __pkgmInstallDone'; // v2.2.19: marker fine per macchina
            if (insts.length > 0) { cmd += ' && ' + insts.join(' && '); }
            var un = uns.join(((os == 'windows') ? ' & ' : ' ; '));
            var unNote = ((manualUn) ? ' — disinstallazione non automatizzabile per alcuni file di questo elenco, completala a mano (è obbligatoria)' : '');
            Q('pkgfType').value = ((os == 'windows') ? '1' : '3');
            Q('pkgfCmd').value = cmd;
            Q('pkgfUn').value = un;
            pluginHandler.pkgmanager.pkgCreateDraftSync();
            pluginHandler.pkgmanager.pkgAdminDraftSync();
            if (window.pkgmanagerView == 'admin') { pluginHandler.pkgmanager.pkgAdminOsHint(); } else { pluginHandler.pkgmanager.pkgCreateOsHint(); }
            pluginHandler.pkgmanager.pkgAdminStatus('Preset ' + os + ' generato (' + names.length + ' file): download LAN + verifica SHA-384 per file + installazione' + ((un != '') ? ' + disinstallazione' : ' (solo installazione)') + ((field == '') ? ' (campo artefatto vuoto: usato "pacchetto" — compila e rigenera)' : '') + unNote + '. Controlla i comandi prima di salvare.');
        } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Preset fallito: ' + e); }
    };

    // Insert {{url}} / {{sha384}} at the textarea cursor (not appended).
    obj.pkgCreateInsert = function (which) {
        try {
            var t = Q('pkgfCmd');
            var ph = (which == 'url') ? '{{url}}' : '{{sha384}}';
            var st = t.selectionStart; if (st == null) { st = t.value.length; }
            var en = t.selectionEnd; if (en == null) { en = st; }
            t.value = t.value.slice(0, st) + ph + t.value.slice(en);
            t.focus();
            t.selectionStart = (t.selectionEnd = (st + ph.length));
            pluginHandler.pkgmanager.pkgCreateDraftSync();
            pluginHandler.pkgmanager.pkgAdminDraftSync();
        } catch (e) { }
    };

    // Live ID check: pattern + duplicates against the current catalog.
    obj.pkgCreateCheckId = function () {
        try {
            var h = document.getElementById('pkgfIdHint');
            if (h == null) return;
            var pid = Q('pkgfId').value.trim();
            if (pid == '') { h.innerText = ''; return; }
            if (!/^[a-zA-Z0-9._-]+$/.test(pid)) { h.innerText = 'ID non valido (lettere, numeri, . _ -)'; h.style.color = '#a60'; return; }
            var cat = window.pkgmanagerCatalog;
            var dup = false;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) { if (cat.packages[i].id == pid) { dup = true; break; } }
            if (dup) { h.innerText = 'ID già esistente — salvando lo AGGIORNERAI (per modifiche usa «Gestione pacchetti»)'; h.style.color = '#a60'; }
            else if (cat == null) { h.innerText = 'Verifica catalogo… (in arrivo)'; h.style.color = '#888'; }
            else { h.innerText = 'ID libero ✓'; h.style.color = '#080'; }
            pluginHandler.pkgmanager.pkgCreateOsHint();
        } catch (e) { }
    };

    // Catalog reply while the wizard is open: update ONLY acks and hints —
    // never re-render the form (a half-filled form must not be wiped).
    obj.pkgCreateCatalogArrived = function () {
        try {
            var msg = window.pkgmanagerAdminMsg;
            window.pkgmanagerAdminMsg = '';
            // v1.9.10: salvataggio riuscito -> wizard azzerato (campi vuoti,
            // nessun «ID gia esistente» al pacchetto successivo). Errore ->
            // i campi restano come li ha lasciati l'utente.
            if ((window.pkgmanagerCreateSaved != null) && (msg != null) && (msg.indexOf('Pacchetto salvato:') == 0)) {
                window.pkgmanagerCreateSaved = null;
                window.pkgmanagerDraft = {};
                window.pkgmanagerDraftBase = null;
                window.pkgmanagerDraftOs = null;
                pluginHandler.pkgmanager.pkgCreateRender();
                var st2 = document.getElementById('pkgadminStatus');
                if (st2 != null) { st2.innerText = msg + ' — campi azzerati, pronto per un nuovo pacchetto.'; st2.style.color = '#080'; }
                return;
            }
            window.pkgmanagerCreateSaved = null;
            if ((msg != null) && (msg != '')) {
                var st = document.getElementById('pkgadminStatus');
                if (st != null) { st.innerText = msg; st.style.color = '#080'; }
            }
            pluginHandler.pkgmanager.pkgCreateCheckId();
            pluginHandler.pkgmanager.pkgCreateOsHint();
        } catch (e) { }
    };

    obj.pkgAdminRender = function () {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var cat = window.pkgmanagerCatalog;
            if ((cat == null) || (cat.packages == null)) { m.innerHTML = '<div style="color:#888">Caricamento catalogo…</div>'; return; }
            var isOs = pluginHandler.pkgmanager.pkgIsOsView();
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>' + (isOs ? 'Gestione aggiornamenti OS' : 'Gestione pacchetti') + '</b> — ' + (isOs ? 'bundle OS airgap' : 'catalogo e artefatti airgap') + '</div>' + pluginHandler.pkgmanager.pkgBinBanner();
            // v2.1.0: filtro OS anche in modalità «Gestione aggiornamenti OS»
            x += '<div style="margin-bottom:8px">Sistema operativo: <select id="pkgmanagerAdminOsSel" onchange="pluginHandler.pkgmanager.pkgAdminOsFilter()" style="padding:3px 5px"><option value="all">Tutti</option><option value="linux">Linux</option><option value="windows">Windows</option><option value="macos">macOS</option></select> <span id="pkgmanagerAdminOsCount" style="color:#888;font-size:12px"></span></div>';
            // v1.9.13: i tasti «Aggiorna plugin» sono spostati nella scheda
            // «Aggiorna plugin» del menu Aggiornamenti OS (pkgOsPluginRender).
            x += '<div style="margin-bottom:8px">' + (isOs ? '' : '<input type=button value="Aggiungi pacchetto" onclick="pluginHandler.pkgmanager.pkgAdminAdd()"> ') + '<input type=button value="Ricarica catalogo" onclick="pluginHandler.pkgmanager.pkgAdminRefresh()"> ' + (isOs ? '<input type=button value="Ricarica store" onclick="pluginHandler.pkgmanager.pkgOsStoreRequest()" title="Ricarica l elenco dei file scaricati in store/os-updates-*"> <input type=button value="Importa manifest…" title="Importa un manifest.json generato da meshos-fetch (i file devono essere gia stati copiati nello store del server)" onclick="pluginHandler.pkgmanager.pkgOsImportManifest()">' : '') + '</div>';
            if ((window.pkgmanagerAdminMsg != null) && (window.pkgmanagerAdminMsg != '')) { x += '<div style="margin-bottom:8px;color:#080">' + EscapeHtml(window.pkgmanagerAdminMsg) + '</div>'; }
            // v2.1.0: SEZIONE STORE (solo modalità os) — i pacchetti scaricati
            // da «Scarica i mancanti» o copiati per airgap, con filtro per
            // release ed eliminazione SINGOLA.
            if (isOs) {
                var storeL = ((window.pkgmanagerOsStore != null) ? (window.pkgmanagerOsStore.store || []) : null);
                if (storeL == null) { pluginHandler.pkgmanager.pkgOsStoreRequest(); }
                var totalFiles = 0; if (storeL != null) { for (var sd2 = 0; sd2 < storeL.length; sd2++) { totalFiles += storeL[sd2].files.length; } }
                x += '<div style="margin-bottom:6px;margin-top:6px"><b>Pacchetti scaricati nello store</b> — <span style="color:#888">' + ((storeL != null) ? (storeL.length + ' release, ' + totalFiles + ' file (store/os-updates-*)') : 'caricamento…') + '</span></div>';
                if ((storeL != null) && (storeL.length > 0)) {
                    if (window.pkgmanagerOsStoreSel == null) { window.pkgmanagerOsStoreSel = 'all'; }
                    x += '<div style="margin-bottom:6px">Release: <select id="pkgmanagerOsStoreSel" onchange="pluginHandler.pkgmanager.pkgOsStoreSelChange()" style="padding:3px 5px">';
                    x += '<option value="all"' + (window.pkgmanagerOsStoreSel == 'all' ? ' selected' : '') + '>Tutte</option>';
                    for (var sd3 = 0; sd3 < storeL.length; sd3++) {
                        var dname = storeL[sd3].dir;
                        x += '<option value="' + EscapeHtml(dname) + '"' + (window.pkgmanagerOsStoreSel == dname ? ' selected' : '') + '>' + EscapeHtml(dname.slice('os-updates-'.length)) + ' (' + storeL[sd3].files.length + ' file)</option>';
                    }
                    x += '</select></div>';
                    for (var sd4 = 0; sd4 < storeL.length; sd4++) {
                        var dl = storeL[sd4];
                        if ((window.pkgmanagerOsStoreSel != 'all') && (window.pkgmanagerOsStoreSel != dl.dir)) { continue; }
                        x += '<div style="margin-bottom:6px;padding:6px;border:1px solid #ddd;border-radius:4px"><b>' + EscapeHtml(dl.dir.slice('os-updates-'.length)) + '</b> <span style="color:#888;font-size:12px">(' + dl.files.length + ' file — store/' + EscapeHtml(dl.dir) + '/)</span>';
                        x += '<table style="border-collapse:collapse;width:100%;margin-top:4px">';
                        x += '<tr style="text-align:left;border-bottom:1px solid #eee"><th style="padding:3px">File</th><th style="padding:3px">Dim.</th><th style="padding:3px"></th></tr>';
                        for (var fj2 = 0; fj2 < dl.files.length; fj2++) {
                            var fli = dl.files[fj2];
                            x += '<tr style="border-bottom:1px solid #f4f4f4"><td style="padding:3px;font-size:12px;word-break:break-all">' + EscapeHtml(fli.file) + '</td><td style="padding:3px;color:#888;font-size:12px">' + Math.round(fli.size / 1024) + 'KB</td><td style="padding:3px"><input type=button value="Elimina" onclick="pluginHandler.pkgmanager.pkgOsStoreDel(\'' + EscapeHtml(dl.dir) + '\',\'' + EscapeHtml(fli.file) + '\')"></td></tr>';
                        }
                        x += '</table></div>';
                    }
                }
            }
            x += '<div style="margin-bottom:6px;margin-top:10px"><b>' + (isOs ? 'Bundle OS (manifest airgap importati)' : 'Catalogo pacchetti') + '</b></div>';
            x += '<div style="max-height:420px;overflow:auto">'; // v2.2.6: piano scrollabile
            x += '<table style="border-collapse:collapse;width:100%">';
            x += '<tr style="text-align:left;border-bottom:1px solid #ccc"><th style="padding:4px">Pacchetto</th><th style="padding:4px">Definizioni OS / artefatto</th><th style="padding:4px">Azioni</th></tr>';
            var oses = ['linux', 'windows', 'macos'];
            // v1.9.5: filtro OS (stato, non DOM: al primo render la select non esiste ancora)
            var af = (window.pkgmanagerAdminOsVal == null) ? 'all' : String(window.pkgmanagerAdminOsVal); // v2.1.0: filtro anche in modalità os
            var aShown = 0, aTotal = 0;
            for (var i = 0; i < cat.packages.length; i++) {
                var p = cat.packages[i];
                if (isOs !== (pluginHandler.pkgmanager.pkgOsKind(p) == 'os')) continue; // v1.5.0: per-bar filtering
                aTotal++;
                if ((af != 'all') && (p[af] == null)) continue; // v1.9.5: solo pacchetti con definizione per l'OS scelto
                aShown++;
                var defs = '';
                for (var k = 0; k < oses.length; k++) {
                    var def = p[oses[k]];
                    if (def == null) continue;
                    var art = '—';
                    if (def.artifact != null) {
                        art = ((def.artifactMissing === true)
                            ? '<span style="color:#a60">artefatto mancante: ' + EscapeHtml(def.artifact) + '</span>'
                            : '<span style="color:#080">artefatto ✓ ' + EscapeHtml(def.artifact) + '</span>');
                    } else if (Array.isArray(def.artifacts) && (def.artifacts.length > 0)) {
                        // v2.0.7: i bundle (artifacts[]) erano INVISIBILI ('—'):
                        // ora mostrano il numero e l'ELENCO dei file per OS.
                        var lstA = def.artifacts;
                        var visA = lstA.slice(0, 12).map(function (s) { return EscapeHtml(String(s)); }).join(', ');
                        art = ((def.artifactMissing === true) ? '<span style="color:#a60">bundle con file mancanti — </span>' : '<span style="color:#080">bundle ✓ </span>')
                            + lstA.length + ' file: <div style="font-size:11px;color:#555;word-break:break-all;max-width:520px">' + visA
                            + ((lstA.length > 12) ? ' … <i>+' + (lstA.length - 12) + ' altri (file store/' + EscapeHtml(String((p != null) ? p.id : '') ) + '/)</i>' : '') + '</div>';
                    }
                    defs += '<div style="padding:2px 0"><b>' + oses[k] + '</b>: tipo ' + EscapeHtml(String(def.type)) + ', ' + art + '</div>';
                }
                if (defs == '') { defs = '<i>nessuna definizione</i>'; }
                x += '<tr style="border-bottom:1px solid #eee;vertical-align:top"><td style="padding:4px"><b>' + EscapeHtml(p.name) + '</b><br><span style="color:#888">' + EscapeHtml(p.id) + '</span></td><td style="padding:4px">' + defs + '</td><td style="padding:4px"><input type=button value="Modifica" onclick="pluginHandler.pkgmanager.pkgAdminEdit(\'' + EscapeHtml(p.id) + '\')"> <input type=button value="Elimina" onclick="pluginHandler.pkgmanager.pkgAdminDelete(\'' + EscapeHtml(p.id) + '\')"></td></tr>';
            }
            x += '</table>';
            x += '<div style="margin-top:8px;color:#888">Artefatti: cartella server plugins/pkgmanager/store/&lt;pacchetto&gt;/&lt;file&gt;. "Carica artefatto" li inserisce da questa pagina (serve amministratore del server).</div>';
            x += '<div id="pkgmanagerMsg" style="margin-top:10px;color:#080"></div>';
            m.innerHTML = x;
            var asel = document.getElementById('pkgmanagerAdminOsSel');
            if (asel != null) { asel.value = (window.pkgmanagerAdminOsVal == null) ? 'all' : String(window.pkgmanagerAdminOsVal); }
            var acnt = document.getElementById('pkgmanagerAdminOsCount');
            if (acnt != null) { acnt.textContent = ((af == 'all') ? '' : ('mostrati ' + aShown + ' di ' + aTotal + ' pacchetti')); }
        } catch (e) { console.log('pkgmanager admin render failed: ' + e); }
    };

    // v1.9.5: cambio filtro OS del catalogo (solo «Gestione pacchetti»)
    obj.pkgAdminOsFilter = function () {
        try {
            var s = document.getElementById('pkgmanagerAdminOsSel');
            if (s == null) return;
            window.pkgmanagerAdminOsVal = String(s.value);
            pluginHandler.pkgmanager.pkgAdminRender();
        } catch (e) { console.log('pkgmanager admin os filter failed: ' + e); }
    };

    obj.pkgAdminAdd = function () { pluginHandler.pkgmanager.pkgAdminForm(null); };

    obj.pkgAdminEdit = function (pkgid) {
        try {
            var pkg = null;
            var cat = window.pkgmanagerCatalog;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) { if (cat.packages[i].id == pkgid) { pkg = cat.packages[i]; break; } }
            pluginHandler.pkgmanager.pkgAdminForm(pkg);
        } catch (e) { console.log('pkgmanager admin edit failed: ' + e); }
    };

    // ---- v0.9.1 management single-form state (same pattern as the builder,
    // SEPARATE draft so the wizard flow can never pollute it and vice versa) ----
    obj.pkgAdminCurOs = function () { try { return String(Q('pkgfOs').value || 'linux'); } catch (e) { return 'linux'; } };
    obj.pkgAdminFieldSync = function (os) {
        try {
            if (window.pkgmanagerAdminDraft == null) { window.pkgmanagerAdminDraft = {}; }
            window.pkgmanagerAdminDraft[os] = { art: Q('pkgfArt').value.trim(), type: String(Q('pkgfType').value), to: Q('pkgfTo').value.trim(), cmd: Q('pkgfCmd').value, un: Q('pkgfUn').value, kind: String(Q('pkgfKind').value || '') };
        } catch (e) { }
    };
    // Sync the CURRENT-OS fields into the management draft. Management-only:
    // a no-op outside the admin view (the builder draft stays untouched).
    obj.pkgAdminDraftSync = function () {
        try {
            if (window.pkgmanagerView !== 'admin') return;
            pluginHandler.pkgmanager.pkgAdminFieldSync(pluginHandler.pkgmanager.pkgAdminCurOs());
        } catch (e) { }
    };
    obj.pkgAdminOsChange = function () {
        try {
            var prev = window.pkgmanagerAdminDraftOs || 'linux';
            pluginHandler.pkgmanager.pkgAdminFieldSync(prev);
            var os = pluginHandler.pkgmanager.pkgAdminCurOs();
            var d = ((window.pkgmanagerAdminDraft != null) ? window.pkgmanagerAdminDraft[os] : null);
            Q('pkgfArt').value = ((d != null) ? (d.art || '') : '');
            Q('pkgfType').value = ((d != null) && (d.type != null)) ? d.type : pluginHandler.pkgmanager.pkgCreateDefaultType(os);
            Q('pkgfTo').value = ((d != null) && (d.to != null)) ? d.to : '300';
            Q('pkgfCmd').value = ((d != null) && (d.cmd != null)) ? d.cmd : '';
            Q('pkgfUn').value = ((d != null) && (d.un != null)) ? d.un : '';
            window.pkgmanagerAdminDraftOs = os;
            pluginHandler.pkgmanager.pkgAdminOsHint();
        } catch (e) { }
    };
    obj.pkgAdminOsHint = function () {
        try {
            var h = document.getElementById('pkgfOsHint');
            if (h == null) return;
            var pid = Q('pkgfId').value.trim();
            var saved = {};
            var cat = window.pkgmanagerCatalog;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) { if (cat.packages[i].id == pid) { var p = cat.packages[i]; if (p.linux != null) { saved.linux = p.linux; } if (p.windows != null) { saved.windows = p.windows; } if (p.macos != null) { saved.macos = p.macos; } break; } }
            var parts = [];
            var oses = [['linux', 'Linux'], ['windows', 'Windows'], ['macos', 'macOS']];
            for (var k = 0; k < oses.length; k++) {
                var os = oses[k][0];
                var d = ((window.pkgmanagerAdminDraft != null) ? window.pkgmanagerAdminDraft[os] : null);
                if ((d != null) && (d.cmd != null) && (d.cmd != '')) {
                    // A draft that still MATCHES the saved def (just loaded into
                    // the form for editing) is 'salvato'; only real edits are 'bozza'.
                    var sd = saved[os];
                    var same = (sd != null) && (String(d.cmd) == String(sd.cmd || '')) && (String(d.art || '') == String(sd.artifact || '')) && (String(d.type) == String(sd.type)) && (String(parseInt(d.to) || '') == String(sd.timeout || ''));
                    parts.push(oses[k][1] + (same ? ': salvato' : ': bozza'));
                }
                else if (saved[os] != null) { parts.push(oses[k][1] + ': salvato'); }
            }
            h.innerText = parts.length ? ('Definizioni: ' + parts.join(' · ')) : '';
        } catch (e) { }
    };

    obj.pkgAdminForm = function (pkg) {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var isNew = (pkg == null);
            var osKindOpt = ((pkg != null) && (String(pkg.kind || '').trim() == 'os')) ? '<option value="os">Aggiornamento del sistema operativo (airgap)</option>' : '';
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>' + (isNew ? 'Aggiungi pacchetto' : 'Modifica pacchetto') + '</b></div>';
            x += '<table style="border-collapse:collapse">';
            x += '<tr><td style="padding:4px">ID</td><td style="padding:4px"><input type=text id=pkgfId style=width:280px value="' + EscapeHtml(isNew ? '' : pkg.id) + '"' + (isNew ? '' : ' readonly') + '></td></tr>';
            x += '<tr><td style="padding:4px">Nome</td><td style="padding:4px"><input type=text id=pkgfName style=width:280px value="' + EscapeHtml(isNew ? '' : (pkg.name || '')) + '"></td></tr>';
            x += '<tr><td style="padding:4px">Descrizione</td><td style="padding:4px"><input type=text id=pkgfDesc style=width:420px value="' + EscapeHtml(isNew ? '' : (pkg.description || '')) + '"></td></tr>';
            x += '<tr><td style="padding:4px">Categoria</td><td style="padding:4px"><select id=pkgfKind style=width:280px onchange="pluginHandler.pkgmanager.pkgAdminDraftSync()"><option value="">Applicazione (gestione pacchetti)</option>' + osKindOpt + '</select> <span style="color:#888;font-size:12px">gli aggiornamenti OS compaiono solo nel menu «Aggiornamenti OS» e non si creano a mano (scansione → Scarica aggiornamenti)</span></td></tr>';
            x += '</table>';
            // v0.9.1 single form: per-OS drafts seeded from the package, the OS
            // dropdown swaps the fields (same pattern as the builder).
            var draft = {};
            var oses = [['linux', 'Linux'], ['windows', 'Windows'], ['macos', 'macOS']];
            var osCur = '';
            for (var k = 0; k < oses.length; k++) {
                var os = oses[k][0];
                var def = ((pkg != null) ? pkg[os] : null);
                if (def != null) {
                    var seedArt = ((def.artifacts != null) && (def.artifacts.length > 0)) ? def.artifacts.join(' ') : ((def.artifact != null) ? String(def.artifact) : '');
                    draft[os] = { art: seedArt, type: String(def.type), to: ((def.timeout != null) ? String(def.timeout) : '300'), cmd: String(def.cmd || ''), un: ((def.uninstall != null) ? String(def.uninstall) : ''), kind: ((def.kind != null) ? String(def.kind) : ((pkg != null) ? String(pkg.kind || '') : '')) };
                    if (osCur == '') { osCur = os; }
                }
            }
            if (osCur == '') { osCur = 'linux'; }
            window.pkgmanagerAdminDraft = draft;
            window.pkgmanagerAdminDraftOs = osCur;
            var d0 = draft[osCur];
            x += '<tr><td style="padding:4px">Sistema operativo</td><td style="padding:4px"><select id=pkgfOs onchange="pluginHandler.pkgmanager.pkgAdminOsChange()">';
            for (var k2 = 0; k2 < oses.length; k2++) { x += '<option value="' + oses[k2][0] + '"' + ((oses[k2][0] == osCur) ? ' selected' : '') + '>' + oses[k2][1] + '</option>'; }
            x += '</select> <span id=pkgfOsHint style="color:#888"></span></td></tr>';
            x += '<tr><td style="padding:4px">Artefatto (file nello store)</td><td style="padding:4px"><input type=text id=pkgfArt style=width:280px oninput="pluginHandler.pkgmanager.pkgAdminDraftSync()" value="' + EscapeHtml(((d0 != null) ? (d0.art || '') : '')) + '"> <input type=button value="Carica artefatto…" onclick="pluginHandler.pkgmanager.pkgAdminUpload()"> <input type=button value="Elimina artefatto" onclick="pluginHandler.pkgmanager.pkgAdminArtifactDel()"></td></tr>';
            x += '<tr><td style="padding:4px">Tipo comando</td><td style="padding:4px"><select id=pkgfType onchange="pluginHandler.pkgmanager.pkgAdminDraftSync()"><option value=3' + (((d0 == null) || (d0.type == '3')) ? ' selected' : '') + '>Shell (Linux/macOS)</option><option value=1' + (((d0 != null) && (d0.type == '1')) ? ' selected' : '') + '>cmd.exe (Windows)</option><option value=2' + (((d0 != null) && (d0.type == '2')) ? ' selected' : '') + '>PowerShell (Windows)</option></select> · Timeout (s): <input type=text id=pkgfTo style=width:70px value="' + EscapeHtml(((d0 != null) && (d0.to != null)) ? d0.to : '300') + '" oninput="pluginHandler.pkgmanager.pkgAdminDraftSync()"></td></tr>';
            x += '</table>';
            x += '<div style="padding:4px 0">Comando: <input type=button value="Preset airgap" onclick="pluginHandler.pkgmanager.pkgCreatePreset()"> <input type=button value="Inserisci {{url}}" onclick="pluginHandler.pkgmanager.pkgCreateInsert(\'url\')"> <input type=button value="Inserisci {{sha384}}" onclick="pluginHandler.pkgmanager.pkgCreateInsert(\'sha384\')"></div>';
            x += '<textarea id=pkgfCmd style="width:640px;height:80px;font-family:monospace" oninput="pluginHandler.pkgmanager.pkgAdminDraftSync()">' + EscapeHtml(((d0 != null) ? (d0.cmd || '') : '')) + '</textarea>';
            x += '<div style="padding:4px 0">Comando di disinstallazione (' + (pluginHandler.pkgmanager.pkgIsOsView() ? 'consigliata, opzionale per gli aggiornamenti OS — generata dal preset quando automatizzabile' : 'obbligatoria — generata dal preset o scritta a mano') + '; eseguita dal tasto «Elimina selezionati»):</div>';
            x += '<textarea id=pkgfUn style="width:640px;height:50px;font-family:monospace" oninput="pluginHandler.pkgmanager.pkgAdminDraftSync()">' + EscapeHtml(((d0 != null) ? (d0.un || '') : '')) + '</textarea></div>';
            x += '<div style="margin-top:10px"><input type=button value="Salva" onclick="pluginHandler.pkgmanager.pkgAdminSave(' + (isNew ? 'true' : 'false') + ')"> <input type=button value="Annulla" onclick="pluginHandler.pkgmanager.pkgAdminRender()"> <input type=file id="pkgfFile" style="display:none"></div>';
            x += '<div id="pkgadminStatus" style="margin-top:6px;color:#888"></div>';
            m.innerHTML = x;
            Q('pkgfKind').value = ((pkg != null) && (pkg.kind != null)) ? String(pkg.kind) : '';
            pluginHandler.pkgmanager.pkgAdminOsHint();
        } catch (e) { console.log('pkgmanager admin form failed: ' + e); }
    };

    obj.pkgAdminStatus = function (t) {
        try {
            var s = document.getElementById('pkgadminStatus');
            if (s != null) { s.innerText = t; }
            console.log('pkgmanager: ' + t);
        } catch (e) { }
    };

    obj.pkgAdminUpload = function (os) {
        try {
            if (os == null) { os = pluginHandler.pkgmanager.pkgAdminCurOs(); } // v0.9.1 single-form management
            var f = document.getElementById('pkgfFile');
            if (f == null) return;
            f.value = '';
            f.onchange = function () { pluginHandler.pkgmanager.pkgAdminUploadDo(os); };
            f.click();
        } catch (e) { }
    };

    // Upload the picked file to the SERVER STORE over /pkgstore.ashx POST
    // (session-authenticated; server gates full site admins).
    obj.pkgAdminUploadDo = function (os) {
        try {
            var f = document.getElementById('pkgfFile');
            if ((f.files == null) || (f.files.length == 0)) return;
            var pid = Q('pkgfId').value.trim();
            var artInput = document.getElementById('pkgfArt_' + os);
            if (artInput == null) { artInput = document.getElementById('pkgfArt'); } // v0.9.0 single-form wizard
            if (artInput == null) { pluginHandler.pkgmanager.pkgAdminStatus('Campo artefatto mancante.'); return; }
            var art = artInput.value.trim();
            // v1.3.0: the field may hold a space/comma separated bundle
            // list — the PICKED file is uploaded under its own name and
            // appended to the list.
            var pickName = f.files[0].name;
            if (!/^[a-zA-Z0-9._-]+$/.test(art)) {
                var lst = art.split(/[\s,]+/).filter(function (x) { return x != ''; });
                if (lst.indexOf(pickName) < 0) { lst.push(pickName); }
                artInput.value = lst.join(' ');
                art = pickName;
            }
            if (art == '') { art = pickName; artInput.value = art; }
            if (!/^[a-zA-Z0-9._-]+$/.test(pid) || !/^[a-zA-Z0-9._ -]+$/.test(art)) { pluginHandler.pkgmanager.pkgAdminStatus('ID o nome artefatto non validi.'); return; }
            var fname = f.files[0].name;
            f.files[0].arrayBuffer().then(function (buf) {
                fetch('/pkgstore.ashx?op=upload&p=' + encodeURIComponent(pid + '/' + art), { method: 'POST', body: buf, headers: { 'Content-Type': 'application/octet-stream' } })
                    .then(function (r) { return r.json(); })
                    .then(function (j) {
                        if (j.ok) { pluginHandler.pkgmanager.pkgCreateDraftSync(); pluginHandler.pkgmanager.pkgAdminDraftSync(); pluginHandler.pkgmanager.pkgAdminStatus('Artefatto caricato: ' + art + ' (' + j.size + ' byte, sha384 ' + String(j.sha384).slice(0, 12) + '…). Salva per aggiornare il catalogo.'); }
                        else { pluginHandler.pkgmanager.pkgAdminStatus('Upload negato: ' + EscapeHtml(String(j.error || '')) + ' (serve amministratore del server).'); }
                    })
                    .catch(function (e2) { pluginHandler.pkgmanager.pkgAdminStatus('Upload fallito: ' + e2); });
            });
        } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Upload fallito: ' + e); }
    };

    obj.pkgAdminArtifactDel = function (os) {
        try {
            if (os == null) { os = pluginHandler.pkgmanager.pkgAdminCurOs(); } // v0.9.1 single-form management
            var pid = Q('pkgfId').value.trim();
            var artInput = document.getElementById('pkgfArt_' + os);
            if (artInput == null) { artInput = document.getElementById('pkgfArt'); } // v0.9.0 single-form wizard
            if (artInput == null) { pluginHandler.pkgmanager.pkgAdminStatus('Campo artefatto mancante.'); return; }
            var art = artInput.value.trim();
            // v1.3.0: a bundle list deletes EVERY named file, then clears.
            var names = art.split(/[\s,]+/).filter(function (x) { return x != ''; });
            if (!/^[a-zA-Z0-9._-]+$/.test(pid) || (names.length == 0) || names.some(function (x) { return !/^[a-zA-Z0-9._-]+$/.test(x); })) { pluginHandler.pkgmanager.pkgAdminStatus('ID o nome artefatto non validi.'); return; }
            var left = names.length, gone = 0;
            for (var d = 0; d < names.length; d++) {
                (function (nm) {
                    fetch('/pkgstore.ashx?op=del&p=' + encodeURIComponent(pid + '/' + nm), { method: 'POST' })
                        .then(function (r) { return r.json(); })
                        .then(function (j) { if (j.ok) { gone++; } })
                        .catch(function (e2) { })
                        .then(function () {
                            left--;
                            if (left == 0) {
                                if (gone == names.length) { artInput.value = ''; pluginHandler.pkgmanager.pkgCreateDraftSync(); pluginHandler.pkgmanager.pkgAdminDraftSync(); }
                                pluginHandler.pkgmanager.pkgAdminStatus(gone + '/' + names.length + ' artefatti eliminati dallo store' + ((gone == names.length) ? '' : ' — alcuni file non trovati'));
                            }
                        });
                })(names[d]);
            }
        } catch (e) { }
    };

    obj.pkgAdminSave = function (isNew) {
        try {
            var pid = Q('pkgfId').value.trim();
            if (!/^[a-zA-Z0-9._-]+$/.test(pid)) { pluginHandler.pkgmanager.pkgAdminStatus('ID non valido (lettere, numeri, . _ -).'); return; }
            var name = Q('pkgfName').value.trim();
            if (name == '') { pluginHandler.pkgmanager.pkgAdminStatus('Nome mancante.'); return; }
            // v0.9.1 single form: current fields + per-OS drafts, MERGED with
            // the defs already saved for this ID (an untouched saved OS must
            // survive the server-side replace-on-id save).
            pluginHandler.pkgmanager.pkgAdminFieldSync(pluginHandler.pkgmanager.pkgAdminCurOs());
            var pkg = { id: pid, name: name, description: Q('pkgfDesc').value, kind: Q('pkgfKind').value };
            for (var k in window.pkgmanagerAdminDraft) {
                var d = window.pkgmanagerAdminDraft[k];
                if ((k == 'linux') || (k == 'windows') || (k == 'macos')) {
                    if ((d != null) && (d.cmd != null) && (d.cmd.trim() != '')) {
                        var def = { type: (parseInt(d.type) || pluginHandler.pkgmanager.pkgCreateDefaultType(k)), cmd: d.cmd.trim() };
                        var to = parseInt(d.to); if (to > 0) { def.timeout = to; }
                        if ((d.art != null) && (d.art.trim() != '')) {
                            // v1.3.0: a multi-name field builds a bundle list.
                            var an = d.art.trim().split(/[\s,]+/).filter(function (x) { return x != ''; });
                            if (an.length > 1) { def.artifacts = an; } else { def.artifact = an[0]; }
                        }
                        if ((d.un != null) && (d.un.trim() != '')) { def.uninstall = d.un.trim(); }
                        if ((d.kind != null) && (String(d.kind).trim() != '')) { def.kind = String(d.kind).trim(); }
                        pkg[k] = def;
                    }
                }
            }
            var cat = window.pkgmanagerCatalog;
            for (var i = 0; i < ((cat != null) ? cat.packages.length : 0); i++) {
                if (cat.packages[i].id == pid) {
                    var oses2 = ['linux', 'windows', 'macos'];
                    for (var j = 0; j < oses2.length; j++) {
                        var o2 = oses2[j];
                        if ((pkg[o2] == null) && (cat.packages[i][o2] != null)) { pkg[o2] = cat.packages[i][o2]; }
                    }
                    break;
                }
            }
            if ((pkg.linux == null) && (pkg.windows == null) && (pkg.macos == null)) { pluginHandler.pkgmanager.pkgAdminStatus('Compila il comando per il sistema operativo selezionato prima di salvare.'); return; }
            var osesChk = ['linux', 'windows', 'macos'];
            for (var c2 = 0; c2 < osesChk.length; c2++) {
                var d2 = pkg[osesChk[c2]];
                if ((d2 != null) && (d2.uninstall == null) && (String(d2.kind || '') != 'os')) { pluginHandler.pkgmanager.pkgAdminStatus('Comando di disinstallazione mancante per ' + osesChk[c2] + ' — generane uno col preset o scrivilo a mano (è obbligatorio come l\'installazione).'); return; }
            }
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'save', pkg: pkg });
            pluginHandler.pkgmanager.pkgAdminStatus('Salvataggio…');
            pluginHandler.pkgmanager.pkgAdminOsHint();
        } catch (e) { pluginHandler.pkgmanager.pkgAdminStatus('Errore: ' + e); }
    };

    obj.pkgAdminDelete = function (pkgid) {
        try {
            if (!confirm('Eliminare il pacchetto "' + pkgid + '" dal catalogo? Verranno rimossi anche i suoi artefatti dallo store del server.')) return;
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'delete', id: pkgid });
        } catch (e) { }
    };

    // ---- Install page: packages left, target machines right ----
    // v1.9.9: banner ambra finché i binari del downloader non sono completi
    obj.pkgBinBanner = function () {
        try {
            var miss = window.pkgmanagerBinMissing;
            if ((miss == null) || (miss == 0)) { return ''; }
            var busy = (window.pkgmanagerBinBusy === true);
            var attempts = (window.pkgmanagerBinAttempts || 0);
            var txt;
            if (busy || (attempts < 5)) {
                txt = '⏳ Binari del downloader compilato in scaricamento automatico in background (' + miss + ' piattaforme mancanti su 7) — finché non arrivano, «Esporta downloader» supporta solo la piattaforma «py». Il resto del plugin funziona normalmente.';
            } else {
                txt = '⚠️ Binari del downloader compilato non disponibili (' + miss + ' piattaforme mancanti su 7 — server senza internet?): «Esporta downloader» supporta solo «py». Per attivarli: copia la cartella bin/ a mano o configura settings.plugins.pkgmanagerBinariesUrl e riavvia MeshCentral.';
            }
            var errT = ((window.pkgmanagerBinError != null) ? (' <span style="color:#900">Ultimo errore: ' + EscapeHtml(window.pkgmanagerBinError) + '</span>') : '');
            return '<div style="margin:0 0 10px 0;padding:8px 10px;border:1px solid #d5a012;background:#fff7e0;border-radius:6px;color:#7a5b00;font-size:13px">' + txt + errT + '</div>';
        } catch (e) { return ''; }
    };

    obj.pkgSidebarRenderDevices = function () {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var devlist = [];
            try { for (var i in nodes) { if (nodes[i] && nodes[i]._id) devlist.push(nodes[i]); } } catch (e) { }
            if (window.pkgmanagerSelPkg == null) { window.pkgmanagerSelPkg = {}; } // v1.2.0: survives table re-renders
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>Installa/Elimina sui dispositivi</b></div>' + pluginHandler.pkgmanager.pkgBinBanner();
            x += '<div id="pkgmanagerSelSummary" style="margin-bottom:8px;color:#888"></div>';
            x += '<div style="display:flex;gap:16px;align-items:flex-start">';
            x += '<div style="flex:1 1 60%;min-width:0"><div style="margin-bottom:4px"><b>Pacchetti</b> <span id="pkgmanagerFilterNote" style="color:#888;font-weight:normal"></span> <span style="font-size:12px">[<a href=# onclick="pluginHandler.pkgmanager.pkgPkgSelectAll(true);return false">tutti</a> / <a href=# onclick="pluginHandler.pkgmanager.pkgPkgSelectAll(false);return false">nessuno</a>]</span></div>';
            x += '<div style="margin-bottom:6px"><input type=button value="Installa selezionati" onclick="pluginHandler.pkgmanager.pkgBatchRun(\'install\')"> <input type=button value="Elimina selezionati" title="Esegue il comando di disinstallazione sui dispositivi selezionati" onclick="pluginHandler.pkgmanager.pkgBatchRun(\'delete\')"> <span id="pkgmanagerPkgSummary" style="color:#888;font-weight:normal"></span></div><div id="pkgmanagerTableWrap"></div></div>';
            x += '<div style="flex:0 0 320px;border-left:1px solid #ddd;padding-left:12px">';
            x += '<div style="margin-bottom:4px"><b>Macchine di destinazione</b> — <span style="font-size:12px"><a href=# onclick="pluginHandler.pkgmanager.pkgDevSelectAll(true);return false">tutte</a> / <a href=# onclick="pluginHandler.pkgmanager.pkgDevSelectAll(false);return false">nessuna</a></span></div>';
            // v1.9.4: filtro per sistema operativo (menu a discesa)
            x += '<div style="margin-bottom:6px">Sistema operativo: <select id="pkgmanagerOsFilter" onchange="pluginHandler.pkgmanager.pkgDevOsFilter()" style="padding:3px 5px"><option value="all">Tutti</option><option value="linux">Linux</option><option value="windows">Windows</option><option value="macos">macOS</option></select> <span id="pkgmanagerDevCount" style="color:#888;font-size:12px"></span></div>';
            x += '<div id="pkgmanagerDeviceList" style="max-height:420px;overflow-y:auto"></div>';
            x += '<div style="margin-top:6px;color:#888;font-size:12px">Le macchine offline non sono selezionabili.</div>';
            x += '</div></div>';
            x += '<div id="pkgmanagerMsg" style="margin-top:10px;color:#888"></div>';
            m.innerHTML = x;
            var fs = document.getElementById('pkgmanagerOsFilter');
            if (fs != null) { fs.value = (window.pkgmanagerOsFilterVal == null) ? 'all' : String(window.pkgmanagerOsFilterVal); }
            pluginHandler.pkgmanager.pkgDevListRender();
            pluginHandler.pkgmanager.pkgSidebarRender();
        } catch (e) { console.log('pkgmanager device render failed: ' + e); }
    };

    // v1.9.4: righe delle macchine di destinazione della vista INSTALLA,
    // filtrate per sistema operativo (pkgmanagerOsFilterVal: all/linux/windows/macos).
    // NOTA: lo stato NON si chiama pkgmanagerOsFilter perche' gli elementi con id
    // diventano proprieta' di window (id-global): window.pkgmanagerOsFilter e'
    // la select stessa, non una variabile.
    // Il filtro e' VISUALE: le spunte sopravvivono ai cambi di filtro.
    obj.pkgDevListRender = function () {
        try {
            var el = document.getElementById('pkgmanagerDeviceList');
            if (el == null) return;
            var s = document.getElementById('pkgmanagerOsFilter');
            var f = (s != null) ? String(s.value) : ((window.pkgmanagerOsFilterVal == null) ? 'all' : String(window.pkgmanagerOsFilterVal));
            var devlist = [];
            try { for (var i in nodes) { if (nodes[i] && nodes[i]._id) devlist.push(nodes[i]); } } catch (e0) { }
            var x = '';
            var shown = 0;
            for (var i2 = 0; i2 < devlist.length; i2++) {
                var n = devlist[i2];
                var on = ((n.conn & 1) != 0);
                var os = pluginHandler.pkgmanager.pkgTargetOs(n);
                var vis = ((f == 'all') || (f == os));
                if (vis) { shown++; }
                x += '<label data-os="' + os + '" style="display:' + (vis ? 'block' : 'none') + ';padding:4px 2px;border-bottom:1px solid #eee;' + (on ? 'cursor:pointer' : 'color:#999;cursor:not-allowed') + '">';
                x += '<input type=checkbox class="pkgmanagerDevCb" data-os="' + os + '" value="' + EscapeHtml(n._id) + '"' + (on ? '' : ' disabled') + ' onchange="pluginHandler.pkgmanager.pkgDevToggle()"> ';
                x += '<b>' + EscapeHtml(n.name) + '</b> <span style="color:#888">· ' + os + (on ? ' · online' : ' · offline') + '</span></label>';
            }
            if (devlist.length == 0) { x = '<div style="color:#888;padding:4px">Nessun dispositivo</div>'; }
            el.innerHTML = x;
            var cnt = document.getElementById('pkgmanagerDevCount');
            if (cnt != null) { cnt.textContent = ((f == 'all') ? '' : ('mostrate ' + shown + ' di ' + devlist.length)); }
        } catch (e) { console.log('pkgmanager dev list render failed: ' + e); }
    };

    // v1.9.4: cambio filtro OS dal menu a discesa (solo vista INSTALLA).
    // NON ricostruisce la lista: alterna la visibilita' delle etichette esistenti
    // (il ricostruire svuoterebbe le spunte — il filtro deve restare visuale).
    obj.pkgDevOsFilter = function () {
        try {
            var s = document.getElementById('pkgmanagerOsFilter');
            if (s == null) return;
            window.pkgmanagerOsFilterVal = String(s.value);
            var f = String(s.value);
            var labels = document.querySelectorAll('#pkgmanagerDeviceList label');
            var shown = 0, total = 0;
            for (var i = 0; i < labels.length; i++) {
                total++;
                var os = labels[i].getAttribute('data-os');
                var vis = ((f == 'all') || (f == os));
                labels[i].style.display = vis ? 'block' : 'none';
                if (vis) { shown++; }
            }
            var cnt = document.getElementById('pkgmanagerDevCount');
            if (cnt != null) { cnt.textContent = ((f == 'all') ? '' : ('mostrate ' + shown + ' di ' + total)); }
        } catch (e) { console.log('pkgmanager os filter failed: ' + e); }
    };

    obj.pkgDevToggle = function () { if (window.pkgmanagerView == 'os') { pluginHandler.pkgmanager.pkgOsTable(); } else { pluginHandler.pkgmanager.pkgSidebarRender(); } }; // v1.4.0: view-aware

    obj.pkgDevSelectAll = function (v) {
        try {
            var s = document.getElementById('pkgmanagerOsFilter'); // v1.9.4: il filtro esiste solo nella vista INSTALLA
            var f = (s != null) ? String(s.value) : 'all';
            var cbs = document.querySelectorAll('.pkgmanagerDevCb');
            for (var i = 0; i < cbs.length; i++) {
                if (cbs[i].disabled) continue;
                if ((f != 'all') && (cbs[i].getAttribute('data-os') != f)) continue; // "tutte/nessuna" rispetta il filtro OS
                cbs[i].checked = v;
            }
        } catch (e) { }
        pluginHandler.pkgmanager.pkgSidebarRender();
    };

    obj.pkgSelectedNodes = function () {
        var out = [];
        try {
            var cbs = document.querySelectorAll('.pkgmanagerDevCb');
            for (var i = 0; i < cbs.length; i++) {
                if (!cbs[i].checked) continue;
                for (var j in nodes) { if (nodes[j] && (nodes[j]._id == cbs[i].value)) { out.push(nodes[j]); break; } }
            }
        } catch (e) { }
        return out;
    };

    // Re-render ONLY the package table (the checkbox panel keeps its state):
    // a package is visible only if it has an install def for every OS selected.
    obj.pkgSidebarRender = function () {
        try {
            var w = document.getElementById('pkgmanagerTableWrap');
            if (w == null) return;
            var cat = window.pkgmanagerCatalog;
            if ((cat == null) || (cat.packages == null)) { w.innerHTML = '<div style="color:#888">Caricamento catalogo…</div>'; return; }
            var sel = pluginHandler.pkgmanager.pkgSelectedNodes();
            var oses = {}; for (var i = 0; i < sel.length; i++) { oses[pluginHandler.pkgmanager.pkgTargetOs(sel[i])] = 1; }
            var osList = Object.keys(oses);
            var shown = [];
            for (var i = 0; i < cat.packages.length; i++) {
                var p = cat.packages[i];
                if (pluginHandler.pkgmanager.pkgOsKind(p) == 'os') { continue; } // v1.4.0: apps only
                var okp = true;
                for (var k = 0; k < osList.length; k++) { if (p[osList[k]] == null) { okp = false; break; } }
                if (okp) { shown.push(p); }
            }
            var note = document.getElementById('pkgmanagerFilterNote');
            if (note != null) { note.innerText = (osList.length ? ('(' + shown.length + ' di ' + cat.packages.length + ' mostrati — OS di destinazione: ' + osList.join(', ') + ')') : '(' + cat.packages.length + ' di ' + cat.packages.length + ' — seleziona le macchine per filtrare per OS)'); }
            var sum = document.getElementById('pkgmanagerSelSummary');
            if (sum != null) { sum.innerText = (sel.length ? (sel.length + ' macchina/e selezionata/e — Install gira su TUTTE, raggruppate per OS.') : 'Seleziona le macchine di destinazione a destra; l\'elenco dei pacchetti si filtra per i loro OS.'); }
            w.innerHTML = pluginHandler.pkgmanager.pkgTableHtml(shown, 'sidebar', osList);
            pluginHandler.pkgmanager.pkgPkgSummary();
        } catch (e) { console.log('pkgmanager sidebar table failed: ' + e); }
    };

    // meshserver.send() is a silent no-op until the user WS is connected (connectstate==1):
    // retry the catalog request until the socket is ready instead of firing it into the void.
    obj.pkgRequestList = function () {
        try {
            if ((typeof meshserver == 'undefined') || (meshserver == null) || (meshserver.connectstate != 1)) {
                console.log('pkgmanager: WS not ready (' + ((meshserver != null) ? meshserver.connectstate : 'null') + '), retry in 1s');
                setTimeout(function () { pluginHandler.pkgmanager.pkgRequestList(); }, 1000);
                return;
            }
            console.log('pkgmanager: requesting catalog');
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'list' });
        } catch (e) { console.log('pkgmanager request failed: ' + e); }
    };

    // v2.0.1: classificazione OS prima dal TIPO AGENTE (n.agent.id, sempre
    // presente anche quando os_title/os sono vuoti o non ancora popolati),
    // poi fallback sul testo os_title/os. Prima il default era 'linux', quindi
    // una macchina Windows senza os_title veniva trattata come Linux.
    // Tabella agenttypes di MeshCentral: win32 = 1,2,3,4,21,22,42,43,10003,10004,10043,11000,11001,11002 (+ assistant 34,10006);
    // osx = 8,16,29,10005; tutto il resto = linux/freebsd/altro.
    obj.pkgTargetOs = function (n) {
        // 1) segnale positivo dal testo (quando c'è, è quello più esplicito)
        var t = '';
        try { t = String(((n != null) && (n.os_title != null)) ? n.os_title : (((n != null) && (n.os != null)) ? n.os : '')); } catch (e) { }
        if (/win/i.test(t)) { return 'windows'; }
        if (/mac os x|darwin/i.test(t)) { return 'macos'; }
        // 2) tipo agente (sempre presente, anche con os_title vuoto/non popolato)
        try {
            var aid = ((n != null) && (n.agent != null)) ? parseInt(n.agent.id) : NaN;
            if (!isNaN(aid)) {
                if ((aid == 1) || (aid == 2) || (aid == 3) || (aid == 4) || (aid == 21) || (aid == 22) || (aid == 42) || (aid == 43) || (aid == 34) || (aid == 10003) || (aid == 10004) || (aid == 10006) || (aid == 10043) || (aid == 11000) || (aid == 11001) || (aid == 11002)) { return 'windows'; }
                if ((aid == 8) || (aid == 16) || (aid == 29) || (aid == 10005)) { return 'macos'; }
                if (aid > 0) { return 'linux'; }
            }
        } catch (e) { }
        return 'linux';
    };

    // The template dispatcher calls pluginHandler[plugin][method](server, message):
    // first argument is the server object, the payload lives in message.
    obj.pkgList = function (server, message) {
        console.log('pkgmanager: pkgList called');
        try {
            window.pkgmanagerCatalog = message.catalog;
            window.pkgmanagerToken = message.token;
            if (message.storeUrl != null) { window.pkgmanagerStoreUrl = String(message.storeUrl); } // v2.25.0: override URL raggiungibile dalle macchine
            window.pkgmanagerFileServerUrl = (message.fileServerUrl != null) ? String(message.fileServerUrl) : null; // v2.37.0: URL del server HTTP del plugin (cab via LAN, senza copia su ogni macchina)
            window.pkgmanagerFileServerHint = ((typeof window.location != 'undefined') && (window.location != null) && (window.location.hostname != null)) ? String(window.location.hostname) : ''; // v2.37.0: host della pagina (di solito l'IP del server in LAN) — hint per l'URL del file server
            window.pkgmanagerBinMissing = message.binMissing;
            window.pkgmanagerBinBusy = message.binBusy;
            window.pkgmanagerBinAttempts = message.binAttempts;
            window.pkgmanagerBinError = (message.binError || null);
            if (message.pluginVersion != null) { window.pkgmanagerPluginVersion = message.pluginVersion; }
            // v2.2.17: HANDSHAKE versione client/server — dopo un update+restart
            // il codice client in memoria puo' essere VECCHIO (la pagina non
            // ri-carica pluginHandler.js): un solo reload per versione target.
            try {
                var cvf = pluginHandler.pkgmanager.pkgClientVersion;
                if ((typeof cvf == 'function') && (message.pluginVersion != null) && (cvf() != message.pluginVersion)) {
                    var aligned = null;
                    try { aligned = sessionStorage.getItem('pkgmAligned'); } catch (eV1) { }
                    if (aligned != message.pluginVersion) {
                        try { sessionStorage.setItem('pkgmAligned', message.pluginVersion); } catch (eV2) { }
                        console.log('pkgmanager: client ' + cvf() + ' != server ' + message.pluginVersion + ' — reload');
                        window.location.reload();
                        return;
                    }
                }
            } catch (eV0) { }
            if (message.opAck != null) { window.pkgmanagerAdminMsg = message.opAck; }
            if (message.error != null) { window.pkgmanagerAdminMsg = message.error; pluginHandler.pkgmanager.pkgMsg(message.error); } // v1.8.0: gli errori del server (es. osfetch su server airgap) ora sono VISIBILI
            // v1.9.1 sticky view: dopo un bounce (go(0) ha salvato la vista)
            // il core si e' riconnesso ed e' atterrato sulla pagina 1 —
            // riapri la vista plugin DA SOLA. Solo se nessuna vista plugin e'
            // attiva (il bounce l'ha smontata) e il core e' davvero atterrato
            // sulla pagina principale; il marker viene consumato comunque.
            var stickyV = null;
            try { stickyV = sessionStorage.getItem('pkgmanagerStickyView'); sessionStorage.removeItem('pkgmanagerStickyView'); } catch (e2) { }
            if ((stickyV != null) && (window.pkgmanagerView == null) && (typeof xxcurrentView !== 'undefined') && (xxcurrentView === 1)) {
                try {
                    if (stickyV === 'install') { pluginHandler.pkgmanager.pkgSidebarOpen(); }
                    else if (stickyV === 'os') { pluginHandler.pkgmanager.pkgOsSidebarOpen(); }
                    else if (stickyV === 'admin') { pluginHandler.pkgmanager.pkgAdminOpen(); }
                    else if (stickyV === 'osadmin') { pluginHandler.pkgmanager.pkgOsAdminOpen(); }
                    else if (stickyV === 'osplugin') { pluginHandler.pkgmanager.pkgOsPluginOpen(); }
                    else if (stickyV === 'create') { pluginHandler.pkgmanager.pkgCreateOpen(); }
                    console.log('pkgmanager: sticky view ripristinata dopo il bounce: ' + stickyV);
                } catch (e3) { }
            }
            pluginHandler.pkgmanager.pkgTabSetActive(window.pkgmanagerView);
            var cat = window.pkgmanagerCatalog;
            var d = document.getElementById('pkgmanagerTab');
            if (d != null) {
                if ((cat == null) || (cat.packages == null)) {
                    d.innerHTML = '<div style="padding:12px;color:#888">Catalogo non disponibile.</div>';
                } else {
                    var x = '<div style="padding:12px;font-family:Arial,Helvetica,sans-serif">';
                    x += '<div style="margin-bottom:8px">Installa un pacchetto su <b>questo dispositivo</b> (canale comandi remoti standard, permessi verificati).</div>';
                    var apps = [];
                    for (var ap = 0; ap < cat.packages.length; ap++) { if (pluginHandler.pkgmanager.pkgOsKind(cat.packages[ap]) != 'os') { apps.push(cat.packages[ap]); } }
                    x += pluginHandler.pkgmanager.pkgTableHtml(apps, 'tab');
                    x += '<div id="pkgmanagerMsgTab" style="margin-top:10px;color:#888"></div></div>';
                    d.innerHTML = x;
                }
            }
            if ((window.pkgmanagerView == 'admin') || (window.pkgmanagerView == 'osadmin')) { pluginHandler.pkgmanager.pkgAdminRender(); }
            else if (window.pkgmanagerView == 'osplugin') { pluginHandler.pkgmanager.pkgOsPluginRender(); }
            else if (window.pkgmanagerView == 'create') { pluginHandler.pkgmanager.pkgCreateCatalogArrived(); }
            else if (window.pkgmanagerView == 'os') { if (document.getElementById('pkgmanagerTableWrap') != null) { pluginHandler.pkgmanager.pkgOsTable(); } else { pluginHandler.pkgmanager.pkgOsRender(); } if (message.opAck != null) { pluginHandler.pkgmanager.pkgMsg(message.opAck); } }
            else { pluginHandler.pkgmanager.pkgSidebarRender(); }
        } catch (e) { console.log('pkgmanager render failed: ' + e); }
    };

    // Server-side rejection of management ops from non-admins.
    // v1.9.6: auto-aggiornamento del plugin (solo full admin)
    obj.pkgBinStatusRequest = function () { try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'binstatus' }); } catch (e) { } };
    obj.pkgBinRetry = function () { try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'binretry' }); } catch (e) { } };
    obj.pkgBinStatus = function (server, message) {
        try { window.pkgmanagerBinStatus = message; pluginHandler.pkgmanager.pkgOsPluginRender(); } catch (e) { }
    };
    obj.pkgLogTailRequest = function () { try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'plogtail' }); } catch (e) { } };
    obj.pkgLogTail = function (server, message) {
        try {
            window.pkgmanagerLogTail = message;
            pluginHandler.pkgmanager.pkgOsPluginRender();
        } catch (e) { }
    };
    obj.pkgAgentBuildRequest = function () {
        try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'agentbuildinfo' }); } catch (e) { }
    };
    obj.pkgAgentBuild = function (server, message) { // v2.1.10: firma UI (server, message) — senza server il messaggio arrivava come oggetto server e il pannello restava sul placeholder
        // v2.1.9: pannello "Binari agente" — stato agentDefaults del core con
        // barra di avanzamento per i file in download, stato disco e errori.
        try {
            var info = ((message != null) ? message.info : null);
            window.pkgmanagerAgentBuild = info;
            pluginHandler.pkgmanager.pkgOsPluginRender();
            // auto-refresh mentre qualcosa scarica (massimo un poll/5s)
            var downloading = false;
            if ((info != null) && (info.core != null)) {
                if (info.core.busy === true) { downloading = true; }
                for (var i = 0; i < (info.core.files || []).length; i++) { if (info.core.files[i].status === 'Downloading') { downloading = true; } }
            }
            if (downloading && (window.pkgmanagerAgentBuildTimer == null)) { window.pkgmanagerAgentBuildTimer = setTimeout(function () { window.pkgmanagerAgentBuildTimer = null; pluginHandler.pkgmanager.pkgAgentBuildRequest(); }, 5000); }
            else if (!downloading && (window.pkgmanagerAgentBuildTimer != null)) { clearTimeout(window.pkgmanagerAgentBuildTimer); window.pkgmanagerAgentBuildTimer = null; }
        } catch (e) { }
    };
    obj.pkgRestartNow = function () {
        try {
            if (!window.confirm('Riavviare MeshCentral ora? Tutti gli utenti collegati verranno disconnessi e riconnessi al ritorno del server.')) { return; }
            pluginHandler.pkgmanager.pkgMsg('Riavvio di MeshCentral richiesto…');
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'serverrestart' });
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Riavvio fallito: ' + e); }
    };
    obj.pkgUpdateOnline = function () {
        try { pluginHandler.pkgmanager.pkgMsg('Controllo aggiornamento plugin dal sorgente remoto…'); meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'pluginupdate-check' }); } catch (e) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento plugin fallito: ' + e); }
    };
    obj.pkgUpdateFile = function () {
        try {
            var inp = document.getElementById('pkgUpdateFileInput');
            if (inp == null) {
                inp = document.createElement('input'); inp.type = 'file'; inp.id = 'pkgUpdateFileInput'; inp.style.display = 'none'; inp.accept = '.js,application/javascript,text/javascript'; document.body.appendChild(inp);
                inp.addEventListener('change', function () { pluginHandler.pkgmanager.pkgUpdateUpload(); });
            }
            inp.value = ''; inp.click();
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento plugin fallito: ' + e); }
    };
    obj.pkgUpdateUpload = function () {
        try {
            var inp = document.getElementById('pkgUpdateFileInput');
            var f = ((inp != null) && (inp.files != null)) ? inp.files[0] : null;
            if (f == null) { pluginHandler.pkgmanager.pkgMsg('Nessun file selezionato.'); return; }
            inp.value = '';
            pluginHandler.pkgmanager.pkgMsg('Caricamento del file di aggiornamento (' + Math.round(f.size / 1024) + 'KB)…');
            f.arrayBuffer().then(function (buf) {
                return fetch('/pkgstore.ashx?op=plugupd', { method: 'POST', body: buf, headers: { 'Content-Type': 'application/octet-stream' } });
            }).then(function (r) { return r.json(); }).then(function (j) {
                if (!j.ok) { pluginHandler.pkgmanager.pkgMsg('Caricamento fallito: ' + j.error); return; }
                pluginHandler.pkgmanager.pkgMsg('File caricato (sha384 ' + String(j.sha384).slice(0, 16) + '...) — verifica e installazione…');
                meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'pluginupdate-airgap-apply' });
            }).catch(function (err) { pluginHandler.pkgmanager.pkgMsg('Caricamento fallito: ' + err); });
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento plugin fallito: ' + e); }
    };
    obj.pkgUpdateInfo = function (server, message) {
        try {
            if (message.newer === true) {
                pluginHandler.pkgmanager.pkgMsg('Aggiornamento plugin disponibile: v' + message.latest + ' (corrente v' + message.current + ', sha384 ' + String(message.sha384).slice(0, 16) + '...) — installazione…');
                meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'pluginupdate-apply', sha: message.sha384 });
            } else { pluginHandler.pkgmanager.pkgMsg('Plugin gia aggiornato (v' + message.current + '). Nessun aggiornamento dal sorgente remoto.'); }
        } catch (e) { }
    };
    obj.pkgUpdateApplied = function (server, message) {
        try { pluginHandler.pkgmanager.pkgMsg(message.msg || 'Plugin aggiornato.'); } catch (e) { }
    };

    obj.pkgDenied = function (server, message) {
        try {
            window.pkgmanagerAdminMsg = ((message != null) && (message.msg != null)) ? message.msg : 'Operazione negata.';
            if (window.pkgmanagerView == 'admin') { pluginHandler.pkgmanager.pkgAdminRender(); }
            else if (window.pkgmanagerView == 'create') { pluginHandler.pkgmanager.pkgCreateCatalogArrived(); }
            else { pluginHandler.pkgmanager.pkgMsg(window.pkgmanagerAdminMsg); }
            console.log('pkgmanager: negato: ' + window.pkgmanagerAdminMsg);
        } catch (e) { }
    };

    // Compose the device-side install command for a package def. Airgap: when the
    // def carries an artifact, substitute {{url}} (LAN download URL from THIS
    // server, token included) and {{sha384}} (server-computed artifact hash).
    // Returns null if the artifact is missing in the server store.
    obj.pkgCompose = function (pkg, def) {
        try {
            if (def == null) { return null; }
            // v1.3.0 bundle: def.artifacts[] (server-enriched def.sha384s).
            if ((def.artifacts != null) && (def.artifacts.length > 0)) {
                if ((def.artifactMissing === true) || (window.pkgmanagerToken == null)) { return null; }
                var cmd = String(def.cmd);
                var base = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=';
                for (var i = 0; i < def.artifacts.length; i++) {
                    var url2 = base + encodeURIComponent(pkg.id + '/' + def.artifacts[i]);
                    var h2 = ((def.sha384s != null) ? def.sha384s[i + 1] : null);
                    if (h2 == null) { return null; }
                    cmd = cmd.split('{{url:' + (i + 1) + '}}').join(url2).split('{{sha384:' + (i + 1) + '}}').join(h2);
                    if (i == 0) { cmd = cmd.split('{{url}}').join(url2).split('{{sha384}}').join(h2); }
                }
                return cmd;
            }
            if (def.artifact != null) {
                if ((def.artifactMissing === true) || (def.sha384 == null) || (window.pkgmanagerToken == null)) { return null; }
                var url = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=' + encodeURIComponent(pkg.id + '/' + def.artifact);
                return String(def.cmd).split('{{url}}').join(url).split('{{sha384}}').join(def.sha384);
            }
            return String(def.cmd);
        } catch (e) { return null; }
    };

    // ---- v1.4.0: SEPARATE OS-updates view (second sidebar icon) ----
    // Opens its OWN view ('os'): same open/close mechanics as pkgSidebarOpen
    // (hide the current core panel, reset xxcurrentView so a later go(x)
    // fully restores it), but the list shows ONLY kind:'os' bundles.
    obj.pkgOsSidebarOpen = function () {
        try {
            var w = document.getElementById('pkgmanagerMainWrap');
            if (w == null) return;
            try {
                if ((typeof xxcurrentView == 'number') && (xxcurrentView >= 0) && (xxcurrentView <= 60)) { QV('p' + xxcurrentView, false); }
                xxcurrentView = -1;
            } catch (e) { }
            w.style.display = '';
            window.pkgmanagerView = 'os';
            pluginHandler.pkgmanager.pkgTabSetActive('os');
            var b = document.getElementById('LeftMenuPackages');
            if (b != null) b.style.opacity = '';
            var bo = document.getElementById('LeftMenuOsUpdates');
            if (bo != null) bo.style.opacity = '1';
            pluginHandler.pkgmanager.pkgOsRender();
            pluginHandler.pkgmanager.pkgRequestList(); // v2.2.21: pkgList -> handshake versione -> auto-reload se il client e' vecchio
        } catch (e) { console.log('pkgmanager os open failed: ' + e); }
    };

    // kind helper: a package is an OS-update bundle when a def carries
    // kind:'os'; everything else is an app (pre-v1.4.0 defs default to app).
    obj.pkgOsKind = function (p) {
        try {
            var oses = ['linux', 'windows', 'macos'];
            for (var k = 0; k < oses.length; k++) {
                var d = ((p != null) ? p[oses[k]] : null);
                if ((d != null) && (String(d.kind || '').trim() != '')) { return String(d.kind).trim(); }
            }
        } catch (e) { }
        return '';
    };

    // v2.0.8: vista Aggiornamenti OS RIDISEGNATA — niente bundle nel catalogo:
    // menu a discesa per GRUPPO OS (release/codename), tabella del piano
    // (pacchetto, versione installata min, candidata, stato sul server
    // ✓/✗), download dei solo mancanti e install diretto dal piano.
    obj.pkgOsRender = function () {
        try {
            var m = document.getElementById('pkgmanagerMain');
            if (m == null) return;
            var osfAdm = ((typeof userinfo != 'undefined') && (userinfo != null) && (userinfo.siteadmin === 0xFFFFFFFF));
            var x = '<div style="margin-bottom:8px;font-size:16px"><b>Aggiornamenti del sistema operativo</b> <span style="color:#888;font-weight:normal;font-size:12px">(inventario per macchina — scaricamento su questo server, installazione airgap in LAN)</span></div>' + pluginHandler.pkgmanager.pkgBinBanner();
            x += '<div id="pkgmanagerPlanSelWrap" style="margin-bottom:8px"></div>';
            // v2.16.0: SPUNTA «bella vista» — le installazioni partono in modo
            // VISIBILE sulla macchina (wusa/setup.exe senza /quiet, runAsUser
            // UserOnly) invece che silenziose; richiede utente loggato.
            x += '<div style="margin-bottom:6px"><label style="cursor:pointer;font-size:13px"><input type=checkbox id="pkgmanagerOsVerboseBox"' + ((window.pkgmanagerOsVerbose === true) ? ' checked' : '') + ' onchange="pluginHandler.pkgmanager.pkgOsVerboseToggle(this)"> <b>Bella vista</b> (non silenzioso)</label> <span style="color:#888;font-size:12px">— se spuntata: le finestre di installazione appaiono sulla <b>CONSOLE fisica</b> della macchina (chi guarda via RDP non le vede) e vanno confermate lì; richiede un utente loggato, altrimenti l\'installazione viene rifiutata subito. Linux e Windows Update online non hanno finestre: l\'output completo arriva qui nel pannello.</span></div>';
            x += '<div style="margin-bottom:6px"><input type=button value="Scansiona macchine" onclick="pluginHandler.pkgmanager.pkgOsScan()"> ' + '<input type=button value="Scansione WUA offline" onclick="pluginHandler.pkgmanager.pkgOsWuScan()" title="Scansione di applicabilita\' del Windows Update Agent con wsusscn2.cab (cab Microsoft ~705 MB distribuito dallo store): il dispositivo dice DA SOLO quali aggiornamenti gli mancano, come Windows Update ma senza rete. Poi il piano si ricalcola coi suoi KB."> ' + '<input type=button value="Aggiorna online (Windows Update)" onclick="pluginHandler.pkgmanager.pkgOsWuaInstall()" title="AGGIORNAMENTO COMPLETO via Windows Update Agent sulla macchina: e\' Windows stesso a cercare/scaricare/installare tutto cio\' che dichiara applicabile (LCU, SSU, .NET, Defender). Richiede macchine online. Riavvio manuale"> <input type=button value="Installa da store locale (airgap)" onclick="pluginHandler.pkgmanager.pkgOsPlanInstall()" title="Installa i .msu gia\' nello store del server (catalogo Microsoft) sulle macchine selezionate — la via per macchine senza internet"> <input type=button value="Diagnostica macchina" onclick="pluginHandler.pkgmanager.pkgOsDiagnose()" title="Prova MINIMA sulla macchina spuntata (solo la prima): canale runcommands, sessione/utente, powershell, curl.exe, wusa, DISM, lancio GUI reale. Con Bella vista attiva gira come utente (come le finestre); senza, come agente SYSTEM. Il risultato arriva in chat"> ' + (osfAdm ? '<input type=button value="Ricalcola piano" onclick="pluginHandler.pkgmanager.pkgOsPlanRequest()" title="Ricalcola il piano senza riscansionare le macchine"> ' : '') + (osfAdm ? '<input type=button value="Esporta downloader…" title="Genera il downloader COMPILATO per la piattaforma scelta con l inventario della scansione incorporato: eseguilo su una macchina con internet, copia os-updates/ nello store (My Files) e importa il manifest — LA via per i server airgap (py = script Python)" onclick="pluginHandler.pkgmanager.pkgOsExportDownloader()"> ' : '') + '<input type=button value="Esporta report (.json)" onclick="pluginHandler.pkgmanager.pkgOsScanExport()"> <span id="pkgmanagerPlanMsg" style="color:#888"></span></div>';
            // v2.2.1: DUE RIQUADRI — sinistra macchine scansionate, destra pacchetti
            // rilevati (unici per release, deduplicati tra macchine) con selezione
            // e scarico di SOLO i selezionati.
            // v2.2.7: SEZIONI A POSIZIONE FISSA in colonna — il selettore del
            // gruppo sta sopra tutte; ogni sezione ha altezza fissa e scolle
            // DENTRO, cosi' l'ordine non si sposta mai con il contenuto.
            var secH = 380; // altezza contenuto per sezione
            var secHead = function (t, span) { return '<div style="background:#e8e8e8;border-bottom:1px solid #ddd;border-radius:6px 6px 0 0;padding:6px 10px;font-weight:bold">' + t + ((span != null) ? ' <span id="' + span + '" style="color:#888;font-weight:normal;font-size:12px"></span>' : '') + '</div>'; };
            // v2.2.8: Macchine e Pacchetti AFFIANCATI (due colonne flex), come nel layout a due riquadri
            x += '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin-bottom:10px">';
            // v2.2.12: GEOMETRIA RICHIESTA — sinistra Macchine (colonna
            // intera, 600px); destra in DUE META': sopra Pacchetti rilevati
            // (300px = meta'), sotto Avanzamento download che RIEMPIE il
            // resto (flex:1). Riassunto mancanti: sotto tutto, a tutta
            // larghezza. Flex-stretch allinea le due colonne.
            var topH = 600;
            x += '<div style="flex:1;min-width:280px;border:1px solid #ddd;border-radius:6px;display:flex;flex-direction:column;height:' + topH + 'px">' + secHead('Macchine scansionate', 'pkgmanagerOsMachinesSummary') + '<div id="pkgmanagerOsMachines" style="font-size:12px;flex:1;overflow:auto"></div></div>';
            x += '<div style="flex:1.5;min-width:340px;display:flex;flex-direction:column;gap:10px;height:' + topH + 'px">';
            x += '<div style="border:1px solid #ddd;border-radius:6px;display:flex;flex-direction:column;height:300px">' + secHead('Pacchetti rilevati', 'pkgmanagerOsPkgsSummary') + '<div style="padding:4px 10px"><input type=button value="Aggiorna catalogo Windows (wsuscab2)" onclick="pluginHandler.pkgmanager.pkgOsWuCabUpdate()" title="Scarica/aggiorna wsusscn2.cab (il catalogo Windows Update ufficiale, ~705 MB) nello store del server: e\' il file che permette la Scansione WUA offline. Il download mostra il progresso; il cab aggiornato resta nello store finche\' non lo aggiorni di nuovo."></div><div id="pkgmanagerOsPkgs" style="font-size:12px;flex:1;overflow:auto"></div><div id="pkgmanagerOsPkgsActions" style="padding:6px 10px"></div></div>';
            x += '<div style="border:1px solid #ddd;border-radius:6px;display:flex;flex-direction:column;flex:1">' + secHead('Avanzamento download') + '<div id="pkgmanagerOsFetchProg" style="font-size:12px;flex:1;overflow:auto"></div></div>';
            x += '</div>';
            x += '</div>'; // v2.2.13: CHIUSURA della riga flex (mancava: Riassunto diventava un figlio della riga e finiva a sinistra)
            // v2.21.0 (Mauro): AVANZAMENTO ridotto e a destra la scheda
            // DIAGNOSTICA (bottone + output monospace delle diagnosi).
            x += '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin-bottom:10px">';
            x += '<div style="flex:1;min-width:340px;border:1px solid #ddd;border-radius:6px;display:flex;flex-direction:column">' + secHead('Stato') + '<div id="pkgmanagerOsSummary" style="font-size:12px;height:200px;overflow:auto"></div></div>';
            x += '<div style="flex:1;min-width:340px;border:1px solid #ddd;border-radius:6px;display:flex;flex-direction:column">' + secHead('Diagnostica') + '<div style="padding:6px 10px;border-bottom:1px solid #eee"><input type=button value="Diagnostica macchina" onclick="pluginHandler.pkgmanager.pkgOsDiagnose()" title="SCALETTA in 3 passi (solo la prima macchina spuntata): A canale+controlli istantanei, B processo figlio wusa, C DISM in job. Ogni passo 45s: se uno tace, si dichiara ESATTAMENTE dove muore il canale. Con Bella vista attiva gira come utente; senza, come agente SYSTEM."> <span style="color:#aaa;font-size:11px">spunta UNA macchina e premi: il risultato arriva qui e in chat</span></div><div id="pkgmanagerOsDiag" style="font-size:12px;font-family:Consolas,monospace;height:160px;overflow:auto;white-space:pre-wrap;padding:6px 10px;color:#fff;line-height:1.35"></div></div>';
            x += '</div>';
            x += '<div id="pkgmanagerMsg" style="margin-top:10px;color:#888"></div>';
            m.innerHTML = x;
            pluginHandler.pkgmanager.pkgOsPlanRender();
            pluginHandler.pkgmanager.pkgOsScanRender();
            pluginHandler.pkgmanager.pkgOsMachinesRender();
            pluginHandler.pkgmanager.pkgOsPkgsRender();
            pluginHandler.pkgmanager.pkgInstallProgressRender(); // v2.2.19: il riassunto e' il fallback della sezione
            pluginHandler.pkgmanager.pkgOsFetchProgRender();
            pluginHandler.pkgmanager.pkgOsDiagRender(); // v2.21.0: la scheda Diagnostica si ripopola a ogni render
        } catch (e) { console.log('pkgmanager os render failed: ' + e); }
    };

    // v2.2.7: AVANZAMENTO DOWNLOAD — riceve i progressi per-file di osfetch
    // (start/ok/fail/end) e li mostra nella sezione dedicata.
    // v2.28.3: stato PERSISTENTE del download (sopravvive al reload della
    // pagina: il server lo tiene e la pagina lo interroga ogni 3s mentre gira).
    obj.pkgOsFetchState = function (server, message) {
        try {
            var st = (message != null) ? message.state : null;
            if (st == null) { return; }
            var first = ((window.pkgmanagerOsFetchProg == null) || (window.pkgmanagerOsFetchProg.serverStamp !== st.started));
            if (first) {
                window.pkgmanagerOsFetchProg = { running: st.running, done: st.done, total: st.ftot, rows: [], serverStamp: st.started, current: st.current };
                if ((st.running === true) && (window.pkgmanagerFetchAnnounced !== st.started)) {
                    window.pkgmanagerFetchAnnounced = st.started;
                    pluginHandler.pkgmanager.pkgMsg('⏳ Download dello store IN CORSO (avviato alle ' + new Date(st.started).toLocaleTimeString() + '): ' + st.done + '/' + st.ftot + ((st.current != null) ? (' — file corrente: ' + st.current) : '') + ' — la scheda Avanzamento download segue il lavoro.');
                }
            } else {
                var fp2 = window.pkgmanagerOsFetchProg;
                fp2.running = st.running; fp2.done = st.done; fp2.total = st.ftot; fp2.current = st.current;
            }
            pluginHandler.pkgmanager.pkgOsFetchProgRender();
            if (st.running === true) {
                if (window.pkgmanagerFetchPoll == null) {
                    window.pkgmanagerFetchPoll = setInterval(function () { try { pluginHandler.pkgmanager.pkgOsFetchStateRequest(); } catch (eFP0) { } }, 3000);
                }
            } else if (window.pkgmanagerFetchPoll != null) { try { clearInterval(window.pkgmanagerFetchPoll); } catch (eFP1) { } window.pkgmanagerFetchPoll = null; }
        } catch (eFS) { }
    };
    obj.pkgOsFetchStateRequest = function () {
        try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osfetchstate' }); } catch (eFS1) { }
    };
    obj.pkgOsFetchProgress = function (server, message) {
        try {
            if (message == null) { return; }
            if (window.pkgmanagerOsFetchProg == null) { window.pkgmanagerOsFetchProg = { running: false, done: 0, total: null, rows: [] }; }
            var fp = window.pkgmanagerOsFetchProg;
            fp.total = ((message.total != null) ? message.total : fp.total);
            if (message.state == 'start') { fp.running = true; }
            else if (message.state == 'end') { fp.running = false; }
            else if (message.state == 'prog') {
                // v2.5.0: avanzamento BYTE del file corrente (real-time):
                // aggiorna la riga esistente invece di accumulare righe
                var found = null;
                for (var pi = 0; pi < fp.rows.length; pi++) { if ((fp.rows[pi].file == message.current) && (fp.rows[pi].state == 'prog')) { found = fp.rows[pi]; break; } }
                if (found == null) { found = { file: message.current, state: 'prog', bytes: 0, reason: null, ftotal: (message.ftotal || null) }; fp.rows.push(found); }
                found.bytes = (message.bytes || 0);
                if (message.ftotal != null) { found.ftotal = message.ftotal; }
                fp.curFile = message.current;
            } else if ((message.state == 'ok') || (message.state == 'fail')) {
                fp.done = ((message.done != null) ? message.done : fp.done + 1);
                var pfound = null;
                for (var qi = 0; qi < fp.rows.length; qi++) { if ((fp.rows[qi].file == message.current) && (fp.rows[qi].state == 'prog')) { pfound = fp.rows[qi]; break; } }
                if (pfound != null) { pfound.state = message.state; pfound.bytes = (message.bytes || pfound.bytes); pfound.reason = message.reason; pfound.ftotal = (message.ftotal || pfound.ftotal || ((message.state == 'ok') ? pfound.bytes : null)); }
                else { fp.rows.push({ file: message.current, state: message.state, bytes: (message.bytes || 0), reason: message.reason }); }
                if (fp.curFile == message.current) { fp.curFile = null; }
                if (fp.rows.length > 500) { fp.rows.splice(0, fp.rows.length - 500); }
            }
            pluginHandler.pkgmanager.pkgOsFetchProgRender();
        } catch (e) { console.log('pkgmanager osfetch progress failed: ' + e); }
    };

    obj.pkgOsFetchProgRender = function () {
        try {
            var el = document.getElementById('pkgmanagerOsFetchProg');
            if (el == null) return;
            var fp = window.pkgmanagerOsFetchProg;
            if ((fp != null) && (fp.running === true) && (fp.rows.length == 0)) { // v2.28.3: dopo un reload le righe per-file non ci sono, ma il download gira: scheda viva con lo stato server
                var pctS = ((fp.total != null) && (fp.total > 0)) ? Math.round((fp.done / fp.total) * 100) : 0;
                el.innerHTML = '<div style="margin-bottom:4px;color:#a60">⏳ Download in corso (stato server): <b>' + fp.done + '/' + fp.total + '</b> (' + pctS + '%)' + ((fp.current != null) ? ' — ' + EscapeHtml(fp.current) : '') + '</div><div style="color:#888">Il dettaglio per-file appare ai prossimi eventi della run.</div>';
                return;
            }
            if ((fp == null) || (fp.rows.length == 0)) { el.innerHTML = '<div style="color:#888">Nessun download in corso: seleziona i pacchetti in «Pacchetti rilevati» e premi «Scarica selezionati».</div>'; return; }
            var pct = ((fp.total != null) && (fp.total > 0)) ? Math.round((fp.done / fp.total) * 100) : 0;
            var x = ((fp.running ? '<div style="margin-bottom:4px">Download in corso: <b>' + fp.done + '/' + fp.total + '</b> (' + pct + '%)</div>' : '<div style="margin-bottom:4px;color:#080">Download completato: ' + fp.done + '/' + fp.total + '</div>') + '<div style="height:10px;background:#ddd;border-radius:5px;margin-bottom:6px"><div style="height:10px;background:#080;border-radius:5px;width:' + pct + '%"></div></div>');
            for (var i = 0; i < fp.rows.length; i++) {
                var r = fp.rows[i];
                if (r.state == 'prog') {
                    var ftot2 = (r.ftotal != null) ? r.ftotal : 0;
                    var pct2 = (ftot2 > 0) ? Math.min(100, Math.round((r.bytes / ftot2) * 100)) : 0;
                    var lbl2 = ((ftot2 > 0) ? ((r.bytes / 1048576).toFixed(1) + ' / ' + (ftot2 / 1048576).toFixed(1) + ' MB (' + pct2 + '%)') : ((r.bytes / 1048576).toFixed(1) + ' MB'));
                    x += '<div style="padding:1px 0;border-bottom:1px solid #f2f2f2"><span style="color:#a60">⏳</span> <b>' + EscapeHtml(r.file) + '</b> <span style="color:#a60">' + lbl2 + '</span><div style="height:6px;background:#eee;border-radius:3px;margin-top:2px;max-width:420px"><div style="height:6px;background:#a60;border-radius:3px;width:' + pct2 + '%"></div></div></div>';
                } else {
                    x += '<div style="padding:1px 0;border-bottom:1px solid #f2f2f2">' + ((r.state == 'ok') ? '<span style="color:#080">✓</span>' : '<span style="color:#d00">✗</span>') + ' <b>' + EscapeHtml(r.file) + '</b> ' + ((r.state == 'ok') ? '<span style="color:#888">' + Math.round(r.bytes / 1048576) + ' MiB</span>' : '<span style="color:#d00;font-size:11px">' + EscapeHtml(r.reason || 'errore') + '</span>') + '</div>';
                }
            }
            el.innerHTML = x;
        } catch (e) { console.log('pkgmanager osfetch prog render failed: ' + e); }
    };

    // v2.3.0: AGGIORNAMENTO ONLINE COMPLETO via Windows Update Agent
    // (API COM Microsoft.Update.Session — lo stesso meccanismo di Windows
    // Update/PSWindowsUpdate): la macchina cerca, scarica e installa TUTTO
    // cio' che Windows stesso dichiara applicabile (LCU, SSU, .NET,
    // Defender...), con ordine di servizio gestito dal servizio WU. E' la
    // via "online" completa; la via store/catalogo (airgap) resta
    // pkgOsPlanInstall. Riavvio manuale; esiti per aggiornamento nel
    // pannello Avanzamento (ResultCode WUA: 2 OK, 3 OK con errori,
    // 4 fallito, 5 annullato).
    // v2.14.1 (Mauro: «fa partire ancora lo script con tutte le macchine da
    // tenere d'occhio»): le macchine GIA' sotto aggiornamento (registro
    // «da tenere d'occhio», run in corso) non ricevono MAI una seconda run
    // dal tasto online/airgap/upgrade — il pick le salta e il messaggio le
    // nomina una per una.
    obj.pkgWatchSkip = function () {
        var w = [];
        try { w = ((typeof window != 'undefined') && (window != null) && (window.pkgmanagerWatch != null) && Array.isArray(window.pkgmanagerWatch)) ? window.pkgmanagerWatch : []; } catch (eW1) { w = []; }
        var m = {};
        for (var i = 0; i < w.length; i++) { if ((w[i] != null) && (w[i].nid != null)) { m[w[i].nid] = 1; } }
        return m;
    };
    // v2.18.0: CHIUSURA MANUALE delle voci watch — «chiudi» libera la singola
    // macchina, «chiudi tutte» libera tutte: utile per le run rifiutate o
    // morti senza completamento (niente voci bloccanti per sempre).
    obj.pkgWatchClose = function (el) {
        try {
            var nid = el.getAttribute('data-nid');
            if ((nid == null) || (nid == '')) { return; }
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'watchclear', nid: nid });
        } catch (eWC) { console.log('pkgmanager watchclose failed: ' + eWC); }
    };
    obj.pkgWatchCloseAll = function () {
        try {
            if (!confirm('Chiudere e liberare TUTTE le macchine da tenere d\'occhio? Nessuna run resterà in corso.')) { return; }
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'watchclearall' });
        } catch (eWCA) { console.log('pkgmanager watchcloseall failed: ' + eWCA); }
    };

    // v2.20.0: DIAGNOSTICA MACCHINA — una runcommand MINIMA sulla macchina
    // spuntata che prova TUTTO quello che l'installazione airgap usa (canale,
    // sessione/utente, powershell, curl.exe, wusa, DISM, lancio GUI reale):
    // discrimina «la spunta/il canale non funziona» da «lo script fallisce».
    // Il result arriva via responseid e viene mostrato come pkgMsg (prefix
    // pkgm-diag- gestito in pkgD2Receive).
    obj.pkgOsDiagnose = function () {
        try {
            var msel = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { pluginHandler.pkgmanager.pkgMsg('Nessuna scansione: prima fai «Scansiona macchine».'); return; }
            var onlineMap = {};
            try { for (var oi in nodes) { var n = nodes[oi]; if (n && n._id && ((n.conn & 1) != 0)) { onlineMap[n._id] = 1; } } } catch (e0D) { }
            var picked = [];
            for (var nid in run.machs) { if ((msel[nid] === true) && (onlineMap[nid] != null)) { picked.push(nid); } }
            if (picked.length == 0) { pluginHandler.pkgmanager.pkgMsg('Spunta UNA macchina online per la diagnosi (viene usata solo la prima).'); return; }
            picked = picked.slice(0, 1);
            // v2.23.0: SCALETTA A->B->C invece dello script unico. FATTI:
            // script con errore di parse rispondeva SUBITO (l'errore ERA la
            // risposta); script valido tace. Quindi l'ingrediente che uccide
            // il ritorno e' DENTRO l'esecuzione. Un passo per runcommand,
            // 45s ciascuno; se un passo tace si dichiara ESATTAMENTE dove
            // muore il canale. Niente piu' congetture.
            //   A = canale + controlli istantanei (nessun processo figlio)
            //   B = processo figlio reale (wusa -? aperto 2s e killato)
            //   C = DISM in job con tetto 15s
            var nmD = String(run.machs[picked[0]].name || picked[0]);
            var modeD = ((window.pkgmanagerOsVerbose === true) ? 'runAsUser 2 (utente loggato, come Bella vista)' : 'runAsUser 0 (agente SYSTEM, come il flusso silent)');
            // v2.23.1: LEZIONE BRIDGE — il browser non esegue il file: refreshJS genera
            // pluginHandlerBuilder copiando SOLE le funzioni in obj.exports via toString();
            // le closure muoiono e nel copione generato 'obj' e' il TOP-LEVEL, non obj.pkgmanager.
            // Quindi: stato client su window, chiamate via pluginHandler.pkgmanager.*. MAI obj.X().
            window.pkgmanagerDiagSteps = [
                {
                    id: 'A', label: 'canale + controlli istantanei, NESSUN processo figlio',
                    cmds: [
                        "Write-Output ('PASSO A: canale ok — powershell esegue e risponde')",
                        "Write-Output ('SESSIONE: '+$env:SESSIONNAME+' — UTENTE: '+[Environment]::UserDomainName+'\\'+[Environment]::UserName)",
                        "Write-Output ('POWERSHELL: '+$PSVersionTable.PSVersion.ToString())",
                        "$cu=(Get-Command curl.exe -ErrorAction SilentlyContinue); if($cu -eq $null){ Write-Output 'CURL.EXE: NON TROVATO' } else { Write-Output ('CURL.EXE: '+$cu.Source) }",
                        "Write-Output ('WUSA PRESENTE: '+(Test-Path ($env:windir+'\\system32\\wusa.exe')))",
                        "Write-Output 'PASSO A: fine'"
                    ].join('; ')
                },
                {
                    id: 'B', label: 'processo figlio reale (wusa.exe -? aperto 2s e killato)',
                    cmds: [
                        "Write-Output 'PASSO B: apro wusa.exe -? come processo figlio'",
                        "$pB=Start-Process wusa.exe -ArgumentList '-?' -PassThru; Start-Sleep -Seconds 2; $vB='wusa VIVO dopo 2s (finestra di help sulla CONSOLE)'; if(($pB -eq $null) -or ($pB.HasExited)){ $vB='wusa terminato subito' }; Write-Output ('PASSO B: '+$vB)",
                        "try{ Stop-Process -Id $pB.Id -Force -ErrorAction SilentlyContinue }catch{}",
                        "Write-Output 'PASSO B: fine — processo figlio aperto e chiuso'"
                    ].join('; ')
                },
                {
                    id: 'C', label: 'DISM in job con tetto 15s',
                    cmds: [
                        "Write-Output 'PASSO C: avvio DISM in job (tetto 15s)'",
                        "$dJ=Start-Job -ScriptBlock { Dism /Online /English /Get-Packages /Format:Table 2>$null | Select-String -SimpleMatch 'Installed' }; if(Wait-Job $dJ -Timeout 15){ $cD=@(Receive-Job $dJ).Count; Write-Output ('PASSO C: DISM ok — '+$cD+' pacchetti Installed') } else { Stop-Job $dJ; Write-Output 'PASSO C: DISM oltre 15s — conteggio saltato' }; Remove-Job $dJ -Force -ErrorAction SilentlyContinue",
                        "Write-Output 'PASSO C: fine — DISM verificato'"
                    ].join('; ')
                },
                {
                    id: 'D', label: 'raggiungibilita HTTP del server DALLA MACCHINA (pkgstore.ashx)',
                    cmds: [
                        "Write-Output 'PASSO D: provo a raggiungere il server via HTTP (download .msu e ping passano da qui)'",
                        "$mBase='" + pluginHandler.pkgmanager.pkgMachBase() + "'",
                        "$mTok='" + (window.pkgmanagerToken || '') + "'", // v2.25.2: probe CON token — il 403 senza token non distingueva rete da autorizzazione
                        "$prD=& curl.exe -ksS --connect-timeout 6 --max-time 12 -o NUL -w '%{http_code}' ($mBase+'/pkgstore.ashx?t='+$mTok) 2>$null; $cD=$LASTEXITCODE; $okD=''; if($cD -ne 0){ $okD='curl exit '+$cD+' — la macchina NON raggiunge il server (rete/DNS): rimedio settings.plugins.pkgmanagerStoreUrl' }; if($cD -eq 0){ if($prD -eq '400'){ $okD='HTTP 400 (risposta attesa a richiesta senza file) — raggiungibile E token VALIDO: download e ping sono autorizzati' } elseif($prD -eq '403'){ $okD='HTTP 403 — il server RIFIUTA il token: ping e download muoiono QUI; ricarica la pagina (token fresco dal catalogo) e rilancia' } else { $okD='HTTP '+$prD+' — raggiungibile, codice inatteso (da indagare)' } }; Write-Output ('PASSO D: '+$okD)",
                        "Write-Output 'PASSO D: fine — scaletta completa: canale e rete SANI in questa modalità'"
                    ].join('; ')
                },
                {
                    id: 'E', label: 'fork user-only dell agente (runAsUser 2, solo echo — tetto 20s)',
                    cmds: [
                        "Write-Output 'PASSO E: test fork user-only (runAsUser 2) — solo echo, NESSUN processo figlio'",
                        "Write-Output ('SESSIONE: '+$env:SESSIONNAME+' — UTENTE: '+[Environment]::UserDomainName+'\\'+[Environment]::UserName)",
                        "Write-Output 'PASSO E: fine — la fork user-only ha RISPOSTO: su questa macchina la via utente funziona'"
                    ].join('; ')
                }
            ];
            if (window.pkgmanagerDiagLog == null) { window.pkgmanagerDiagLog = []; }
            // v2.28.4: la scaletta gira SEMPRE come SYSTEM (runAsUser 0): la
            // fork user-only (runAsUser 2) puo' APPENDERE l'agente anche col
            // desktop loggato (visto a casa di Mauro, 2026-12-14). Il PASSO E
            // la testa DOPO con tetto 20s: verdetto senza bloccare niente di
            // utile. La bella vista NON usa piu' la fork (attivita' pianificata).
            // v2.28.6: ORDINE ADATTIVO. In bella vista il PASSO E (test della
            // fork user-only, tetto 20s) va PRIMO: se la fork e' viva i passi
            // A-D la usano e le finestre si aprono come una volta; se e'
            // bloccata la scaletta prosegue come SYSTEM, senza appendere
            // l'agente. In silent: A-D come SYSTEM e E in coda (solo verdetto).
            // Il verdetto resta in window.pkgmanagerForkVerdict[nodeid] e
            // l'installazione in bella vista lo usa per scegliere la via.
            window.pkgmanagerForkVerdict = ((window.pkgmanagerForkVerdict != null) ? window.pkgmanagerForkVerdict : {});
            var ordD = ((window.pkgmanagerOsVerbose === true) ? [4, 0, 1, 2, 3] : [0, 1, 2, 3, 4]);
            window.pkgmanagerDiagRun = { mach: nmD, mode: ((window.pkgmanagerOsVerbose === true) ? 'bella vista adattiva: PASSO E (fork) primo, poi A-D' : 'silent: A-D come SYSTEM + PASSO E di verifica in coda'), step: 0, active: true, nodeids: picked.slice(), order: ordD, forkAlive: null, verbose: (window.pkgmanagerOsVerbose === true) };
            pluginHandler.pkgmanager.pkgMsg('DIAGNOSI su ' + nmD + ((window.pkgmanagerOsVerbose === true) ? ': prima il PASSO E (test fork user-only, tetto 20s) — se la fork è viva i passi A-D si aprono in finestra come prima, se è bloccata la scaletta prosegue come SYSTEM senza bloccare l agente.' : ': scaletta A→D come SYSTEM + PASSO E di verifica della fork in coda (tetto 20s).'));
            pluginHandler.pkgmanager.pkgOsDiagStep();
        } catch (eDgF) { pluginHandler.pkgmanager.pkgMsg('Diagnosi fallita: ' + eDgF); }
    };

    // v2.23.0: invia il passo corrente della scaletta diagnostica (A->B->C).
    // Un passo per runcommand: se uno tace 45s, si dichiara ESATTAMENTE
    // quale ingrediente uccide il ritorno. Niente congetture.
    obj.pkgOsDiagStep = function () {
        try {
            var runL = window.pkgmanagerDiagRun;
            if ((runL == null) || (runL.active !== true)) { return; }
            if ((window.pkgmanagerDiagSteps == null) || (window.pkgmanagerDiagSteps[runL.step] == null)) { runL.active = false; return; }
            var idxL = (runL.order != null) ? runL.order[runL.step] : runL.step;
            var stL = window.pkgmanagerDiagSteps[idxL];
            var ridL = 'pkgm-diag-' + stL.id + '-' + Date.now();
            if (window.pkgmanagerD2 == null) { window.pkgmanagerD2 = {}; }
            window.pkgmanagerD2[ridL] = { ladder: true, step: idxL, pos: runL.step, answered: false };
            if (window.pkgmanagerDiagLog == null) { window.pkgmanagerDiagLog = []; }
            var isE = (stL.id == 'E'); // v2.28.4: la fork si testa con tetto corto
            window.pkgmanagerDiagLog.unshift({ t: Date.now(), node: runL.mach, text: 'PASSO ' + stL.id + ' (' + stL.label + ') — IN ATTESA DI RISPOSTA (' + (isE ? '25' : '45') + 's)…' });
            pluginHandler.pkgmanager.pkgOsDiagRender();
            setTimeout(function () {
                try {
                    var pTo = (window.pkgmanagerD2 != null) ? window.pkgmanagerD2[ridL] : null;
                    if ((pTo != null) && (pTo.answered !== true)) {
                        if (isE) {
                            // v2.28.6: fork BLOCCATA = verdetto + proseguimento, non chiusura
                            runL.forkAlive = false;
                            var nidE = (runL.nodeids != null) ? runL.nodeids[0] : null;
                            if (nidE != null) { window.pkgmanagerForkVerdict[nidE] = 'dead'; }
                            var restaE = (runL.step < (runL.order.length - 1));
                            if (restaE) { pluginHandler.pkgmanager.pkgMsg('DIAGNOSI ' + runL.mach + ': PASSO E SENZA risposta in 25s → FORK USER-ONLY BLOCCATA su questa macchina (il sintomo visto a casa). Proseguo la scaletta come SYSTEM (runAsUser 0): l agente va comunque riavviato per liberarlo.'); runL.step = runL.step + 1; pluginHandler.pkgmanager.pkgOsDiagStep(); }
                            else { runL.active = false; pluginHandler.pkgmanager.pkgMsg('DIAGNOSI ' + runL.mach + ': PASSO E SENZA risposta in 25s → FORK USER-ONLY BLOCCATA su questa macchina (verdetto a fine scaletta). L agente va comunque riavviato per liberarlo.'); }
                        } else {
                            runL.active = false;
                            pluginHandler.pkgmanager.pkgMsg('DIAGNOSI ' + runL.mach + ': PASSO ' + stL.id + ' SENZA risposta in 45s -> il canale muore ESATTAMENTE qui. Ingredienti del passo: ' + stL.label + '. ' + ((runL.step === 0) ? 'L\'agente non risponde nemmeno a un echo puro: controllare versione/health dell\'agente MeshCentral su questa macchina.' : 'I passi precedenti sono arrivati: e\' l\'INGREDIENTE di questo passo a bloccare il ritorno del risultato.'));
                        }
                    }
                } catch (eToL) { }
            }, (isE ? 25000 : 45000));
            // v2.28.6: quando la fork e' VIVA (verdetto del PASSO E) i passi
            // A-D la usano direttamente: la finestra PowerShell si apre sulla
            // console come nella versione 2.23-2.28.3. Niente schtasks qui.
            var asU = (isE ? 2 : ((runL.forkAlive === true) ? 2 : 0));
            meshserver.send({ action: 'runcommands', nodeids: runL.nodeids, type: 2, cmds: stL.cmds, runAsUser: asU, reply: true, responseid: ridL, timeout: (isE ? 20 : 90) });
        } catch (eSdL) { pluginHandler.pkgmanager.pkgMsg('Diagnosi (passo) fallita: ' + eSdL); }
    };

    // v2.21.0: RENDER della scheda «Diagnostica» — blocco per ogni diagnosi
    // (piu' recente in alto), testo monospace con data/ora e macchina.
    obj.pkgOsDiagRender = function () {
        try {
            var elD = document.getElementById('pkgmanagerOsDiag');
            if (elD == null) { return; }
            var logD = (window.pkgmanagerDiagLog != null) ? window.pkgmanagerDiagLog : [];
            if (logD.length == 0) { elD.innerHTML = '<div style="color:#ccc;font-family:inherit">Nessuna diagnosi. Spunta UNA macchina e premi «Diagnostica macchina».</div>'; return; }
            var xD = '';
            for (var di = 0; di < logD.length; di++) {
                var wD = (String(logD[di].text).indexOf('IN ATTESA') >= 0) ? '<div style="padding:4px 6px;margin:2px 0;border-radius:4px;background:#fff3c4;color:#5b4300;white-space:pre-wrap">' : '<div style="padding:4px 0;border-bottom:1px dashed #666;white-space:pre-wrap">'; // v2.23.2: tema SCURO — testo BIANCO su fondo scuro (richiesta Mauro); attesa su chip giallo
                xD += wD + '<b style="color:#fff">' + EscapeHtml(new Date(logD[di].t).toLocaleTimeString()) + '</b> <b style="color:#fff">' + EscapeHtml(logD[di].node) + '</b>\n' + EscapeHtml(logD[di].text) + '</div>';
            }
            elD.innerHTML = xD;
        } catch (eDgR) { console.log('pkgmanager diag render failed: ' + eDgR); }
    };

    // v2.16.0: SPUNTA «bella vista» — alterna installazioni silenziose
    // (default: tutto /quiet, come agente SYSTEM) e visibili (finestre sulla
    // macchina, runAsUser UserOnly). Lo stato vive in window (non persiste
    // tra refresh: default sicuro = silenzioso a ogni apertura pagina).
    obj.pkgOsVerboseToggle = function (el) {
        try {
            window.pkgmanagerOsVerbose = ((el != null) && (el.checked === true));
            pluginHandler.pkgmanager.pkgMsg(window.pkgmanagerOsVerbose
                ? 'Bella vista ATTIVA: le finestre di installazione appariranno sulla CONSOLE fisica della macchina (non nei desktop RDP) e andranno confermate lì; richiede utente loggato, altrimenti la run viene rifiutata subito. Linux e Windows Update online: output completo qui nel pannello.'
                : 'Modalità silenziosa: nessuna finestra sulla macchina, tutto automatico.');
        } catch (eVT) { console.log('pkgmanager verbose toggle failed: ' + eVT); }
    };

    obj.pkgOsWuaInstall = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            var selKey = window.pkgmanagerOsPlanSel;
            if ((plan == null) || (selKey == null) || (plan.groups[selKey] == null)) { pluginHandler.pkgmanager.pkgMsg('Nessun piano: fai «Scansiona macchine».'); return; }
            var grp = plan.groups[selKey];
            // v2.7.1: AUTO-COMMUTA il gruppo sulle macchine spuntate
            var grpAuto = pluginHandler.pkgmanager.pkgOsMachGroupAutoSwitch();
            if (grpAuto != null) { grp = grpAuto; selKey = window.pkgmanagerOsPlanSel; }
            if (grp.os != 'windows') { pluginHandler.pkgmanager.pkgMsg('La modalità Windows Update online è disponibile solo per i gruppi Windows.'); return; }
            try {
                var cvG = pluginHandler.pkgmanager.pkgClientVersion;
                if ((typeof cvG == 'function') && (window.pkgmanagerPluginVersion != null) && (cvG() != window.pkgmanagerPluginVersion)) {
                    pluginHandler.pkgmanager.pkgMsg('Il codice della pagina (v' + cvG() + ') e vecchio rispetto al server (v' + window.pkgmanagerPluginVersion + ') — ricarica la pagina (Ctrl+R) e riprova.');
                    return;
                }
            } catch (eGate) { }
            var msel = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var picked = [], skippedOff = [], notSel = [];
            var onlineMap = {};
            try { for (var oi in nodes) { var n = nodes[oi]; if (n && n._id && ((n.conn & 1) != 0)) { onlineMap[n._id] = 1; } } } catch (e0) { }
            var wMap = pluginHandler.pkgmanager.pkgWatchSkip();
            var skippedWatch = [];
            for (var nid in grp.machines) {
                if (msel[nid] !== true) { notSel.push(grp.machines[nid]); continue; }
                if (wMap[nid] != null) { skippedWatch.push(grp.machines[nid]); continue; }
                if (onlineMap[nid] != null) { picked.push(nid); } else { skippedOff.push(grp.machines[nid]); }
            }
            if (picked.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina da aggiornare: spunta le macchine in «Macchine scansionate»' + ((notSel.length > 0) ? (' — non selezionate: ' + notSel.join(', ')) : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»): ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — selezionate ma OFFLINE: ' + skippedOff.join(', ')) : '') + '.'); return; }
            if (window.pkgmanagerToken == null) { pluginHandler.pkgmanager.pkgMsg('Token store non disponibile — attendi il caricamento del catalogo e riprova.'); return; }
            var hasD2Dialog = (typeof d2runBegin == 'function');
            var responseid = hasD2Dialog ? d2runBegin(picked) : pluginHandler.pkgmanager.pkgD2Pending(picked); // v2.7.0: PRIMA della script — il rid va nei ping HTTP
            var wuaBase = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken);
            // v2.16.0: bella vista per WUA = dettaglio per update (size MB):
            // le API COM non hanno finestre, quindi qui la vista è output.
            var wCoda = ((window.pkgmanagerOsVerbose === true) ? "$u.Title+' ('+[math]::Round($u.MaxDownloadSize/1MB,1)+' MB): in coda'" : "$u.Title+': in coda'");
            var ps = [
                "$ErrorActionPreference='Continue'",
                "$wbase='" + wuaBase + "'",
                "$rid='" + responseid + "'",
                "$me=[Environment]::MachineName",
                "$purl=$wbase+'&op=instprog&rid='+[uri]::EscapeDataString($rid)+'&m='+[uri]::EscapeDataString($me)+'&l='",
                "function PING($x){try{& curl.exe -ksS --max-time 5 ($purl+[uri]::EscapeDataString($x)) 2>$null | Out-Null}catch{}}",
                "PING '__pkgmPhase: avvio Windows Update'",
                (window.pkgmanagerOsVerbose === true) ? " PING ('sessione: '+$env:SESSIONNAME+' - utente: '+[Environment]::UserDomainName+'\\'+[Environment]::UserName+' - Windows Update online non apre finestre: i dettagli arrivano qui')" : null,
                // v2.9.4: AVANZAMENTO REALE lato client — WUApi non ha poller
                // di stato e gli eventi COM non affidabili via agente: si usano
                // le fonti del client (la «manualistica WSUS» lato client):
                // 1) download: byte totali in %windir%\\SoftwareDistribution\\Download
                // 2) install: crescita di CBS.log (motore di servicing)
                "$wuDir=Join-Path $env:SystemRoot 'SoftwareDistribution\\Download'",
                "$wuJob=Start-Job -ScriptBlock { param($pf) $last=-1; while($true){ Start-Sleep -Seconds 10; $sum=0; try{ $sum=(Get-ChildItem $pf -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum }catch{}; if($sum -gt 0){ $mb=[math]::Round(($sum/1MB),1); if($mb -ne $last){ & curl.exe -ksS --max-time 5 ($pf+[uri]::EscapeDataString('download WU in corso: '+$mb+' MB in SoftwareDistribution')) 2>$null | Out-Null; $last=$mb } } } } -ArgumentList $purl",
                "$session=New-Object -ComObject Microsoft.Update.Session",
                "$session.ClientApplicationID='MeshCentral-pkgmanager'",
                "$searcher=$session.CreateUpdateSearcher()",
                "Write-Output '__pkgmWuaSearch: ricerca aggiornamenti in corso (puo richiedere minuti)...'; PING '__pkgmWuaSearch: ricerca aggiornamenti in corso (puo richiedere minuti)...'",
                "$sr=$searcher.Search('IsInstalled=0 and Type=''Software'' and IsHidden=0')",
                "Write-Output ('__pkgmWuaFound:'+ $sr.Updates.Count); PING ('__pkgmWuaFound:'+ $sr.Updates.Count)",
                "$coll=New-Object -ComObject Microsoft.Update.UpdateColl",
                "foreach($u in $sr.Updates){ if($u.InstallationBehavior.CanRequestUserInput){Write-Output ($u.Title+': SALTATO (richiede input utente)'); PING ($u.Title+': SALTATO (richiede input utente)'); continue}; if(-not $u.EulaAccepted){$u.AcceptEula()|Out-Null}; [void]$coll.Add($u); Write-Output (" + wCoda + "); PING (" + wCoda + ") }",
                "if($coll.Count -eq 0){try{ Stop-Job $wuJob -ErrorAction SilentlyContinue; Remove-Job $wuJob -Force -ErrorAction SilentlyContinue }catch{}; Write-Output 'NESSUN AGGIORNAMENTO APPLICABILE — macchina aggiornata'; PING 'NESSUN AGGIORNAMENTO APPLICABILE — macchina aggiornata'; Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'; exit}",
                "$dl=$session.CreateUpdateDownloader();$dl.Updates=$coll; PING '__pkgmPhase: download in corso (puo richiedere minuti)...' ; $dr=$dl.Download()",
                "Write-Output ('__pkgmWuaDownloaded:'+ $dr.ResultCode); PING ('__pkgmWuaDownloaded:'+ $dr.ResultCode)",
                "try{ Stop-Job $wuJob -ErrorAction SilentlyContinue; Remove-Job $wuJob -Force -ErrorAction SilentlyContinue }catch{}",
                "$cbs0=0; try{ $cbs0=(Get-Item (Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log') -ErrorAction SilentlyContinue).Length }catch{}",
                "$cbsJob=Start-Job -ScriptBlock { param($pf) $sz0=0; try{ $sz0=(Get-Item (Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log') -ErrorAction SilentlyContinue).Length }catch{}; while($true){ Start-Sleep -Seconds 15; $sz=0; try{ $sz=(Get-Item (Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log') -ErrorAction SilentlyContinue).Length }catch{}; if($sz -gt $sz0){ & curl.exe -ksS --max-time 5 ($pf+[uri]::EscapeDataString('CBS.log '+[math]::Round((($sz-$sz0)/1024),1)+' KB ultimi 15s - servicing ATTIVO')) 2>$null | Out-Null; $sz0=$sz } } } -ArgumentList $purl",
                "$inst=$session.CreateUpdateInstaller();$inst.Updates=$coll; PING '__pkgmPhase: installazione in corso (puo richiedere molti minuti)...' ; $ir=$inst.Install()",
                "try{ Stop-Job $cbsJob -ErrorAction SilentlyContinue; Remove-Job $cbsJob -Force -ErrorAction SilentlyContinue }catch{}",
                "$t=@{2='OK';3='OK (con errori)';4='ERR';5='annullato'}",
                "for($i=0;$i -lt $coll.Count;$i++){ $r=$ir.GetUpdateResult($i); $x=$t[[int]$r.ResultCode]; if($x -eq $null){$x=('codice '+$r.ResultCode)}; $h=$r.HResult; $hx=''; if($h -ne 0){$hx=(' (0x{0:x})' -f $h)}; Write-Output ($coll.Item($i).Title+': '+$x+$hx); PING ($coll.Item($i).Title+': '+$x+$hx) }",
                "if($ir.RebootRequired){Write-Output 'REBOOT: RICHIESTO — riavvio manuale per completare'; PING 'REBOOT: RICHIESTO — riavvio manuale per completare'}else{Write-Output 'REBOOT: non richiesto'; PING 'REBOOT: non richiesto'}",
                "Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'"
            ].filter(Boolean).join('; ');
            pluginHandler.pkgmanager.pkgInstallRunBegin(responseid, 'Windows', picked, grp.machines, 'wua');
            meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: ps, runAsUser: 0, reply: true, responseid: responseid, timeout: 14400 });
            pluginHandler.pkgmanager.pkgMsg('Aggiornamento ONLINE (Windows Update) avviato su ' + picked.length + ' macchina/e — ricerca/download/installazione decisi da Windows stesso; riavvio manuale.' + ((window.pkgmanagerOsVerbose === true) ? ' — BELLA VISTA: dettagli completi di ogni KB qui nel pannello (Windows Update non ha finestre).' : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»), saltate: ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — offline saltate: ' + skippedOff.join(', ')) : ''));
            if (!hasD2Dialog) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), 'Aggiornamento online completato', 14400000); }
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento online fallito: ' + e); }
    };

    // v2.2.19: AVANZAMENTO AGGIORNAMENTI — stato per-macchina dell'ultima
    // installazione (windows: esito per KB; linux: stato + output). Il
    // comando stampa '__pkgmInstallDone' come marker di fine per macchina.
    obj.pkgInstallRunBegin = function (rid, kind, machines, names, mode) {
        try {
            // v2.9.0: META al server — kind/mode/machines persistiti su disco
            // per il RESUME dopo riavvio del server/plugin o refresh della pagina
            // v2.18.1 (Mauro: «non ho avviato l'aggiornamento di tutte le macchine
            // ma di una sola, e comunque è partito il controllo su tutte»): qui
            // PRIMA veniva mandato `names` (TUTTE le macchine del gruppo) -> il
            // registro watch registrava fantasma anche per macchine mai
            // selezionate. Ora SOLO le macchine della run (machines).
            var onlyM = {};
            try { for (var kM = 0; kM < machines.length; kM++) { var nidM = String(machines[kM]); onlyM[nidM] = String(((names != null) && (names[nidM] != null)) ? names[nidM] : nidM); } } catch (eMO) { }
            try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'instprogbegin', rid: rid, kind: kind, mode: (mode || null), machines: onlyM }); } catch (eB0) { }
            // v2.9.3: MULTI-RUN — ogni installazione ha la SUA voce nel
            // registro (window.pkgmanagerInstallRuns[rid]): una run nuova NON
            // sostituisce piu' la precedente (Mauro: «le prime che ho messo ad
            // aggiornare spariscono dalla lista»); il pannello le mostra tutte
            // e le completate restano fino alla chiusura della pagina.
            if (window.pkgmanagerInstallRuns == null) { window.pkgmanagerInstallRuns = {}; }
            var machs = {};
            for (var i = 0; i < machines.length; i++) { var nid = machines[i]; machs[nid] = { name: (names[nid] || nid), lines: [], live: [], done: false, lastAt: null }; }
            var run = window.pkgmanagerInstallRuns[rid] = { rid: rid, started: Date.now(), kind: kind, machs: machs, mode: (mode || null), polls: 0, since: {}, finished: false };
            window.pkgmanagerInstallRun = run; // alias di compatibilita' (rimane la piu' recente)
            // v2.9.3: cap 20 run — cadono le piu' vecchie GIA' completate
            var ridsC = Object.keys(window.pkgmanagerInstallRuns);
            if (ridsC.length > 20) {
                var finC = [];
                for (var rc = 0; rc < ridsC.length; rc++) { var r3 = window.pkgmanagerInstallRuns[ridsC[rc]]; if ((r3 != null) && (r3.finished === true)) { finC.push(r3); } }
                finC.sort(function (a3, b3) { return (a3.started - b3.started); });
                for (var dc = 0; (dc < finC.length) && (Object.keys(window.pkgmanagerInstallRuns).length > 20); dc++) { try { delete window.pkgmanagerInstallRuns[finC[dc].rid]; } catch (e5) { } }
            }
            // v2.7.0/v2.9.3: POLL GLOBALE (2s) per TUTTE le run non finite —
            // la macchina pinga il server a ogni step (agente = buffer) e il
            // poll rende l'avanzamento REALE + freeze visibile, per ogni run.
            if (window.pkgmanagerInstallPollTimer == null) {
                window.pkgmanagerInstallPollTimer = setInterval(function () {
                    try {
                        var runsA = ((window.pkgmanagerInstallRuns != null) ? window.pkgmanagerInstallRuns : {});
                        var anyOpen = false;
                        for (var ridA in runsA) {
                            var rA = runsA[ridA];
                            if ((rA == null) || (rA.finished === true)) { continue; }
                            var doneA = 0, totA = 0;
                            for (var mnA in rA.machs) { totA++; if (rA.machs[mnA].done) { doneA++; } }
                            rA.polls++;
                            if ((doneA >= totA) || (rA.polls > 1350)) { // tutte fatte o cap 45 min
                                rA.finished = true;
                                try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'instprogclear', rid: ridA }); } catch (eC) { }
                                try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'instprogstate' }); } catch (eC2) { } // v2.10.0: refresh registro (voci uscite)
                                pluginHandler.pkgmanager.pkgInstallRunCompleted(ridA); // v2.11.1: avviso manuale (niente auto-rescan)
                                continue;
                            }
                            anyOpen = true;
                            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'instprog', rid: ridA, since: rA.since });
                        }
                        if (!anyOpen) { try { clearInterval(window.pkgmanagerInstallPollTimer); } catch (eS2) { } window.pkgmanagerInstallPollTimer = null; }
                        pluginHandler.pkgmanager.pkgInstallProgressRender(); // orologi di attivita'/freeze per ogni run
                    } catch (eP) { }
                }, 2000);
            }
            pluginHandler.pkgmanager.pkgInstallProgressRender();
        } catch (e) { console.log('pkgmanager install run begin failed: ' + e); }
    };

    // v2.9.0: RESUME — chiedi le run attive al server (alla apertura della
    // vista OS o dopo un refresh) e riprendi l'ultima non completata.
    obj.pkgInstallStateRequest = function () {
        try { meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'instprogstate' }); } catch (e9) { }
    };

    obj.pkgInstallState = function (server, message) {
        try {
            // v2.10.0: SEMPLIFICATO — niente piu' resume di run lato client
            // (creava righe fantasma): qui si cache-sa soltanto il REGISTRO
            // delle macchine da tenere d'occhio (source of truth: server) e
            // si ridisegna. Le righe live arrivano solo dalle run avviate in
            // QUESTA pagina (poll per rid).
            if ((message != null) && Array.isArray(message.watch)) {
                window.pkgmanagerWatch = message.watch.slice(0);
            }
            pluginHandler.pkgmanager.pkgInstallProgressRender();
        } catch (eS) { console.log('pkgmanager install state failed: ' + eS); }
    };

    // v2.11.1: PREFERENZA DI MAURO — niente ri-scansioni automatiche
    // («la premo io il tasto, basta che funzioni»): a fine run (TUTTE le
    // macchine completate) si ricorda SOLO di premere «Scansiona macchine»
    // per il verdetto fresco. Il flusso manuale e' gia' completo: il poll
    // della scansione ricalcola il piano man mano che le macchine
    // rispondono (v2.6.2), il registro non-applicabili (v2.11.0) copre i KB
    // che wusa rifiuta, e il piano che arriva ridisegna verdetto e righe.
    // L'auto-rescan one-shot di v2.11.0 e' stato tolto.
    obj.pkgInstallRunCompleted = function (rid) {
        try {
            var rV = ((rid != null) && (window.pkgmanagerInstallRuns != null)) ? window.pkgmanagerInstallRuns[rid] : null;
            var n = ((rV != null) && (rV.machs != null)) ? Object.keys(rV.machs).length : 0;
            pluginHandler.pkgmanager.pkgMsg('Run di installazione completata' + ((n > 0) ? (' su tutte le ' + n + ' macchina/e') : '') + ' — premi «Scansiona macchine» per aggiornare il verdetto (Aggiornata/Non Aggiornata) e le righe dei pacchetti.');
        } catch (e9) { console.log('pkgmanager run-completed failed: ' + e9); }
    };

    // v2.7.0: risposte del poll instprog dal server (method pkgInstallProg).
    // Le righe di avanzamento (hostname m -> macchina per nome) si accodano
    // a mm.live e marcano l'attivita' (mm.lastAt) + il done (marker via ping).
    obj.pkgInstallProg = function (server, message) {
        try {
            var run = ((window.pkgmanagerInstallRuns != null) && (message != null) && (message.rid != null)) ? window.pkgmanagerInstallRuns[message.rid] : null; // v2.9.3: route MULTI-RUN per rid
            if (run == null) { return; }
            var machs = ((message.machs != null) && (typeof message.machs == 'object')) ? message.machs : {};
            for (var mk in machs) {
                var mm = null;
                for (var nidP in run.machs) {
                    var nmP = String(run.machs[nidP].name).toLowerCase();
                    var mkP = String(mk).toLowerCase();
                    if ((nmP == mkP) || (nmP.indexOf(mkP) == 0) || (mkP.indexOf(nmP) == 0)) { mm = run.machs[nidP]; break; }
                }
                if ((mm == null) && (Object.keys(run.machs).length == 1)) { for (var nid1 in run.machs) { mm = run.machs[nid1]; } }
                if (mm == null) { continue; }
                var arr = ((machs[mk].lines != null) && Array.isArray(machs[mk].lines)) ? machs[mk].lines : [];
                for (var ai = 0; ai < arr.length; ai++) {
                    mm.live.push(String(arr[ai]));
                    if (String(arr[ai]).indexOf('__pkgmInstallDone') >= 0) { mm.done = true; }
                }
                if (arr.length > 0) { mm.lastAt = Date.now(); }
                if (machs[mk].seq != null) { run.since[mk] = machs[mk].seq; }
            }
            if (Object.keys(machs).length > 0) { pluginHandler.pkgmanager.pkgInstallProgressRender(); }
        } catch (e) { }
    };

    obj.pkgInstallProgressRender = function () {
        try {
            var el = document.getElementById('pkgmanagerOsSummary');
            if (el == null) return;
            // v2.10.0: REGISTRO «MACCHINE DA TENERE D'OCCHIO» (richiesta di
            // Mauro): una voce per macchina, scritta quando PARTE l'aggiornamento
            // (data/ora), cancellata quando TERMINA o quando la macchina risulta
            // AGGIORNATA nel piano. Le righe live (⏳✓✗) si mostrano SOLO per le
            // run avviate in QUESTA pagina; il registro (server) copre il resto
            // (riavvii, altre pagine). Niente piu' run fantasma, niente
            // ri-scansioni automatiche.
            var watch = ((window.pkgmanagerWatch != null) && Array.isArray(window.pkgmanagerWatch)) ? window.pkgmanagerWatch : [];
            var runs = ((window.pkgmanagerInstallRuns != null) && (typeof window.pkgmanagerInstallRuns == 'object')) ? window.pkgmanagerInstallRuns : {};
            var x2 = '';
            var nShow = 0;
            var seen = {};
            // v2.38.0: SCHEDA «STATO» — feedback REALE dalle macchine (richiesta
            // Mauro): la scansione WUA detached reporta per macchina la fase VIVA
            // letta dal file di stato sulla macchina (download con via/percentuale,
            // ricerca con tetto, verdetto); le installazioni mostrano l'eta' del
            // loro ultimo segnale reale invece del solo timer.
            var viaTxt = { microsoft: 'Microsoft URL diretto', lan: 'server HTTP del plugin', store: 'copia pkgstore', cache: 'cache locale' };
            var wuS = window.pkgmanagerWuScan;
            if ((wuS != null) && (wuS.machs != null)) {
                for (var nidS in wuS.machs) {
                    var mS = wuS.machs[nidS];
                    if (mS == null) { continue; }
                    nShow++;
                    var lineS = '', colS = '#888';
                    var viaS = (mS.via != null) ? (viaTxt[mS.via] || mS.via) : null;
                    if (mS.done === true) {
                        if (mS.err != null) { lineS = '<span style="color:#d00">\u2717 ' + EscapeHtml(mS.err) + '</span>'; colS = '#d00'; }
                        else if (mS.missing != null) { lineS = '<span style="color:#080">\u2713 completata: ' + mS.missing.length + ' aggiornamenti mancanti' + ((viaS != null) ? (' (cab: ' + EscapeHtml(viaS) + ')') : '') + '</span>'; colS = '#080'; }
                        else { lineS = '<span style="color:#080">completata</span>'; colS = '#080'; }
                    } else if (mS.phase === 'download') {
                        lineS = '<span style="color:#a60">\u23F3 download cab' + ((viaS != null) ? (' — via ' + EscapeHtml(viaS)) : '') + ((mS.pct != null) ? (' — ' + mS.pct + '%') : '') + '</span>';
                    } else if (mS.phase === 'search') {
                        lineS = '<span style="color:#a60">\u23F3 ricerca WUA in corso (tetto 25 min)</span>';
                    } else if (mS.phase === 'worker') {
                        lineS = '<span style="color:#a60">\u23F3 worker avviato, attendo il primo stato dalla macchina</span>';
                    } else if (mS.phase === 'launcher') {
                        lineS = '<span style="color:#a60">\u23F3 lanciatore inviato</span>';
                    } else if (mS.phase === 'queued') {
                        lineS = '<span style="color:#888">in coda (lotto successivo)</span>';
                    }
                    var ageS = (mS.lastAt != null) ? Math.round((Date.now() - mS.lastAt) / 1000) : null;
                    x2 += '<div style="padding:3px 0;border-bottom:1px solid #f2f2f2"><b>' + EscapeHtml(mS.name || nidS) + '</b> <span style="color:#888;font-size:11px">· scansione WUA</span> — ' + lineS + ((ageS != null) ? (' <span style="color:#888;font-size:11px">· ultima risposta ' + ageS + 's fa</span>') : '') + '</div>';
                }
            }
            for (var wi = 0; wi < watch.length; wi++) {
                var w = watch[wi];
                if ((w == null) || (w.nid == null)) { continue; }
                seen[w.nid] = 1;
                var modeR = ((w.mode != null) ? String(w.mode) : null);
                var mm = null;
                if (runs[String(w.rid || '')] != null) { mm = ((runs[String(w.rid || '')].machs != null) ? runs[String(w.rid || '')].machs[w.nid] : null); }
                var src = ((mm != null) && (mm.lines != null) && (mm.lines.length > 0)) ? mm.lines : (((mm != null) && Array.isArray(mm.live)) ? mm.live : []); // v2.18.0: mm.live puo' mancare (run riprese dal disco) — prima il render crashava in silenzio
                var chunk = src.join('\n');
                var doneW = ((mm != null) && (mm.done === true));
                nShow++;
                var idleS = Math.round((Date.now() - (w.started || Date.now())) / 1000);
                var ageA = ((mm != null) && (mm.lastAt != null)) ? Math.round((Date.now() - mm.lastAt) / 1000) : null; // v2.38.0: età dell'ultimo segnale REALE dalla macchina
                var stato = ((doneW) ? '<span style="color:#080">completata</span>' : ('<span style="color:#a60">in corso…</span>' + ((ageA != null) ? (' <span style="color:#888;font-size:11px">· ultima risposta ' + ageA + 's fa</span>') : (' <span style="color:#888;font-size:11px">da ' + Math.floor(idleS / 60) + 'm ' + (idleS % 60) + 's</span>'))));
                // v2.18.0: NESSUN SEGNALE + CHIUSURA MANUALE — le run partite ma
                // senza NESSUN ping da 10+ minuti (rifiutate dall'agente, macchina
                // spenta) non devono restare «in corso» per sempre: il badge lo
                // dice e il tasto «chiudi» libera la macchina SUBITO.
                var noSignal = ((!doneW) && (chunk == '') && (idleS > 600));
                if (noSignal) { stato += ' <span style="color:#d00;font-size:11px;font-weight:bold">NESSUN SEGNALE dalla macchina da ' + Math.floor(idleS / 60) + 'm — la runcommand è stata rifiutata (bella vista: nessun utente loggato?) o la macchina non risponde.</span>'; }
                if (!doneW) { stato += ' <a href=# data-nid="' + EscapeHtml(w.nid) + '" title="Libera SUBITO questa macchina dal registro: la run viene marcata chiusa" onclick="pluginHandler.pkgmanager.pkgWatchClose(this);return false" style="font-size:11px">chiudi</a>'; }
                x2 += '<div style="padding:3px 0;border-bottom:1px solid #f2f2f2"><b>' + EscapeHtml(w.name || w.nid) + '</b> <span style="color:#888;font-size:11px">· avviata alle ' + new Date(w.started || Date.now()).toLocaleTimeString() + ' (' + EscapeHtml(w.kind || '?') + ')</span> — ' + stato;
                if (chunk != '') {
                    var kbLines = [];
                    var ls = chunk.split(/\r?\n/);
                    var byFile = {};
                    for (var k2 = 0; k2 < ls.length; k2++) {
                        var t2 = ls[k2].trim();
                        var mf2 = /^([^:\r\n]+\.(?:msu|deb)):/i.exec(t2);
                        if (mf2 != null) { byFile[mf2[1].toLowerCase()] = t2; }
                    }
                    for (var k = 0; k < ls.length; k++) {
                        var t = ls[k].trim();
                        var wasPhase = false;
                        if (t.indexOf('__pkgmPhase: ') === 0) { t = t.slice(13); wasPhase = true; }
                        var mf1 = /^([^:\r\n]+\.(?:msu|deb)):/i.exec(t);
                        if (mf1 != null) {
                            var lastF = byFile[mf1[1].toLowerCase()];
                            if (lastF !== t) { continue; }
                        }
                        if ((modeR == 'wua') && (/__pkgmWua/.test(t) || /^(REBOOT|NESSUN AGGIORNAMENTO)/.test(t) || /^(.+): (in coda|SALTATO)/.test(t) || /^(.+: )?(OK|ERR)/.test(t))) { t = t.replace('__pkgmWuaSearch: ', '').replace('__pkgmWuaFound:', 'Aggiornamenti applicabili: ').replace('__pkgmWuaDownloaded:', 'Download completato (codice '); t = t.replace(/__pkgmWuaDownloaded:([0-9]+)/, function (m, c1) { return 'Download completato (codice ' + c1 + (c1 == '2' ? ' = OK' : (c1 == '4' ? ' = FALLITO' : '')) + ')'; }); }
                        if ((modeR == 'wua') && (t == '__pkgmInstallDone')) { continue; }
                        if ((modeR == 'wua') || wasPhase || /\.(msu|deb):/i.test(t) || (t.indexOf('SCRIPT-ERR:') === 0)) { // v2.26.0: gli errori di script morto sono SEMPRE visibili
                            var icon = '•';
                            if (modeR == 'wua') { if (/SALTATO/.test(t)) { icon = '<span style="color:#888">−</span>'; } else if (/REBOOT: RICHIESTO/.test(t)) { icon = '<span style="color:#a60">↻ RIAVVIO</span>'; } else if (/: OK/.test(t)) { icon = '<span style="color:#080">✓</span>'; } else if (/: ERR/.test(t)) { icon = '<span style="color:#d00">✗</span>'; } else if (/in coda/.test(t)) { icon = '•'; } }
                            if (t.indexOf('download in corso') >= 0) { icon = '<span style="color:#a60">⏳</span>'; }
                            else if (t.indexOf('installazione in corso') >= 0) { icon = '<span style="color:#a60">⏳</span>'; }
                            else if (t.indexOf('RIAVVIO') >= 0) { icon = '<span style="color:#a60">↻ RIAVVIO</span>'; }
                            else if (t.indexOf('ERR') >= 0) { icon = '<span style="color:#d00">✗</span>'; }
                            else if (t.indexOf('gia installato') >= 0) { icon = '<span style="color:#888">=</span>'; }
                            else if (t.indexOf(': OK') >= 0) { icon = '<span style="color:#080">✓</span>'; }
                            kbLines.push(icon + ' ' + EscapeHtml(t));
                        }
                    }
                    if (kbLines.length > 0) { x2 += '<div style="font-size:11px;margin-top:2px">' + kbLines.join('<br>') + '</div>'; }
                }
                x2 += '</div>';
            }
            for (var ridL in runs) {
                var rL = runs[ridL];
                if ((rL == null) || (rL.machs == null)) { continue; }
                for (var nidL in rL.machs) {
                    if (seen[nidL] == 1) { continue; }
                    var mmL = rL.machs[nidL];
                    var modeR = ((rL.mode != null) ? String(rL.mode) : null);
                    var src = ((mmL.lines != null) && (mmL.lines.length > 0)) ? mmL.lines : mmL.live;
                    var chunk = src.join('\n');
                    var doneW = (mmL.done === true);
                    nShow++;
                    var idleS2 = Math.round((Date.now() - (rL.started || Date.now())) / 1000);
                    var ageA2 = ((mmL != null) && (mmL.lastAt != null)) ? Math.round((Date.now() - mmL.lastAt) / 1000) : null; // v2.38.0
                    var stato = ((doneW) ? '<span style="color:#080">completata</span>' : ('<span style="color:#a60">in corso…</span>' + ((ageA2 != null) ? (' <span style="color:#888;font-size:11px">· ultima risposta ' + ageA2 + 's fa</span>') : (' <span style="color:#888;font-size:11px">da ' + Math.floor(idleS2 / 60) + 'm ' + (idleS2 % 60) + 's</span>'))));
                    x2 += '<div style="padding:3px 0;border-bottom:1px solid #f2f2f2"><b>' + EscapeHtml(mmL.name || nidL) + '</b> <span style="color:#888;font-size:11px">· avviata alle ' + new Date(rL.started || Date.now()).toLocaleTimeString() + ' (' + EscapeHtml(rL.kind || '?') + ')</span> — ' + stato;
                if (chunk != '') {
                    var kbLines = []; // run locale non (ancora) nel registro
                    var ls = chunk.split(/\r?\n/);
                    var byFile = {};
                    for (var k2 = 0; k2 < ls.length; k2++) {
                        var t2 = ls[k2].trim();
                        var mf2 = /^([^:\r\n]+\.(?:msu|deb)):/i.exec(t2);
                        if (mf2 != null) { byFile[mf2[1].toLowerCase()] = t2; }
                    }
                    for (var k = 0; k < ls.length; k++) {
                        var t = ls[k].trim();
                        var wasPhase = false;
                        if (t.indexOf('__pkgmPhase: ') === 0) { t = t.slice(13); wasPhase = true; }
                        var mf1 = /^([^:\r\n]+\.(?:msu|deb)):/i.exec(t);
                        if (mf1 != null) {
                            var lastF = byFile[mf1[1].toLowerCase()];
                            if (lastF !== t) { continue; }
                        }
                        if ((modeR == 'wua') && (/__pkgmWua/.test(t) || /^(REBOOT|NESSUN AGGIORNAMENTO)/.test(t) || /^(.+): (in coda|SALTATO)/.test(t) || /^(.+: )?(OK|ERR)/.test(t))) { t = t.replace('__pkgmWuaSearch: ', '').replace('__pkgmWuaFound:', 'Aggiornamenti applicabili: ').replace('__pkgmWuaDownloaded:', 'Download completato (codice '); t = t.replace(/__pkgmWuaDownloaded:([0-9]+)/, function (m, c1) { return 'Download completato (codice ' + c1 + (c1 == '2' ? ' = OK' : (c1 == '4' ? ' = FALLITO' : '')) + ')'; }); }
                        if ((modeR == 'wua') && (t == '__pkgmInstallDone')) { continue; }
                        if ((modeR == 'wua') || wasPhase || /\.(msu|deb):/i.test(t) || (t.indexOf('SCRIPT-ERR:') === 0)) { // v2.26.0: gli errori di script morto sono SEMPRE visibili
                            var icon = '•';
                            if (modeR == 'wua') { if (/SALTATO/.test(t)) { icon = '<span style="color:#888">−</span>'; } else if (/REBOOT: RICHIESTO/.test(t)) { icon = '<span style="color:#a60">↻ RIAVVIO</span>'; } else if (/: OK/.test(t)) { icon = '<span style="color:#080">✓</span>'; } else if (/: ERR/.test(t)) { icon = '<span style="color:#d00">✗</span>'; } else if (/in coda/.test(t)) { icon = '•'; } }
                            if (t.indexOf('download in corso') >= 0) { icon = '<span style="color:#a60">⏳</span>'; }
                            else if (t.indexOf('installazione in corso') >= 0) { icon = '<span style="color:#a60">⏳</span>'; }
                            else if (t.indexOf('RIAVVIO') >= 0) { icon = '<span style="color:#a60">↻ RIAVVIO</span>'; }
                            else if (t.indexOf('ERR') >= 0) { icon = '<span style="color:#d00">✗</span>'; }
                            else if (t.indexOf('gia installato') >= 0) { icon = '<span style="color:#888">=</span>'; }
                            else if (t.indexOf(': OK') >= 0) { icon = '<span style="color:#080">✓</span>'; }
                            kbLines.push(icon + ' ' + EscapeHtml(t));
                        }
                    }
                    if (kbLines.length > 0) { x2 += '<div style="font-size:11px;margin-top:2px">' + kbLines.join('<br>') + '</div>'; }
                }
                    x2 += '</div>';
                }
            }
            el.innerHTML = ((nShow == 0)
                ? '<div style="color:#888">Registro vuoto: nessuna macchina sotto aggiornamento. Le installazioni avviate compaiono qui con data/ora e spariscono quando terminano o quando la macchina risulta aggiornata.</div>'
                : ('<div style="margin-bottom:4px;font-weight:bold">Macchine da tenere d\'occhio (' + nShow + ') — <a href=# onclick="pluginHandler.pkgmanager.pkgWatchCloseAll();return false" title="Chiude e libera TUTTE le voci del registro: nessuna run resta in corso" style="font-size:11px">chiudi tutte</a></div>' + x2));
        } catch (e) { console.log('pkgmanager install progress render failed: ' + e); }
    };

    // v2.5.0: il «Riassunto mancanti» in fondo e' stato RIMOSSO (richiesta
    // Mauro: le informazioni sono gia' in «Pacchetti rilevati»): questa
    // funzione ora si limita a rinfrescare il pannello di avanzamento
    // installazione. L'avviso dpkg e' nel pannello Macchine.
    obj.pkgOsSummaryRender = function () {
        // v2.5.0: solo refresh del pannello avanzamento installazione
        try { pluginHandler.pkgmanager.pkgInstallProgressRender(); } catch (e) { }
    };
    // v2.2.1: RIQUADRO MACCHINE — elenco macchine della scansione con
    // OS/codename, numero mancanti e stato dpkg.
    // v2.38.3: SEED DELLE MACCHINE CONNESSE (richiesta Mauro: «la scheda
    // Macchine scansionate non si deve piu' popolare dopo la pressione del
    // tasto scansiona macchine, le macchine connesse a meshcentral sono gia'
    // tutte potenziali macchine da aggiornare... il sistema operativo la
    // versione e il resto e' una informazione che gia' meshcentral ha, basta
    // solo prenderla e farla nostra»). VERIFICATO: la famiglia OS (win/mac/
    // linux) la da' pkgTargetOs su dati del nodo (agent.id + os_title/os)
    // senza alcuna scansione; la stringa OS (es. «Microsoft Windows 10 Pro
    // for Workstations») e' gia' nel nodo. Le macchine cosi' seminate entrano
    // nella scheda con stato «da scansionare»: la scansione DEEP porta build/
    // release Windows e inventario Linux (quello MeshCentral NON ce l'ha) e
    // i suoi risultati SOVRASCRIVONO il seed. Le macchine seminate non
    // entrano nel piano (pkgOsPlanRequest salta got!==true).
    obj.pkgOsMachinesSeed = function () {
        try {
            if (window.pkgmanagerOsScan == null) { window.pkgmanagerOsScan = { machs: {}, running: false, done: false, seeded: true }; }
            var run = window.pkgmanagerOsScan;
            if ((run.machs == null) || (run.running === true)) { return; } // durante una scansione VERA il seed non tocca niente
            var N = null; try { N = ((typeof nodes != 'undefined') && (nodes != null)) ? nodes : null; } catch (eN) { }
            if (N == null) { return; }
            var added = 0;
            for (var i = 0; i < N.length; i++) {
                var n = N[i];
                if ((n == null) || (n._id == null)) { continue; }
                if ((typeof n.conn == 'number') && ((n.conn & 1) == 0)) { continue; } // solo ONLINE
                if (run.machs[n._id] != null) { continue; } // risultato di scansione vince
                var osT = '';
                try { osT = String((n.os_title != null) ? n.os_title : ((n.os != null) ? n.os : '')).trim(); } catch (eT) { }
                run.machs[n._id] = { name: (n.name || n._id), os: pluginHandler.pkgmanager.pkgTargetOs(n), info: [osT], got: false, meshOnly: true };
                added++;
            }
            return added;
        } catch (eSd) { }
    };

    obj.pkgOsMachinesRender = function () {
        try {
            var el = document.getElementById('pkgmanagerOsMachines');
            if (el == null) return;
            pluginHandler.pkgmanager.pkgOsMachinesSeed(); // v2.38.3: le macchine CONNESSE si vedono SUBITO (MeshCentral le sa gia'), senza premere niente
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { el.innerHTML = '<div style="color:#888">Nessuna macchina connessa.</div>'; return; }
            var x = '<div style="padding:2px 0 4px 0">Selezionate: <b id="pkgmanagerOsMachSelCount">0</b> — <a href=# onclick="pluginHandler.pkgmanager.pkgOsMachSelAll(true);return false">tutte</a> / <a href=# onclick="pluginHandler.pkgmanager.pkgOsMachSelAll(false);return false">nessuna</a></div>';
            // v2.5.0: avviso dpkg incoerente (prima era nel riassunto in fondo)
            try {
                var audN = 0;
                for (var nidA in run.machs) { var mmA = run.machs[nidA]; if ((mmA.audit != null) && (mmA.audit.length > 0)) { audN++; } }
                if (audN > 0) { x += '<div style="color:#b60;font-size:12px;padding:2px 0">⚠ ' + audN + ' macchina/e con dpkg incoerente (vedi nota nella riga)</div>'; }
            } catch (eA) { }
            // v2.10.1: SOLO le macchine del GRUPPO SELEZIONATO (cambia il
            // selettore -> cambiano macchine e conteggi; le altre tornano
            // cambiando gruppo — niente piu' tutto mischiato).
            var machsSel = pluginHandler.pkgmanager.pkgOsMachsOfSel();
            var n = 0;
            for (var nid in machsSel) {
                var mm = run.machs[nid];
                n++;
                var info = (mm.info != null) ? mm.info : [];
                var osLabel = EscapeHtml(mm.os || '?');
                if (mm.meshOnly === true) { osLabel = EscapeHtml(((info != null) && (info.length > 0) && (info[0] != null) && (info[0] != '')) ? info[0] : (mm.os || 'sistema non riconosciuto')); } // v2.38.3: la stringa OS di MeshCentral
                else if (mm.os == 'linux') { osLabel = ((info[0] || 'Linux') + ' ' + (info[1] || '') + ' (' + (info[2] || '?') + ')'); }
                else if (((mm.os == 'windows') || (mm.os == 'macos')) && ((info != null) && (info.length > 1) && (info[1] != null) && (info[1] != ''))) { osLabel += ' ' + info[1]; } // v2.2.3: versione OS nella riga
                var audit = ((mm.audit != null) && (mm.audit.length > 0)) ? ' <span style="color:#a60" title="' + EscapeHtml(mm.audit.join('; ')) + '">⚠ dpkg</span>' : '';
                // v2.6.0: stato aggiornamento PER MACCHINA dal piano — le voci
                // di inventario non sono piu' mostrate (stanno in «Pacchetti
                // rilevati»): Aggiornata (verde) / Non Aggiornata (rosso) +
                // conteggi pacchetti disponibili (in store) / mancanti.
                var mu = null; var gLbl = null; var nGroups = 0; var mNa = null; // v2.15.0: mNa = marca non-applicabili
                try {
                    var planM = window.pkgmanagerOsPlan;
                    if ((planM != null) && (planM.groups != null)) {
                        nGroups = Object.keys(planM.groups).length;
                        for (var gkM in planM.groups) {
                            var gM = planM.groups[gkM];
                            if ((gM != null) && (gM.machines != null) && (gM.machines[nid] != null)) { if ((gM.machUpd != null) && (gM.machUpd[nid] != null)) { mu = gM.machUpd[nid]; } if ((gM.machNa != null) && (gM.machNa[nid] != null)) { mNa = gM.machNa[nid]; } gLbl = ((gM.distro || '') + ((gM.os == 'linux') ? (' ' + (gM.ver || '') + ((gM.codename != null) ? (' (' + gM.codename + ')') : '')) : '')); break; }
                        }
                    }
                } catch (eM) { }
                var stato;
                if (mu != null) { stato = ((mu.missing == 0) ? '<span style="color:#080;font-weight:bold">Aggiornata</span>' : '<span style="color:#d00;font-weight:bold">Non Aggiornata</span>'); }
                else if (mm.meshOnly === true) { stato = '<span style="color:#888">da scansionare — «Scansiona macchine» porta build/inventario</span>'; } // v2.38.3
                else { stato = ((mm.got == true) ? '<span style="color:#888">piano in calcolo…</span>' : '<span style="color:#888">in attesa…</span>'); }
                var tail = '';
                if (mm.wuMissing != null) { tail += '<div style="color:#080;font-size:11px">WUA offline: ' + ((mm.wuErr != null) ? ('errore — ' + EscapeHtml(String(mm.wuErr).slice(0, 80))) : (mm.wuMissing.length + ' mancanti')) + ((mm.wuVia != null) ? (' — via ' + EscapeHtml(({ microsoft: 'Microsoft URL diretto', lan: 'server HTTP del plugin', store: 'copia pkgstore', cache: 'cache locale' })[mm.wuVia] || mm.wuVia)) : '') + '</div>'; } // v2.36.0: verdetto WUA offline (wsusscn2.cab); v2.38.0: via usata
                if (mu != null) {
                    if (mu.avail > 0) { tail += '<div style="color:#080;font-size:11px">' + mu.avail + ' pacchett' + ((mu.avail == 1) ? 'o disponibile' : 'i disponibili') + '</div>'; }
                    var miss2 = mu.missing - mu.avail;
                    if (miss2 > 0) { tail += '<div style="color:#d00;font-size:11px">' + miss2 + ' pacchett' + ((miss2 == 1) ? 'o mancante' : 'i mancanti') + '</div>'; }
                    // v2.15.0: MARCA «aggiornata» — la macchina a fine vita non
                    // ricevera' piu' gli aggiornamenti elencati dal catalogo:
                    // la marca li registra come non-applicabili PER LEI e la
                    // riga smette di essere «mancante» (toglibile).
                    if (mu.missing > 0) { tail += '<div style="margin-top:2px;font-size:11px"><a href=# data-mid="' + EscapeHtml(nid) + '" title="La macchina non riceve piu\' aggiornamenti via Windows Update (fine vita): la marco come aggiornata — questi pacchetti non le saranno piu\' richiesti. Annullabile col tasto «Togli marca»." onclick="pluginHandler.pkgmanager.pkgOsMachMark(this);return false">Segna aggiornata</a></div>'; }
                    if (mNa != null) { tail += '<div style="margin-top:2px;font-size:11px;color:#888">marcata (fine vita) — <a href=# data-mid="' + EscapeHtml(nid) + '" title="Toglie la marca: al prossimo rescan gli aggiornamenti del catalogo tornano mancanti." onclick="pluginHandler.pkgmanager.pkgOsMachUnmark(this);return false">Togli marca</a></div>'; }
                }
                // v2.2.14: checkbox di SELEZIONE per l'installazione — default
                // NON spuntata: si aggiornano solo le macchine scelte a mano
                // (gruppo ristretto prima del rollout).
                if (window.pkgmanagerOsMachSel == null) { window.pkgmanagerOsMachSel = {}; }
                var on = (window.pkgmanagerOsMachSel[nid] === true);
                x += '<div style="padding:2px 0;border-bottom:1px solid #f2f2f2"><label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type=checkbox data-mid="' + EscapeHtml(nid) + '"' + (on ? ' checked' : '') + ' onchange="pluginHandler.pkgmanager.pkgOsMachToggle(this)"><span style="flex:1"><b>' + EscapeHtml(mm.name || nid) + '</b> <span style="color:#888">· ' + osLabel + '</span>' + (((gLbl != null) && (gLbl != '') && (nGroups > 1)) ? (' <span style="color:#bbb;font-size:11px">[gruppo: ' + EscapeHtml(gLbl) + ']</span>') : '') + audit + '<br>' + stato + '</span><span style="text-align:right;white-space:nowrap">' + tail + '</span></label></div>';
            }
            if (n == 0) { x = '<div style="color:#888">Nessuna macchina nella scansione.</div>'; }
            el.innerHTML = x;
            var msum2 = document.getElementById('pkgmanagerOsMachinesSummary');
            if (msum2 != null) {
                var t2 = 0, g2 = 0, have2 = 0;
                var planS = window.pkgmanagerOsPlan;
                for (var nm2 in machsSel) {
                    t2++;
                    var updS = null;
                    try {
                        if ((planS != null) && (planS.groups != null)) {
                            for (var gkS in planS.groups) { var gS = planS.groups[gkS]; if ((gS != null) && (gS.machines != null) && (gS.machines[nm2] != null)) { if ((gS.machUpd != null) && (gS.machUpd[nm2] != null)) { updS = gS.machUpd[nm2]; } break; } }
                        }
                    } catch (eS2) { }
                    if (updS != null) { have2++; if (updS.missing == 0) { g2++; } }
                }
                msum2.innerText = ((have2 > 0) ? ('(' + g2 + '/' + have2 + ' aggiornate' + ((have2 < t2) ? (' — ' + (t2 - have2) + ' in calcolo') : '') + ')') : '(' + t2 + ' macchine)');
            }
            try { pluginHandler.pkgmanager.pkgOsSummaryRender(); } catch (e5) { } // v2.2.6
            pluginHandler.pkgmanager.pkgOsMachCountRefresh(); // v2.2.14
        } catch (e) { }
    };

    // v2.15.0: MARCA «aggiornata» per singola macchina (tasto nella riga
    // macchina). Raccoglie dal piano le righe target della macchina (KB del
    // catalogo + KB reale del file) e manda osmark eol; il server le scrive
    // nel registro non-applicabili. «Unmark» toglie la marca. Nessun
    // rescan automatico: l'avvio resta all'umano (regola Mauro).
    obj.pkgOsMachMark = function (el) {
        try {
            var nid = el.getAttribute('data-mid');
            var run = window.pkgmanagerOsScan;
            var plan = window.pkgmanagerOsPlan;
            if ((nid == null) || (run == null) || (run.machs == null) || (run.machs[nid] == null) || (plan == null) || (plan.groups == null)) { pluginHandler.pkgmanager.pkgMsg('Piano assente: fai prima «Scansiona macchine».'); return; }
            var name = String(run.machs[nid].name || nid);
            var kbs = []; var kbSeen = {};
            for (var gk in plan.groups) {
                var g = plan.groups[gk];
                if ((g == null) || (g.machines == null) || (g.machines[nid] == null) || (g.updates == null)) { continue; }
                for (var ui in g.updates) {
                    var u = g.updates[ui];
                    if ((u == null) || (u.fu === true) || (u.targets == null) || (u.targets[nid] == null)) { continue; }
                    if (u.package != null) { var pk1 = String(u.package).toUpperCase(); if (kbSeen[pk1] == null) { kbSeen[pk1] = 1; kbs.push(pk1); } }
                    if (u.realKb != null) { var pk2 = String(u.realKb).toUpperCase(); if (kbSeen[pk2] == null) { kbSeen[pk2] = 1; kbs.push(pk2); } }
                }
            }
            if (kbs.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessun pacchetto mancante per questa macchina: niente da marcare.'); return; }
            var kbobj = {}; kbobj[nid] = kbs;
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osmark', mark: 'eol', machines: [{ id: nid, name: name }], kblist: kbobj });
            pluginHandler.pkgmanager.pkgMsg('Marco «aggiornata» ' + name + ' (' + kbs.length + ' pacchetti nel registro «non-applicabili»)…');
        } catch (eMkC) { console.log('pkgmanager osmark failed: ' + eMkC); }
    };
    obj.pkgOsMachUnmark = function (el) {
        try {
            var nid = el.getAttribute('data-mid');
            var run = window.pkgmanagerOsScan;
            if ((nid == null) || (run == null) || (run.machs == null) || (run.machs[nid] == null)) { return; }
            var name = String(run.machs[nid].name || nid);
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osmark', mark: 'clear', machines: [{ id: nid, name: name }] });
        } catch (eMkU) { console.log('pkgmanager osunmark failed: ' + eMkU); }
    };

    // v2.7.1: gruppo delle macchine SPUNTATE — l'installazione lavora sul
    // gruppo selezionato nel dropdown «Sistema operativo» (default: il
    // primo): se le macchine spuntate stanno in un ALTRO gruppo il vecchio
    // flusso diceva «nessuna macchina selezionata» e non faceva NIENTE.
    // Questa funzione trova il gruppo che contiene le spuntate (quello con
    // piu' spuntate se spanning) e le eventuali escluse (altri gruppi).
    obj.pkgOsMachGroupFor = function () {
        try {
            var run = window.pkgmanagerOsScan;
            var plan = window.pkgmanagerOsPlan;
            if ((run == null) || (plan == null) || (plan.groups == null)) { return null; }
            var msel = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var checked = [];
            for (var nidC in run.machs) { if (msel[nidC] === true) { checked.push(nidC); } }
            if (checked.length == 0) { return null; }
            var counts = {}, best = null, bestN = 0;
            for (var gi = 0; gi < checked.length; gi++) {
                var nidG = checked[gi];
                for (var gkG in plan.groups) {
                    var gG = plan.groups[gkG];
                    if ((gG != null) && (gG.machines != null) && (gG.machines[nidG] != null)) {
                        counts[gkG] = ((counts[gkG] != null) ? (counts[gkG] + 1) : 1);
                        if ((best == null) || (counts[gkG] > bestN)) { best = gkG; bestN = counts[gkG]; }
                        break;
                    }
                }
            }
            if (best == null) { return null; }
            var out = [];
            for (var oi = 0; oi < checked.length; oi++) {
                var gO = plan.groups[best];
                if ((gO != null) && (gO.machines != null) && (gO.machines[checked[oi]] == null)) { out.push(String((run.machs[checked[oi]] != null) ? (run.machs[checked[oi]].name || checked[oi]) : checked[oi])); }
            }
            return { gk: best, count: bestN, out: out };
        } catch (e) { return null; }
    };

    // v2.10.1: macchine del gruppo SELEZIONATO nel dropdown — «Macchine
    // scansionate» filtra per gruppo (richiesta di Mauro: «quando seleziono
    // il sistema operativo cambino anche macchine e pacchetti — non tutto
    // mischiato»).
    obj.pkgOsMachsOfSel = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            var run = window.pkgmanagerOsScan;
            var sel = ((window.pkgmanagerOsPlanSel != null) && (plan != null) && (plan.groups != null) && (plan.groups[window.pkgmanagerOsPlanSel] != null)) ? window.pkgmanagerOsPlanSel : (((plan != null) && (plan.groupKeys != null) && (plan.groupKeys.length > 0)) ? plan.groupKeys[0] : null);
            if (sel == null) { // v2.38.3: nessun piano/gruppo = tutte le macchine connesse (il seed le mette in run.machs)
                if ((run == null) || (run.machs == null)) { return {}; }
                return run.machs;
            }
            if ((run == null) || (run.machs == null)) { return {}; }
            var grp = plan.groups[sel];
            var out = {};
            if ((grp != null) && (grp.machines != null)) {
                for (var nid in grp.machines) { if (run.machs[nid] != null) { out[nid] = run.machs[nid]; } }
            }
            return out;
        } catch (e) { return {}; }
    };

    // v2.7.1: AUTO-COMMUTAZIONE del selettore gruppo sulle macchine spuntate.
    // Ritorna il gruppo (eventuale nuovo) su cui installare; null = nessuna
    // commutazione (le spuntate non sono in nessun gruppo del piano).
    obj.pkgOsMachGroupAutoSwitch = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            if (plan == null) { return null; }
            var autoS = pluginHandler.pkgmanager.pkgOsMachGroupFor();
            if ((autoS == null) || (autoS.gk == null) || (plan.groups[autoS.gk] == null)) { return null; }
            if (autoS.gk == window.pkgmanagerOsPlanSel) { return plan.groups[autoS.gk]; }
            var gL = plan.groups[autoS.gk];
            var labelL = ((gL.distro || '') + ' ' + (gL.ver || '') + ((gL.codename != null) ? (' (' + gL.codename + ')') : ''));
            window.pkgmanagerOsPlanSel = autoS.gk;
            try { var selEl2 = document.getElementById('pkgmanagerOsPlanSel'); if (selEl2 != null) { selEl2.value = autoS.gk; } } catch (eSel2) { }
            pluginHandler.pkgmanager.pkgMsg('Selettore «Sistema operativo» commutato su «' + labelL + '» — le macchine spuntate stanno in quel gruppo (il selettore era su un altro).');
            if ((autoS.out != null) && (autoS.out.length > 0)) { pluginHandler.pkgmanager.pkgMsg('⚠ Escluse da questa installazione (in altri gruppi): ' + autoS.out.join(', ') + ' — spuntale da sole e rilancia per quel gruppo.'); }
            try { pluginHandler.pkgmanager.pkgOsPlanRender(); } catch (eR2) { }
            return gL;
        } catch (e) { return null; }
    };

    // v2.2.14: SELEZIONE MACCHINE per l'installazione — stato globale per
    // nid, default NON spuntata. Install = solo le spuntate (e online).
    obj.pkgOsMachCountRefresh = function () {
        try {
            var el = document.getElementById('pkgmanagerOsMachSelCount');
            if (el == null) return;
            var cnt = 0;
            if (window.pkgmanagerOsMachSel != null) { for (var k in window.pkgmanagerOsMachSel) { if (window.pkgmanagerOsMachSel[k] === true) { cnt++; } } }
            el.innerText = String(cnt);
        } catch (e) { }
    };

    obj.pkgOsMachToggle = function (cb) {
        try {
            var nid = cb.getAttribute('data-mid');
            if (nid == null) return;
            if (window.pkgmanagerOsMachSel == null) { window.pkgmanagerOsMachSel = {}; }
            window.pkgmanagerOsMachSel[nid] = (cb.checked === true);
            pluginHandler.pkgmanager.pkgOsMachCountRefresh();
        } catch (e) { }
    };

    obj.pkgOsMachSelAll = function (on) {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { return; }
            if (window.pkgmanagerOsMachSel == null) { window.pkgmanagerOsMachSel = {}; }
            // v2.10.1: «tutte» = le macchine del gruppo SELEZIONATO; le altre
            // gruppi non vengono toccate da un selettore che non e' il loro
            var machsSel = pluginHandler.pkgmanager.pkgOsMachsOfSel();
            for (var nid in machsSel) { window.pkgmanagerOsMachSel[nid] = (on === true); }
            pluginHandler.pkgmanager.pkgOsMachinesRender();
        } catch (e) { }
    };

    // v2.2.1: RIQUADRO PACCHETTI — elenco univo dal piano (gia' deduplicato per
    // codename: stesso pacchetto su piu' macchine = UNA riga), con selezione
    // checkbox persistente in window.pkgmanagerOsSelPkg.
    obj.pkgOsPkgsRender = function () {
        try {
            var el = document.getElementById('pkgmanagerOsPkgs');
            if (el == null) return;
            var plan = window.pkgmanagerOsPlan;
            if ((plan == null) || (plan.groupKeys == null)) { el.innerHTML = '<div style="color:#888">Il piano si calcola al termine della scansione…</div>'; var s2 = document.getElementById('pkgmanagerOsPkgsSummary'); if (s2 != null) s2.innerText = ''; var a2 = document.getElementById('pkgmanagerOsPkgsActions'); if (a2 != null) a2.innerHTML = ''; return; }
            if (window.pkgmanagerOsSelPkg == null) { window.pkgmanagerOsSelPkg = {}; }
            var rows = [];
            var keys = plan.groupKeys;
            // v2.10.2: SOLO il gruppo SELEZIONATO nel menu «Sistema operativo»
            // — i pacchetti degli altri gruppi NON si mischiano (stesso scope
            // di «Macchine scansionate», v2.10.1). Default: primo gruppo.
            var selG = ((window.pkgmanagerOsPlanSel != null) && (keys.indexOf(window.pkgmanagerOsPlanSel) >= 0)) ? window.pkgmanagerOsPlanSel : keys[0];
            for (var gi = 0; gi < keys.length; gi++) {
                if (keys[gi] != selG) { continue; }
                var grp = plan.groups[keys[gi]];
                if ((grp == null) || (grp.updates == null) || (grp.updates.length == 0)) { continue; } // v2.2.5: anche windows
                var fuRows = []; // v2.12.0: righe UPGRADE separate (non sono .msu)
                for (var ui = 0; ui < grp.updates.length; ui++) {
                    var u = grp.updates[ui];
                    if (u.fu === true) { fuRows.push(u); continue; } // v2.12.0: box dedicato, mai checkbox download
                    rows.push({ key: grp.storeDirName + '/' + u.file, name: u.package, ver: u.version, code: ((grp.os == 'linux') ? grp.codename : ((grp.displayVer || grp.ver || grp.distro) + ' x64')), nmach: Object.keys(u.targets || {}).length, size: (u.size || 0), inStore: (u.inStore === true), title: u.title, storeState: (u.storeState || null), storeHave: (u.storeHave || null), storeExpect: (u.storeExpect || null) }); // v2.9.1: stato store con motivo
                }
            }
            window.pkgmanagerOsPkgsRows = rows;
            var sel = 0, totBytes = 0, selBytes = 0;
            var x = '';
            if (rows.length == 0) {
                // v2.2.4: "tutte aggiornate" era FALSO se ci sono macchine
                // windows/macos — il piano non deduce i mancanti non-Linux.
                var nonLinux = 0;
                var runS = window.pkgmanagerOsScan;
                if ((runS != null) && (runS.machs != null)) { for (var nidS in runS.machs) { var mmS = runS.machs[nidS]; if ((mmS.got == true) && (mmS.os != null) && (mmS.os != 'linux')) { nonLinux++; } } }
                if (nonLinux > 0) {
                    x = '<div style="color:#888">Nessun pacchetto Linux mancante. Per le ' + nonLinux + ' macchine Windows/macOS i mancanti non si deducono dal piano: usa «Esporta downloader…».</div>';
                } else {
                    x = '<div style="color:#888">Nessun pacchetto mancante: tutte le macchine sono aggiornate.</div>';
                }
            } else {
                x += '<div style="margin-bottom:4px"><input type=checkbox id="pkgmanagerOsPkgsAll" onchange="pluginHandler.pkgmanager.pkgOsPkgsSelAll(this.checked)"> <b>Seleziona tutte le mancanti</b></div>';
                x += '<table style="width:100%;border-collapse:collapse">';
                for (var ri = 0; ri < rows.length; ri++) {
                    var r = rows[ri];
                    var on = (window.pkgmanagerOsSelPkg[r.key] === true);
                    if (on) { sel++; selBytes += r.size; }
                    if (!r.inStore) { totBytes += r.size; }
                    x += '<tr><td style="padding:1px 4px"><input type=checkbox data-pkey="' + EscapeHtml(r.key) + '" ' + (r.inStore ? 'disabled ' : '') + (on ? 'checked' : '') + ' onchange="pluginHandler.pkgmanager.pkgOsPkgsToggle(this)"></td>';
                    x += '<td style="padding:1px 4px"><b>' + EscapeHtml(r.name) + '</b> ' + EscapeHtml(r.ver) + ((r.title != null) ? ' <span style="color:#666;font-size:11px">' + EscapeHtml(r.title) + '</span>' : '') + '</td>'; // v2.2.5: titolo catalogo per windows
                    x += '<td style="padding:1px 4px;color:#888">' + EscapeHtml(r.code) + '</td>';
                    x += '<td style="padding:1px 4px;text-align:right;color:#888">' + r.nmach + ' macch.</td>';
                    var storeCell;
                    if (r.inStore) { storeCell = '<span style="color:#080">✓ in store</span>'; }
                    else if (r.storeState == 'truncated') { storeCell = '<span style="color:#d00" title="File presente ma INCOMPLETO: ' + (r.storeHave || 0) + ' byte su ' + (r.storeExpect || 0) + ' attesi — il download era stato interrotto. «Scarica selezionati» lo rifinish.">✗ troncato ' + Math.round((r.storeHave || 0) / 1048576) + '/' + Math.round((r.storeExpect || 0) / 1048576) + ' MB</span>'; }
                    else if (r.storeState == 'stale') { storeCell = '<span style="color:#a60" title="File microscopico senza size attesa dal catalogo">⚠ dubbio</span>'; }
                    else { storeCell = '<span style="color:#d00" title="Non presente nello store del server. File atteso: ' + EscapeHtml(r.key) + ' («Scarica selezionati» lo scarica dal catalogo Microsoft, oppure mettilo tu in quel percorso con questo nome esatto).">✗ mancante ' + Math.round(r.size / 1048576) + ' MB</span>'; } // v2.10.3: nome file atteso visibile (auto-verifica)
                    x += '<td style="padding:1px 4px;text-align:right;color:#888">' + storeCell + '</td></tr>';
                }
                x += '</table>';
            }
            // v2.12.0: BOX UPGRADE DI SISTEMA (fu) — il salto di service pack
            // NON esiste come .msu in catalogo (KB5015684: «Catalog: No»): la
            // via offline e il feature update completo (media ISO), cioe'
            // quello che WSUS distribuisce con Classification «Upgrades».
            if (fuRows.length > 0) {
                x += '<div style="border:1px solid #777;border-radius:4px;margin-top:10px;padding:6px">';
                x += '<div style="margin-bottom:4px"><b>UPGRADE DI SISTEMA (offline)</b> — via ISO (feature update), NON .msu: in-place, app/dati/impostazioni restano, riavvio MANUALE. Indipendente dalla modalita online.</div>';
                for (var fq = 0; fq < fuRows.length; fq++) {
                    var f = fuRows[fq];
                    var fN = Object.keys(f.targets || {}).length;
                    x += '<div style="margin-bottom:2px"><b>→ Windows ' + EscapeHtml(String(f.version)) + '</b> — ' + fN + ' macch. target: <span style="color:#666;font-size:11px">' + EscapeHtml(String(f.title)) + '</span></div>';
                    if ((f.inStore === true) && (f.sha384 != null) && (f.file != null)) {
                        x += '<div style="margin-bottom:4px">ISO in store: <b>' + EscapeHtml(f.file) + '</b> (' + EscapeHtml(((f.isoDir != '') ? (f.isoDir + '/') : '') + f.file) + ', ' + Math.round((f.size || 0) / 1048576) + ' MB) <input type=button value="Installa upgrade offline (ISO)" onclick="pluginHandler.pkgmanager.pkgOsFuInstall()" title="Scarica l ISO sulla macchina spuntata e online, monta (Mount-DiskImage) e lancia setup.exe /auto upgrade /quiet /noreboot /eula accept — airgap, niente Windows Update. Riavvio MANUALE, poi «Scansiona macchine» per il nuovo verdetto"></div>';
                    } else {
                        if (f.isoHint != null) { x += '<div style="color:#d00;margin-bottom:4px">⚠ DIAGNOSI: in <b>store/</b> ci sono file .iso ma NESSUNO matcha la firma «win10» (o «w10»): ' + EscapeHtml(String(f.isoHint)) + ' — <b>rinominalo</b> con «win10» nel nome (es. <b>win10.iso</b>), oppure dimmi il nome esatto e lo aggiungo.</div>'; }
                        x += '<div style="color:#a60;margin-bottom:4px">⚠ ISO assente dallo store: scarica la ISO MULTIEDIZIONE ufficiale di Microsoft — contiene anche la «Pro for Workstations» — da <b>www.microsoft.com/it-it/software-download/windows10iso</b> (lingua italiana, pulsante «a 64 bit», ~5,4 GB, SHA1 in pagina) e mettila in <b>store/' + ((f.isoDir != '') ? (EscapeHtml(f.isoDir) + '/') : '') + '</b> (nome con «10», piu di 100 MB) — il piano la trova da solo al ricalcolo.</div>';
                    }
                }
                x += '</div>';
            }
            if ((plan.skipped != null) && (plan.skipped.length > 0)) { x = '<div style="color:#a60;font-size:11px;margin-bottom:4px">Nota del piano: ' + EscapeHtml(plan.skipped.slice(0, 3).map(function (k2) { return k2.reason; }).join(' · ')) + ((plan.skipped.length > 3) ? ' (+' + (plan.skipped.length - 3) + ')' : '') + '</div>' + x; } // v2.2.5: errori piano visibili nel riquadro
            el.innerHTML = x;
            var summ = document.getElementById('pkgmanagerOsPkgsSummary');
            if (summ != null) { summ.innerText = rows.length + ' pacchetti — selezionati: ' + sel + ' (' + Math.round(selBytes / 1048576) + ' MiB)'; }
            var act = document.getElementById('pkgmanagerOsPkgsActions');
            if (act != null) { act.innerHTML = ((rows.length > 0) ? '<input type=button value="Scarica selezionati" onclick="pluginHandler.pkgmanager.pkgOsPlanDownload()" title="Scarica SOLO i pacchetti spuntati nello store del server (union versione massima per release)">' : ''); }
            try { pluginHandler.pkgmanager.pkgOsSummaryRender(); } catch (e6) { } // v2.2.6 // v2.2.4: niente bottone a piano vuoto
        } catch (e) { }
    };

    obj.pkgOsPkgsToggle = function (cb) {
        try {
            if (window.pkgmanagerOsSelPkg == null) { window.pkgmanagerOsSelPkg = {}; }
            window.pkgmanagerOsSelPkg[cb.getAttribute('data-pkey')] = (cb.checked === true);
            pluginHandler.pkgmanager.pkgOsPkgsRender();
        } catch (e) { }
    };

    obj.pkgOsPkgsSelAll = function (on) {
        try {
            if (window.pkgmanagerOsSelPkg == null) { window.pkgmanagerOsSelPkg = {}; }
            var rows = (window.pkgmanagerOsPkgsRows || []);
            for (var i = 0; i < rows.length; i++) { if (!rows[i].inStore) { window.pkgmanagerOsSelPkg[rows[i].key] = (on === true); } }
            pluginHandler.pkgmanager.pkgOsPkgsRender();
        } catch (e) { }
    };

    // v2.0.8: richiesta piano (calcolo server, senza download).
    // v2.6.2: partial=true — PIANO INCREMENTALE durante la scansione: solo
    // le macchine che hanno GIA' risposto (una senza inventario creerebbe un
    // gruppo con kbSet vuoto -> target di tutto). La scansione non aspetta
    // piu' le lente: il piano parte subito e si ricalcola da solo quando
    // arriva una risposta nuova (Mauro: «una macchina bloccata non deve
    // bloccare le altre»).
    obj.pkgOsPlanRequest = function (partial) {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { pluginHandler.pkgmanager.pkgMsg('Nessuna scansione: prima fai «Scansiona macchine».'); return; }
            if ((partial !== true) && (!run.done)) { pluginHandler.pkgmanager.pkgMsg((run.running === true) ? 'Scansione in corso: il piano parte da solo appena rispondono le macchine (parziale), definitivo a scansione finita.' : 'Nessuna macchina scansionata: il piano ha bisogno di «Scansiona macchine» (build Windows e inventario Linux). Le macchine connesse sono gia’ in «Macchine scansionate» come candidate.'); return; } // v2.38.3: messaggio onesto anche con sole macchine seminate
            var machines = []; var skipped = 0;
            for (var nid in run.machs) {
                var m = run.machs[nid];
                if (m.got !== true) { skipped++; continue; } // v2.6.2: senza risposta non entra nel piano (niente inventario vuoto)
                machines.push({ id: nid, name: m.name, os: m.os, osInfo: { name: ((m.info != null) && (m.info.length > 0)) ? m.info[0] : '', version: ((m.info != null) && (m.info.length > 1)) ? m.info[1] : '', codename: ((m.info != null) && (m.info.length > 2)) ? m.info[2] : '' }, items: m.items.slice(0), wu: ((m.wuMissing != null) ? m.wuMissing : null) });
            }
            if (machines.length == 0) { return; }
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osplan', machines: machines });
            if (partial === true) { pluginHandler.pkgmanager.pkgMsg('Piano su ' + machines.length + ' macchina/e gia\' risposte' + ((skipped > 0) ? (' (' + skipped + ' ancora in scansione — ricalcolo automatico quando rispondono)') : '') + '…'); }
            else { pluginHandler.pkgmanager.pkgMsg('Calcolo piano aggiornamenti in corso (indici vendor lato server: puo\' volere qualche minuto)' + ((skipped > 0) ? (' — saltate ' + skipped + ' senza risposta') : '') + '…'); }
        } catch (e) { console.log('pkgmanager osplan request failed: ' + e); }
    };

    // v2.0.8: ricezione piano dal server.
    obj.pkgOsPlan = function (server, message) {
        try {
            if ((message == null) || (message.plan == null)) { return; }
            window.pkgmanagerOsPlan = message.plan;
            if (message.opAck != null) { pluginHandler.pkgmanager.pkgMsg(message.opAck); }
            if ((window.pkgmanagerOsFetchProg != null) && (window.pkgmanagerOsFetchProg.running == true)) { window.pkgmanagerOsFetchProg.running = false; pluginHandler.pkgmanager.pkgOsFetchProgRender(); } // v2.2.7
            pluginHandler.pkgmanager.pkgOsPlanRender();
            pluginHandler.pkgmanager.pkgOsPkgsRender(); // v2.2.1: riquadro pacchetti si aggiorna col piano
            pluginHandler.pkgmanager.pkgOsMachinesRender(); // v2.6.0: stato Aggiornata/Non Aggiornata per macchina
            pluginHandler.pkgmanager.pkgOsSummaryRender(); // v2.2.6
        } catch (e) { console.log('pkgmanager osplan recv failed: ' + e); }
    };

    obj.pkgOsPlanSelChange = function () {
        try {
            var s2 = document.getElementById('pkgmanagerOsPlanSel'); if (s2 != null) { window.pkgmanagerOsPlanSel = s2.value; }
            pluginHandler.pkgmanager.pkgOsPlanRender();
            // v2.10.2: il cambio di gruppo deve RIFLETTERSI nelle liste —
            // pacchetti e macchine ridisegnati sul gruppo appena selezionato
            // (prima qui si ridisegnava solo il menu: cambiavi il selettore
            // e non cambiava nulla, come segnalato da Mauro).
            pluginHandler.pkgmanager.pkgOsPkgsRender();
            pluginHandler.pkgmanager.pkgOsMachinesRender();
        } catch (e) { }
    };


    // v2.0.9: gestione selezione macchine per gruppo (checkbox + tutte/nessuna).
    // v2.2.15: INSTALLAZIONE WINDOWS — per le macchine selezionate (checkbox
    // di «Macchine scansionate») e online: scarica i .msu dallo store del
    // server (pkgstore.ashx), verifica SHA384, lancia wusa /quiet /norestart.
    // Esiti per KB via stdout (dialogo d2): OK / RIAVVIO / gia installato / ERR.
    obj.pkgOsPlanMachToggle = function () {
        try {
            var selKey = window.pkgmanagerOsPlanSel;
            if ((window.pkgmanagerOsPlanMachSel == null) || (selKey == null) || (window.pkgmanagerOsPlanMachSel[selKey] == null)) { return; }
            var cbs = document.querySelectorAll('.pkgmanagerOsPlanMachCb');
            for (var i = 0; i < cbs.length; i++) { window.pkgmanagerOsPlanMachSel[selKey][cbs[i].value] = cbs[i].checked; }
        } catch (e) { }
    };
    obj.pkgOsPlanMachSelAll = function (on) {
        try {
            var selKey = window.pkgmanagerOsPlanSel;
            if ((selKey == null) || (window.pkgmanagerOsPlan == null) || (window.pkgmanagerOsPlan.groups[selKey] == null)) { return; }
            if (window.pkgmanagerOsPlanMachSel[selKey] == null) { window.pkgmanagerOsPlanMachSel[selKey] = {}; }
            var grp = window.pkgmanagerOsPlan.groups[selKey];
            for (var nid in grp.machines) { window.pkgmanagerOsPlanMachSel[selKey][nid] = (on === true); }
            pluginHandler.pkgmanager.pkgOsPlanRender();
        } catch (e) { }
    };
    // v2.0.8: rendering piano — menu a discesa gruppi + tabella pacchetti.
    obj.pkgOsPlanRender = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            if ((plan == null) || (plan.groupKeys == null) || (plan.groupKeys.length == 0)) {
                var nl = 0; var runP = window.pkgmanagerOsScan;
                if ((runP != null) && (runP.machs != null)) { for (var nidP in runP.machs) { var mmP = runP.machs[nidP]; if ((mmP.got == true) && (mmP.os != null) && (mmP.os != 'linux')) { nl++; } } }
                var sw2 = document.getElementById('pkgmanagerPlanSelWrap');
                if (sw2 != null) { sw2.innerHTML = ((nl > 0) ? ('<span style="color:#888;font-size:12px">Nessun piano: solo macchine Windows/macOS (' + nl + ') — i mancanti arrivano dal catalogo Microsoft alla prossima scansione.</span>') : ('<span style="color:#888;font-size:12px">Nessun piano: fai «Scansiona macchine».</span>')); }
                try { pluginHandler.pkgmanager.pkgOsSummaryRender(); } catch (eS) { }
                return; }
            var keys = plan.groupKeys;
            if ((window.pkgmanagerOsPlanSel == null) || (keys.indexOf(window.pkgmanagerOsPlanSel) < 0)) { window.pkgmanagerOsPlanSel = keys[0]; }
            var grp = plan.groups[window.pkgmanagerOsPlanSel];
            var scanTime = ((window.pkgmanagerOsScan != null) && (window.pkgmanagerOsScan.started != null)) ? new Date(window.pkgmanagerOsScan.started).toLocaleTimeString() : '?';
            // v2.2.7: selettore nel SUO div sopra tutte le sezioni
            var selX = '<span style="font-weight:bold">Sistema operativo:</span> <select id="pkgmanagerOsPlanSel" onchange="pluginHandler.pkgmanager.pkgOsPlanSelChange()" style="padding:3px 6px">';
            for (var i = 0; i < keys.length; i++) {
                var g = plan.groups[keys[i]];
                // v2.13.0 (P4 Mauro): nel menu a tendina SOLO il nome del sistema
                // operativo — service pack e build cambiano con gli aggiornamenti
                // e NON possono far parte del filtro (le specifiche per
                // macchina — versione compresa — restano in «Scansiona
                // macchine»). Linux mantiene ver+codename: il codename e'
                // l'identita' della release (store os-updates-<codename>) e
                // senza di lui due release della stessa distro sarebbero
                // indistinguibili nel filtro.
                var label = g.distro + ((g.os != 'linux') ? '' : (' ' + g.ver + ((g.codename != null) ? ' (' + g.codename + ')' : ''))) + ' — ' + Object.keys(g.machines).length + ' macchina/e';
                selX += '<option value="' + EscapeHtml(keys[i]) + '"' + (keys[i] == window.pkgmanagerOsPlanSel ? ' selected' : '') + '>' + EscapeHtml(label) + '</option>';
            }
            selX += '</select> <span style="color:#888;font-size:12px">' + ((grp.updates.length > 0) ? (grp.updates.length + ' aggiornamenti nel piano — ' + ((grp.machNames != null) ? grp.machNames.join(', ') : '') + ((grp.os == 'windows') ? ' (dal catalogo Microsoft, primissimi 30 per data)' : '')) : ((grp.os == 'windows') ? 'nessun aggiornamento mancante nel catalogo per questa release' : 'mancanti non deducibili dalla scansione (best effort)')) + '</span> <span style="color:#a60;font-size:12px">piano basato sulla scansione delle ' + EscapeHtml(scanTime) + ' — dopo un install o installazioni locali rilancia «Scansiona macchine».</span>';
            var selWrap = document.getElementById('pkgmanagerPlanSelWrap');
            if (selWrap != null) { selWrap.innerHTML = selX; }
            selX = null;
            try { pluginHandler.pkgmanager.pkgOsSummaryRender(); } catch (e7) { }
        } catch (e) { console.log('pkgmanager osplan render failed: ' + e); }
    };

    // v2.0.8: download dei SOLO mancanti (server), poi il piano si aggiorna.
    obj.pkgOsPlanDownload = function () {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (!run.done)) { pluginHandler.pkgmanager.pkgMsg('Nessuna scansione completata: prima fai «Scansiona macchine».'); return; }
            var machines = [];
            for (var nid in run.machs) {
                var m = run.machs[nid];
                if (m.meshOnly === true) { continue; } // v2.38.3: seminate senza inventario non esportabili
                machines.push({ id: nid, name: m.name, os: m.os, osInfo: { name: ((m.info != null) && (m.info.length > 0)) ? m.info[0] : '', version: ((m.info != null) && (m.info.length > 1)) ? m.info[1] : '', codename: ((m.info != null) && (m.info.length > 2)) ? m.info[2] : '' }, items: m.items.slice(0), wu: ((m.wuMissing != null) ? m.wuMissing : null) });
            }
            // v2.2.1: SOLO i pacchetti SELEZIONATI nel riquadro di destra
            var fsel = [];
            if (window.pkgmanagerOsSelPkg != null) { for (var sk in window.pkgmanagerOsSelPkg) { if (window.pkgmanagerOsSelPkg[sk] === true) { fsel.push(sk); } } }
            if (fsel.length == 0) { pluginHandler.pkgmanager.pkgMsg('Seleziona almeno un pacchetto nel riquadro «Pacchetti rilevati», poi «Scarica selezionati».'); return; }
            // v2.7.2: UN download per volta — un secondo avvio mentre il primo
            // gira (doppio click) metteva in CORSO due loop server sullo STESSO
            // .part: il primo rinominava, il secondo trovava il .part sparito
            // (ENOENT) e falliva. La guardia e' anche sul server (fetchBusy).
            if ((window.pkgmanagerOsFetchProg != null) && (window.pkgmanagerOsFetchProg.running == true)) { pluginHandler.pkgmanager.pkgMsg('Un download e gia in corso: aspetta che finisca ( Avanzamento download ) prima di avviarne un altro.'); return; }
            window.pkgmanagerOsFetchProg = { running: true, done: 0, total: null, rows: [] }; // v2.2.7
            pluginHandler.pkgmanager.pkgOsFetchProgRender();
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'osfetch', machines: machines, packages: fsel });
            pluginHandler.pkgmanager.pkgMsg('Download server-side avviato: ' + fsel.length + ' pacchetti selezionati — il piano si aggiorna all esito.');
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Download fallito: ' + e); }
    };

    // v2.0.8: install DIRETTO dal piano (niente bundle nel catalogo): per il
    // gruppo selezionato, download+verifica per file dallo store LAN + UN
    // dpkg -i con tutti i deb, sulle macchine del gruppo.
    obj.pkgOsPlanInstall = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            var selKey = window.pkgmanagerOsPlanSel;
            if ((plan == null) || (selKey == null) || (plan.groups[selKey] == null)) { pluginHandler.pkgmanager.pkgMsg('Nessun piano: fai «Scansiona macchine».'); return; }
            var grp = plan.groups[selKey];
            // v2.7.1: AUTO-COMMUTA il gruppo sulle macchine spuntate
            var grpAuto = pluginHandler.pkgmanager.pkgOsMachGroupAutoSwitch();
            if (grpAuto != null) { grp = grpAuto; selKey = window.pkgmanagerOsPlanSel; }
            // v2.2.21: GATE di coerenza client/server — se il codice client in
            // memoria e' piu' vecchio del server, avvisa (e chiede un reload)
            // invece di eseguire una logica obsoleta.
            try {
                var cvG = pluginHandler.pkgmanager.pkgClientVersion;
                if ((typeof cvG == 'function') && (window.pkgmanagerPluginVersion != null) && (cvG() != window.pkgmanagerPluginVersion)) {
                    pluginHandler.pkgmanager.pkgMsg('Il codice della pagina (v' + cvG() + ') e vecchio rispetto al server (v' + window.pkgmanagerPluginVersion + ') — ricarica la pagina (Ctrl+R) e riprova.');
                    return;
                }
            } catch (eGate) { }
            if (grp.os == 'windows') {
        try {
            var have = [];
            for (var i = 0; i < grp.updates.length; i++) { var u = grp.updates[i]; if (u.fu === true) { continue; } if ((u.inStore === true) && (u.sha384 != null)) { have.push(u); } } // v2.12.0: le righe UPGRADE non passano dal flusso .msu (wusa) — hanno il loro runner setup.exe
            if (have.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessun .msu nello store per questo gruppo: prima «Scarica selezionati» nel riquadro Pacchetti rilevati, poi installa.'); return; }
            if (window.pkgmanagerToken == null) { pluginHandler.pkgmanager.pkgMsg('Token store non disponibile — attendi il caricamento del catalogo e riprova.'); return; }
            var msel = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var picked = [], skippedOff = [], notSel = [];
            var onlineMap = {};
            try { for (var oi in nodes) { var n = nodes[oi]; if (n && n._id && ((n.conn & 1) != 0)) { onlineMap[n._id] = 1; } } } catch (e0) { }
            var wMap = pluginHandler.pkgmanager.pkgWatchSkip();
            var skippedWatch = [];
            for (var nid in grp.machines) {
                if (msel[nid] !== true) { notSel.push(grp.machines[nid]); continue; }
                if (wMap[nid] != null) { skippedWatch.push(grp.machines[nid]); continue; }
                if (onlineMap[nid] != null) { picked.push(nid); } else { skippedOff.push(grp.machines[nid]); }
            }
            if (picked.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina da aggiornare: spunta le macchine in «Macchine scansionate»' + ((notSel.length > 0) ? (' — non selezionate: ' + notSel.join(', ')) : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»): ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — selezionate ma OFFLINE: ' + skippedOff.join(', ')) : '') + '.'); return; }
            var machBase = pluginHandler.pkgmanager.pkgMachBase();
            var base = machBase + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=' + encodeURIComponent(grp.storeDirName + '/');
            var fl = [];
            for (var j = 0; j < have.length; j++) { var kbPat = ((String(have[j].file).match(/KB\d+/gi)) || [have[j].package]).join('|'); fl.push("@{n='" + have[j].file + "';s='" + have[j].sha384 + "';k='" + kbPat + "'}"); }
            var hasD2Dialog = (typeof d2runBegin == 'function');
            var responseid = hasD2Dialog ? d2runBegin(picked) : pluginHandler.pkgmanager.pkgD2Pending(picked); // v2.7.0: PRIMA della script — il rid va nei ping HTTP
            var ps = [
                "$ErrorActionPreference='Continue'",
                "[Net.ServicePointManager]::ServerCertificateValidationCallback={ $true }",
                "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12",
                "$files=@(" + fl.join(',') + ")",
                "$base='" + base + "'",
                "$rid='" + responseid + "'",
                "$me=[Environment]::MachineName",
                "$purl=$base+'&op=instprog&rid='+[uri]::EscapeDataString($rid)+'&m='+[uri]::EscapeDataString($me)+'&l='",
                "function PING($x){try{& curl.exe -ksS --max-time 5 ($purl+[uri]::EscapeDataString($x)) 2>$null | Out-Null}catch{}}",
                "$morig='" + machBase + "'",
                "$probeOk=$true; $probeErr=''",
                "try{ & curl.exe -ksS --connect-timeout 6 --max-time 12 -o NUL ($morig+'/pkgstore.ashx') 2>$null; if($LASTEXITCODE -ne 0){ $probeOk=$false; $probeErr=('curl('+$LASTEXITCODE+')') } }catch{ $probeOk=$false; $probeErr=$_.Exception.Message }", // v2.25.0: PROVA DI RAGGIUNGIBILITA' — se la macchina non arriva al server, lo script lo DICE e non resta appeso
                "if(-not $probeOk){ Write-Output ('PROBLEMA DI RETE: la macchina NON raggiunge il server a '+$morig+' ('+$probeErr+') — download .msu e ping passano da QUI: installazione annullata. Le macchine devono raggiungere l URL che il browser usa, oppure impostare pkgmanagerStoreUrl.'); PING ('PROBLEMA DI RETE: la macchina non raggiunge '+$morig+' ('+$probeErr+') — installazione annullata') }",
                "PING ('__pkgmPhase: avvio installazione ('+$files.Count+' file)')",
                (window.pkgmanagerOsVerbose === true) ? " PING ('sessione: '+$env:SESSIONNAME+' - utente: '+[Environment]::UserDomainName+'\\'+[Environment]::UserName+' - le finestre appaiono SOLO sulla CONSOLE (non in RDP)')" : null,
                // v2.28.8: PRE-CHECK RIAVVIO IN SOSPESO — wusa rifiuta le
                // installazioni con 0x80240020 finche' la macchina non
                // riavvia (visto sui vbs il 2026-12-15): lo dichiariamo
                // PRIMA, senza provare file per file. return = fine script,
                // la finestra resta aperta (-NoExit).
                "  $reboot=$false",
                "  try{ Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired' -ErrorAction Stop | Out-Null; $reboot=$true }catch{ }",
                "  try{ Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending' -ErrorAction Stop | Out-Null; $reboot=$true }catch{ }",
                "  try{ $smP=Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager' -Name PendingFileRenameOperations -ErrorAction Stop; if(($smP.PendingFileRenameOperations -ne $null) -and ($smP.PendingFileRenameOperations.Count -gt 0)){ $reboot=$true } }catch{ }",
                "  if($reboot){ Write-Output 'RIAVVIO IN SOSPESO su questa macchina: wusa rifiuta le installazioni (0x80240020) finche non si riavvia. NESSUN .msu provato — riavvia la macchina e rilancia l installazione.'; PING ('RIAVVIO IN SOSPESO: installazione rinviata — riavvia la macchina e rilancia'); Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'; return }",
                // v2.9.4: PROVA DI VITA dal motore di servicing — CBS.log cresce
                // mentre wusa applica (Applying/Installed/errori): un job che
                // lo polla ogni 15s e pinga la crescita fa vedere se la
                // macchina lavora DAVVERO o e' ferma (freeze vero), in tempo
                // reale, anche per wusa che durano decine di minuti.
                "$cbsLog=Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log'",
                "$cbs0=0; try{ $cbs0=(Get-Item $cbsLog -ErrorAction SilentlyContinue).Length }catch{}",
                "$cbsJob=Start-Job -ScriptBlock { param($pf,$pme) $sz0=0; try{ $sz0=(Get-Item (Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log') -ErrorAction SilentlyContinue).Length }catch{}; while($true){ Start-Sleep -Seconds 15; $sz=0; try{ $sz=(Get-Item (Join-Path $env:SystemRoot 'Logs\\CBS\\CBS.log') -ErrorAction SilentlyContinue).Length }catch{}; if($sz -gt $sz0){ & curl.exe -ksS --max-time 5 ($pf+[uri]::EscapeDataString('CBS.log '+[math]::Round((($sz-$sz0)/1024),1)+' KB negli ultimi 15s - servicing ATTIVO (da '+$pme+')')) 2>$null | Out-Null; $sz0=$sz } } } -ArgumentList $purl,$me",
"if($probeOk) {",
                "  foreach($f in $files) {",
                " $o=Join-Path $env:TEMP $f.n",
"    try {",
                "  PING ($f.n+': download in corso')",
                "  $u=$base+[uri]::EscapeDataString($f.n); $dl=$false; $errD=''",
"  & curl.exe -ksS -f --connect-timeout 8 --max-time 600 -o $o $u" + ((window.pkgmanagerOsVerbose === true) ? '' : ' 2>$null') + "; if($LASTEXITCODE -eq 0){$dl=$true}else{$errD=('curl1('+$LASTEXITCODE+')')}", // v2.25.0 tetto 10 min/attempt; v2.27.0 in bella vista il progresso di curl resta VISIBILE nella finestra
                "  if(-not $dl){ Remove-Item $o -ErrorAction SilentlyContinue; Start-Sleep -Seconds 2; & curl.exe -ksS -f --connect-timeout 8 --max-time 600 -o $o $u 2>$null; if($LASTEXITCODE -eq 0){$dl=$true}else{$errD=($errD+'+curl2('+$LASTEXITCODE+')')} }",
                "  if(-not $dl){ Remove-Item $o -ErrorAction SilentlyContinue; Import-Module BitsTransfer -ErrorAction SilentlyContinue; $bJ=Start-Job -ScriptBlock { param($u2,$o2) Import-Module BitsTransfer -ErrorAction SilentlyContinue; Start-BitsTransfer -Source $u2 -Destination $o2 }; if(Wait-Job $bJ -Timeout 120){ $dl=(Test-Path $o) } else { Stop-Job $bJ; $errD=($errD+'+bits-timeout') }; Remove-Job $bJ -Force -ErrorAction SilentlyContinue }", // v2.25.0: BITS (che puo' restare appeso minuti) ora in job con tetto 120s
"  if(-not $dl){ Remove-Item $o -ErrorAction SilentlyContinue; Import-Module BitsTransfer -ErrorAction SilentlyContinue; Start-BitsTransfer -Source $u -Destination $o -ErrorAction Stop; $dl=(Test-Path $o) }",
"  if(-not $dl){ throw ('download fallito: '+$errD) }",
                "  $h=(Get-FileHash $o -Algorithm SHA384).Hash.ToLower()",
                "  if($h -ne $f.s){Write-Output ($f.n+': ERR sha384 non corrisponde'); PING ($f.n+': ERR sha384 non corrisponde'); continue}",
                "  Write-Output ($f.n+': installazione in corso...'); PING ($f.n+': installazione in corso...')",
                // v2.28.7: wusa 87 (0x57) su TUTTI i file nella finestra = riga
                // di comando rovinata a valle. Start-Process -ArgumentList in
                // PS 5.1 riquota le virgolette interne (\" -> argv insensato) e
                // /norestart senza /quiet e' rifiutato in modalita' interattiva.
                // FIX: argomenti passati VERBATIM via ProcessStartInfo e, in
                // bella vista, wusa senza switch (il wizard gestisce tutto).
                // v2.28.9: il wizard wusa INTERATTIVO come SYSTEM non completa
                // l installazione (visto sui vbs: wizard visibile ma «impossibile
                // installare»), mentre l installazione MANUALE come utente va a
                // buon fine. wusa silenzioso come SYSTEM e' la via standard
                // (SCCM/MDT): /quiet /norestart + /log in ENTRAMBE le modalità.
                // La bella vista = verdetti live in finestra + ping CBS.log.
                "  $wArgs='\"'+$o+'\" /quiet /norestart /log:\"'+(Join-Path $env:TEMP ('w-'+$f.n+'.log'))+'\"'",
                "  $wsi=New-Object System.Diagnostics.ProcessStartInfo",
                "  $wsi.FileName=$env:windir+'\\system32\\wusa.exe'",
                "  $wsi.Arguments=$wArgs",
                "  $wsi.UseShellExecute=$false",
                "  $wP=[System.Diagnostics.Process]::Start($wsi)",
                "  if($wP -ne $null){ $wP.WaitForExit(); $c=$wP.ExitCode } else { $c=87 }",
                "  $o2=''",
                "  if($c -eq 0){$o2='OK'}elseif($c -eq 3010){$o2='OK - RIAVVIO NECESSARIO'}elseif($c -eq 2359302){$o2='OK - RIAVVIO NECESSARIO'}elseif($c -eq 2359297){$o2='gia installato'}elseif($c -ge 2359296){$o2=('OK (codice WU '+$c+')')}elseif($c -eq 2){$o2='ERR 2 — codice wusa non documentato; vedi C:\Windows\Logs\CBS\CBS.log'}elseif($c -eq -2145116137){$o2='ERR 0x80242017 — richiede servicing stack (SSU) piu recente; installa prima l SSU'}elseif($c -eq -2145124329){$o2='NON APPLICABILE (0x80240017) — l aggiornamento non si applica a questa macchina (build piu recente o prerequisiti mancanti)'}elseif($c -eq -2145124320){$o2='ERR 0x80240020 — wusa rifiuta (token utente mancante o riavvio in sospeso); riprovo subito con DISM (sotto)'}else{$o2=('ERR wusa '+$c+' ('+('0x{0:x}' -f $c)+') - riga: '+$wArgs)}",
"  Write-Output ($f.n+': '+$o2); PING ($f.n+': '+$o2)",
                // v2.38.1: retry 0x80240020 ONESTO e FUNZIONANTE — DISM NON accetta .msu (0x80070032 «richiesta non supportata», visto sui vbs 2026-12-15):
  // expand -F:* del .msu e DISM /Add-Package sul .cab piu grande (procedura manuale validata da Mauro, m.6457). Il vecchio «verifica DISM dello stato
  // installato» cercava il KB del .msu dentro Dism /Get-Packages, ma i pacchetti si chiamano Package_for_RollupFix~19041.xxx: quel KB non appare MAI
  // e il blocco stampava «NON trovato in DISM» anche a installazione riuscita (e «CONFERMATO Installed» non poteva mai scattare). ELIMINATO.
                "  if($c -eq -2145124320){ Write-Output ($f.n+': wusa 0x80240020 — riprovo con DISM: expand -F:* del .msu e DISM /Add-Package sul .cab (DISM NON accetta .msu)'); PING ($f.n+': riprovo con DISM (dopo expand)'); $dTmp=Join-Path $env:TEMP ('pkgm-'+$f.n+'-x'); New-Item -ItemType Directory -Path $dTmp -Force | Out-Null; & expand.exe -F:* $o $dTmp | Out-Null; $dCab=Get-ChildItem (Join-Path $dTmp '*.cab') -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1; if($dCab -eq $null){ Write-Output ($f.n+': ERR retry DISM — nessun .cab dentro il .msu'); PING ($f.n+': ERR retry DISM — nessun .cab') } else { $dArgs=('/Online /Add-Package /PackagePath:\"'+$dCab.FullName+'\" /Quiet /NoRestart'); $dsi=New-Object System.Diagnostics.ProcessStartInfo; $dsi.FileName=$env:windir+'\\System32\\Dism.exe'; $dsi.Arguments=$dArgs; $dsi.UseShellExecute=$false; $dP=[System.Diagnostics.Process]::Start($dsi); if($dP -ne $null){ $dP.WaitForExit(); $c=$dP.ExitCode } else { $c=87 }; if($c -eq 0){ $o2='OK (DISM)' } elseif($c -eq 3010){ $o2='OK - RIAVVIO NECESSARIO (DISM)' } else { $o2=('ERR DISM '+$c+' ('+('0x{0:x}' -f $c)+') - vedi C:\\Windows\\Logs\\DISM\\dism.log') }; Write-Output ($f.n+': '+$o2); PING ($f.n+': '+$o2) }; Remove-Item $dTmp -Recurse -Force -ErrorAction SilentlyContinue }",
                "  // v2.38.1: tolto il secondo print incondizionato del verdetto (duplicava la riga principale dopo il retry)",
                (window.pkgmanagerOsVerbose === true) ? "  try{ $wt=Get-Content (Join-Path $env:TEMP ('w-'+$f.n+'.log')) -Tail 12 -ErrorAction Stop; foreach($wtL in $wt){ Write-Output ('[wusa '+$f.n+'] '+$wtL); PING ('[wusa '+$f.n+'] '+$wtL) } }catch{}" : null, // v2.19.0: tail del log wusa (errori VERI, non solo exit code)
                "    } catch {",
                "      Write-Output ($f.n+': ERR '+$_.Exception.Message)",
                "      PING ($f.n+': ERR '+$_.Exception.Message)",
                "    }",
"  }",
                "} else {",
                "  Write-Output ('installazione saltata: server non raggiungibile dalla macchina')",
                "  PING ('installazione saltata: server non raggiungibile dalla macchina')",
                "}",
                "Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'",
                "try{ Stop-Job $cbsJob -ErrorAction SilentlyContinue; Remove-Job $cbsJob -Force -ErrorAction SilentlyContinue }catch{}"
            ].filter(Boolean).join('\r\n'); // v2.28.0: SCRIPT MULTI-RIGA — il one-giant-line con blocchi annidati manda in crisi il parser PS 5.1 (parse error reale visto da Mauro nella finestra bella vista)
            pluginHandler.pkgmanager.pkgInstallRunBegin(responseid, 'Windows', picked, grp.machines);
            // v2.16.0: bella vista = runAsUser 2 (UserOnly): senza utente loggato
            // l'agente RIFIUTA subito (risposta visibile nel pannello, run chiusa
            // dal client) invece di lasciare wusa appeso in sessione 0.
            // v2.27.0: BELLA VISTA CLI (idea di Mauro) — invece di eseguire lo
            // script DENTRO l'agente (che bufferizza l'output e nasconde tutto),
            // si scrive lo script completo su %TEMP% e si apre una finestra
            // PowerShell VISIBILE sulla console che lo esegue: download con la
            // barra di curl, wusa, verdetti — TUTTO sott'occhio, live. La
            // finestra resta aperta (-NoExit) e continua a pingare il pannello.
            if (window.pkgmanagerOsVerbose === true) {
                var psWin = "$host.UI.RawUI.WindowTitle='PKG Manager — installazione (chiudi a fine lavoro)';\n" + ps;
                // v2.28.6: la via la sceglie il VERDETTO della fork (PASSO E
                // della diagnosi, window.pkgmanagerForkVerdict). Fork viva o
                // ignota → launcher via fork (finestra visibile, come 2.27).
                // Fork DICHIARATA bloccata → attivita' pianificata SYSTEM:
                // tutto esegue, l agente non si blocca, finestra non garantita.
                var forkDeadI = false;
                for (var fiI = 0; fiI < picked.length; fiI++) { if ((window.pkgmanagerForkVerdict != null) && (window.pkgmanagerForkVerdict[picked[fiI]] === 'dead')) { forkDeadI = true; } }
                var preL = [
                    "$rid='" + responseid + "'",
                    "$b='" + pluginHandler.pkgmanager.pkgB64u(psWin) + "'",
                    "$f=Join-Path $env:TEMP ('pkgm-'+$rid+'.ps1')",
                    "Set-Content -Path $f -Value ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b))) -Encoding UTF8",
                    "$me=[Environment]::MachineName",
                    "$purl='" + base + "&op=instprog&rid='+[uri]::EscapeDataString($rid)+'&m='+[uri]::EscapeDataString($me)+'&l='",
                    "function PING($x){try{& curl.exe -ksS --max-time 5 ($purl+[uri]::EscapeDataString($x)) 2>$null | Out-Null}catch{}}"
                ];
                var launcher;
                if (forkDeadI) {
                    launcher = preL.concat([
                        "$tn='pkgm-" + String(responseid).replace(/[^a-zA-Z0-9]/g, '').slice(0, 22) + String(Date.now() % 100000) + "'",
                        "$ro=(& schtasks.exe /Create /TN $tn /TR ('powershell.exe -NoProfile -ExecutionPolicy Bypass -NoExit -File '+$f) /SC ONCE /ST 23:59 /IT /RU SYSTEM /F 2>&1 | Out-String)",
                        "if($LASTEXITCODE -ne 0){ PING ('schtasks /Create ERRORE: '+$ro.Trim()) }",
                        "$ro=(& schtasks.exe /Run /TN $tn 2>&1 | Out-String)",
                        "if($LASTEXITCODE -ne 0){ PING ('schtasks /Run ERRORE: '+$ro.Trim()) }",
                        "Start-Sleep -Seconds 2",
                        "try{ & schtasks.exe /Delete /TN $tn /F | Out-Null }catch{ }",
                        "Write-Output ('FINESTRA via ATTIVITA PIANIFICATA (fork dichiarata BLOCCATA da una diagnosi): esecuzione completa, visibilita NON garantita — ' + $f)",
                        "PING ('bella vista: via attivita pianificata (fork dichiarata bloccata)')"
                    ]).join('; ');
                    meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: launcher, runAsUser: 0, reply: true, responseid: responseid, timeout: 120 });
                    pluginHandler.pkgmanager.pkgMsg('⚠ Fork user-only dichiarata BLOCCATA (da una diagnosi) su almeno una macchina: installazione via ATTIVITÀ PIANIFICATA — tutto esegue e l agente non si blocca, ma la finestra potrebbe non essere visibile.');
                } else {
                    launcher = preL.concat([
                        "Start-Process powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-NoExit','-File',$f)",
                        "Write-Output ('FINESTRA APERTA sulla CONSOLE: powershell esegue l installazione completa ('+$f+') — download con barra, wusa e verdetti visibili live. Ping al pannello attivi.')",
                        "PING ('bella vista CLI: finestra powershell aperta con lo script completo')"
                    ]).join('; ');
                    meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: launcher, runAsUser: 2, reply: true, responseid: responseid, timeout: 120 });
                }
            } else {
                meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: ps, runAsUser: 0, reply: true, responseid: responseid, timeout: 1800 });
            }
            pluginHandler.pkgmanager.pkgMsg('Installazione Windows avviata su ' + picked.length + ' macchina/e (' + have.length + ' .msu, /norestart — il riavvio resta manuale)' + ((window.pkgmanagerOsVerbose === true) ? ' — BELLA VISTA: la finestra di wusa appare sulla CONSOLE della macchina (non in RDP) e va confermata lì; senza utente loggato la run viene rifiutata. Il log wusa e la verifica DISM arrivano qui.' : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»), saltate: ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — offline saltate: ' + skippedOff.join(', ')) : '') + (hasD2Dialog ? ' — output nel dialogo dei risultati.' : ' — riepilogo qui a fine esecuzione.'));
            if (!hasD2Dialog) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), 'Installazione Windows completata', 2040000); }
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Install Windows fallita: ' + e); }
            return; }
            if (grp.os != 'linux') { pluginHandler.pkgmanager.pkgMsg('Install per ' + grp.os + ' non deducibile dalla scansione: usa meshos-fetch (--macos).'); return; }
            if (window.pkgmanagerToken == null) { pluginHandler.pkgmanager.pkgMsg('Token store non disponibile — attendi il caricamento del catalogo e riprova.'); return; }
            var have = grp.updates.filter(function (u) { return (u.inStore === true) && (u.sha384 != null); });
            if (have.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessun file disponibile nello store: usa «Scarica i mancanti sul server» prima di installare.'); return; }
            var missCnt = grp.updates.length - have.length;
            var base = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=' + encodeURIComponent(grp.storeDirName + '/');
            var hasD2DialogL = (typeof d2runBegin == 'function');
            var responseid2 = hasD2DialogL ? d2runBegin(online) : pluginHandler.pkgmanager.pkgD2Pending(online); // v2.7.0: PRIMA della cmd — il rid va nei ping HTTP
            var pingB = base + '&op=instprog&rid=' + encodeURIComponent(responseid2) + '&m=';
            // v2.7.0: ping shell — la macchina segnala ogni fase via curl
            // (curl esiste per costruzione: scarica i deb con la stessa cmd)
            var pingFn = "p(){ l=$(printf %s \"$1\" | sed 's/%/%25/g; s/ /%20/g; s/&/%26/g'); curl -ksS --max-time 5 '" + pingB + "$(hostname -s 2>/dev/null || hostname)&l='\"$l\" >/dev/null 2>&1; } ; ";
            var parts = [];
            for (var i = 0; i < have.length; i++) {
                var u = have[i]; var f = u.file;
                parts.push("p \"" + f + ": download in corso\" && curl -kfsSL -o /tmp/" + f + " '" + base + encodeURIComponent(f) + "' && echo '" + u.sha384 + "  /tmp/" + f + "' | sha384sum -c - && p \"" + f + ": scaricato, sha384 ok\"");
            }
            var debs = have.map(function (u2) { return '/tmp/' + u2.file; });
            parts.push('p "__pkgmPhase: dpkg -i in corso (' + debs.length + ' deb)" && sudo -n dpkg -i ' + debs.join(' ') + ' ; p "__pkgmPhase: dpkg terminato"');
            var cmd = ((window.pkgmanagerOsVerbose === true) ? 'set -x; ' : '') + pingFn + 'p "__pkgmPhase: avvio installazione (' + have.length + ' deb)" ; ' + parts.join(' && ') + ' ; echo __pkgmInstallDone ; p "__pkgmInstallDone"'; // v2.7.0: ping + marker (marker sempre emesso anche se dpkg fallisce); v2.16.0: bella vista = set -x (output completo di ogni comando)
            // v2.0.9: solo le macchine SCELTE (checkbox per gruppo) e online;
            // offline vengono segnalate ma escluse (il server rifiuterebbe).
            var picked = [], skippedOff = [], notSel = [];
            // v2.2.14: SELEZIONE ESPLICITA dalle checkbox di «Macchine
            // scansionate» (default nessuna): nessun aggiornamento di massa
            // accidentale.
            var msel2 = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var onlineMap2 = {};
            try { for (var oi2 in nodes) { var n2 = nodes[oi2]; if (n2 && n2._id && ((n2.conn & 1) != 0)) { onlineMap2[n2._id] = 1; } } } catch (e0) { }
            var wMap = pluginHandler.pkgmanager.pkgWatchSkip();
            var skippedWatch = [];
            for (var nid3 in grp.machines) {
                if (msel2[nid3] !== true) { notSel.push(grp.machines[nid3]); continue; }
                if (wMap[nid3] != null) { skippedWatch.push(grp.machines[nid3]); continue; }
                if (onlineMap2[nid3] != null) { picked.push(nid3); } else { skippedOff.push(grp.machines[nid3]); }
            }
            var online = picked;
            if (online.length == 0) {
                pluginHandler.pkgmanager.pkgMsg('Nessuna macchina da aggiornare: spunta le macchine in «Macchine scansionate» (tutte/nessuna nell intestatura del riquadro)' + ((notSel.length > 0) ? (' — non selezionate: ' + notSel.join(', ')) : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»): ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — selezionate ma OFFLINE: ' + skippedOff.join(', ')) : '') + '.');
                return;
            }
            pluginHandler.pkgmanager.pkgInstallRunBegin(responseid2, 'Linux', online, grp.machines);
            // v2.16.0: linux resta come agente (sudo -n non da utente loggato);
            // la bella vista qui è l'output completo (set -x), già nel pannello.
            meshserver.send({ action: 'runcommands', nodeids: online, type: 3, cmds: cmd, runAsUser: 0, reply: true, responseid: responseid, timeout: 1800 });
            pluginHandler.pkgmanager.pkgMsg('Installazione aggiornamenti (' + grp.distro + ' ' + grp.ver + ') avviata su ' + online.length + ' macchina/e — ' + have.length + ' pacchetti' + ((window.pkgmanagerOsVerbose === true) ? ' — BELLA VISTA: output completo di ogni comando qui nel pannello (Linux non ha finestre).' : '') + ((missCnt > 0) ? (' (' + missCnt + ' NON nello store: scaricali prima)') : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»), saltate: ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — offline saltate: ' + skippedOff.join(', ')) : '') + (hasD2Dialog ? ' — output nel dialogo dei risultati.' : ' — riepilogo qui a fine esecuzione.'));
            if (!hasD2Dialog) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), 'Installazione aggiornamenti completata', 2040000); }
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Install fallito: ' + e); }
    };

    // v2.12.0: UPGRADE DI SISTEMA OFFLINE (punto 3 di Mauro). Il feature
    // update completo e' l UNICA via offline: i .msu enablement NON sono
    // in catalogo (KB5015684: «Catalog: No») e da 1909- non si installano
    // manualmente («bundled... with the feature update», pagina stessa).
    // Lo store fa da WSUS «Upgrades»: l ISO MULTIEDIZIONE ufficiale di
    // Microsoft (software-download/windows10iso — contiene ANCHE la «Pro
    // for Workstations»: lista verificata Home/Home N/Pro/Pro N/PfW/PfW N/
    // Pro Education±N/Education±N) viene SCARICATA sulla
    // macchina, MONTATA (Mount-DiskImage) e setup.exe /auto upgrade parte
    // dal media (flag ufficiali Learn). AIRGAP: /dynamicupdate disable —
    // setup NON tocca Windows Update. INDIPENDENTE dalla modalita online
    // (WUA COM). Fuori dall'inventario KB: niente wusa, niente download di
    // piano, non conta tra i «mancanti». Riavvio MANUALE a fine setup.
    obj.pkgOsFuInstall = function () {
        try {
            var plan = window.pkgmanagerOsPlan;
            var selKey = window.pkgmanagerOsPlanSel;
            if ((plan == null) || (selKey == null) || (plan.groups[selKey] == null)) { pluginHandler.pkgmanager.pkgMsg('Nessun piano: fai «Scansiona macchine».'); return; }
            var grp = plan.groups[selKey];
            // v2.7.1: AUTO-COMMUTA il gruppo sulle macchine spuntate
            var grpAuto = pluginHandler.pkgmanager.pkgOsMachGroupAutoSwitch();
            if (grpAuto != null) { grp = grpAuto; selKey = window.pkgmanagerOsPlanSel; }
            if (grp.os != 'windows') { pluginHandler.pkgmanager.pkgMsg('L upgrade offline da ISO e disponibile solo per i gruppi Windows.'); return; }
            // v2.2.21: GATE di coerenza client/server
            try {
                var cvG = pluginHandler.pkgmanager.pkgClientVersion;
                if ((typeof cvG == 'function') && (window.pkgmanagerPluginVersion != null) && (cvG() != window.pkgmanagerPluginVersion)) {
                    pluginHandler.pkgmanager.pkgMsg('Il codice della pagina (v' + cvG() + ') e vecchio rispetto al server (v' + window.pkgmanagerPluginVersion + ') — ricarica la pagina (Ctrl+R) e riprova.');
                    return;
                }
            } catch (eGate) { }
            var fu = null;
            for (var fi = 0; fi < grp.updates.length; fi++) { if ((grp.updates[fi] != null) && (grp.updates[fi].fu === true)) { fu = grp.updates[fi]; break; } }
            if (fu == null) { pluginHandler.pkgmanager.pkgMsg('Nessun upgrade di sistema per questo gruppo: gia all ultima release della famiglia (o Windows Server).'); return; }
            if ((fu.inStore !== true) || (fu.file == null)) { pluginHandler.pkgmanager.pkgMsg('ISO NON presente nello store: scarica la ISO multiedizione di Microsoft (www.microsoft.com/it-it/software-download/windows10iso — contiene anche la Pro for Workstations) e mettila in store/' + ((fu.isoDir != '') ? (fu.isoDir + '/') : '') + ' con «10» nel nome, poi ricalcola il piano.'); return; }
            if (window.pkgmanagerToken == null) { pluginHandler.pkgmanager.pkgMsg('Token store non disponibile — attendi il caricamento del catalogo e riprova.'); return; }
            // v2.12.0: SOLO le macchine TARGET dell'upgrade (sotto l'ultima
            // release), spuntate e online — le gia all'ultima release non
            // vengono toccate nemmeno se spuntate.
            var msel = (window.pkgmanagerOsMachSel != null) ? window.pkgmanagerOsMachSel : {};
            var onlineMap = {};
            try { for (var oi in nodes) { var n = nodes[oi]; if (n && n._id && ((n.conn & 1) != 0)) { onlineMap[n._id] = 1; } } } catch (e0) { }
            var wMap = pluginHandler.pkgmanager.pkgWatchSkip();
            var skippedWatch = [];
            var picked = [], skippedOff = [], notSel = [];
            for (var nid in fu.targets) {
                var nm = ((grp.machines != null) && (grp.machines[nid] != null)) ? grp.machines[nid] : nid;
                if (msel[nid] !== true) { notSel.push(nm); continue; }
                if (wMap[nid] != null) { skippedWatch.push(nm); continue; }
                if (onlineMap[nid] != null) { picked.push(nid); } else { skippedOff.push(nm); }
            }
            if (picked.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina target selezionata per l upgrade' + ((notSel.length > 0) ? (' — non selezionate: ' + notSel.join(', ')) : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»): ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — selezionate ma OFFLINE: ' + skippedOff.join(', ')) : '') + '.'); return; }
            var base = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + (((fu.isoDir != null) && (fu.isoDir != '')) ? ('&p=' + encodeURIComponent(fu.isoDir + '/')) : '');
            var hasD2Dialog = (typeof d2runBegin == 'function');
            var responseid = hasD2Dialog ? d2runBegin(picked) : pluginHandler.pkgmanager.pkgD2Pending(picked); // v2.7.0: PRIMA della script — il rid va nei ping HTTP
            var ps = [
                "$ErrorActionPreference='Continue'",
                "[Net.ServicePointManager]::ServerCertificateValidationCallback={ $true }",
                "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12",
                "$base='" + base + "'",
                "$rid='" + responseid + "'",
                "$me=[Environment]::MachineName",
                "$iso='" + fu.file + "'",
                "$exp=" + (fu.size || 0),
                "// v2.38.2: VERIFICA IMPRONTA RIMOSSA (richiesta Mauro) — il piano puo registrare una ISO diversa da quella attuale nello store (es. release 22H2 piu vecchia che contiene comunque la famiglia): il sha384 del piano NON puo essere usato come condizione di blocco. La integrita del download resta coperta da curl/BITS + montaggio.",
                "$purl=$base+'&op=instprog&rid='+[uri]::EscapeDataString($rid)+'&m='+[uri]::EscapeDataString($me)+'&l='",
                "function PING($x){try{& curl.exe -ksS --max-time 5 ($purl+[uri]::EscapeDataString($x)) 2>$null | Out-Null}catch{}}",
                "function FAIL($x){ Write-Output ($iso+': '+$x); PING ($iso+': '+$x); Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'; exit 1 }",
                "PING ('__pkgmPhase: upgrade di sistema offline da ISO ('+$iso+', '+[math]::Round(($exp/1MB),0)+' MB)')",
                (window.pkgmanagerOsVerbose === true) ? " PING ('sessione: '+$env:SESSIONNAME+' - utente: '+[Environment]::UserDomainName+'\\'+[Environment]::UserName+' - il wizard setup.exe appare SOLO sulla CONSOLE (non in RDP)')" : null,
                "$o=Join-Path $env:TEMP $iso",
                "$szJob=Start-Job -ScriptBlock { param($pf,$pth,$tgt) while($true){ Start-Sleep -Seconds 20; $s=0; try{ $s=(Get-Item $pth -ErrorAction SilentlyContinue).Length }catch{}; if($s -gt 0){ & curl.exe -ksS --max-time 5 ($pf+[uri]::EscapeDataString('ISO download: '+[math]::Round(($s/1MB),1)+' MB / '+[math]::Round(($tgt/1MB),0)+' MB')) 2>$null | Out-Null } } } -ArgumentList $purl,$o,$exp",
                "$dl=$false; $errD=''",
                "& curl.exe -ksS --connect-timeout 8 --max-time 3600 -o $o ($base+[uri]::EscapeDataString($iso)) 2>$null; if($LASTEXITCODE -eq 0){ $dl=(Test-Path $o) } else { $errD=('curl('+$LASTEXITCODE+')') }", // v2.25.0: tetto 1h
                "if(-not $dl){ Import-Module BitsTransfer -ErrorAction SilentlyContinue; try{ Start-BitsTransfer -Source ($base+[uri]::EscapeDataString($iso)) -Destination $o -ErrorAction Stop; $dl=(Test-Path $o) }catch{ } }",
                "try{ Stop-Job $szJob -ErrorAction SilentlyContinue; Remove-Job $szJob -Force -ErrorAction SilentlyContinue }catch{}",
                "if(-not $dl){ FAIL ('ERR download ISO fallito: '+$errD+'/bits') }",
                "$is=0; try{ $is=(Get-Item $o -ErrorAction Stop).Length }catch{}",
                "if($is -ne $exp){ Write-Output ($iso+': ISO scaricata: '+[math]::Round(($is/1MB),0)+' MB — il piano indicava '+[math]::Round(($exp/1MB),0)+' MB: ISO nello store diversa da quella del piano (es. release piu vecchia o piu recente), uso quella scaricata'); PING ($iso+': dimensione '+[math]::Round(($is/1MB),0)+' MB != piano '+[math]::Round(($exp/1MB),0)+' MB — procedo con la ISO scaricata') }",
                "Write-Output ($iso+': download ok — montaggio ISO'); PING ($iso+': download ok — montaggio ISO')",
                "$img=$null; $merr=''",
                "try{ $img=Mount-DiskImage -ImagePath $o -ErrorAction Stop }catch{ $merr=$_.Exception.Message }",
                "if(($img -eq $null) -or ($merr -ne '')){ FAIL ('ERR montaggio ISO fallito: '+$merr) }",
                "$v=$null; try{ $v=Get-Volume -DiskImage $img -ErrorAction Stop }catch{}",
                "$drv=''; if($v -ne $null){ $drv=[string]$v.DriveLetter }",
                "if($drv -eq ''){ try{ Dismount-DiskImage -ImagePath $o -ErrorAction SilentlyContinue }catch{}; FAIL 'ERR nessuna lettera volume dal montaggio (ISO non Windows?)' }",
                "Write-Output ('ISO montata in '+$drv+': — setup.exe /auto upgrade in corso (tipico 20-90 minuti)'); PING ('ISO montata in '+$drv+': — setup.exe /auto upgrade in corso (tipico 20-90 minuti)')",
                "$setup=$drv+':\\setup.exe'",
                "if(-not (Test-Path $setup)){ try{ Dismount-DiskImage -ImagePath $o -ErrorAction SilentlyContinue }catch{}; FAIL 'ERR setup.exe assente nell ISO (media incompleto o non Windows)' }",
                "$btJob=Start-Job -ScriptBlock { param($pf) while($true){ Start-Sleep -Seconds 30; $bt=0; try{ $bt=[math]::Round(((Get-ChildItem (Join-Path $env:SystemDrive 'Windows.~BT') -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum/1MB),1) }catch{}; & curl.exe -ksS --max-time 5 ($pf+[uri]::EscapeDataString('setup: '+$bt+' MB preparati in Windows.~BT')) 2>$null | Out-Null } } -ArgumentList $purl",
                "$p=Start-Process $setup -ArgumentList '" + ((window.pkgmanagerOsVerbose === true) ? "/auto upgrade /noreboot /eula accept /dynamicupdate disable" : "/auto upgrade /quiet /noreboot /eula accept /dynamicupdate disable") + "' -Wait -PassThru", // v2.16.0: bella vista = wizard setup.exe visibile sulla macchina (senza /quiet)
                "try{ Stop-Job $btJob -ErrorAction SilentlyContinue; Remove-Job $btJob -Force -ErrorAction SilentlyContinue }catch{}",
                "try{ Dismount-DiskImage -ImagePath $o -ErrorAction SilentlyContinue }catch{}",
                "$c=$p.ExitCode; $o2=''",
                "if($c -eq 0){ $o2='OK — upgrade PREPARATO: RIAVVIO MANUALE per completare, poi «Scansiona macchine» per il nuovo verdetto' } else { $o2=('ERR setup.exe '+$c+' ('+('0x{0:x}' -f $c)+')') }",
                "Write-Output ($iso+': '+$o2); PING ($iso+': '+$o2)",
                "Write-Output '__pkgmInstallDone'; PING '__pkgmInstallDone'"
            ].filter(Boolean).join('; ');
            pluginHandler.pkgmanager.pkgInstallRunBegin(responseid, 'Windows', picked, grp.machines, 'fu');
            // v2.16.0: bella vista = runAsUser 2 (UserOnly): wizard setup.exe
            // visibile; senza utente loggato l'agente rifiuta subito (run chiusa).
            // v2.28.6: anche qui il verdetto della fork sceglie la via: fork
            // viva/ignota → runcommand via fork (wizard setup.exe visibile,
            // come 2.27); fork dichiarata bloccata → attivita' pianificata
            // SYSTEM (esegue tutto, finestra non garantita).
            if (window.pkgmanagerOsVerbose === true) {
                var forkDeadF = false;
                for (var fiF = 0; fiF < picked.length; fiF++) { if ((window.pkgmanagerForkVerdict != null) && (window.pkgmanagerForkVerdict[picked[fiF]] === 'dead')) { forkDeadF = true; } }
                if (!forkDeadF) {
                    meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: ps, runAsUser: 2, reply: true, responseid: responseid, timeout: 14400 });
                } else {
                var tnF = 'pkgm-fu-' + String(responseid).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) + String(Date.now() % 100000);
                var launchF = [
                    "$tn='" + tnF + "'",
                    "$rid='" + responseid + "'",
                    "$b='" + pluginHandler.pkgmanager.pkgB64u(ps) + "'",
                    "$f=Join-Path $env:TEMP ('pkgm-fu.ps1')",
                    "Set-Content -Path $f -Value ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b))) -Encoding UTF8",
                    "$me=[Environment]::MachineName",
                    "$purl='" + base + "&op=instprog&rid='+[uri]::EscapeDataString($rid)+'&m='+[uri]::EscapeDataString($me)+'&l='",
                    "function PING($x){try{& curl.exe -ksS --max-time 5 ($purl+[uri]::EscapeDataString($x)) 2>$null | Out-Null}catch{}}",
                    "$ro=(& schtasks.exe /Create /TN $tn /TR ('powershell.exe -NoProfile -ExecutionPolicy Bypass -NoExit -File '+$f) /SC ONCE /ST 23:59 /IT /RU SYSTEM /F 2>&1 | Out-String)",
                    "if($LASTEXITCODE -ne 0){ PING ('schtasks /Create ERRORE: '+$ro.Trim()) }",
                    "$ro=(& schtasks.exe /Run /TN $tn 2>&1 | Out-String)",
                    "if($LASTEXITCODE -ne 0){ PING ('schtasks /Run ERRORE: '+$ro.Trim()) }",
                    "Start-Sleep -Seconds 2",
                    "try{ & schtasks.exe /Delete /TN $tn /F | Out-Null }catch{ }",
                    "Write-Output ('WIZARD setup.exe nella finestra sulla CONSOLE via ATTIVITA PIANIFICATA (fork agente bypassata): ' + $f)"
                ].join('; ');
                meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: launchF, runAsUser: 0, reply: true, responseid: responseid, timeout: 120 });
                    pluginHandler.pkgmanager.pkgMsg('⚠ Fork user-only dichiarata BLOCCATA (da una diagnosi): wizard NON visibile, ma l upgrade esegue via ATTIVITÀ PIANIFICATA e l agente non si blocca.');
                }
            } else {
                meshserver.send({ action: 'runcommands', nodeids: picked, type: 2, cmds: ps, runAsUser: 0, reply: true, responseid: responseid, timeout: 14400 });
            }
            pluginHandler.pkgmanager.pkgMsg('Upgrade OFFLINE avviato su ' + picked.length + ' macchina/e (' + fu.file + ' → ' + fu.version + ', setup.exe /auto upgrade — app/dati restano). Ogni macchina scarica la ISO: per non saturare la LAN meglio UNA alla volta. Riavvio MANUALE al termine, poi «Scansiona macchine».' + ((window.pkgmanagerOsVerbose === true) ? ' — BELLA VISTA: il wizard di setup.exe appare sulla CONSOLE della macchina (non in RDP) e va confermato lì; senza utente alla console la finestra non parte.' : '') + ((skippedWatch.length > 0) ? (' — GIA\' IN CORSO (registro «da tenere d\'occhio»), saltate: ' + skippedWatch.join(', ')) : '') + ((skippedOff.length > 0) ? (' — offline saltate: ' + skippedOff.join(', ')) : '') + (hasD2Dialog ? ' — output nel dialogo dei risultati.' : ' — riepilogo qui a fine esecuzione.'));
            if (!hasD2Dialog) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), 'Upgrade offline completato', 14400000); }
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Upgrade offline fallito: ' + e); }
    };

    // ---- v1.6.0: OS-update inventory scanner (all online machines) ----
    // Sends ONE per-OS inventory command to every online machine using the
    // same reply channel as Run Commands (own responseid in d2runPending,
    // polled — no modal). Linux: os-release + dpkg-query list. Windows:
    // caption/build + Get-HotFix. macOS: sw_vers + softwareupdate history.
    obj.pkgOsScan = function () {
        try {
            var machs = [];
            try { for (var i in nodes) { var n = nodes[i]; if (n && n._id && ((n.conn & 1) != 0)) { machs.push(n); } } } catch (e) { }
            if (machs.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina connessa da scansionare.'); return; }
            var groups = {};
            for (var i2 = 0; i2 < machs.length; i2++) {
                var os = pluginHandler.pkgmanager.pkgTargetOs(machs[i2]);
                if (groups[os] == null) { groups[os] = []; }
                groups[os].push(machs[i2]._id);
            }
            var allids = [];
            for (var g in groups) { allids = allids.concat(groups[g]); }
            // v2.0.5 FIX: l'ordine era rotto (pkgD2Pending chiamata PRIMA che
            // allids esistesse + riga morta su d2runPending, assente
            // sull'ufficiale) -> pkgOsScan moriva in silenzio nel try/catch.
            var rid = pluginHandler.pkgmanager.pkgD2Pending(allids);
            window.pkgmanagerOsScan = { rid: rid, started: Date.now(), done: false, machs: {} };
            for (var j2 = 0; j2 < machs.length; j2++) { window.pkgmanagerOsScan.machs[machs[j2]._id] = { name: machs[j2].name, os: pluginHandler.pkgmanager.pkgTargetOs(machs[j2]), info: null, items: [], got: false }; }
            for (var os2 in groups) {
                var cmd = null, type = 3;
                if (os2 == 'linux') {
                    type = 3;
                    // v2.0.6: tr -d '"' — VERSION_ID su Ubuntu arriva QUOTATO
                    // ("26.04"); il codename finisce nell URL dei repo vendor.
                    cmd = 'printf "__osinfo:%s|%s|%s\\n" "$(grep ^NAME= /etc/os-release | cut -d= -f2 | tr -d \'"\')" "$(grep ^VERSION_ID= /etc/os-release | cut -d= -f2 | tr -d \'"\')" "$(grep ^VERSION_CODENAME= /etc/os-release | cut -d= -f2 | tr -d \'"\')" ; dpkg-query -W -f=\'${db:Status-Abbrev} ${Package} ${Version}\\n\' 2>/dev/null | grep -E \'^.i \' | sed -E \'s/^... //\' ; echo \'__audit:start\' ; dpkg --audit 2>/dev/null | sed -n \'1,50p\'';
                } else if (os2 == 'windows') {
                    type = 2;
                    // v2.0.6: la colonna Versione mostrava la versione API di
                    // Windows (10.0.x ANCHE su Windows 11 — comportamento
                    // noto): usa la release REALE dal registry (DisplayVersion,
                    // es. 25H2) con il build tra parentesi.
                    cmd = '$c = Get-CimInstance Win32_OperatingSystem; $r = Get-ItemProperty \'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\'; $dv = $r.DisplayVersion; if ($dv -eq $null) { $dv = $r.ReleaseId }; Write-Output "__osinfo:$($c.Caption)|$dv ($($c.Version))"; Get-HotFix | ForEach-Object { Write-Output "$($_.HotFixID) $($_.Description)" }';
                } else {
                    type = 3;
                    cmd = 'echo "__osinfo:$(sw_vers -productName)|$(sw_vers -productVersion)|$(sw_vers -buildVersion)" ; softwareupdate --history 2>/dev/null | tail -30';
                }
                meshserver.send({ action: 'runcommands', nodeids: groups[os2], type: type, cmds: cmd, runAsUser: 0, reply: true, responseid: rid, timeout: 120 });
            }
            pluginHandler.pkgmanager.pkgMsg('Scansione avviata su ' + machs.length + ' macchina/e online — inventari in arrivo, poi «Scarica aggiornamenti» per far scaricare i mancanti al server (amministratore).');
            pluginHandler.pkgmanager.pkgOsScanRender();
            pluginHandler.pkgmanager.pkgOsScanPoll();
        } catch (e) { console.log('pkgmanager os scan failed: ' + e); }
    };

    // Parse ONE machine's raw inventory: first "__osinfo:a|b|c" line, then
    // one "name rest..." item per line (dpkg / KB / history rows).
    obj.pkgOsScanParse = function (raw) {
        var out = { info: null, items: [], audit: null };
        var auditMode = false;
        try {
            var lines = String(raw || '').split(/\r?\n/);
            for (var i = 0; i < lines.length; i++) {
                var t = lines[i].trim();
                if (t == '') { continue; }
                if (t.indexOf('__audit:start') === 0) { auditMode = true; continue; } // v2.1.2
                if (auditMode) { if (out.audit == null) { out.audit = []; } out.audit.push(t); continue; }
                if ((out.info == null) && (t.indexOf('__osinfo:') === 0)) {
                    out.info = t.slice(9).split('|');
                    continue;
                }
                if (t.indexOf('__osinfo:') === 0) { continue; }
                out.items.push(t);
            }
        } catch (e) { }
        return out;
    };

    // v2.36.0: SCANSIONE WUA OFFLINE (wsusscn2.cab) — chiede il verdetto di
    // applicabilita' al Windows Update Agent, sul dispositivo, senza rete:
    // AddScanPackageService(cab) + ServerSelection=3 + ServiceID -> Search.
    obj.pkgOsWuScan = function () {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { pluginHandler.pkgmanager.pkgMsg('Prima «Scansiona macchine» (serve l inventario di base), poi «Scansione WUA offline».'); return; }
            var ids = [];
            for (var nid in run.machs) { if (run.machs[nid].os == 'windows') { ids.push(nid); } }
            if (ids.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina Windows nella scansione.'); return; }
            if (window.pkgmanagerToken == null) { pluginHandler.pkgmanager.pkgMsg('Token store non disponibile — attendi il caricamento del catalogo e riprova.'); return; }
            if ((window.pkgmanagerWuScan != null) && (window.pkgmanagerWuScan.running === true)) { pluginHandler.pkgmanager.pkgMsg('Scansione WUA gia in corso: attendi che finisca.'); return; }
            if (window.pkgmanagerWuCabBusy === true) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento del catalogo gia in corso: attendi la fine del download.'); return; }
            window.pkgmanagerWuScanWanted = true;
            window.pkgmanagerWuScan = { running: false };
            pluginHandler.pkgmanager.pkgMsg('Scansione WUA offline: preparo wsusscn2.cab nello store del server...');
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'wuscab', fileServerHint: window.pkgmanagerFileServerHint });
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Scansione WUA fallita: ' + e); }
    };

    // v2.36.0: aggiornamento MANUALE del catalogo Windows (bottone nel
    // riquadro «Pacchetti rilevati»): assicura wsusscn2.cab nello store con
    // progresso del download visibile, SENZA lanciare la scansione.
    obj.pkgOsWuCabUpdate = function () {
        try {
            if (window.pkgmanagerWuCabBusy === true) { pluginHandler.pkgmanager.pkgMsg('Aggiornamento del catalogo gia in corso: attendi la fine del download.'); return; }
            window.pkgmanagerWuCabBusy = true;
            pluginHandler.pkgmanager.pkgMsg('Aggiorna catalogo Windows: controllo wsusscn2.cab nello store del server...');
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: 'wuscab', fileServerHint: window.pkgmanagerFileServerHint });
        } catch (e) { window.pkgmanagerWuCabBusy = false; pluginHandler.pkgmanager.pkgMsg('Aggiornamento catalogo fallito: ' + e); }
    };

    obj.pkgOsWuCab = function (server, message) {
        try {
            // v2.36.1: l'errore del lock server-side arriva con state 'error' e il
            // flag client va liberato subito (era il messaggio di osfetch: qui prima
            // restava appeso a «in corso» per sempre, bloccando anche la scansione).
            if (message.state == 'error') {
                window.pkgmanagerWuCabBusy = false; window.pkgmanagerWuScanWanted = false; window.pkgmanagerWuScan = null;
                pluginHandler.pkgmanager.pkgMsg(String(message.msg || 'wsusscn2.cab: errore'));
                return;
            }
            if (message.state == 'downloading') {
                var mm2 = (message.msg != null) ? String(message.msg) : 'wsusscn2.cab: download in corso...';
                if ((message.got != null) && (message.total != null) && (message.total > 0)) { mm2 = 'wsusscn2.cab: download ' + Math.floor((message.got / message.total) * 100) + '% (' + Math.round(message.got / 1048576) + ' MB su ' + Math.round(message.total / 1048576) + ' MB)...'; }
                pluginHandler.pkgmanager.pkgMsg(mm2); return;
            }
            if (message.state != 'ready') { pluginHandler.pkgmanager.pkgMsg(message.msg || 'wsusscn2.cab non disponibile — operazione annullata.'); window.pkgmanagerWuScanWanted = false; window.pkgmanagerWuCabBusy = false; window.pkgmanagerWuScan = null; return; }
            window.pkgmanagerWuCabBusy = false;
            var size = (message.size != null) ? Number(message.size) : 0;
            var wantScan = (window.pkgmanagerWuScanWanted === true);
            window.pkgmanagerWuScanWanted = false;
            if (wantScan !== true) { pluginHandler.pkgmanager.pkgMsg('wsusscn2.cab pronto nello store (' + Math.round(size / 1048576) + ' MB): catalogo Windows aggiornato.'); return; }
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { pluginHandler.pkgmanager.pkgMsg('Scansione base assente: premi «Scansiona macchine» e poi riprova.'); return; }
            var ids = [];
            for (var nid in run.machs) { if (run.machs[nid].os == 'windows') { ids.push(nid); } }
            if (ids.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina Windows nella scansione.'); return; }
            // v2.38.0: l'esecuzione della scansione e' estratta in pkgOsWuScanRun
            // (il vecchio blocco inline con i 3-vie DENTRO la runcommand degli
            // agenti e' quello che ha congelato 22 macchine). Da qui si chiama
            // solo: la runcommand ora e' un lanciatore di 2-3s, il lavoro pesante
            // (download + Search WUA) gira in un processo DETACHED con tetto duro.
            pluginHandler.pkgmanager.pkgOsWuScanRun(ids, size);
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Scansione WUA fallita: ' + e); }
    };

    // v2.38.0: base64 per il worker della scansione (browser: btoa; harness Node: Buffer).
    obj.wuB64 = function (s) {
        try { return btoa(unescape(encodeURIComponent(s))); } catch (e) { try { return Buffer.from(s, 'utf8').toString('base64'); } catch (e2) { return ''; } }
    };

    // v2.38.0: ESECUZIONE SCANSIONE WUA DETACHED — fix del freeze (22 macchine
    // congelate, segnalato da Mauro). Il vecchio design eseguiva TUTTO dentro la
    // runcommand dell'agente: il Search COM senza tetto restava agganciato al
    // figlio e l'agente non rispondeva piu' a niente. Ora:
    //   1) la runcommand e' un LANCIA TORE di 2-3 secondi: scrive status/pid,
    //      pre-controlli (wuauserv, riavvio in sospeso), killa un worker
    //      precedente, lancia il worker PowerShell DETACHED e risponde SUBITO;
    //   2) il worker (ver .ps1 multi-riga, mai one-giant-line) fa il download
    //      a 3 vie (curl con max-time) e la Search WUA dentro un JOB con
    //      Wait-Job -Timeout 1500 (25 min): se WUA si incastra il job viene
    //      ammazzato e il verdetto e' "timeout" — il worker NON si incastra
    //      mai, la macchina resta viva;
    //   3) il client LEGGE status/result.txt con mini-runcommands ogni 10s:
    //      la scheda «Stato» ha il feedback REALE dalla macchina (fase, via,
    //      percentuale, eta' dell'ultima risposta), non un timer;
    //   4) le macchine partono a LOTTI di 4 sfalsati di 45s (obj.wuBatchDelay,
    //      sovrascrivibile negli harness): niente 22x705 MB in parallelo;
    //   5) a capo tempo globale (45 min senza avanzamento) il client manda la
    //      run di pulizia: Stop-Process del pid (belt and suspenders).
    obj.wuBatchDelay = 45000;
    obj.pkgOsWuScanRun = function (ids, size) {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.machs == null)) { pluginHandler.pkgmanager.pkgMsg('Scansione base assente: premi «Scansiona macchine» e poi riprova.'); return; }
            if ((ids == null) || (ids.length === 0)) { return; }
            var base = pluginHandler.pkgmanager.pkgMachBase() + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=' + encodeURIComponent('os-updates-windows/wsusscn2.cab');
            var fsUrl = ((window.pkgmanagerFileServerUrl != null) && (window.pkgmanagerFileServerUrl !== '')) ? String(window.pkgmanagerFileServerUrl) : '';
            // ---- WORKER DETACHED (ver .ps1 multi-riga, solo ASCII) ----
            var wL = [
                '# pkgmanager WUA offline scan - worker DETACHED (v2.38.0)',
                '# Questo processo NON blocca alcun agente: comunica SOLO tramite i',
                '# file status.txt / result.txt nella sua directory.',
                "$ErrorActionPreference = 'Continue'",
                "$dir = 'C:\\Windows\\Temp\\pkgm-wuscan'",
                "$stf = Join-Path $dir 'status.txt'",
                "$resf = Join-Path $dir 'result.txt'",
                "$cab = Join-Path $env:TEMP 'wsusscn2.cab'",
                "$size = " + size,
                "$base = '" + base + "'",
                "$msUrl = 'https://catalog.s.download.windowsupdate.com/microsoftupdate/v6/wsusscan/wsusscn2.cab'",
                "$fsUrl = '" + fsUrl + "'",
                "function Set-St($phase, $extra)",
                "{",
                "    $t = (Get-Date).ToString('o')",
                "    if ($extra)",
                "    {",
                "        Set-Content -Path $stf -Value ('phase:' + $phase + ';t:' + $t + ';' + $extra)",
                "    }",
                "    else",
                "    {",
                "        Set-Content -Path $stf -Value ('phase:' + $phase + ';t:' + $t)",
                "    }",
                "}",
                "function Set-Res($line)",
                "{",
                "    Add-Content -Path $resf -Value $line",
                "}",
                "function Invoke-Download($u, $insec)",
                "{",
                "    # curl in processo separato: la percentuale si legge dalla size del .part",
                "    $part = ($cab + '.part')",
                "    Remove-Item $part -ErrorAction SilentlyContinue",
                "    $sw = '-sS'",
                "    if ($insec) { $sw = '-ksS' }",
                "    $a = @($sw, '-f', '--connect-timeout', '10', '--max-time', '1800', '-o', $part)",
                "    if ($u) { $a = $a + @($u) } else { $a = $a + @($base) }",
                "    $pr = Start-Process -FilePath 'curl.exe' -ArgumentList $a -WindowStyle Hidden -PassThru",
                "    while (-not $pr.HasExited)",
                "    {",
                "        Start-Sleep 5",
                "        $b = 0",
                "        try { $b = (Get-Item $part -ErrorAction Stop).Length } catch { }",
                "        Set-St 'download' ('via:' + $via + ';pct:' + [math]::Round($b * 100.0 / $size) + ';bytes:' + $b)",
                "    }",
                "    return $pr.ExitCode",
                "}",
                "Set-St 'download'",
                "$via = ''",
                "$need = $true",
                "try { $fi = Get-Item $cab -ErrorAction Stop; if ($fi.Length -eq $size) { $need = $false } } catch { }",
                "if (-not $need)",
                "{",
                "    Write-Output ('wsusscn2.cab gia in cache (' + $fi.Length + ' byte): nessuna via necessaria')",
                "    Set-St 'search' 'via:cache'",
                "}",
                "if ($need)",
                "{",
                "    # via 1/3: URL Microsoft diretto, cert VERIFICATO (niente -k)",
                "    & curl.exe -sS -f -I --connect-timeout 10 --max-time 60 $msUrl 2>$null",
                "    if ($LASTEXITCODE -eq 0)",
                "    {",
                "        $via = 'microsoft'",
                "        $c1 = Invoke-Download $msUrl $false",
                "        if (($c1 -eq 0) -and (Test-Path ($cab + '.part')))",
                "        {",
                "            Move-Item ($cab + '.part') $cab -Force",
                "        }",
                "    }",
                "}",
                "if ($need -and (-not (Test-Path $cab)))",
                "{",
                "    # via 2/3: server HTTP del plugin (LAN), cert auto-firmato ok (-k)",
                "    if ($fsUrl -ne '')",
                "    {",
                "        $via = 'lan'",
                "        $c2 = Invoke-Download $fsUrl $true",
                "        if (($c2 -eq 0) -and (Test-Path ($cab + '.part')))",
                "        {",
                "            Move-Item ($cab + '.part') $cab -Force",
                "        }",
                "    }",
                "}",
                "if ($need -and (-not (Test-Path $cab)))",
                "{",
                "    # via 3/3: FALLBACK garantito - copia via pkgstore.ashx",
                "    $via = 'store'",
                "    $c3 = Invoke-Download $null $true",
                "    if (($c3 -eq 0) -and (Test-Path ($cab + '.part')))",
                "    {",
                "        Move-Item ($cab + '.part') $cab -Force",
                "    }",
                "}",
                "if ($need -and (-not (Test-Path $cab)))",
                "{",
                "    Set-Res '__wumisserr:download del cab non riuscito su nessuna via'",
                "    Set-Res '__wumissdone:0'",
                "    Set-St 'done'",
                "    exit",
                "}",
                "if ($need -and ((Get-Item $cab).Length -ne $size))",
                "{",
                "    Set-Res '__wumisserr:cab scaricato con dimensione errata'",
                "    Set-Res '__wumissdone:0'",
                "    Set-St 'done'",
                "    exit",
                "}",
                "Write-Output 'wsusscn2.cab pronto: registrazione del servizio di scansione WUA...'",
                "Set-St 'search'",
                "try",
                "{",
                "    $job = Start-Job -ScriptBlock {",
                "        param($cabPath)",
                "        $sm = New-Object -ComObject Microsoft.Update.ServiceManager",
                "        $svc = $sm.AddScanPackageService('pkgm-offline-scan', $cabPath)",
                "        $se = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher()",
                "        $se.ServerSelection = 3",
                "        $se.ServiceID = [string]$svc.ServiceID",
                "        $res = $se.Search('IsInstalled=0')",
                "        $n = 0",
                "        foreach ($u in $res.Updates)",
                "        {",
                "            $n++",
                "            $kb = ''",
                "            try",
                "            {",
                "                $idsK = @($u.KBArticleIDs)",
                "                if ($idsK.Count -gt 0) { $kb = [string]$idsK[0] }",
                "            }",
                "            catch { }",
                "            Write-Output ('__wumiss:' + $kb + '|' + $u.Title)",
                "        }",
                "        Write-Output ('__wumissdone:' + $n)",
                "    } -ArgumentList $cab",
                "    if (Wait-Job $job -Timeout 1500)",
                "    {",
                "        $out = Receive-Job $job",
                "        Set-Content -Path $resf -Value $out",
                "    }",
                "    else",
                "    {",
                "        # tetto 25 min: ammazza il job e i suoi processi figli",
                "        Stop-Job $job -ErrorAction SilentlyContinue",
                "        Get-CimInstance Win32_Process -Filter ('ParentProcessId=' + $PID) -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq 'powershell.exe' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
                "        Set-Content -Path $resf -Value '__wumisserr:timeout ricerca WUA (25 min) - processo fermato, macchina mai bloccata'",
                "        Set-Res '__wumissdone:0'",
                "    }",
                "}",
                "catch",
                "{",
                "    Set-Res ('__wumisserr:' + $_.Exception.Message)",
                "    Set-Res '__wumissdone:0'",
                "}",
                "if ($need) { Set-Res ('__wuVia:' + $via) } else { Set-Res '__wuVia:cache locale' }",
                "Set-St 'done'",
                "[IO.File]::WriteAllText((Join-Path $dir 'done.flg'), 'x')"
            ];
            var b64 = obj.wuB64(wL.join('\r\n'));
            // ---- LANCIATORE (runcommand breve, 2-3s, poi l'agente e' libero) ----
            var d1 = 'C:\\Windows\\Temp\\pkgm-wuscan';
            var launcherLines = [
                "$ErrorActionPreference='Continue'",
                "$dir='" + d1 + "'",
                "New-Item -Path $dir -ItemType Directory -Force | Out-Null",
                "$pidf=Join-Path $dir 'pid.txt'",
                "if(Test-Path $pidf){ $old=Get-Content $pidf -EA SilentlyContinue; if($old -match '^\\d+$'){ try{ Stop-Process -Id ([int]$old) -Force -ErrorAction SilentlyContinue }catch{ } } }",
                "Set-Content -Path (Join-Path $dir 'status.txt') -Value 'phase:launcher'",
                "$wua=Get-Service wuauserv -ErrorAction SilentlyContinue",
                "if(($wua -eq $null) -or ($wua.Status -ne 'Running')){ Set-Content -Path (Join-Path $dir 'result.txt') -Value '__wumisserr:wuauserv non in esecuzione su questa macchina'; Write-Output '__wumissdone:0'; return }",
                "$pend=Get-ChildItem 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired' -ErrorAction SilentlyContinue",
                "if($pend -ne $null){ Set-Content -Path (Join-Path $dir 'result.txt') -Value '__wumisserr:riavvio in sospeso - fare il reboot e rilanciare la scansione'; Write-Output '__wumissdone:0'; return }",
                "try",
                "{",
                "    [IO.File]::WriteAllText((Join-Path $dir 'worker.ps1'), [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + b64 + "')), [System.Text.Encoding]::UTF8)",
                "    $np=Start-Process powershell.exe -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $dir 'worker.ps1') -WindowStyle Hidden -PassThru",
                "    Set-Content -Path $pidf -Value ([string]$np.Id)",
                "    Write-Output ('__wulaunch:pid=' + $np.Id)",
                "}",
                "catch",
                "{",
                "    Set-Content -Path (Join-Path $dir 'result.txt') -Value ('__wumisserr:avvio worker fallito: ' + $_.Exception.Message)",
                "    Write-Output '__wumissdone:0'",
                "}"
            ];
            var rid = pluginHandler.pkgmanager.pkgD2Pending(ids);
            window.pkgmanagerWuScan = { rid: rid, running: true, started: Date.now(), pollRid: null, machs: {} };
            for (var i2 = 0; i2 < ids.length; i2++) { window.pkgmanagerWuScan.machs[ids[i2]] = { name: run.machs[ids[i2]].name, phase: 'queued', via: null, pct: null, lastAt: null, workerAt: null, missing: null, err: null, done: false }; }
            // LOTTI di 4, sfalsati: la runcommand del lanciatore parte per il primo
            // lotto subito, i successivi ogni obj.wuBatchDelay (45s in produzione).
            var queue = ids.slice(0);
            var CHUNK = 4;
            var sendBatch = function () {
                var batch = queue.splice(0, CHUNK);
                if (batch.length === 0) { return; }
                for (var bi = 0; bi < batch.length; bi++) { window.pkgmanagerWuScan.machs[batch[bi]].phase = 'launcher'; window.pkgmanagerWuScan.machs[batch[bi]].sentAt = Date.now(); }
                meshserver.send({ action: 'runcommands', nodeids: batch, type: 2, cmds: launcherLines.join('\r\n'), runAsUser: 0, reply: true, responseid: rid, timeout: 600 });
                if (queue.length > 0) { setTimeout(sendBatch, obj.wuBatchDelay); }
            };
            sendBatch();
            pluginHandler.pkgmanager.pkgMsg('Scansione WUA offline avviata su ' + ids.length + ' macchina/e Windows (lotti di ' + CHUNK + ', worker DETACHED: l agente non si blocca). Il feedback reale per macchina arriva nella scheda «Stato».');
            pluginHandler.pkgmanager.pkgOsWuScanPoll();
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Scansione WUA fallita: ' + e); }
    };

    obj.pkgOsWuScanParse = function (raw) {
        var out = { missing: [], err: null, done: false };
        try {
            var lines = String(raw || '').split(/\r?\n/);
            for (var i = 0; i < lines.length; i++) {
                var t = lines[i].trim();
                if (t.indexOf('__wumiss:') === 0) {
                    var rest = t.slice(9);
                    var cut = rest.indexOf('|');
                    var kb = ((cut >= 0) ? rest.slice(0, cut) : rest).trim().toUpperCase();
                    if (/^\d+$/.test(kb)) { kb = 'KB' + kb; } // v2.36.0: KBArticleIDs arriva SENZA prefisso ("5066791") — normalizza a "KB5066791"
                    var title = ((cut >= 0) ? rest.slice(cut + 1) : '').trim();
                    out.missing.push({ kb: kb, title: title });
                } else if (t.indexOf('__wumisserr:') === 0) { out.err = t.slice(12); }
                else if (t.indexOf('__wumissdone:') === 0) { out.done = true; }
                else if (t.indexOf('__wuVia:') === 0) { out.via = t.slice(8); } // v2.38.0: quale via ha consegnato il cab
            }
        } catch (e) { }
        return out;
    };

    obj.pkgOsWuStatusParse = function (raw) {
        // v2.38.0: righe "chiave:valore;..." del file di stato del worker detached.
        var out = { phase: null, via: null, pct: null, bytes: null, t: null };
        try {
            var lines = String(raw || '').split(/\r?\n/);
            for (var i = 0; i < lines.length; i++) {
                var t = lines[i].trim();
                if (t === '') { continue; }
                var kv = t.split(';');
                for (var j = 0; j < kv.length; j++) {
                    var c = kv[j].indexOf(':');
                    if (c <= 0) { continue; }
                    var k = kv[j].slice(0, c), v = kv[j].slice(c + 1);
                    if (k === 'phase') { out.phase = v; }
                    else if (k === 'via') { out.via = v; }
                    else if (k === 'pct') { out.pct = parseInt(v, 10); }
                    else if (k === 'bytes') { out.bytes = parseInt(v, 10); }
                    else if (k === 't') { out.t = v; }
                }
            }
        } catch (e) { }
        return out;
    };

    obj.pkgOsWuScanPoll = function () {
        try {
            var ws = window.pkgmanagerWuScan;
            if ((ws == null) || (ws.running !== true)) { return; }
            // 1) incorpora le risposte del lanciatore (rid): ogni macchina con
            //    __wulaunch:pid=N ha il worker PARTITO; senza marker = errore canale.
            var pL = ((window.pkgmanagerD2 != null) && (window.pkgmanagerD2[ws.rid] != null)) ? window.pkgmanagerD2[ws.rid] : null;
            if (pL != null) {
                for (var nidL in ws.machs) {
                    if (pL.results[nidL] == null) { continue; }
                    var m1 = ws.machs[nidL];
                    if (m1.done === true) { continue; }
                    var rawL = String(pL.results[nidL]);
                    var pidM = /__wulaunch:pid=(\d+)/.exec(rawL);
                    if (pidM != null) { m1.phase = 'worker'; m1.workerAt = Date.now(); m1.lastAt = Date.now(); m1.pid = pidM[1]; }
                    else { m1.err = 'lanciatore senza conferma worker (canale o script)'; m1.done = true; m1.phase = 'done'; m1.lastAt = Date.now(); }
                }
            }
            // 2) incorpora le letture di stato del giro PRECEDENTE (pollRid):
            //    status.txt = fase viva; result.txt = verdetto finale.
            var pR = ((ws.pollRid != null) && (window.pkgmanagerD2 != null)) ? window.pkgmanagerD2[ws.pollRid] : null;
            if (pR != null) {
                for (var nidP in ws.machs) {
                    if (pR.results[nidP] == null) { continue; }
                    var m2 = ws.machs[nidP];
                    if (m2.done === true) { continue; }
                    var rawP = String(pR.results[nidP]);
                    var parts = rawP.split(/---RES---/);
                    var stP = pluginHandler.pkgmanager.pkgOsWuStatusParse(parts[0]);
                    if (stP.phase != null) {
                        m2.phase = stP.phase; m2.lastAt = Date.now();
                        if (stP.via != null) { m2.via = stP.via; }
                        if (stP.pct != null) { m2.pct = stP.pct; }
                        if (stP.bytes != null) { m2.bytes = stP.bytes; }
                        if (stP.phase === 'done') { m2.workerAt = null; }
                    }
                    var prP = pluginHandler.pkgmanager.pkgOsWuScanParse((parts.length > 1) ? parts.slice(1).join('---RES---') : '');
                    if (prP.done === true) {
                        m2.done = true; m2.phase = 'done'; m2.missing = prP.missing; m2.err = prP.err; m2.lastAt = Date.now();
                        if (prP.via != null) { m2.via = prP.via; }
                        var runP = window.pkgmanagerOsScan;
                        if ((runP != null) && (runP.machs != null) && (runP.machs[nidP] != null)) { runP.machs[nidP].wuMissing = prP.missing; runP.machs[nidP].wuErr = prP.err; runP.machs[nidP].wuVia = prP.via; }
                    }
                }
                try { delete window.pkgmanagerD2[ws.pollRid]; } catch (eD) { }
                ws.pollRid = null;
            }
            // 3) macchine ancora vive = senza risultato finale
            var running = [];
            for (var nidR in ws.machs) { var m3 = ws.machs[nidR]; if ((m3.done !== true) && (m3.phase !== 'queued')) { running.push(nidR); } }
            // 4) capo tempo globale: worker senza avanzamento per 45 min -> pulizia (kill pid)
            var CAP = 45 * 60 * 1000;
            var CAPL = 10 * 60 * 1000;
            for (var nidC = 0; nidC < running.length; nidC++) {
                var m4 = ws.machs[running[nidC]];
                if ((m4.workerAt == null) && (m4.sentAt != null) && ((Date.now() - m4.sentAt) > CAPL)) { m4.err = 'lanciatore senza risposta in 10 min - agente non risponde (riavvio macchina)'; m4.done = true; m4.phase = 'done'; continue; }
                if ((m4.workerAt != null) && ((Date.now() - m4.workerAt) > CAP)) {
                    var killLines = [
                        "$pidf=Join-Path 'C:\\Windows\\Temp\\pkgm-wuscan' 'pid.txt'",
                        "if(Test-Path $pidf){ $old=Get-Content $pidf -EA SilentlyContinue; if($old -match '^\\d+$'){ try{ Stop-Process -Id ([int]$old) -Force -ErrorAction SilentlyContinue }catch{ } } }",
                        "$resf=Join-Path 'C:\\Windows\\Temp\\pkgm-wuscan' 'result.txt'",
                        "if(-not (Test-Path $resf)){ Set-Content -Path $resf -Value '__wumisserr:timeout globale - worker fermato dopo 45 min' }",
                        "Write-Output '__wumissdone:0'"
                    ];
                    var ridK = pluginHandler.pkgmanager.pkgD2Pending([running[nidC]]);
                    meshserver.send({ action: 'runcommands', nodeids: [running[nidC]], type: 2, cmds: killLines.join('\r\n'), runAsUser: 0, reply: true, responseid: ridK, timeout: 300 });
                    m4.err = 'timeout globale - worker fermato dopo 45 min'; m4.done = true; m4.phase = 'done';
                }
            }
            // ricompute running dopo i cap
            running = [];
            for (var nidR2 in ws.machs) { var m5 = ws.machs[nidR2]; if ((m5.done !== true) && (m5.phase !== 'queued')) { running.push(nidR2); } }
            var total = Object.keys(ws.machs).length;
            var got = total - running.length;
            if (got >= total) {
                ws.running = false;
                var errN = 0, missTot = 0;
                for (var nid3 in ws.machs) { if (ws.machs[nid3].err != null) { errN++; } if (ws.machs[nid3].missing != null) { missTot += ws.machs[nid3].missing.length; } }
                try { delete window.pkgmanagerD2[ws.rid]; } catch (e2) { }
                pluginHandler.pkgmanager.pkgMsg('Scansione WUA offline completata: ' + got + '/' + total + ' macchine — ' + missTot + ' aggiornamenti mancanti in totale' + ((errN > 0) ? (' (' + errN + ' in errore)') : '') + '. Ricalcolo il piano col verdetto WUA.');
                pluginHandler.pkgmanager.pkgOsMachinesRender();
                pluginHandler.pkgmanager.pkgOsPlanRequest(true);
                return;
            }
            // 5) nuova lettura di stato (un solo comando per tutte le macchine attive)
            if (running.length > 0) {
                var readLines = [
                    "$stf=Join-Path 'C:\\Windows\\Temp\\pkgm-wuscan' 'status.txt'",
                    "$rsf=Join-Path 'C:\\Windows\\Temp\\pkgm-wuscan' 'result.txt'",
                    "if(Test-Path $stf){ Get-Content $stf }",
                    "Write-Output '---RES---'",
                    "if(Test-Path $rsf){ Get-Content $rsf }"
                ];
                var rid2 = pluginHandler.pkgmanager.pkgD2Pending(running);
                ws.pollRid = rid2;
                meshserver.send({ action: 'runcommands', nodeids: running, type: 2, cmds: readLines.join('\r\n'), runAsUser: 0, reply: true, responseid: rid2, timeout: 120 });
            }
            // 6) la scheda «Stato» si rinfresca col feedback reale appena letto
            pluginHandler.pkgmanager.pkgInstallProgressRender();
            setTimeout(function () { pluginHandler.pkgmanager.pkgOsWuScanPoll(); }, 10000);
        } catch (e) { console.log('pkgmanager wu scan poll failed: ' + e); window.pkgmanagerWuScan = (window.pkgmanagerWuScan || null); setTimeout(function () { pluginHandler.pkgmanager.pkgOsWuScanPoll(); }, 10000); }
    };

    // Poll the pending scan (1s) until every machine answered or 180s cap.
    obj.pkgOsScanPoll = function () {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (run.done)) { return; }
            var p = ((window.pkgmanagerD2 != null) && (window.pkgmanagerD2[run.rid] != null)) ? window.pkgmanagerD2[run.rid] : null;
            var got = 0, total = 0;
            if (p != null) {
                for (var nid in run.machs) {
                    var r = p.results[nid];
                    if (r == null) { continue; }
                    var parsed = pluginHandler.pkgmanager.pkgOsScanParse(r);
                    run.machs[nid].info = parsed.info;
                    run.machs[nid].items = parsed.items;
                    run.machs[nid].audit = parsed.audit; // v2.1.2
                    run.machs[nid].got = true;
                }
            }
            for (var nid2 in run.machs) { total++; if (run.machs[nid2].got) { got++; } }
            pluginHandler.pkgmanager.pkgOsScanRender();
            // v2.6.2: PIANO INCREMENTALE — appena una macchina NUOVA risponde
            // (e non e' l'ultima che chiude la scansione) parte il calcolo del
            // piano su quelle che hanno risposto; le lente non bloccano.
            // Debounce 2s: una raffica di risposte = un ricalcolo, non dieci.
            var setNow = [];
            for (var nid3 in run.machs) { if (run.machs[nid3].got) { setNow.push(nid3); } }
            setNow = setNow.sort().join(',');
            if ((run.planSet == null)) { run.planSet = ''; run.planAt = 0; }
            if ((got > 0) && (got < total) && (setNow != run.planSet) && ((Date.now() - run.planAt) >= 2000)) {
                run.planSet = setNow; run.planAt = Date.now();
                pluginHandler.pkgmanager.pkgOsPlanRequest(true); // parziale: solo chi ha risposto
            }
            if ((got < total) && ((Date.now() - run.started) < 180000)) {
                setTimeout(function () { pluginHandler.pkgmanager.pkgOsScanPoll(); }, 1000);
            } else {
                try { delete window.pkgmanagerD2[run.rid]; } catch (e2) { }
                run.done = true;
                pluginHandler.pkgmanager.pkgOsScanRender();
                pluginHandler.pkgmanager.pkgOsMachinesRender(); // v2.2.1
                pluginHandler.pkgmanager.pkgOsPlanRequest(); // v2.0.8: piano automatico a scansione finita (v2.6.2: solo chi ha risposto)
                pluginHandler.pkgmanager.pkgMsg('Scansione completata: ' + got + '/' + total + ' macchine' + ((got < total) ? ' — ' + (total - got) + ' senza risposta (riga in attesa; riscansiona quando torna)' : '') + ' — «Scarica aggiornamenti» fa scaricare i pacchetti mancanti al server.');
            }
        } catch (e) { console.log('pkgmanager os scan poll failed: ' + e); }
    };

    // Per-machine scan table (machine, OS, level, item count, stato).
    // v2.2.3: la tabella "Scansione aggiornamenti OS" e' stata tolta: le
    // stesse informazioni (versione OS, voci inventario, stato) stanno nelle
    // righe del riquadro "Macchine scansionate". Il render esiste solo per
    // non toccare i punti di poll/call esistenti.
    obj.pkgOsScanRender = function () {
        try { pluginHandler.pkgmanager.pkgOsMachinesRender(); } catch (e) { console.log('pkgmanager os scan render failed: ' + e); }
    };

    // Download the scan report as JSON (the downloader's input file).
    obj.pkgOsScanExport = function () {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (!run.done)) { pluginHandler.pkgmanager.pkgMsg('Nessuna scansione completata da esportare: prima fai «Scansiona macchine».'); return; }
            var machines = [];
            for (var nid in run.machs) {
                var m = run.machs[nid];
                if (m.meshOnly === true) { continue; } // v2.38.3: seminate senza inventario non esportabili
                machines.push({ id: nid, name: m.name, os: m.os, osInfo: { name: ((m.info != null) && (m.info.length > 0)) ? m.info[0] : '', version: ((m.info != null) && (m.info.length > 1)) ? m.info[1] : '', codename: ((m.info != null) && (m.info.length > 2)) ? m.info[2] : '' }, items: m.items.slice(0), wu: ((m.wuMissing != null) ? m.wuMissing : null) });
            }
            var report = { tool: 'pkgmanager', pluginVersion: '1.8.0', generated: new Date().toISOString(), machines: machines };
            var blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
            var a = document.createElement('a');
            var d = new Date();
            a.href = URL.createObjectURL(blob);
            a.download = 'os-scan-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + '.json';
            document.body.appendChild(a); a.click();
            setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) { } }, 2000);
            pluginHandler.pkgmanager.pkgMsg('Report esportato (' + machines.length + ' macchine) — fallback meshos-fetch: il percorso principale è «Scarica aggiornamenti» nel server.');
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Esportazione fallita: ' + e); }
    };

    // v1.7.0: «Scarica aggiornamenti» — the INTEGRATED downloader. Sends the
    // completed scan inventory to the server, which fetches the vendor
    // indexes, computes the missing updates per Linux machine (delta +
    // dependency closure), downloads the .deb files DIRECTLY into
    // store/<bundle-id>/ and builds+saves the kind:'os' bundle by itself
    // (through the v1.6.1 import path: every file re-verified server-side,
    // admin-guarded). The managed machines never touch the internet —
    // installs keep flowing from THIS server over the LAN. Windows/macOS
    // machines come back as "skipped" in the bundle description (best
    // effort: meshos-fetch.js --kb/--macos stays the fallback).
    // v1.9.0: «Esporta downloader…» — COMPILED, one binary per OS (like the
    // meshagents). Asks the platform (auto-detected from the admin browser),
    // the SERVER patches the scan inventory into the binary's embedded slot
    // and serves it over /pkgstore.ashx (LAN). THE flow for an AIRGAP server:
    // run it on any machine with internet, copy os-updates/ into the store
    // (My Files -> Pacchetti (pkgmanager)) and «Importa manifest…».
    // 'py' keeps the v1.8.0 stand-alone Python script as the fallback.
    obj.pkgOsExportDownloader = function () {
        try {
            var run = window.pkgmanagerOsScan;
            if ((run == null) || (!run.done)) { pluginHandler.pkgmanager.pkgMsg('Nessuna scansione completata: prima fai «Scansiona macchine».'); return; }
            var guess = 'linux-x64';
            try {
                var np = (String(navigator.platform || '') + ' ' + String(navigator.userAgent || '')).toLowerCase();
                if (np.indexOf('win') >= 0) { guess = 'win-x64'; }
                else if (np.indexOf('mac') >= 0) { guess = ((np.indexOf('arm64') >= 0) ? 'macos-arm64' : 'macos-x64'); }
            } catch (e2) { }
            // v1.9.2: menu a discesa inline invece del prompt testuale
            var bar = document.getElementById('pkgOsExportBar');
            if (bar == null) {
                bar = document.createElement('div');
                bar.id = 'pkgOsExportBar';
                bar.style.cssText = 'margin:8px 0;padding:10px;border:1px solid #bbb;border-radius:6px;background:#f9f9f9;display:none';
                var sum = document.getElementById('pkgmanagerPkgSummary');
                var tw = document.getElementById('pkgmanagerTableWrap');
                if ((sum != null) && (sum.parentNode != null) && (sum.parentNode.parentNode != null)) { sum.parentNode.parentNode.insertBefore(bar, sum.parentNode.nextSibling); }
                else if (tw != null) { tw.parentNode.insertBefore(bar, tw); }
                else { bar.style.cssText += ';position:fixed;top:60px;left:40%;z-index:1000'; document.body.appendChild(bar); }
                bar.innerHTML = '<span style="font-weight:bold">Piattaforma del downloader compilato:</span> <select id="pkgOsExportSel" style="padding:3px 5px">' +
                    '<option value="wingui">WINDOWS - GUI PowerShell (.ps1) [consigliato]</option>' +
                    '<option value="linux-x64">Linux 64 bit (linux-x64)</option>' +
                    '<option value="linux-arm64">Linux ARM64 (linux-arm64)</option>' +
                    '<option value="linux-arm">Linux ARM (linux-arm)</option>' +
                    '<option value="win-x64">Binario Windows 64 bit [SOLO pacchetti Linux]</option>' +
                    '<option value="win-x86">Windows 32 bit (win-x86)</option>' +
                    '<option value="macos-x64">macOS Intel (macos-x64)</option>' +
                    '<option value="macos-arm64">macOS Apple Silicon (macos-arm64)</option>' +
                    '<option value="py">Script Python standalone (py)</option>' +
                    '</select> <input type=button value="Esporta" onclick="pluginHandler.pkgmanager.pkgOsExportGo()"> <input type=button value="Annulla" onclick="var b=document.getElementById(\'pkgOsExportBar\'); if(b!=null){b.style.display=\'none\';}">';
            }
            var sel = document.getElementById('pkgOsExportSel');
            if (sel != null) { sel.value = guess; }
            bar.style.display = '';
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Esportazione fallita: ' + e); }
    };

    // v1.9.2: conferma del menu a discesa — costruisce e invia la richiesta
    obj.pkgOsExportGo = function () {
        try {
            var sel = document.getElementById('pkgOsExportSel');
            var xplat = (sel != null) ? String(sel.value) : '';
            if (xplat.trim() == '') { pluginHandler.pkgmanager.pkgMsg('Seleziona una piattaforma.'); return; }
            var bar = document.getElementById('pkgOsExportBar');
            if (bar != null) { bar.style.display = 'none'; }
            var run = window.pkgmanagerOsScan;
            var machines = [];
            for (var nid in run.machs) {
                var m = run.machs[nid];
                if (m.meshOnly === true) { continue; } // v2.38.3: seminate senza inventario non esportabili
                machines.push({ id: nid, name: m.name, os: m.os, osInfo: { name: ((m.info != null) && (m.info.length > 0)) ? m.info[0] : '', version: ((m.info != null) && (m.info.length > 1)) ? m.info[1] : '', codename: ((m.info != null) && (m.info.length > 2)) ? m.info[2] : '' }, items: m.items.slice(0), wu: ((m.wuMissing != null) ? m.wuMissing : null) });
            }
            var xact = (xplat.trim() == 'wingui') ? 'winguiexport' : 'exportdownloader';
            meshserver.send({ action: 'plugin', plugin: 'pkgmanager', pluginaction: xact, platform: xplat.trim(), machines: machines });
            pluginHandler.pkgmanager.pkgMsg('Generazione del downloader ' + xplat.trim() + ' in corso (inventario incorporato)…');
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Esportazione fallita: ' + e); }
    };

    // v1.9.0: server reply carrying the export. Binary path: the patched
    // per-platform binary sits in store/_downloader/ (inventory embedded,
    // patched byte-for-byte server-side) — fetched over /pkgstore.ashx (LAN)
    // and saved. Python path (platform 'py'): the script text arrives in the
    // message and is saved directly.
    obj.pkgDownloaderReady = function (server, message) {
        try {
            var m = (message != null) ? message : {};
            if (m.platform != null) {
                var fn = String(m.file || ('meshos-downloader-' + m.platform));
                var url = location.origin + '/pkgstore.ashx?t=' + encodeURIComponent(window.pkgmanagerToken) + '&p=' + encodeURIComponent('_downloader/' + fn);
                fetch(url).then(function (r) {
                    if (!r.ok) { throw new Error('HTTP ' + r.status); }
                    return r.blob();
                }).then(function (blob) {
                    var a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = fn;
                    document.body.appendChild(a); a.click();
                    setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e3) { } }, 2000);
                    var runCmd = ((String(m.platform).indexOf('win') === 0) ? (fn + ' --max 3') : ('chmod +x ' + fn + ' && ./' + fn + ' --max 3'));
                    pluginHandler.pkgmanager.pkgMsg('Downloader COMPILATO esportato: ' + fn + ' (' + Math.round(blob.size / 1048576) + 'MB, inventario incorporato) — su una macchina con internet: ' + runCmd + ' (o senza --max per tutto) → copia os-updates/ nello store (My Files) → «Importa manifest…».');
                }).catch(function (err) { pluginHandler.pkgmanager.pkgMsg('Download del downloader fallito: ' + err); });
                return;
            }
            var script = String(m.script || '');
            if (script == '') { pluginHandler.pkgmanager.pkgMsg('Il server non ha prodotto il downloader.'); return; }
            var isPs1 = (/\.ps1$/i.test(String(m.filename || '')));
            var blob2 = new Blob([script], { type: (isPs1 ? 'text/plain' : 'text/x-python') });
            var a2 = document.createElement('a');
            a2.href = URL.createObjectURL(blob2);
            a2.download = String(m.filename || 'meshos-downloader.py');
            document.body.appendChild(a2); a2.click();
            setTimeout(function () { try { URL.revokeObjectURL(a2.href); a2.remove(); } catch (e4) { } }, 2000);
            if (isPs1) { pluginHandler.pkgmanager.pkgMsg('Downloader WINDOWS (GUI) esportato: ' + a2.download + ' (' + Math.round(script.length / 1024) + 'KB, piano incorporato) — copialo su una macchina Windows con internet, click destro → Esegui con PowerShell (se bloccato: Proprietà → Sblocca), scegli la cartella e premi AVVIA; poi copia i file + manifest.json nello store e «Importa manifest…».'); }
            else { pluginHandler.pkgmanager.pkgMsg('Downloader Python esportato: ' + a2.download + ' (' + Math.round(script.length / 1024) + 'KB, inventario incorporato) — eseguilo con python3 su una macchina con internet, copia os-updates/ nello store (My Files) e «Importa manifest…».'); }
        } catch (e) { pluginHandler.pkgmanager.pkgMsg('Esportazione fallita: ' + e); }
    };

    obj.pkgOsTable = function () {
        try {
            var cat = window.pkgmanagerCatalog;
            var w = document.getElementById('pkgmanagerTableWrap');
            if ((cat == null) || (cat.packages == null) || (w == null)) return;
            var bundles = [];
            for (var i = 0; i < cat.packages.length; i++) {
                if (pluginHandler.pkgmanager.pkgOsKind(cat.packages[i]) == 'os') { bundles.push(cat.packages[i]); }
            }
            var sel = pluginHandler.pkgmanager.pkgSelectedNodes();
            var oses = {}; for (var q = 0; q < sel.length; q++) { oses[pluginHandler.pkgmanager.pkgTargetOs(sel[q])] = 1; }
            var osList = Object.keys(oses);
            var shown = [];
            for (var q2 = 0; q2 < bundles.length; q2++) {
                var p2 = bundles[q2]; var okp = true;
                for (var k2 = 0; k2 < osList.length; k2++) { if (p2[osList[k2]] == null) { okp = false; break; } }
                if (okp) { shown.push(p2); }
            }
            var note = document.getElementById('pkgmanagerFilterNote');
            if (note != null) { note.innerText = (osList.length ? ('(' + shown.length + ' di ' + bundles.length + ' mostrati — OS di destinazione: ' + osList.join(', ') + ')') : '(' + bundles.length + ' di ' + bundles.length + ' — seleziona le macchine per filtrare per OS)'); }
            w.innerHTML = pluginHandler.pkgmanager.pkgTableHtml(shown, 'sidebar', osList);
            var sum = document.getElementById('pkgmanagerSelSummary');
            if (sum != null) { sum.innerText = (sel.length ? (sel.length + ' macchina/e selezionata/e — Install gira su TUTTE, raggruppate per OS.') : 'Seleziona le macchine di destinazione a destra; l\'elenco dei bundle si filtra per i loro OS.'); }
            pluginHandler.pkgmanager.pkgPkgSummary();
        } catch (e) { console.log('pkgmanager os table failed: ' + e); }
    };

    obj.pkgTableHtml = function (pkgs, mode, osList) {
        try {
            var sidebar = (mode == 'sidebar');
            var click = 'pluginHandler.pkgmanager.pkgInstall'; // per-row Install kept in the per-device tab mode only
            var x = '<table style="border-collapse:collapse;width:100%">';
            x += '<tr style="text-align:left;border-bottom:1px solid #ccc">' + (sidebar ? '<th style="padding:4px;width:26px"></th>' : '') + '<th style="padding:4px">Pacchetto</th><th style="padding:4px">OS</th><th style="padding:4px">Descrizione</th><th style="padding:4px"></th></tr>';
            for (var i = 0; i < ((pkgs != null) ? pkgs.length : 0); i++) {
                var p = pkgs[i];
                var osl = [];
                if (p.linux != null) { osl.push('Linux'); }
                if (p.windows != null) { osl.push('Windows'); }
                if (p.macos != null) { osl.push('macOS'); }
                // Airgap: a def that needs a store artifact missing on the server
                // gets its Install button disabled (drop the file on the server).
                var missing = false;
                if (mode == 'sidebar') {
                    for (var k = 0; k < ((osList != null) ? osList.length : 0); k++) {
                        var def = p[osList[k]];
                        if ((def != null) && (def.artifact != null) && ((def.artifactMissing === true) || (def.sha384 == null))) { missing = true; break; }
                    }
                }
                // v1.2.0: SELECTABLE rows. Sidebar mode has NO per-row button —
                // ONE "Installa selezionati" + ONE "Elimina selezionati" above the
                // table run the whole batch (selection kept in
                // window.pkgmanagerSelPkg so re-renders never lose it).
                var cbtd = '';
                if (sidebar) {
                    var on = ((window.pkgmanagerSelPkg != null) && (window.pkgmanagerSelPkg[p.id] === true));
                    cbtd = '<td style="padding:4px;width:26px"><input type=checkbox class="pkgmanagerPkgCb" value="' + EscapeHtml(p.id) + '"' + (on ? ' checked' : '') + (missing ? ' title="Artefatto mancante nello store: l\'installazione verra rifiutata"' : '') + ' onchange="pluginHandler.pkgmanager.pkgPkgToggle()"></td>';
                }
                var btntd = '<td style="padding:4px"></td>';
                if (!sidebar) {
                    var btn = (missing
                        ? '<input type=button value="Install" disabled title="Artefatto mancante nello store del server (plugins/pkgmanager/store/' + EscapeHtml(p.id) + ')" style="opacity:0.5">'
                        : '<input type=button value="Install" onclick="' + click + '(\'' + EscapeHtml(p.id) + '\')">');
                    btntd = '<td style="padding:4px">' + btn + '</td>';
                }
                // v2.0.7: i bundle OS (def.artifacts[]) mostrano il CONTENUTO
                // per OS: numero + elenco file in un <details> espandibile.
                var contents = '';
                var oslB = ['linux', 'windows', 'macos'];
                for (var cb = 0; cb < oslB.length; cb++) {
                    var defB = p[oslB[cb]];
                    if ((defB == null) || (Array.isArray(defB.artifacts) !== true) || (defB.artifacts.length == 0)) { continue; }
                    var lstB = defB.artifacts;
                    var visB = lstB.slice(0, 25).map(function (s) { return EscapeHtml(String(s)); }).join('<br>');
                    contents += '<div style="margin-top:4px"><b>' + oslB[cb] + '</b>: ' + lstB.length + ' file <details style="display:inline-block"><summary style="cursor:pointer;color:#06c;font-size:11px">elenco</summary><div style="font-size:11px;color:#555;max-height:200px;overflow-y:auto;word-break:break-all;padding:4px;border:1px solid #ddd;border-radius:4px;margin-top:4px;max-width:420px">' + visB + ((lstB.length > 25) ? '<br>… <i>+' + (lstB.length - 25) + ' altri</i>' : '') + '</div></details></div>';
                }
                var descHtml = EscapeHtml(p.description || '');
                if (contents != '') { descHtml += contents; }
                x += '<tr style="border-bottom:1px solid #eee">' + cbtd + '<td style="padding:4px"><b>' + EscapeHtml(p.name) + '</b></td><td style="padding:4px">' + EscapeHtml(osl.join(', ')) + '</td><td style="padding:4px">' + descHtml + '</td>' + btntd + '</tr>';
            }
            x += '</table>';
            return x;
        } catch (e) { return '<div style="color:red">render error</div>'; }
    };

    // MULTI-TARGET install: run the package on ALL selected machines in ONE
    // pending/results dialog. Group the targets by OS, open a single d2runBegin
    // tracking every nodeid, then send one rights-checked runcommands per OS
    // group reusing that responseid. Airgap: each group command is composed from
    // the group OS def ({{url}} LAN artifact URL + {{sha384}} verification).
    // v1.2.0 — package SELECTION (checkbox rows) + batch Install/Delete.
    // Selection lives in window.pkgmanagerSelPkg so a table re-render (e.g.
    // a machine checkbox change) never loses it; the summary counts it.
    obj.pkgPkgToggle = function () {
        try {
            if (window.pkgmanagerSelPkg == null) { window.pkgmanagerSelPkg = {}; }
            var cbs = document.querySelectorAll('.pkgmanagerPkgCb');
            for (var i = 0; i < cbs.length; i++) { window.pkgmanagerSelPkg[cbs[i].value] = cbs[i].checked; }
            pluginHandler.pkgmanager.pkgPkgSummary();
        } catch (e) { }
    };
    obj.pkgPkgSelectAll = function (on) {
        try {
            if (window.pkgmanagerSelPkg == null) { window.pkgmanagerSelPkg = {}; }
            var cbs = document.querySelectorAll('.pkgmanagerPkgCb');
            for (var i = 0; i < cbs.length; i++) { cbs[i].checked = (on === true); window.pkgmanagerSelPkg[cbs[i].value] = (on === true); }
            pluginHandler.pkgmanager.pkgPkgSummary();
        } catch (e) { }
    };
    obj.pkgPkgSummary = function () {
        try {
            var el = document.getElementById('pkgmanagerPkgSummary');
            if (el == null) return;
            var n = 0;
            var cbs = document.querySelectorAll('.pkgmanagerPkgCb');
            for (var i = 0; i < cbs.length; i++) { if (cbs[i].checked) { n++; } }
            el.innerText = (n > 0) ? (n + ' pacchett' + ((n == 1) ? 'o selezionato' : 'i selezionati')) : 'nessun pacchetto selezionato';
        } catch (e) { }
    };
    // BATCH RUN: every selected package x every selected machine. One
    // runcommands per OS|type group, the group's package commands joined
    // with newlines so each machine reports ONE combined result in the
    // shared pending/results dialog. Delete runs the optional per-OS
    // "uninstall" command (no artifact required).
    obj.pkgBatchRun = function (kind) {
        try {
            var cat = window.pkgmanagerCatalog;
            if ((cat == null) || (cat.packages == null)) { pluginHandler.pkgmanager.pkgMsg('Catalogo non caricato.'); return; }
            pluginHandler.pkgmanager.pkgPkgToggle(); // sync checkboxes -> store
            var selPkg = [];
            var cbs = document.querySelectorAll('.pkgmanagerPkgCb');
            for (var i = 0; i < cbs.length; i++) {
                if (!cbs[i].checked) { continue; }
                for (var j = 0; j < cat.packages.length; j++) { if (cat.packages[j].id == cbs[i].value) { selPkg.push(cat.packages[j]); break; } }
            }
            if (selPkg.length == 0) { pluginHandler.pkgmanager.pkgMsg('Seleziona almeno un pacchetto (checkbox a sinistra).'); return; }
            var sel = pluginHandler.pkgmanager.pkgSelectedNodes();
            if (sel.length == 0) { pluginHandler.pkgmanager.pkgMsg('Seleziona almeno una macchina di destinazione a destra.'); return; }
            var groups = {}, allids = [];
            for (var i = 0; i < sel.length; i++) {
                var n = sel[i];
                if ((n.conn & 1) == 0) { continue; }
                var os = pluginHandler.pkgmanager.pkgTargetOs(n);
                if (groups[os] == null) { groups[os] = []; }
                groups[os].push(n._id); allids.push(n._id);
            }
            if (allids.length == 0) { pluginHandler.pkgmanager.pkgMsg('Nessuna macchina connessa selezionata.'); return; }
            var sends = {};
            for (var os in groups) {
                for (var pi = 0; pi < selPkg.length; pi++) {
                    var pkg = selPkg[pi];
                    var def = pkg[os];
                    if (def == null) { pluginHandler.pkgmanager.pkgMsg('"' + pkg.name + '" non ha una definizione per ' + os + '.'); return; }
                    var cmd = null;
                    if (kind == 'delete') {
                        if ((def.uninstall == null) || (String(def.uninstall).trim() == '')) {
                            if (String(def.kind || '') == 'os') { continue; } // v1.6.0: OS bundle without uninstall: skipped, not fatal
                            pluginHandler.pkgmanager.pkgMsg('"' + pkg.name + '" (' + os + '): comando di disinstallazione mancante — aggiungilo in «Gestione pacchetti» o «Creazione pacchetti».'); return;
                        }
                        cmd = pluginHandler.pkgmanager.pkgCompose(pkg, { type: def.type, cmd: String(def.uninstall), timeout: def.timeout });
                    } else {
                        cmd = pluginHandler.pkgmanager.pkgCompose(pkg, def);
                    }
                    if (cmd == null) { pluginHandler.pkgmanager.pkgMsg('"' + pkg.name + '" (' + os + '): artefatto mancante nello store — copialo in plugins/pkgmanager/store/' + EscapeHtml(pkg.id) + '/ sul server.'); return; }
                    var key = os + '|' + def.type;
                    if (sends[key] == null) { sends[key] = { type: def.type, cmds: [], timeout: 0, nodeids: groups[os] }; }
                    sends[key].cmds.push(String(cmd));
                    var to = (def.timeout || 300); if (to > sends[key].timeout) { sends[key].timeout = to; }
                }
            }
            // v2.0.2: se c'è il dialogo del fork (d2runBegin) usalo; altrimenti
            // pending interno + riassunto via pkgMsg (UI ufficiale).
            var hasD2Dialog = (typeof d2runBegin == 'function');
            var responseid = hasD2Dialog ? d2runBegin(allids) : pluginHandler.pkgmanager.pkgD2Pending(allids);
            for (var key in sends) {
                var g = sends[key];
                meshserver.send({ action: 'runcommands', nodeids: g.nodeids, type: g.type, cmds: g.cmds.join('\n'), runAsUser: 0, reply: true, responseid: responseid, timeout: g.timeout });
            }
            pluginHandler.pkgmanager.pkgMsg(((kind == 'delete') ? 'Eliminazione' : 'Installazione') + ' airgap di ' + selPkg.length + ' pacchett' + ((selPkg.length == 1) ? 'o' : 'i') + ' su ' + allids.length + ' macchina/e avviata — artefatti serviti da questo server in LAN' + (hasD2Dialog ? '; output nel dialogo dei risultati.' : '; riepilogo qui a fine esecuzione.'));
            if (!hasD2Dialog) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), ((kind == 'delete') ? 'Eliminazione' : 'Installazione') + ' completata', (sends[key] != null ? ((parseInt(sends[key].timeout) || 300) + 120) * 1000 : 420000)); }
        } catch (e) { console.log('pkgmanager batch run failed: ' + e); }
    };

    // Compose and run on ONE machine (per-device tab path).
    obj.pkgRunOn = function (n, pkgid) {
        try {
            var cat = window.pkgmanagerCatalog;
            if ((cat == null) || (cat.packages == null)) { pluginHandler.pkgmanager.pkgMsg('Catalogo non caricato.'); return; }
            var pkg = null;
            for (var i = 0; i < cat.packages.length; i++) { if (cat.packages[i].id == pkgid) { pkg = cat.packages[i]; break; } }
            if (pkg == null) { pluginHandler.pkgmanager.pkgMsg('Pacchetto sconosciuto.'); return; }
            if ((n == null) || ((n.conn & 1) == 0)) { pluginHandler.pkgmanager.pkgMsg('Dispositivo di destinazione non connesso.'); return; }
            var os = pluginHandler.pkgmanager.pkgTargetOs(n);
            var def = pkg[os];
            if (def == null) { pluginHandler.pkgmanager.pkgMsg('Nessun install per questo OS (' + os + ').'); return; }
            var cmd = pluginHandler.pkgmanager.pkgCompose(pkg, def);
            if (cmd == null) { pluginHandler.pkgmanager.pkgMsg('"' + pkg.name + '" (' + os + '): artefatto mancante nello store del server.'); return; }
            var hasD2Dialog2 = (typeof d2runBegin == 'function');
            var responseid = hasD2Dialog2 ? d2runBegin([n._id]) : pluginHandler.pkgmanager.pkgD2Pending([n._id]);
            meshserver.send({ action: 'runcommands', nodeids: [n._id], type: def.type, cmds: cmd, runAsUser: 0, reply: true, responseid: responseid, timeout: (def.timeout || 300) });
            pluginHandler.pkgmanager.pkgMsg('Installazione airgap di "' + pkg.name + '" avviata su ' + n.name + (hasD2Dialog2 ? ' — output nel dialogo dei risultati.' : ' — riepilogo qui a fine esecuzione.'));
            if (!hasD2Dialog2) { pluginHandler.pkgmanager.pkgD2PollSummary(responseid, Date.now(), 'Installazione di "' + pkg.name + '" su ' + n.name + ' completata', ((parseInt(def.timeout) || 300) + 120) * 1000); }
        } catch (e) { console.log('pkgmanager run failed: ' + e); }
    };

    // Per-device tab (p19 "Plugins") entry: single target, the current device.
    obj.pkgInstall = function (pkgid) {
        pluginHandler.pkgmanager.pkgRunOn((typeof currentNode != 'undefined') ? currentNode : null, pkgid);
    };

    obj.pkgMsg = function (t) {
        try {
            var m = document.getElementById('pkgmanagerMsg');
            if (m != null) { m.innerText = t; try { m.scrollIntoView({ block: 'nearest' }); } catch (e1) { } }
            var m2 = document.getElementById('pkgmanagerMsgTab');
            if (m2 != null) { m2.innerText = t; }
        } catch (e) { }
    };

    // ---- Server-side ----
    // v2.37.0: FILE SERVER HTTP del PLUGIN — serve wsusscn2.cab (e solo quel
    // file, path FISSO) alla macchina senza che il plugin dipenda da nulla:
    // solo il modulo http nativo di Node, nessuna porta privilegiata (il server
    // MeshCentral gira come utente normale), nessuna dipendenza esterna. Il
    // cab viene servito SOLO in questo percorso, solo col token giusto (il
    // token è quello dei download, dlToken.txt persistente): niente path
    // parametrico = niente traversal, niente listing, niente upload. L'URL si
    // compone dall'IP LAN reale dell'agente (il server si scopre da sé).
    obj.pkgFileServer = null;
    obj.pkgFileServerStart = function (callback) {
        try {
            if ((obj.pkgFileServer != null) && (obj.pkgFileServer.listening === true)) { if (typeof callback == 'function') { callback(obj.pkgFileServerUrl()); } return; }
            var httpMod = require('http');
            var srv = httpMod.createServer(function (req, res) {
                try {
                    var u = new URL(req.url, 'http://127.0.0.1');
                    var q = u.searchParams;
                    if (q.get('t') !== obj.dlToken) { res.writeHead(403, { 'Content-Type': 'text/plain' }); res.end('Forbidden'); return; }
                    if ((req.method !== 'GET') && (req.method !== 'HEAD')) { res.writeHead(405, { 'Content-Type': 'text/plain' }); res.end('Method Not Allowed'); return; }
                    var fp = parent.path.join(obj.storePath, 'os-updates-windows', 'wsusscn2.cab');
                    parent.fs.stat(fp, function (err, st) {
                        if ((err != null) || (!st.isFile())) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
                        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(st.size), 'Cache-Control': 'no-store' });
                        if (req.method === 'HEAD') { res.end(); return; }
                        parent.fs.createReadStream(fp).pipe(res);
                    });
                } catch (e2) { try { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end('Error'); } catch (e3) { } }
            });
            srv.on('error', function (errS) {
                obj.pkgFileServer = null;
                obj.plog('pkgFileServer errore: ' + errS);
                if (typeof callback == 'function') { callback(null); }
            });
            // Porta effimera: 0 = il sistema operativo sceglie una porta libera
            // (sempre > 1024, niente root). L'IP di binding è 0.0.0.0: la
            // macchina deve poter raggiungere il server sulla LAN.
            srv.listen(0, '0.0.0.0', function () {
                var addr = srv.address();
                var port = ((addr != null) ? addr.port : 0);
                obj.pkgFileServer = srv;
                obj.pkgFileServerPort = port;
                obj.plog('pkgFileServer in ascolto su 0.0.0.0:' + port + ' (serve wsusscn2.cab al token)');
                if (typeof callback == 'function') { callback(obj.pkgFileServerUrl(null)); }
            });
        } catch (eF) {
            obj.plog('pkgFileServer avvio fallito: ' + eF);
            if (typeof callback == 'function') { callback(null); }
        }
    };
    // URL del server HTTP del plugin per le macchine. L'host NON viene dalle
    // impostazioni del server (nessun override da configurare): il server e'
    // lo stesso processo Node, quindi usa l'IP LAN reale dell'host (IPv4 non
    // interna). hintHost haPriorita' solo se e' un IP puro: il client puo'
    // passargli location.hostname quando lo conosce (tipicamentegia' un IP in
    // LAN). Niente DNS, IP puro, nessuna configurazione richiesta.
    obj.pkgFileServerUrl = function (hintHost) {
        try {
            if ((obj.pkgFileServer == null) || (obj.pkgFileServer.listening !== true)) { return null; }
            var addr = obj.pkgFileServer.address();
            var port = ((addr != null) ? addr.port : 0);
            var ipHost = null;
            var h = (hintHost != null) ? String(hintHost) : '';
            if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) { ipHost = h; }
            if ((ipHost == null) || (ipHost === '')) {
                try {
                    var osm = require('os');
                    var ifs = osm.networkInterfaces();
                    for (var k in ifs) {
                        var lst = ifs[k];
                        for (var j = 0; j < lst.length; j++) {
                            var it = lst[j];
                            if ((it.family === 'IPv4') && (it.internal !== true) && (String(it.address).indexOf('127.') !== 0)) { ipHost = it.address; break; }
                        }
                        if (ipHost != null) { break; }
                    }
                } catch (eNI) { }
            }
            if ((ipHost == null) || (ipHost === '')) { return null; }
            return 'http://' + String(ipHost) + ':' + String(port) + '/pkgmanager-cab?t=' + encodeURIComponent(obj.dlToken);
        } catch (eU) { return null; }
    };
    // AIRGAP STORE: artifacts are dropped manually on the server in
    // <datapath>/plugins/pkgmanager/store/<package-id>/<artifact-file> (or
    // uploaded from the management page) and are served to the AGENT over the
    // LAN via /pkgstore.ashx (GET download: per-process token; POST
    // upload/delete: session-authenticated full site admin). Devices download
    // from THIS server only — no internet is ever involved.
    // v2.9.4: dlToken PERSISTENTE — prima si rigenerava a OGNI avvio: gli
    // script di installazione in volo sulle macchine pingano con il token
    // incorporato alla partenza; dopo un riavvio del server (update plugin,
    // crash) il token era un altro -> 403 su OGNI ping -> il resume mostrava
    // il salvato ma NIENTE di nuovo e il pannello sembrava morto (il caso di
    // Mauro). Ora il token vive su disco (dlToken.txt): chi lo pinga con
    // quello vecchio continua a passare anche dopo il riavvio.
    obj.dlTokenFile = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'dlToken.txt');
    obj.dlToken = null;
    try {
        var tokOld = String(parent.fs.readFileSync(obj.dlTokenFile, 'utf8')).trim();
        if (/^[0-9a-f]{48}$/i.test(tokOld)) { obj.dlToken = tokOld.toLowerCase(); }
    } catch (eT1) { }
    if (obj.dlToken == null) {
        obj.dlToken = crypto.randomBytes(24).toString('hex');
        try { parent.fs.mkdirSync(parent.path.dirname(obj.dlTokenFile), { recursive: true }); parent.fs.writeFileSync(obj.dlTokenFile, obj.dlToken); } catch (eT2) { obj.plog('dlToken non salvato su disco: ' + eT2); }
    }
    obj.installProg = {}; // v2.7.0: avanzamento install via ping HTTP (op=instprog)
    obj.pingFallbackLogged = {}; // v2.9.5: un log per rid dei ping accettati col fallback
    // v2.10.0 REGISTRO «MACCHINE DA TENERE D'OCCHIO» (richiesta di Mauro):
    // quando parte l'aggiornamento di una macchina si segna data/ora/macchina;
    // la voce ESCE dal registro quando la run termina (marker di fine) OPPURE
    // quando la macchina risulta Aggiornata nel piano (missing==0). Una voce
    // per macchina (l'ultima run vince), persistita in install-runs/watch.json
    // cosi' sopravvive ai riavvii. Il pannello mostra QUESTO registro — niente
    // piu' run fantasma riprese dal passato.
    obj.watchPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'install-runs', 'watch.json');
    obj.watch = {};
    try { var wJ = JSON.parse(parent.fs.readFileSync(obj.watchPath, 'utf8')); if ((wJ != null) && (typeof wJ == 'object')) { obj.watch = wJ; } } catch (eW1) { }
    obj.watchSave = function () {
        try {
            parent.fs.mkdirSync(parent.path.dirname(obj.watchPath), { recursive: true });
            parent.fs.writeFileSync(obj.watchPath, JSON.stringify(obj.watch));
        } catch (eW2) { obj.plog('watch save fallito: ' + eW2); }
    };
    obj.watchAdd = function (nid, name, rid, kind, mode) {
        try {
            if ((nid == null) || (String(nid) == '')) { return; }
            obj.watch[nid] = { nid: String(nid), name: String(name || nid), rid: String(rid || ''), kind: String(kind || '?'), mode: ((mode != null) ? String(mode) : null), started: Date.now() };
            obj.watchSave();
            obj.plog('registro: AGGIUNTA ' + obj.watch[nid].name + ' (aggiornamento ' + kind + ')');
        } catch (eA) { }
    };
    obj.watchDel = function (nid, why) {
        try {
            if ((nid == null) || (obj.watch[nid] == null)) { return; }
            obj.plog('registro: RIMOSSA ' + obj.watch[nid].name + ' (' + String(why || '?') + ')');
            delete obj.watch[nid];
            obj.watchSave();
        } catch (eD) { }
    };
    obj.watchDelByHost = function (hostname, why) {
        try {
            var h = String(hostname || '').toLowerCase();
            if (h == '') { return; }
            for (var nid in obj.watch) {
                var n2 = String(obj.watch[nid].name || '').toLowerCase();
                if ((n2 == h) || (n2.indexOf(h) == 0) || (h.indexOf(n2) == 0)) { obj.watchDel(nid, why); return; }
            }
        } catch (eB) { }
    };
    // v2.10.0: poda del registro sul piano — una macchina AGGIORNATA
    // (missing==0) non e' piu' da tenere d'occhio.
    obj.watchPrune = function (grp) {
        try {
            if ((grp == null) || (grp.machUpd == null) || (obj.watch == null)) { return; }
            for (var nid in obj.watch) {
                if ((grp.machUpd[nid] != null) && (grp.machUpd[nid].missing === 0)) { obj.watchDel(nid, 'risulta Aggiornata nel piano'); }
            }
        } catch (eP) { }
    };
    // v2.11.0 REGISTRO NON-APPLICABILI (il punto 2 di Mauro: le macchine
    // «fanno tutti i passaggi ma risultano sempre non aggiornate»): un KB
    // che wusa rifiuta come NON APPLICABILE (0x80240017 — es. la CU .NET
    // 4.8.1 su una macchina senza quel runtime) o GIA' INSTALLATO
    // (2359297) non compare MAI in Get-HotFix: la riga restava «mancante»
    // per sempre e la macchina non diventava mai «Aggiornata». Il ping di
    // avanzamento (op=instprog) registra qui i KB coperti per macchina; il
    // piano li salta come target. Chiave: nome macchina (quello del ping,
    // [Environment]::MachineName — match fuzzy come il registro watch).
    // Persistito: install-runs/na.json.
    obj.naPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'install-runs', 'na.json');
    obj.na = {};
    try { var naJ1 = JSON.parse(parent.fs.readFileSync(obj.naPath, 'utf8')); if ((naJ1 != null) && (typeof naJ1 == 'object')) { obj.na = naJ1; } } catch (eNa1) { }
    obj.naSave = function () {
        try {
            parent.fs.mkdirSync(parent.path.dirname(obj.naPath), { recursive: true });
            parent.fs.writeFileSync(obj.naPath, JSON.stringify(obj.na));
        } catch (eNa2) { obj.plog('na save fallito: ' + eNa2); }
    };
    obj.naAdd = function (machName, kb) {
        try {
            if ((machName == null) || (String(machName) == '') || (kb == null) || (String(kb) == '')) { return; }
            var mn = String(machName);
            if (obj.na[mn] == null) { obj.na[mn] = {}; }
            obj.na[mn][String(kb).toUpperCase()] = Date.now();
            obj.naSave();
            obj.plog('non-applicabili: ' + mn + ' copre ' + String(kb).toUpperCase());
        } catch (eNa3) { }
    };
    obj.naFor = function (machName) {
        try {
            if ((obj.na == null) || (machName == null) || (String(machName) == '')) { return null; }
            var nL = String(machName).toLowerCase();
            for (var nk in obj.na) {
                if (obj.na[nk] == null) { continue; }
                var kL = String(nk).toLowerCase();
                if ((kL == nL) || (nL.indexOf(kL) == 0) || (kL.indexOf(nL) == 0)) { return obj.na[nk]; }
            }
        } catch (eNa4) { }
        return null;
    };

    // v2.15.0: TORNA INDIETRO — toglie la marca di una macchina dal registro
    // non-applicabili (match fuzzy identico a naFor). Serve al tasto
    // «Togli marca»: la macchina torna alla verita' del catalogo (se riceve
    // ESU gli aggiornamenti tornano ad apparire come mancanti).
    obj.naDel = function (machName) {
        try {
            if ((obj.na == null) || (machName == null) || (String(machName) == '')) { return false; }
            var nL = String(machName).toLowerCase();
            for (var nk in obj.na) {
                if (obj.na[nk] == null) { continue; }
                var kL = String(nk).toLowerCase();
                if ((kL == nL) || (nL.indexOf(kL) == 0) || (kL.indexOf(nL) == 0)) { delete obj.na[nk]; obj.naSave(); obj.plog('non-applicabili: marca tolta a ' + nk); return true; }
            }
        } catch (eNa5) { }
        return false;
    };

    // v2.9.0: RESUME DELLE INSTALLAZIONI — il registro progresso viveva solo
    // in RAM: riavvio del server/plugin (update, crash) = pannello perso e
    // nessuna traccia di dove erano le macchine. Ogni run ora viene scritta
    // su disco: install-runs/inst-<rid>.json (meta: kind/mode/machines/
    // started/done) + inst-<rid>.log (righe pingate, una JSON per riga).
    // Al boot il registro si ricarica dalle run non completate (ultime 24h)
    // e la vista OS le riprende: pannello ripopolato + poll riattivato.
    obj.installRunsDir = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'install-runs');
    obj.saveRunMeta = function (rid) {
        try {
            var pr2 = obj.installProg[rid];
            if ((pr2 == null) || (pr2.meta == null)) { return; }
            parent.fs.mkdirSync(obj.installRunsDir, { recursive: true });
            parent.fs.writeFileSync(parent.path.join(obj.installRunsDir, 'inst-' + String(rid).replace(/[^a-zA-Z0-9_-]/g, '_') + '.json'), JSON.stringify(pr2.meta));
        } catch (eM2) { obj.plog('run meta save fallita (' + rid + '): ' + eM2); }
    };
    obj.appendRunLine = function (rid7, m7, l7) {
        try {
            parent.fs.mkdirSync(obj.installRunsDir, { recursive: true });
            // appendSYNC (~300 byte): la riga e' su disco PRIMA che il ping
            // risponda 204 — nessuna riga persa se il server muore subito dopo
            parent.fs.appendFileSync(parent.path.join(obj.installRunsDir, 'inst-' + String(rid7).replace(/[^a-zA-Z0-9_-]/g, '_') + '.log'), JSON.stringify({ t: Date.now(), m: String(m7).slice(0, 64), l: String(l7).slice(0, 300) }) + '\n');
        } catch (eA2) { }
    };
    obj.loadInstallRuns = function () {
        try {
            var names2 = [];
            try { names2 = parent.fs.readdirSync(obj.installRunsDir); } catch (eR2) { return; }
            var now2 = Date.now();
            for (var i2 = 0; i2 < names2.length; i2++) {
                if (/\.json$/.test(names2[i2]) !== true) { continue; }
                var full2 = parent.path.join(obj.installRunsDir, names2[i2]);
                var meta2 = null;
                try { meta2 = JSON.parse(parent.fs.readFileSync(full2)); } catch (eJ2) { }
                var log2 = full2.replace(/\.json$/, '.log');
                var hasLog = false;
                try { hasLog = parent.fs.statSync(log2).isFile(); } catch (eL2) { }
                if ((meta2 == null) || (meta2.done === true) || (meta2.started == null) || ((now2 - meta2.started) > (24 * 3600 * 1000))) {
                    try { parent.fs.unlinkSync(full2); } catch (eU2) { } // v2.9.0: cleanup run vecchie/completate
                    if (hasLog) { try { parent.fs.unlinkSync(log2); } catch (eU3) { } }
                    continue;
                }
                var rid2 = String(meta2.rid || '');
                if ((rid2 == '') || (obj.installProg[rid2] != null)) { continue; }
                var pr3 = obj.installProg[rid2] = { machs: {}, meta: meta2 };
                if (hasLog) {
                    var lines2 = [];
                    try { lines2 = String(parent.fs.readFileSync(log2)).split(/\r?\n/); } catch (e3b) { }
                    for (var li2 = 0; li2 < lines2.length; li2++) {
                        var t2 = null;
                        try { t2 = JSON.parse(lines2[li2]); } catch (eP2) { }
                        if ((t2 == null) || (t2.m == null) || (t2.l == null)) { continue; }
                        var pm3 = pr3.machs[t2.m];
                        if (pm3 == null) { pm3 = pr3.machs[t2.m] = { seq: 0, lines: [] }; }
                        if (pm3.lines.length < 2000) { pm3.lines.push(String(t2.l)); pm3.seq++; }
                        if (t2.t != null) { pr3.lastAt = t2.t; }
                    }
                }
                obj.plog('run installazione RIPRESA dal disco: ' + rid2 + ' (macchine: ' + Object.keys(meta2.machines || {}).length + ')');
            }
        } catch (eL3) { obj.plog('loadInstallRuns fallito: ' + eL3); }
    };
    obj.loadInstallRuns();
    obj.storePath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'store');
    obj.artifactCache = {}; // "<pkgid>/<file>" -> { sha384, mtime }
    // v2.0.7: MUTEX per le scritture del catalogo. I bundle multipli creati
    // in un solo osfetch fanno save CONCORRENTI: read-modify-write paralleli
    // su catalog.json si perdono a vicenda (un bundle spariva). Catena di
    // promise: ogni save/delete si accoda.
    obj.catalogWriteChain = Promise.resolve();
    obj.enqueueCatalogWrite = function (fn) {
        obj.catalogWriteChain = obj.catalogWriteChain.then(fn, fn);
        return obj.catalogWriteChain;
    };
    obj.webRef = null;      // webserver module ref (session users), set by the hook
    try { parent.fs.mkdirSync(obj.storePath, { recursive: true }); } catch (e) { }

    // ---- v1.1.0: the store as a NAVIGABLE FOLDER in "My Files" ----
    // Symlink "Pacchetti (pkgmanager)" -> store inside the My Files area of
    // every FULL SITE ADMIN. The core tree follows symlinks (readFilesRec
    // statSync), so the folder is browsable + downloadable via the standard
    // downloadfile.ashx with ZERO core changes. Non-admins never get the
    // link; stale links (admin rights revoked) are removed. A real file/dir
    // the user made with the same name is NEVER touched. Non-recursive
    // delete of the link removes only the link; the plugin recreates both
    // the store dir and the link at every startup.
    obj.storeLinkName = 'Pacchetti (pkgmanager)';
    obj.syncStoreLinks = function () {
        try {
            var db = parent.parent.db;
            if ((db == null) || (typeof db.GetAllType != 'function')) { return; }
            db.GetAllType('user', function (err, docs) {
                if (err != null) { obj.plog('user scan failed: ' + err); return; }
                if (docs == null) { return; }
                for (var i = 0; i < docs.length; i++) {
                    var u = docs[i];
                    if ((u == null) || (u._id == null)) { continue; }
                    var isAdmin = (u.siteadmin === 0xFFFFFFFF);
                    var us = String(u._id).split('/');
                    var domainx = ((us[1] != null) && (us[1].length > 0)) ? ('domain-' + us[1]) : 'domain';
                    var userdir = parent.path.join(parent.parent.filespath, domainx, 'user-' + us[2]);
                    var link = parent.path.join(userdir, obj.storeLinkName);
                    try { parent.fs.mkdirSync(userdir, { recursive: true }); } catch (e) { }
                    var st = null;
                    try { st = parent.fs.lstatSync(link); } catch (e) { }
                    if (st != null) {
                        // Never touch a real (non-symlink) item the user made.
                        if (st.isSymbolicLink() !== true) { continue; }
                        try { parent.fs.unlinkSync(link); } catch (e) { }
                    }
                    if (isAdmin) {
                        try { parent.fs.symlinkSync(obj.storePath, link, 'junction'); }
                        catch (e) { obj.plog('store link failed for ' + u._id + ': ' + e); }
                    }
                }
            });
        } catch (e) { obj.plog('syncStoreLinks failed: ' + e); }
    };
    // callHook('server_startup') fires after the DB is assigned: the links
    // exist before any admin can log in and browse "My Files".
    obj.server_startup = function () {
        try { parent.fs.mkdirSync(obj.storePath, { recursive: true }); } catch (e) { }
        obj.syncStoreLinks();
        obj.pkgFileServerStart(function () { }); // v2.37.0: il server HTTP del plugin e' sempre pronto (cab via LAN, nessuna configurazione)
        obj.pkgConfigInvariantCheck(); // v2.0.4
        obj.pkgAutoRestartCheck(); // v2.1.6
        if (!obj.pkgPollStarted) { // v2.1.7: poll — copre anche l'install dalla
            // schermata Plugin, dove il core chiama require() che restituisce il
            // modulo IN CACHE (codice vecchio): questo modulo nota il nuovo
            // config.json a disco entro 60s e riavvia via canale launcher.
            obj.pkgPollStarted = true;
            obj.pkgPollTimer = setInterval(function () { obj.pkgAutoRestartCheck(); }, 60000);
            if (obj.pkgPollTimer.unref) { try { obj.pkgPollTimer.unref(); } catch (e4) { } }
        }
    };

    // v2.1.6: AUTO-RESTART dopo install/update del plugin. Dopo l'install il
    // core fa require() del modulo, ma Node restituisce il modulo IN CACHE
    // (codice vecchio) e chiama comunque server_startup(): se la versione nel
    // config.json A DISCO e' diversa da quella in esecuzione, i file sono
    // aggiornati ma non attivi -> riavvio graceful del server. Il launcher
    // MeshCentral rileva la riga 'Server restart...' su stdout e rilancia il
    // figlio in 500ms (stesso canale del comando console 'restartserver').
    // Disattivabile con "autoRestartOnUpdate": false in config.json.
    obj.pkgRestartScheduled = false;
    obj.pkgAutoRestartCheck = function () {
        try {
            var disk = JSON.parse(parent.fs.readFileSync(obj.pkgLocalConfigPath));
            var auto = (disk.autoRestartOnUpdate !== false);
            var active = (globalThis.__pkgmanagerActiveVersion || obj.version);
            if (auto && (typeof disk.version == 'string') && (disk.version !== obj.version) && (disk.version !== active) && !obj.pkgRestartScheduled) {
                obj.pkgRestartScheduled = true;
                obj.plog('versione ' + disk.version + ' installata su disco (in esecuzione ' + obj.version + '); riavvio del server tra 2 secondi per caricare il nuovo codice...');
                setTimeout(function () { console.log('Server restart...'); process.exit(0); }, 2000);
                return true;
            }
        } catch (e) { }
        return false;
    };

    // v2.0.4: GUARDIA INVARIANTE configUrl (prevenzione crash-loop schermata
    // Plugin). Il core (pluginHandler.getPluginLatest) MATCHA il campo
    // configUrl DENTRO il config.json scaricato contro l'URL registrato del
    // record plugin; se non coincidono fa reject() dentro un forEach (che non
    // interrompe il loop) -> TypeError + unhandled rejection -> Node 24 ESCE.
    // Difese:
    //  1) forza i campi configUrl/downloadUrl del config.json LOCALE ai
    //     valori canonici (il core copia il file locale nel record DB al load:
    //     record sempre allineato al prossimo avvio; qui aggiorniamo anche il
    //     record subito via db.updatePlugin, stessa chiamata del core);
    //  2) verifica il config REMOTO: logga un ERRORE chiaro se il campo non
    //     e' auto-riferente (release sbagliata -> da correggere sul repo).
    obj.canonicalConfigUrl = 'https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/config.json';
    obj.canonicalDownloadUrl = 'https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/pkgmanager-code-latest.zip';
    obj.pkgLocalConfigPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'config.json');
    obj.pkgConfigInvariantCheck = function () {
        var local = null;
        try { local = JSON.parse(parent.fs.readFileSync(obj.pkgLocalConfigPath)); } catch (e) { obj.plog('config invariant: config.json locale non leggibile: ' + e); return; }
        try {
            var changed = false;
            if (local.configUrl !== obj.canonicalConfigUrl) { local.configUrl = obj.canonicalConfigUrl; changed = true; }
            if (local.downloadUrl !== obj.canonicalDownloadUrl) { local.downloadUrl = obj.canonicalDownloadUrl; changed = true; }
            if (changed) {
                parent.fs.writeFileSync(obj.pkgLocalConfigPath, JSON.stringify(local, null, 2));
                obj.plog('config invariant: config.json locale RIPUNTATO ai canonical URL (era disallineato).');
                try {
                    parent.parent.db.getPlugins(function (err, docs) {
                        if ((err != null) || (docs == null)) { return; }
                        for (var i in docs) {
                            if (docs[i].shortName == 'pkgmanager') { try { parent.parent.db.updatePlugin(docs[i]._id, local); } catch (e2) { } break; }
                        }
                    });
                } catch (e) { }
            }
        } catch (e) { obj.plog('config invariant (locale) failed: ' + e); }
        // 2) verifica remota (best effort)
        try {
            fetch(obj.canonicalConfigUrl).then(function (r) { return r.text(); }).then(function (t) {
                try {
                    var rc = JSON.parse(t);
                    if (rc.configUrl !== obj.canonicalConfigUrl) {
                        obj.plog('ERRORE INVARIANTE config: il config.json REMOTO (' + obj.canonicalConfigUrl + ') dichiara configUrl="' + rc.configUrl + '" != URL servito — la schermata Plugin CRASHERA\' su MeshCentral ufficiale (correggere il campo nel repo, release nuova).');
                    } else {
                        obj.plog('config invariant OK (remoto auto-riferente, v' + rc.version + ').');
                    }
                } catch (e2) { obj.plog('config invariant: config remoto non JSON: ' + e2); }
            }).catch(function (e3) { obj.plog('config invariant: verifica remota saltata (' + e3 + ')'); });
        } catch (e) { }
    };

    // Route registration follows the core pattern (webserver.js setupHTTPHandlers:
    // callHook('hook_setupHttpHandlers', webserverObj, serverObj) -> obj.app).
    obj.hook_setupHttpHandlers = function (webserver, server) {
        try {
            obj.webRef = webserver;
            // v2.18.0: rifiuti dell'agente chiusi lato SERVER — il result
            // «Run commands can't execute / Run commands failed» torna al
            // browser via routeAgentCommand, ma se il browser e' chiuso la run
            // resta aperta per sempre e la macchina resta bloccata nel registro
            // watch (le 24 voci «in corso» di Mauro). Qui la risposta chiude la
            // run indipendentemente dal browser: riga RIFIUTATO nel log + voce
            // watch liberata.
            try {
                var origRAC = webserver.routeAgentCommand;
                if (typeof origRAC == 'function') {
                    webserver.routeAgentCommand = function (command, domainid, nodeid, meshid) {
                        try {
                            if ((command != null) && (command.type == 'runcommands') && (command.result != null) && (command.responseid != null)) {
                                var resR = String(command.result);
                                if ((resR.indexOf("can't execute") >= 0) || (resR.indexOf('Run commands failed') >= 0)) {
                                    var ridR = String(command.responseid).slice(0, 64);
                                    var prR = obj.installProg[ridR];
                                    if ((prR != null) && (prR.machs != null) && (prR.machs[String(nodeid)] != null) && (prR.machs[String(nodeid)].done !== true)) {
                                        prR.machs[String(nodeid)].done = true;
                                        var nmR = ((prR.meta != null) && (prR.meta.machines != null)) ? String(prR.meta.machines[String(nodeid)] || nodeid) : nodeid;
                                        try { obj.appendRunLine(ridR, nmR, 'RIFIUTATO DALL\'AGENTE: ' + resR); } catch (eRL) { }
                                        obj.watchDel(String(nodeid), 'rifiutata dall\'agente: ' + resR);
                                    }
                                }
                            }
                        } catch (eRAC) { }
                        origRAC(command, domainid, nodeid, meshid);
                    };
                    obj.plog('routeAgentCommand wrappata: i rifiuti dell\'agente chiudono la run lato server');
                }
            } catch (eW3) { }
            for (var i in server.config.domains) {
                var d = server.config.domains[i];
                if ((d.dns != null) || (d.share != null)) { continue; }
                webserver.app.get(d.url + 'pkgstore.ashx', function (req, res) { obj.handleStoreGet(req, res); });
                webserver.app.post(d.url + 'pkgstore.ashx', webserver.bodyParser.raw({ type: function () { return true; }, limit: '512mb' }), function (req, res) { obj.handleStorePost(req, res); });
            }
            obj.plog('/pkgstore.ashx registered (airgap artifact route: GET download + POST upload/delete)');
        } catch (e) { obj.plog('route registration failed: ' + e); }
    };

    // GET: agent/browser download, gated by the per-process token (composed
    // into {{url}}). Same path-safety rules as POST.
    obj.handleStoreGet = function (req, res) {
        try {
            // v2.9.5: AUTH a DUE VIE per il ping di avanzamento — il token si
            // rigenerava a ogni boot e la run in volo lo portava incorporato
            // dalla partenza: dopo un update del plugin OGNI ping era 403 e il
            // pannello restava muto (il caso di Mauro). Ora il ping
            // (op=instprog) passa ANCHE se il RID della run e' noto al server
            // (registro persistito su disco: e' casualo e vale per run note);
            // i DOWNLOAD veri restano SOLO a token. Cosi' le run sopravvivono
            // a qualunque rotazione di token.
            var op7q = ((req.query != null) ? String(req.query.op || '') : '');
            if (op7q == 'instprog') {
                var ridQ = String(((req.query.rid != null) ? req.query.rid : '')).slice(0, 64);
                var tokQ = String(((req.query.t != null) ? req.query.t : ''));
                if ((tokQ !== obj.dlToken) && (obj.installProg[ridQ] == null)) { res.status(403).send('Forbidden'); return; }
                if ((tokQ !== obj.dlToken) && (obj.pingFallbackLogged != null) && (obj.pingFallbackLogged[ridQ] !== true)) {
                    if (obj.pingFallbackLogged[ridQ] == null) {
                        obj.pingFallbackLogged[ridQ] = true;
                        obj.plog('ping con token vecchio accettato via rid noto: ' + ridQ + ' (rotazione token superata)');
                    }
                }
            } else if ((req.query == null) || (req.query.t !== obj.dlToken)) { res.status(403).send('Forbidden'); return; }
            // v2.7.0: PROGRESSO INSTALLAZIONE (op=instprog) — la macchina
            // pinga il server a OGNI step con lo stesso token dei download
            // (curl); il client legge con il poll pluginaction 'instprog'.
            // Serve perche' l'agente MeshCentral bufferizza l'output del
            // comando e lo consegna SOLO a fine esecuzione: cosi' l'avanzamento
            // e' reale anche durante i wusa lunghi.
            if (String(req.query.op || '') == 'instprog') {
                var rid7 = String(req.query.rid || '').slice(0, 64);
                var m7 = String(req.query.m || '').slice(0, 64);
                var l7 = String(req.query.l || '').slice(0, 300);
                if ((rid7 != '') && (m7 != '') && (l7 != '')) {
                    var pr7 = obj.installProg[rid7];
                    if (pr7 == null) { pr7 = obj.installProg[rid7] = { machs: {} }; }
                    if (pr7.cleanup != null) { try { clearTimeout(pr7.cleanup); } catch (eC7) { } }
                    pr7.lastAt = Date.now();
                    pr7.cleanup = setTimeout(function () { try { delete obj.installProg[rid7]; } catch (eD7) { } }, 24 * 3600 * 1000); // v2.9.0: TTL 24h (coerente col persist su disco)
                    var pm7 = pr7.machs[m7];
                    if (pm7 == null) { pm7 = pr7.machs[m7] = { seq: 0, lines: [] }; }
                    if (pm7.lines.length < 2000) { pm7.lines.push(l7); pm7.seq++; }
                    obj.appendRunLine(rid7, m7, l7); // v2.9.0: riga persistita su disco (resume)
                    // v2.11.0: esito wusa per file -> registro NON-APPLICABILI
                    // (NON APPLICABILE 0x80240017 / gia installato 2359297):
                    // la macchina non e' piu' target di quei KB nel piano.
                    if (/NON APPLICABILE/i.test(l7) || /gia installato/i.test(l7)) {
                        var fm7 = /^([^:\r\n]+):/.exec(l7);
                        if (fm7 != null) {
                            var kbs7 = String(fm7[1]).match(/(?:KB|kb)\d+/g) || [];
                            for (var kb7i = 0; kb7i < kbs7.length; kb7i++) { obj.naAdd(m7, kbs7[kb7i].toUpperCase()); }
                        }
                    }
                    if (l7.indexOf('__pkgmInstallDone') >= 0) { obj.watchDelByHost(m7, 'run terminata (' + rid7 + ')'); } // v2.10.0: la voce ESCE quando la macchina finisce
                }
                try { res.status(204).end(); } catch (eE7) { }
                return;
            }
            var p = String(req.query.p || '');
            var full = parent.path.join(obj.storePath, p);
            if ((full.indexOf(obj.storePath) !== 0) || (full == obj.storePath) || (p.indexOf('..') >= 0)) { res.status(400).send('Bad path'); return; }
            parent.fs.stat(full, function (err, st) {
                if ((err != null) || (!st.isFile())) { res.status(404).send('Not found'); return; }
                res.setHeader('Content-Length', st.size);
                res.setHeader('Content-Type', 'application/octet-stream');
                parent.fs.createReadStream(full).pipe(res);
            });
        } catch (e) { try { res.status(500).send('Error'); } catch (e2) { } }
    };

    // POST: artifact upload (raw body = file bytes) and artifact delete.
    // Session-authenticated (cookie), FULL SITE ADMIN only.
    obj.handleStorePost = function (req, res) {
        try {
            var wu = ((obj.webRef != null) && (req.session != null) && (req.session.userid != null)) ? obj.webRef.users[req.session.userid] : null;
            if ((wu == null) || (wu.siteadmin !== 0xFFFFFFFF)) { res.status(403).json({ ok: false, error: 'Solo gli amministratori del server possono gestire gli artefatti.' }); return; }
            var p = String(req.query.p || '');
            var op = String(req.query.op || '');
            if (op == 'plugupd') {
                // v1.9.6: file di aggiornamento del plugin -> .update-pending.js
                // (path FISSO, nessun parametro di percorso: zero traversal).
                // PRIMA della validazione del percorso: questa opzione non usa `p`.
                // NB: le dichiarazioni p/op stanno SOPRA il ramo (var hoisting: se
                // il ramo le precedesse, op sarebbe undefined e il ramo morto).
                if (!(Buffer.isBuffer(req.body)) || (req.body.length == 0)) { res.status(400).json({ ok: false, error: 'Corpo vuoto.' }); return; }
                parent.fs.writeFile(obj.updatePendingPath, req.body, function (e4) {
                    if (e4 != null) { try { res.status(500).json({ ok: false, error: String(e4) }); } catch (e5) { } return; }
                    var hu = crypto.createHash('sha384').update(req.body).digest('hex');
                    obj.plog('plugin update uploaded (' + req.body.length + ' bytes, sha384=' + hu.slice(0, 16) + '...) by ' + wu._id);
                    try { res.json({ ok: true, sha384: hu, size: req.body.length }); } catch (e5) { }
                });
                return;
            }
            var full = parent.path.join(obj.storePath, p);
            if ((full.indexOf(obj.storePath) !== 0) || (full == obj.storePath) || (p.indexOf('..') >= 0)) { res.status(400).json({ ok: false, error: 'Percorso non valido.' }); return; }
            if (op == 'del') {
                parent.fs.stat(full, function (err, st) {
                    if ((err != null) || (!st.isFile())) { res.status(404).json({ ok: false, error: 'Artefatto non presente.' }); return; }
                    parent.fs.unlink(full, function (e2) {
                        if (e2 != null) { res.status(500).json({ ok: false, error: String(e2) }); return; }
                        obj.plog('artifact deleted: ' + p);
                        res.json({ ok: true });
                    });
                });
                return;
            }
            if (op != 'upload') { res.status(400).json({ ok: false, error: 'Operazione sconosciuta.' }); return; }
            var body = req.body;
            if (!(Buffer.isBuffer(body)) || (body.length == 0)) { res.status(400).json({ ok: false, error: 'Corpo vuoto.' }); return; }
            parent.fs.mkdir(parent.path.dirname(full), { recursive: true }, function (e3) {
                if (e3 != null) { res.status(500).json({ ok: false, error: String(e3) }); return; }
                parent.fs.writeFile(full, body, function (e4) {
                    if (e4 != null) { res.status(500).json({ ok: false, error: String(e4) }); return; }
                    var h = crypto.createHash('sha384').update(body).digest('hex');
                    obj.plog('artifact uploaded: ' + p + ' (' + body.length + ' bytes) by ' + wu._id);
                    res.json({ ok: true, sha384: h, size: body.length });
                });
            });
        } catch (e) { try { res.status(500).json({ ok: false, error: String(e) }); } catch (e2) { } }
    };

    // SHA-384 + size of a store artifact (cached by mtime); flags artifactMissing.
    // v1.3.0: enrich ONE def file (name + 1-based index) with its SHA-384
    // from the store. Bundles collect per-index hashes in def.sha384s; index
    // 1 also back-fills the legacy def.sha384. Any missing file marks the
    // whole def unusable (airgap safety: install is refused).
    obj.pkgArtifactInfo = function (pkgid, name, idx, def, callback) {
        var key = pkgid + '/' + name;
        var full = parent.path.join(obj.storePath, pkgid, name);
        parent.fs.stat(full, function (err, st) {
            var miss = function () { def.artifactMissing = true; delete def.sha384; delete def.sha384s; callback(); return; };
            if ((err != null) || (!st.isFile())) { miss(); return; }
            var c = obj.artifactCache[key];
            var fill = function (h) {
                if (def.sha384s == null) { def.sha384s = {}; }
                def.sha384s[idx] = h;
                if (idx == 1) { def.sha384 = h; def.artifactSize = st.size; }
                def.artifactMissing = false; callback();
            };
            if ((c != null) && (c.mtime == st.mtimeMs)) { fill(c.sha384); return; }
            parent.fs.readFile(full, function (err2, data) {
                if (err2 != null) { miss(); return; }
                var h = crypto.createHash('sha384').update(data).digest('hex');
                obj.artifactCache[key] = { sha384: h, mtime: st.mtimeMs };
                fill(h);
            });
        });
    };

    // Sanitize one per-OS def coming from the management UI.
    obj.sanitizeDef = function (def) {
        if ((def == null) || (typeof def.cmd != 'string') || (def.cmd.trim() == '')) return null;
        var out = { type: ((def.type == 1) || (def.type == 2)) ? def.type : 3, cmd: def.cmd };
        var to = parseInt(def.timeout); if (to > 0) { out.timeout = to; }
        if ((typeof def.artifact == 'string') && (def.artifact.trim() != '') && (/^[a-zA-Z0-9._ -]+$/.test(def.artifact.trim()))) { out.artifact = def.artifact.trim(); }
        // v1.3.0 OS-update bundle: ordered list of store files.
        if (Array.isArray(def.artifacts)) {
            var arts = [];
            for (var i = 0; (i < def.artifacts.length) && (arts.length < 32); i++) {
                var nm = String(def.artifacts[i]).trim();
                if ((nm != '') && (/^[a-zA-Z0-9._+~:-]+$/.test(nm))) { arts.push(nm); }
            }
            if (arts.length > 0) { out.artifacts = arts; }
        }
        if ((typeof def.uninstall == 'string') && (def.uninstall.trim() != '')) { out.uninstall = def.uninstall.trim().slice(0, 4096); }
        if ((typeof def.kind == 'string') && (def.kind.trim() == 'os')) { out.kind = 'os'; } // v1.4.0: OS-update bundle marker
        return out;
    };

    // Read catalog + enrich defs (artifact presence, sha384) + reply pkgList.
    // v2.0.8: CALCOLO PIANO AGGIORNAMENTI (condiviso da «osplan» e «osfetch»).
    // Per ogni codename (release distro): union dei delta+dipendenze di TUTTE
    // le macchine del gruppo, dedupe per nome pacchetto con VERSIONE MASSIMA
    // (sistemi identici a livelli diversi convergono al piu' recente), e
    // verifica di ogni .deb nello store (inStore + sha384). Windows/macOS:
    // gruppo segnalato ma senza update deducibili (best effort).
    // v2.14.0 (P5 Mauro: «attualmente ho 3 cartelle di os-updates-windows una
// per ogni service pack, facciamone una unica, per sistema operativo»):
// migrazione AUTOMATICA e IDEMPOTENTE dello store Windows. I .msu delle
// vecchie cartelle os-updates-windows-<SP> vengono SPOSTATI nell'unica
// os-updates-windows/ (che e' anche la dir dell'ISO di upgrade); stesso
// nome gia' presente = vince il piu' grande (il gate size direbbe
// «troncato» al piu' piccolo); le vecchie cartelle vuote vengono
// rimosse. Non tocca os-updates-<codename> (linux), l'ISO, i file sciolti
// nella radice dello store, ne' le altre cartelle. Chiamata da
// osPlanCompute: piano E osfetch migrano prima di calcolare.
obj.osWinStoreMigrate = function () {
    var moved = 0;
    try {
        if (!parent.fs.existsSync(obj.storePath)) { return 0; }
        var uni = parent.path.join(obj.storePath, 'os-updates-windows');
        var names = parent.fs.readdirSync(obj.storePath);
        for (var i = 0; i < names.length; i++) {
            if (!/^os-updates-windows-.+$/i.test(names[i])) { continue; }
            var dirL = parent.path.join(obj.storePath, names[i]);
            try {
                if (!parent.fs.statSync(dirL).isDirectory()) { continue; }
                if (!parent.fs.existsSync(uni)) { parent.fs.mkdirSync(uni, { recursive: true }); }
                var files = parent.fs.readdirSync(dirL);
                for (var j = 0; j < files.length; j++) {
                    var from = parent.path.join(dirL, files[j]);
                    var to = parent.path.join(uni, files[j]);
                    try {
                        if (parent.fs.existsSync(to)) {
                            var sTo = parent.fs.statSync(to).size, sFrom = parent.fs.statSync(from).size;
                            if (sTo >= sFrom) { parent.fs.unlinkSync(from); moved++; continue; } // stesso nome: resta il piu' grande/integro
                            parent.fs.unlinkSync(to); // il presente e' piu' piccolo: vince il nuovo
                        }
                        parent.fs.renameSync(from, to); moved++;
                    } catch (eF2) { }
                }
                try { if (parent.fs.readdirSync(dirL).length == 0) { parent.fs.rmdirSync(dirL); } } catch (eRm) { }
            } catch (eD) { }
        }
        if (moved > 0) { obj.plog('store unificato: ' + moved + ' file spostati in os-updates-windows/ (vecchie cartelle per service pack svuotate/rimosse)'); }
    } catch (e) { obj.plog('store migrate fallito: ' + e); }
    return moved;
};

obj.osPlanCompute = async function (fmachs, fget, fskipped) {
        obj.osWinStoreMigrate(); // v2.14.0: lo store Windows UNICO prima di calcolare (vecchie cartelle SP -> os-updates-windows/)
        var zlib2 = zlib;
        var fhasDpkg = false; try { if (childProcess != null) { childProcess.execFileSync('dpkg', ['--version'], { stdio: 'ignore' }); fhasDpkg = true; } } catch (e) { }
        var fverGe = function (a, b) { if (a === b) { return true; } if (fhasDpkg) { try { childProcess.execFileSync('dpkg', ['--compare-versions', String(a), 'ge', String(b)], { stdio: 'ignore' }); return true; } catch (e) { return false; } } return (verDebCmp(a, b) >= 0); };
        var fparseIdx = function (txt) { var idx = {}; var st = String(txt).split('\n\n'); for (var s = 0; s < st.length; s++) { var o = {}; var ls = st[s].split('\n'); for (var l = 0; l < ls.length; l++) { var c = ls[l].indexOf(':'); if (c > 0) { var k = ls[l].slice(0, c).trim(); var v = ls[l].slice(c + 1).trim(); if (!(k in o)) { o[k] = v; } } } if (o.Package && o.Version && (o.Architecture === 'amd64' || o.Architecture === 'all') && o.Filename) { if (idx[o.Package] == null) { idx[o.Package] = []; } idx[o.Package].push(o); } } return idx; };
        var fbest = function (arr) { var b = arr[0]; for (var i = 0; i < arr.length; i++) { if (fverGe(arr[i].Version, b.Version)) { b = arr[i]; } } return b; };
        var fdeps = function (st) { var out = []; var gs = String(st || '').split(','); for (var g = 0; g < gs.length; g++) { var t = gs[g].trim(); if (t == '') { continue; } var alts = t.split('|'); var names = []; for (var a = 0; a < alts.length; a++) { var n0 = alts[a].trim().split(/[ (]/)[0].trim(); if (n0 != '') { names.push(n0); } } if (names.length > 0) { out.push(names); } } return out; };
        var fidxCache = {};
        var fIndex = async function (codename) {
            if (fidxCache[codename] != null) { return fidxCache[codename]; }
            var idx = {};
            var pockets = ['https://security.ubuntu.com/ubuntu/dists/' + codename + '-security', 'https://archive.ubuntu.com/ubuntu/dists/' + codename + '-updates'];
            var areas = ['main', 'universe'];
            for (var p = 0; p < pockets.length; p++) {
                for (var ar = 0; ar < areas.length; ar++) {
                    var url = pockets[p] + '/' + areas[ar] + '/binary-amd64/Packages.gz';
                    var txt = null;
                    try { txt = zlib2.gunzipSync(await fget(url)).toString('utf8'); } catch (e) { try { txt = zlib2.gunzipSync(await fget(url.replace('https://', 'http://'))).toString('utf8'); } catch (e2) { } }
                    if (txt == null) { fskipped.push({ machine: '(indice)', reason: 'indice vendor non raggiungibile: ' + url }); continue; }
                    var sub = fparseIdx(txt);
                    for (var nm in sub) { if (idx[nm] == null) { idx[nm] = []; } for (var q = 0; q < sub[nm].length; q++) { idx[nm].push(sub[nm][q]); } }
                }
            }
            fidxCache[codename] = idx;
            return idx;
        };
        var groupsBy = {}; var groupMeta = {};
        for (var mi = 0; mi < fmachs.length; mi++) {
            var mm = fmachs[mi];
            var mos = String((mm != null) ? (mm.os || '') : '').toLowerCase();
            var mname = String((mm != null) ? (mm.name || '') : '?');
            var mid = String((mm != null) ? (mm.id || mm.name || '') : '');
            if ((mos == 'windows') || (mos == 'macos') || (mos == 'darwin')) {
                var isWin = (mos == 'windows');
                var gk = ((isWin ? 'windows' : 'macos')) + ':' + String(((mm.osInfo != null) && (mm.osInfo.name != null)) ? mm.osInfo.name : mos);
                if (groupsBy[gk] == null) { groupsBy[gk] = { os: isWin ? 'windows' : 'macos', distro: String(((mm.osInfo != null) && (mm.osInfo.name != null)) ? mm.osInfo.name : mos), ver: String(((mm.osInfo != null) && (mm.osInfo.version != null)) ? mm.osInfo.version : ''), codename: null, machines: {}, updates: [] }; }
                groupsBy[gk].machines[mid] = mname;
                if (!isWin) { continue; }
                // v2.2.5: PIANO WINDOWS — il catalogo Microsoft e' pubblico e
                // lo stesso usato da meshos-fetch --kb: mancanti = KB presenti
                // nel catalogo per la release e NON installati su almeno una
                // macchina del gruppo. Uniforme con Linux: stessi campi, stesse
                // checkbox, scarico nello store (osfetch) senza vie parallele.
                var finfo = ((mm.osInfo != null) ? mm.osInfo : {});
                var displayVer = String(((finfo.version != null) ? finfo.version : '')).match(/([^\s(]+)/);
                var kbsInstalled = {};
                var itsW = Array.isArray(mm.items) ? mm.items : [];
                for (var iw = 0; iw < itsW.length; iw++) { var kbT = /((?:KB|kb)\d+)/.exec(String(itsW[iw])); if (kbT != null) { kbsInstalled[kbT[1].toUpperCase()] = 1; } }
                var winInst = groupsBy[gk].windowsInstalled = (groupsBy[gk].windowsInstalled || {});
                for (var kbi in kbsInstalled) { winInst[kbi] = 1; }
                // v2.6.0: set KB PER MACCHINA (per targets reali e stato aggiornamento)
                groupsBy[gk].machKbs = (groupsBy[gk].machKbs || {});
                groupsBy[gk].machKbs[mid] = kbsInstalled;
                groupsBy[gk].displayVer = ((displayVer != null) ? displayVer[1] : '');
                // v2.12.0: release PER MACCHINA (per l'upgrade di sistema:
                // una macchina sotto l'ultima release della famiglia e'
                // target dell'UPGRADE, anche se il gruppo e' misto).
                groupsBy[gk].machVer = (groupsBy[gk].machVer || {});
                groupsBy[gk].machVer[mid] = ((displayVer != null) ? displayVer[1] : '');
                groupsBy[gk].machWu = (groupsBy[gk].machWu || {});
                groupsBy[gk].machWu[mid] = (Array.isArray(mm.wu) ? mm.wu : null); // v2.36.0: verdetto WUA offline (wsusscn2.cab)
                continue;
            }
            var codename = String(((mm != null) && (mm.osInfo != null) && (mm.osInfo.codename != null)) ? String(mm.osInfo.codename).trim().replace(/"/g, '') : '');
            if (codename == '') { fskipped.push({ machine: mname, reason: 'codename assente nell inventario (scansione vecchia?)' }); continue; }
            if (groupsBy[codename] == null) { groupsBy[codename] = { os: 'linux', distro: String(((mm.osInfo != null) && (mm.osInfo.name != null)) ? mm.osInfo.name : 'Linux').replace(/"/g, ''), ver: String(((mm.osInfo != null) && (mm.osInfo.version != null)) ? mm.osInfo.version : '').replace(/"/g, ''), codename: codename, machines: {}, updates: [] }; }
            groupsBy[codename].machines[mid] = mname;
            var installed = {};
            var its = ((mm != null) && Array.isArray(mm.items)) ? mm.items : [];
            for (var ii = 0; ii < its.length; ii++) { var sp = String(its[ii]).indexOf(' '); if (sp > 0) { installed[String(its[ii]).slice(0, sp)] = String(its[ii]).slice(sp + 1).trim(); } }
            obj.plog('osplan ' + mname + ': ' + Object.keys(installed).length + ' pacchetti installati (' + groupsBy[codename].distro + ' ' + codename + ')');
            var idx = await fIndex(codename);
            var queue = []; var queued = {};
            var pushP = function (name, reason) { var stz = idx[name]; if (stz == null) { return; } var cand = fbest(stz); var key = name + '_' + cand.Version; if (queued[key] != null) { return; } queued[key] = 1; queue.push({ name: name, reason: reason, st: cand }); };
            for (var iname in installed) { var st2 = idx[iname]; if (st2 == null) { continue; } var cand2 = fbest(st2); if (!fverGe(installed[iname], cand2.Version)) { pushP(iname, 'aggiornamento disponibile'); } }
            var seen = {}; for (var qk in queued) { seen[qk] = 1; }
            var frontier = queue.slice(0);
            while (frontier.length > 0) {
                var next = [];
                for (var f = 0; f < frontier.length; f++) {
                    var depgs = fdeps(String((frontier[f].st.Depends || '') + ',' + (frontier[f].st['Pre-Depends'] || '')));
                    for (var dg = 0; dg < depgs.length; dg++) {
                        var pick = null;
                        for (var da = 0; da < depgs[dg].length; da++) { if (idx[depgs[dg][da]] != null) { pick = depgs[dg][da]; break; } }
                        if (pick == null) { continue; }
                        if (installed[pick] != null) { continue; }
                        if (seen[pick] != null) { continue; }
                        seen[pick] = 1;
                        var stz2 = fbest(idx[pick]);
                        var kz = pick + '_' + stz2.Version;
                        if (queued[kz] != null) { continue; }
                        queued[kz] = 1;
                        var item = { name: pick, reason: 'dipendenza di ' + frontier[f].name, st: stz2 };
                        queue.push(item); next.push(item);
                    }
                }
                frontier = next;
            }
            obj.plog('osplan ' + mname + ': delta+dipendenze = ' + queue.length + ' pacchetti');
            for (var qi = 0; qi < queue.length; qi++) {
                var qe = queue[qi];
                var file2 = qe.name + '_' + qe.st.Version + '_' + (qe.st.Architecture || 'amd64') + '.deb';
                var ex = null;
                for (var ux = 0; ux < groupsBy[codename].updates.length; ux++) { if (groupsBy[codename].updates[ux].package == qe.name) { ex = groupsBy[codename].updates[ux]; break; } }
                if (ex == null) {
                    ex = { package: qe.name, version: qe.st.Version, file: file2, url: 'http://security.ubuntu.com/ubuntu/' + qe.st.Filename, origUrl: 'http://archive.ubuntu.com/ubuntu/' + qe.st.Filename, size: parseInt(qe.st.Size || '0', 10), installed: null, targets: {} };
                    groupsBy[codename].updates.push(ex);
                } else if (fverGe(qe.st.Version, ex.version)) {
                    ex.version = qe.st.Version; ex.file = file2; ex.url = 'http://security.ubuntu.com/ubuntu/' + qe.st.Filename; ex.origUrl = 'http://archive.ubuntu.com/ubuntu/' + qe.st.Filename; ex.size = parseInt(qe.st.Size || '0', 10);
                }
                ex.targets[mid] = 1;
                if ((installed[qe.name] != null) && ((ex.installed == null) || fverGe(ex.installed, installed[qe.name]))) { ex.installed = installed[qe.name]; }
            }
        }
        // v2.2.5: catalogo Microsoft per ogni gruppo windows — mancanti,
        // URL di download risolti e stato store (uniforme a Linux).
        var fcatalogWindows = null;
        try { fcatalogWindows = await obj.osCatalogWindows(groupsBy, fget, fskipped); } catch (e) { obj.plog('osplan catalogo windows fallito: ' + e); fskipped.push({ machine: '(catalogo Microsoft)', reason: 'ricerca fallita: ' + e }); }
        // stato store: file presente? sha384 calcolato dal file reale
        var gkeys = Object.keys(groupsBy).sort();
        for (var gi = 0; gi < gkeys.length; gi++) {
            var grp = groupsBy[gkeys[gi]];
            if (grp.os == 'windows') { grp.storeDirName = 'os-updates-windows'; } // v2.14.0 (P5 Mauro): UN SOLO store per famiglia Windows — niente piu' cartelle per service pack: SP e build cambiano con gli aggiornamenti, la cartella e' del sistema operativo (i vecchi file vengono migrati da osWinStoreMigrate)
            if (grp.os == 'linux') { grp.storeDirName = 'os-updates-' + String(grp.codename || 'linux'); } // v2.28.1: PRIMA dell'assegnazione, non dopo — un gruppo linux NUOVO (store inesistente, es. Ubuntu resolute al primo osfetch) restava con storeDirName undefined e l'osfetch moriva con TypeError path undefined
            if (grp.storeDirName == null) { continue; } // v2.2.10: solo gruppi con store (linux+windows); macOS resta best effort
            var sdir = parent.path.join(obj.storePath, grp.storeDirName);
            grp.machNames = []; for (var mk in grp.machines) { grp.machNames.push(grp.machines[mk]); }
            // v2.15.0: registro non-applicabili per macchina -> la vista sa
            // chi e' «marcato aggiornata» (badge) e offre «Togli marca».
            grp.machNa = {};
            for (var mkN in grp.machines) { var naN = obj.naFor(grp.machines[mkN]); if (naN != null) { grp.machNa[mkN] = Object.keys(naN).length; } }
            for (var ui = 0; ui < grp.updates.length; ui++) {
                var u2 = grp.updates[ui];
                var full2 = parent.path.join(sdir, u2.file);
                u2.inStore = false; u2.sha384 = null;
                // v2.2.10: controllo store per TUTTI gli OS: niente re-download
                // di file gia' presenti (prima il check girava solo per linux)
                try {
                    var st2 = parent.fs.statSync(full2);
                    // v2.3.0: file da 0 byte riscaricati; v2.3.2: file TRONCATI
                    // (piu' piccoli della dimensione attesa) NON sono inStore.
                    // v2.9.1: MOTIVO nel piano — il file c'e' ma non passa il
                    // gate? Si dice perche' («troncato: X su Y attesi») invece
                    // del generico «mancante»: diagnosi a colpo d'occhio.
                    // Size attesa ignota (HEAD fallito): file > 512KB = buono.
                    u2.storeState = null;
                    if (st2.isFile() && (st2.size > 0)) {
                        var expect2 = ((u2.size != null) && (u2.size > 0)) ? u2.size : 0;
                        if ((expect2 > 0) && (st2.size < expect2)) {
                            u2.storeState = 'truncated'; u2.storeHave = st2.size; u2.storeExpect = expect2; // v2.9.1: presente ma incompleto
                        } else if ((expect2 == 0) && (st2.size < 524288)) {
                            u2.storeState = 'stale'; u2.storeHave = st2.size; u2.storeExpect = 0; // v2.9.1: microscopico senza size attesa
                        } else {
                            u2.inStore = true; u2.sha384 = crypto.createHash('sha384').update(parent.fs.readFileSync(full2)).digest('hex');
                        }
                    }
                } catch (e) { }
            }
            if (grp.os == 'linux') { grp.updates.sort(function (a, b) { return (a.package < b.package ? -1 : (a.package > b.package ? 1 : 0)); }); }
            obj.osMachUpdCompute(grp); // v2.9.2: estratto — vedi la funzione
            obj.watchPrune(grp); // v2.10.0: macchina Aggiornata -> fuori dal registro
            obj.osFuCompute(grp); // v2.12.0: riga UPGRADE se il gruppo e' sotto l'ultima release
        }
        return { groups: groupsBy, groupKeys: gkeys, skipped: fskipped };
    };

    // v2.9.2: conteggio per-macchina {missing, avail} — ESTRATTO da
    // osPlanCompute perche' osfetch DEVE ricalcolarlo DOPO i download: il
    // piano spedito a fine download porta inStore=true sui file appena
    // scaricati ma lasciava machUpd al calcolo-di-prima — la riga macchina
    // diceva «N pacchetti mancanti» (rosso) anche con i file COMPLETI nello
    // store (il caso di Mauro: KB5139773 _f1_/_f2_ byte-perfect, riga rossa).
    obj.osMachUpdCompute = function (grp) {
        try {
            if ((grp == null) || (grp.machines == null)) { return; }
            grp.machUpd = {};
            for (var mm2 in grp.machines) { grp.machUpd[mm2] = { missing: 0, avail: 0 }; }
            var ups = (Array.isArray(grp.updates) ? grp.updates : []);
            for (var u3i = 0; u3i < ups.length; u3i++) {
                var u3 = ups[u3i];
                if ((u3 != null) && (u3.fu === true)) { continue; } // v2.12.0: le righe UPGRADE non contano come pacchetti mancanti
                var tgs = ((u3 != null) && (u3.targets != null)) ? u3.targets : {};
                for (var mt in tgs) {
                    if (grp.machUpd[mt] == null) { continue; }
                    grp.machUpd[mt].missing++;
                    if (u3.inStore === true) { grp.machUpd[mt].avail++; }
                }
            }
        } catch (e) { obj.plog('machUpd compute fallito: ' + e); }
    };

    // v2.12.0: UPGRADE DI SISTEMA (il punto 3 di Mauro: «nei sistemi windows
    // non viene mai effettuato l'upgrade al service pack successivo»).
    // Il catalogo per-build elenca SOLO LCU/SSU della release CORRENTE: i
    // feature update non compaiono mai, e l'enablement .msu del catalogo
    // vale solo da basi 19041+ (2004+) — NON dalla 1909 (18363) come la
    // Workstations di Mauro. L'unica via airgap completa e' l'UPGRADE
    // IN-PLACE da ISO: l'ISO della release TARGET (es. Windows 10 22H2
    // v2.38.2: NIENTE verifica impronta della ISO — la sha384 resta nel piano SOLO informativa: chi sostituisce la ISO con una release diversa (es. 22H2 piu vecchia) deve poterla usare senza ricalcolare il piano. La integrita del download e coperta da curl/BITS + montaggio (una ISO rotta fallisce al Mount-DiskImage con errore chiaro).
    // x64) va messa UNA volta nello store del server (store/ oppure
    // store/os-updates-windows/); il piano mostra una riga UPGRADE per
    // ogni gruppo Windows sotto l'ultima release nota della famiglia,
    // e «Installa upgrade ISO» scarica l'ISO sulla macchina, la monta e
    // lancia setup.exe /auto upgrade /quiet /noreboot /eula accept
    // (app/dati/impostazioni restano; riavvio MANUALE). Le righe UPGRADE
    // sono SEPARATE dai pacchetti: non contano come «mancanti», non si
    // scaricano col piano, non si installano con wusa.
    obj.osWinRel = { '10': ['1507', '1511', '1607', '1703', '1709', '1803', '1809', '1903', '1909', '2004', '20H2', '21H1', '21H2', '22H2'], '11': ['21H2', '22H2', '23H2', '24H2'] };
    obj.osIsoFind = function (familyNum) {
        try {
            if ((familyNum == null) || (String(familyNum) == '')) { return null; }
            var reIso = new RegExp('(win(?:dows)?|w)[\\s_.\\-]*' + String(familyNum) + '[^0-9]', 'i'); // v2.17.0: anche la firma «w10» (W10_22H2.iso non matchava)
            var dirs = obj.osIsoDirs(); // v2.17.0: TUTTE le sub-cartelle dello store (una ISO messa altrove spariva)
            for (var dI = 0; dI < dirs.length; dI++) {
                var names2 = [];
                try { names2 = parent.fs.readdirSync(dirs[dI]); } catch (e2r) { continue; }
                for (var nI = 0; nI < names2.length; nI++) {
                    if (!/\.iso$/i.test(names2[nI])) { continue; }
                    if (!reIso.test(names2[nI])) { continue; }
                    var isoPath = parent.path.join(dirs[dI], names2[nI]);
                    try {
                        var stI = parent.fs.statSync(isoPath);
                        if (!stI.isFile() || (stI.size < 104857600)) { continue; } // un ISO Windows vero e' > 100 MB: i file microscopici non contano
                        var shaI = null;
                        var ckey = isoPath + ':' + stI.size + ':' + stI.mtimeMs;
                        if ((obj.isoShaCache != null) && (obj.isoShaCache[ckey] != null)) { shaI = obj.isoShaCache[ckey]; }
                        else { shaI = crypto.createHash('sha384').update(parent.fs.readFileSync(isoPath)).digest('hex'); if (obj.isoShaCache == null) { obj.isoShaCache = {}; } obj.isoShaCache[ckey] = shaI; }
                        var relD = parent.path.relative(obj.storePath, dirs[dI]).split(parent.path.sep).join('/');
                        return { name: names2[nI], dir: relD, size: stI.size, sha384: shaI }; // v2.17.0: dir RELATIVA REALE (prima hard-coded 'os-updates-windows')
                    } catch (e3r) { }
                }
            }
        } catch (eIr) { }
        return null;
    };
    // v2.17.0: TUTTI i .iso presenti in store (qualunque nome, qualunque
    // sub-cartella, >100 MB) — per la diagnosi esplicita («c'e' una ISO ma
    // non riconosco il nome» invece del silenzio).
    obj.osIsoList = function () {
        var out = [];
        try {
            var dirs = obj.osIsoDirs();
            for (var dI = 0; dI < dirs.length; dI++) {
                var names2 = [];
                try { names2 = parent.fs.readdirSync(dirs[dI]); } catch (e2l) { continue; }
                for (var nI = 0; nI < names2.length; nI++) {
                    if (!/\.iso$/i.test(names2[nI])) { continue; }
                    try {
                        var stL = parent.fs.statSync(parent.path.join(dirs[dI], names2[nI]));
                        if (stL.isFile() && (stL.size >= 104857600)) {
                            var relL = parent.path.relative(obj.storePath, dirs[dI]).split(parent.path.sep).join('/');
                            out.push({ name: names2[nI], dir: relL, size: stL.size });
                        }
                    } catch (e3l) { }
                }
            }
        } catch (eIr2) { }
        return out;
    };
    obj.osIsoDirs = function () {
        var dirs = [obj.storePath];
        try {
            var sub2 = parent.fs.readdirSync(obj.storePath);
            for (var si = 0; si < sub2.length; si++) {
                try { if (parent.fs.statSync(parent.path.join(obj.storePath, sub2[si])).isDirectory()) { dirs.push(parent.path.join(obj.storePath, sub2[si])); } } catch (eSD) { }
            }
        } catch (eSR) { }
        return dirs;
    };
    obj.osFuCompute = function (grp) {
        try {
            if ((grp == null) || (grp.os != 'windows')) { return; }
            if (/server/i.test(String(grp.distro || ''))) { return; } // le Windows Server non rientrano
            var famM = /Windows\s+(\d+)/.exec(String(grp.distro || ''));
            if (famM == null) { return; }
            var fam = famM[1];
            var rels = obj.osWinRel[fam];
            if ((rels == null) || (rels.length < 1)) { return; }
            var target = rels[rels.length - 1];
            var targets = {};
            for (var midF in grp.machVer) {
                var dvF = String(grp.machVer[midF] || '');
                var iv = rels.indexOf(dvF);
                if ((dvF != '') && (iv >= 0) && (iv < (rels.length - 1))) { targets[midF] = 1; }
            }
            if (Object.keys(targets).length == 0) { return; } // tutte le macchine gia' all'ultima release
            var iso = obj.osIsoFind(fam);
            // v2.17.0: ISO presente ma NON riconosciuta? Lo si DICE nel piano
            // (isoHint = nomi dei .iso in store che non matchano la firma).
            var isoHint = null;
            if (iso == null) {
                var isoList = obj.osIsoList();
                if (isoList.length > 0) { isoHint = isoList.map(function (z) { return (((z.dir != '') ? (z.dir + '/') : '') + z.name); }).slice(0, 4).join(' | '); }
            }
            obj.plog('fu: gruppo «' + grp.distro + '» sotto la release finale (' + target + ') — target: ' + Object.keys(targets).length + ' macchina/e; ISO: ' + ((iso != null) ? iso.name : ((isoHint != null) ? ('ASSENTE ma in store ci sono .iso non riconosciuti: ' + isoHint) : 'ASSENTE (metti un ISO ' + fam + ' x64 in store/)')));
            grp.updates.push({ fu: true, package: 'UPGRADE', version: target, title: ('Upgrade di sistema: ' + String(grp.distro || '') + ' → Windows ' + fam + ' ' + target + ' (in-place da ISO, riavvio manuale)'), file: ((iso != null) ? iso.name : null), isoDir: ((iso != null) ? iso.dir : 'os-updates-windows'), size: ((iso != null) ? iso.size : 0), sha384: ((iso != null) ? iso.sha384 : null), inStore: (iso != null), isoHint: isoHint, targets: targets, installed: null });
        } catch (eF) { obj.plog('fu compute fallito: ' + eF); }
    };

    // v2.2.5: CATALOGO MICROSOFT per i gruppi windows. Ricerca per release
    // ("Windows 10 Version 22H2"), filtra Security Updates/Updates x64,
    // mancanti = KB non installati su almeno una macchina, URL risolto dal
    // DownloadDialog (stesso flusso di meshos-fetch --kb). Cap 30 righe
    // per gruppo, le piu' recenti per data.
    obj.osCatalogWindows = async function (groupsBy, fget, fskipped) {
        var CATALOG_CAP = 30;
        var fStrip = function (t) { return String(t == null ? '' : t).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, String.fromCharCode(39)).replace(/&quot;/g, String.fromCharCode(34)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); };
        var fRows = function (html) {
            var out = [];
            var rows = String(html).split(/<tr/i);
            for (var i = 0; i < rows.length; i++) {
                var r = rows[i];
                var gm = /goToDetails\(\s*["']([0-9a-f-]{36})["']/.exec(r);
                if (gm == null) { continue; }
                var cells = r.split(/<td/i);
                var cellTxt = function (idx) { return ((cells[idx] != null) ? fStrip(cells[idx].replace(/^[^>]*>/, '')) : ''); };
                var sizeB = 0; var sm = /originalSize[^>]*>([0-9]+)</.exec(r); if (sm != null) { sizeB = parseInt(sm[1], 10); }
                out.push({ guid: gm[1], title: cellTxt(2), products: cellTxt(3), kind: cellTxt(4), date: cellTxt(5), ver: cellTxt(6), size: sizeB });
            }
            return out;
        };
        // v2.8.0: TUTTI i file del dialog (prima SOLO files[0]): righe come
        // KB5139773 (.NET 3.5+4.8+4.8.1) offrono DUE .msu (4.8.1 + 4.8) e il
        // catalogo dichiara originalSize = SOMMA dei file della riga
        // (172.0 MiB = 93.2 + 78.7): scaricandone UNO il gate dimensioni del
        // piano non passava MAI -> «mancante» eterno (loop download di Mauro).
        var fDialogAll = async function (guid) {
            var url = 'https://www.catalog.update.microsoft.com/DownloadDialog.aspx';
            var r = await fetch(url, { method: 'POST', headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'updateIDs=' + encodeURIComponent(JSON.stringify([{ size: 0, languages: '', uidInfo: guid, updateID: guid }])) });
            if (!r.ok) { throw new Error('HTTP ' + r.status + ' DownloadDialog'); }
            var txt = await r.text();
            var byIdx = [];
            var re = /downloadInformation\[0\]\.files\[(\d+)\]\.url\s*=\s*['"]([^'"]+)['"]/g;
            var m; while ((m = re.exec(txt)) != null) { byIdx[parseInt(m[1], 10)] = m[2]; }
            var out = [];
            for (var fi = 0; fi < byIdx.length; fi++) { if (byIdx[fi] != null) { out.push({ idx: fi, url: byIdx[fi] }); } }
            return out;
        };
        // v2.8.0: size REALE del singolo file via HEAD (il catalogo dà la SOMMA
        // della riga). 0 = HEAD fallito -> niente gate dimensioni.
        var fHead = async function (url) {
            try {
                var hr = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } });
                return (parseInt(hr.headers.get('content-length') || '0', 10) || 0);
            } catch (eH) { return 0; }
        };
        for (var gk in groupsBy) {
            var grp = groupsBy[gk];
            if (grp.os != 'windows') { continue; }
            grp.machNames = []; for (var mkW in grp.machines) { grp.machNames.push(grp.machines[mkW]); }
            var dv = String(grp.displayVer || '');
            if (dv == '') { fskipped.push({ machine: '(windows)', reason: 'release non deducibile dall inventario (' + grp.ver + ')' }); continue; }
            var famM = /Windows\s+Server\s+\d+|Windows\s+\d+/.exec(String(grp.distro || '')); // "Microsoft Windows 10 Pro" -> "Windows 10"; Server incluso
            if (famM == null) { fskipped.push({ machine: '(windows)', reason: 'family non deducibile da ' + grp.distro }); continue; }
            var family = famM[0];
            var mVer = dv.match(/([0-9]+H[0-9]+)/); dv = ((mVer != null) ? mVer[1] : dv);
            var arch = 'x64';
            var query = family + ' Version ' + dv;
            obj.plog('catalogo windows [' + gk + ']: query="' + query + '"');
            // v2.3.0: la query generica "<family> Version <dv>" restituisce
            // SOLO Dynamic Update e pacchetti ESU prep (i LCU veri non compaiono
            // nella prima pagina del catalogo). Query FRA VIRGOLETTE mirate:
            // "Cumulative Update" (LCU + .NET CU) e "Servicing Stack Update".
            var html = null; var rows = [];
            var qList = ['"Cumulative Update" ' + query, '"Servicing Stack Update" ' + query];
            var qErr = null;
            for (var qi = 0; qi < qList.length; qi++) {
                try {
                    var htmlQ = (await fget('https://www.catalog.update.microsoft.com/Search.aspx?q=' + encodeURIComponent(qList[qi]))).toString('utf8');
                    var rowsQ = fRows(htmlQ);
                    obj.plog('catalogo windows [' + gk + ']: query=' + qList[qi] + ' -> ' + rowsQ.length + ' righe');
                    rows = rows.concat(rowsQ);
                } catch (eQ) { qErr = eQ; }
            }
            if ((rows.length == 0) && (qErr != null)) { fskipped.push({ machine: '(catalogo Microsoft)', reason: 'ricerca fallita: ' + qErr }); continue; }
            var seenKb = {};
            var rowsAll = [];
            for (var ri = 0; ri < rows.length; ri++) {
                var r2 = rows[ri];
                // v2.3.0: kind ESATTO — i Dynamic Update sono "Critical Updates"
                // e NON si installano con wusa (payload .cab); voglio solo
                // aggiornamenti really installabili.
                if ((r2.kind != 'Security Updates') && (r2.kind != 'Update Rollups') && (r2.kind != 'Updates')) { continue; }
                if (/dynamic update/i.test(r2.title)) { continue; }
                if (!/x64/i.test(r2.title)) { continue; }
                var kb = /\b(KB\d+)\b/i.exec(r2.title);
                if (kb == null) { continue; }
                kb = kb[1].toUpperCase();
                // v2.3.0: dedup con PRIORITA' di kind — per lo stesso KB la riga
                // "Security Updates" (LCU vero) vince su "Updates" (variante
                // grande/vecchia); prima vinceva la PRIMA riga qualunque.
                var kPrio = ((r2.kind == 'Security Updates') ? 0 : ((r2.kind == 'Update Rollups') ? 1 : 2));
                var exK = seenKb[kb];
                if ((exK != null) && (exK.prio <= kPrio)) { continue; }
                if (exK != null) { var ixK = rowsAll.indexOf(exK.row); if (ixK >= 0) { rowsAll.splice(ixK, 1); } }
                seenKb[kb] = { prio: kPrio, row: r2 };
                r2.kb = kb;
                rowsAll.push(r2);
            }
            // v2.6.1 SUPERSESSIONE (Mauro): gli LCU sono CUMULATIVI — il piano
            // deve scaricare solo la riga PIU' RECENTE per linea di prodotto
            // (chiave = titolo senza mese "YYYY-MM" e senza "(KBx)"), non tutti
            // i mesi elencati dal catalogo. I cumulativi vecchi sono download
            // inutili (~1 GB l'uno) e wusa li rifiuta con 0x80240017 quando
            // la build della macchina e' piu' recente. Confronto per data
            // (Win10 non espone la colonna Version; se presente si usa il
            // build "OSVer.Ver"). In piu': una macchina che ha gia' una riga
            // PIU' RECENTE della stessa linea NON e' target di quella piu'
            // vecchia (coperta), anche se il numero KB risulta mancante.
            var fVerKey = function (v) { var p = String(v == null ? '' : v).trim().split('.'); var out = []; for (var pi = 0; pi < p.length; pi++) { var n = parseInt(p[pi], 10); out.push(isNaN(n) ? -1 : n); } return out; };
            var fVerCmp = function (va, vb) { var a = fVerKey(va), b = fVerKey(vb); var n2 = Math.max(a.length, b.length); for (var i2 = 0; i2 < n2; i2++) { var x = (i2 < a.length ? a[i2] : -1), y = (i2 < b.length ? b[i2] : -1); if (x != y) { return (x - y); } } return 0; };
            var fNewer = function (ra, rb) {
                var na = String(ra.ver == null ? '' : ra.ver).toLowerCase(), nb = String(rb.ver == null ? '' : rb.ver).toLowerCase();
                if ((na != '') && (nb != '') && (na != 'n/a') && (nb != 'n/a')) { var c2 = fVerCmp(ra.ver, rb.ver); if (c2 != 0) { return (c2 > 0); } }
                var da = Date.parse(ra.date == null ? '' : ra.date), db2 = Date.parse(rb.date == null ? '' : rb.date);
                if (isNaN(da)) { da = 0; } if (isNaN(db2)) { db2 = 0; }
                return (da > db2);
            };
            var fKeyOf = function (r) { return String(r.title == null ? '' : r.title).replace(/^\s*20[0-9]{2}[- ][0-9]{1,2}\s+/i, '').replace(/\(KB[0-9]+\)/ig, '').replace(/\s+/g, ' ').trim().toLowerCase(); };
            var bestByKey = {}; var keyOf = {};
            for (var ri2 = 0; ri2 < rowsAll.length; ri2++) {
                var r3 = rowsAll[ri2]; var k3 = fKeyOf(r3); keyOf[r3.guid] = k3;
                if ((bestByKey[k3] == null) || fNewer(r3, bestByKey[k3])) { bestByKey[k3] = r3; }
            }
            // copertura per macchina: per ogni linea, la riga piu' recente
            // della linea che la macchina HA gia' installata
            var covByKey = {};
            for (var mid2 in grp.machines) {
                covByKey[mid2] = {};
                var kbS2 = ((grp.machKbs != null) && (grp.machKbs[mid2] != null)) ? grp.machKbs[mid2] : null;
                if (kbS2 == null) { continue; }
                for (var ri3 = 0; ri3 < rowsAll.length; ri3++) {
                    var r4 = rowsAll[ri3];
                    if (kbS2[r4.kb] !== 1) { continue; }
                    var k4 = keyOf[r4.guid];
                    if ((covByKey[mid2][k4] == null) || fNewer(r4, covByKey[mid2][k4])) { covByKey[mid2][k4] = r4; }
                }
            }
            // v2.8.0: targets per FILE — il dialog di una riga puo' avere PIU'
            // .msu (KB5139773 = .NET 4.8.1 + 4.8): il KB REALE del file (dal
            // nome del download) e' quello che Get-HotFix registra DOPO
            // l'installazione, quindi il check per-macchina usa ENTRAMBI
            // (KB catalogo + KB reale del file). Chi ha gia' il file non e'
            // target di quel file specifico.
            var fTgt = function (rowC, realKb) {
                var targetsT = {};
                var kT = keyOf[rowC.guid];
                for (var midT in grp.machines) {
                    // v2.11.0: KB coperto dal registro non-applicabili (wusa ha
                    // detto NON APPLICABILE / gia installato su QUESTA macchina):
                    // la riga non e' «mancante» per lei, non e' un target.
                    var naS7 = obj.naFor(grp.machines[midT]);
                    if ((naS7 != null) && ((naS7[rowC.kb] != null) || ((realKb != null) && (naS7[realKb] != null)))) { continue; }
                    var kbST = ((grp.machKbs != null) && (grp.machKbs[midT] != null)) ? grp.machKbs[midT] : null;
                    if (kbST == null) { targetsT[midT] = 1; continue; } // inventario senza KB (scansione vecchia): non verificabile -> target
                    if (kbST[rowC.kb] === 1) { continue; } // gia' installato (KB del catalogo)
                    if ((realKb != null) && (kbST[realKb] === 1)) { continue; } // v2.8.0: installato col KB REALE del file
                    var covT = (covByKey[midT] != null) ? covByKey[midT][kT] : null;
                    if ((covT != null) && !fNewer(rowC, covT)) { continue; } // sovrastato: build piu' recente gia' presente
                    targetsT[midT] = 1;
                }
                return targetsT;
            };
            var cand = [];
            for (var k5 in bestByKey) {
                var c5 = bestByKey[k5];
                // v2.6.1: il vecchio skip su windowsInstalled (UNIONE dei KB di
                // tutte le macchine) eliminava il pacchetto se ANCHE UNA SOLA
                // macchina lo aveva — in un gruppo misto le altre restavano
                // senza. Ora decide SOLO il target per-macchina (v2.8.0: per
                // FILE): riga tenuta se almeno una macchina la vuole davvero.
                c5.targets = fTgt(c5, null);
                if (Object.keys(c5.targets).length == 0) { continue; } // nessuna macchina interessata: niente download
                cand.push(c5);
            }
            // v2.3.0: ordine di installazione — SSU PRIMA (il 0x80242017 nasce
            // dall LCU senza SSU aggiornata), poi LCU/.NET per data decrescente.
            cand.sort(function (a, b) {
                var pa = (/servicing stack/i.test(a.title) ? 0 : (/cumulative update/i.test(a.title) ? 1 : 2));
                var pb = (/servicing stack/i.test(b.title) ? 0 : (/cumulative update/i.test(b.title) ? 1 : 2));
                if (pa != pb) { return pa - pb; }
                var da = Date.parse(a.date), db2 = Date.parse(b.date);
                return ((isNaN(db2) ? -1 : db2) - (isNaN(da) ? -1 : da));
            });
            // v2.10.3: DEDUP PER URL (vedi nel loop fdx) — una riga sola per
            // stesso file, e come nome vince quello gia' presente nello store.
            var seenUrl = {};
            var sdirW = parent.path.join(obj.storePath, 'os-updates-windows'); // v2.14.0: store UNICO per famiglia windows (il name-pick v2.10.3 guarda qui; le righe di release diverse convivono nella stessa cartella)
            var shown = Math.min(cand.length, CATALOG_CAP);
            for (var ci = 0; ci < shown; ci++) {
                var c = cand[ci];
                // v2.8.0: TUTTI i .msu del dialog (prima solo files[0]) con
                // size REALE per file via HEAD (il catalogo dà la SOMMA della
                // riga: gate dimensioni del piano ora coerente col file).
                var filesD = [];
                try { filesD = await fDialogAll(c.guid); } catch (e2) { fskipped.push({ file: c.kb, reason: 'download URL non risolto: ' + e2 }); continue; }
                var msuFiles = [];
                for (var fdi = 0; fdi < filesD.length; fdi++) { if (/\.msu(\?|$)/i.test(filesD[fdi].url)) { msuFiles.push(filesD[fdi]); } } // v2.3.0: SOLO .msu veri (no .cab travestiti)
                if (msuFiles.length == 0) { fskipped.push({ file: c.kb, reason: 'il catalogo non offre un .msu per questa riga — scartata' }); continue; }
                for (var fdx = 0; fdx < msuFiles.length; fdx++) {
                    var url2 = msuFiles[fdx].url;
                    var realSize = await fHead(url2); // 0 se HEAD fallisce -> niente gate
                    var base2 = String(url2.split('?')[0].split('/').pop() || '');
                    var realKbM = /((?:KB|kb)\d+)/.exec(base2); var realKb = ((realKbM != null) ? realKbM[1].toUpperCase() : null); // v2.8.0: KB reale del FILE
                    var file2 = ((msuFiles.length == 1) ? (c.kb + '.msu') : (c.kb + '_f' + (fdx + 1) + '_' + base2));
                    var targetsF = fTgt(c, realKb); // v2.8.0: targets PER FILE (chi ha il KB reale non lo vuole)
                    if (Object.keys(targetsF).length == 0) { continue; } // nessuna macchina vuole QUESTO file
                    // v2.10.3: DEDUP PER URL (il caso di Mauro: «anche se scarico
                    // i pacchetti dice sempre che mancano»). Due righe del
                    // catalogo possono offrire LO STESSO .msu con DUE nomi
                    // attesi diversi: KB5137288 (singola «.NET 3.5 e 4.8») e
                    // KB5139773_f1 (dalla multi «3.5, 4.8 e 4.8.1») sono lo
                    // stesso file, URL identico al byte (come KB5137285 e _f2).
                    // Prima il piano metteva ENTRAMBE le righe: scaricando il
                    // file sotto UN nome, l'ALTRA riga restava «mancante» per
                    // sempre (e il download dei bit avveniva due volte). Ora:
                    // UNA riga sola per URL, target UNITI, e come nome file
                    // vince quello GIÀ presente e integro nello store — i file
                    // f1/f2 già scaricati restano validi.
                    var stOk = function (fname) { try { var stq = parent.fs.statSync(parent.path.join(sdirW, fname)); return (stq.isFile() && (stq.size > 0) && ((realSize == null) || (realSize <= 0) || (stq.size >= realSize))); } catch (eq) { return false; } };
                    // v2.14.0 (P5): il nome atteso vale per realKb, NON per
                    // indice del dialog — DownloadDialog elenca i .msu della
                    // riga multi (.NET 3.5+4.8+4.8.1) in ordine NON stabile:
                    // quando il 4.8 arriva per secondo, il nome _f2_ atteso non
                    // esiste e il file gia' presente nello store tornava
                    // «mancante» (loop di download). Se il nome atteso manca ma
                    // nello store UNICO esiste un .msu con lo stesso realKb e
                    // integro (size >= reale), vince quello: i f1/f2 di Mauro
                    // restano validi in qualunque ordine li elenchi il catalogo.
                    if ((realKb != null) && !stOk(file2)) {
                        try {
                            var entS = parent.fs.readdirSync(sdirW);
                            for (var sSi = 0; sSi < entS.length; sSi++) {
                                var sNm = String(entS[sSi]);
                                if (!/\.msu$/i.test(sNm)) { continue; }
                                if (sNm.toLowerCase().indexOf(String(realKb).toLowerCase()) < 0) { continue; }
                                if (stOk(sNm)) { file2 = entS[sSi]; break; }
                            }
                        } catch (eS) { }
                    }
                    var keyUrl = String(url2).toLowerCase();
                    var kept = seenUrl[keyUrl];
                    if (kept != null) {
                        for (var tk in targetsF) { kept.targets[tk] = 1; }
                        if (!stOk(kept.file) && stOk(file2)) { kept.file = file2; }
                        continue;
                    }
                    var ent = { package: c.kb, version: ((c.ver != null) && (c.ver != '') && (c.ver != 'n/a')) ? c.ver : c.date, file: file2, url: url2, origUrl: url2, size: realSize, installed: null, targets: targetsF, catalogGuid: c.guid, title: c.title, realKb: realKb, multiIdx: ((msuFiles.length > 1) ? ((fdx + 1) + '/' + msuFiles.length) : null) };
                    seenUrl[keyUrl] = ent;
                    grp.updates.push(ent);
                }
            }
            // v2.36.0: VERDETTO WUA OFFLINE (wsusscn2.cab) — per le macchine che
            // l'hanno eseguito i «mancanti» sono i SUOI KB (applicabilita' decisa
            // dal motore di Windows Update sul dispositivo, non dall'euristica).
            // NIENTE gate licenza: il verdetto WUA vale com'e'.
            var wuMap = {}; var fWuAny = false;
            for (var midW in (grp.machWu || {})) {
                var wl = grp.machWu[midW]; if (wl == null) { continue; }
                fWuAny = true;
                for (var wi = 0; wi < wl.length; wi++) {
                    var kbw = String((wl[wi] != null) ? (wl[wi].kb || '') : '').toUpperCase(); if (kbw == '') { continue; }
                    if (/^\d+$/.test(kbw)) { kbw = 'KB' + kbw; } // v2.36.0: normalizza anche qui (payload vecchi/senza parse client)
                    if (wuMap[kbw] == null) { wuMap[kbw] = { title: String((wl[wi] != null) ? (wl[wi].title || '') : ''), targets: {} }; }
                    wuMap[kbw].targets[midW] = 1;
                }
            }
            if (fWuAny === true) {
                var fWuMachine = function (midX) { return (grp.machWu != null) && (grp.machWu[midX] != null); };
                var fWuHasKb = function (midX, kb) { var wl2 = grp.machWu[midX]; if (wl2 == null) { return false; } for (var iw2 = 0; iw2 < wl2.length; iw2++) { if (String((wl2[iw2] != null) ? (wl2[iw2].kb || '') : '').toUpperCase() === kb) { return true; } } return false; };
                var coveredKb = {};
                for (var ci2 = 0; ci2 < grp.updates.length; ci2++) {
                    var u2w = grp.updates[ci2];
                    if (u2w.package != null) { coveredKb[String(u2w.package).toUpperCase()] = 1; }
                    if (u2w.realKb != null) { coveredKb[String(u2w.realKb).toUpperCase()] = 1; }
                    for (var mt2 in (u2w.targets || {})) {
                        if (fWuMachine(mt2) !== true) { continue; }
                        var kbHas = ((u2w.package != null) && fWuHasKb(mt2, String(u2w.package).toUpperCase())) || ((u2w.realKb != null) && fWuHasKb(mt2, String(u2w.realKb).toUpperCase()));
                        if (kbHas !== true) { delete u2w.targets[mt2]; }
                    }
                }
                for (var kbw2 in wuMap) {
                    if (coveredKb[kbw2] === 1) { continue; }
                    var htmlW = null; var rowsW = [];
                    try { htmlW = (await fget('https://www.catalog.update.microsoft.com/Search.aspx?q=' + encodeURIComponent(kbw2))).toString('utf8'); rowsW = fRows(htmlW); } catch (eWq) { rowsW = []; }
                    // v2.36.0: la ricerca per KB restituisce righe di TUTTE le
                    // release (21H2, 22H2, Server...) e i "Dynamic Cumulative
                    // Update" (che non sono .msu): scarta i Dynamic, preferisci
                    // la release DEL GRUPPO + Security Updates, e controlla il
                    // .msu nel dialog riga per riga prima di scegliere.
                    var candsW = [];
                    for (var wi2 = 0; wi2 < rowsW.length; wi2++) {
                        var rw = rowsW[wi2];
                        if (/\bdynamic\b/i.test(rw.title)) { continue; }
                        if (!/x64/i.test(rw.title)) { continue; }
                        var kbW2 = /\b(KB\d+)\b/i.exec(rw.title); if ((kbW2 == null) || (kbW2[1].toUpperCase() !== kbw2)) { continue; }
                        if ((rw.kind != 'Security Updates') && (rw.kind != 'Update Rollups') && (rw.kind != 'Updates')) { continue; }
                        var onRel = (String(rw.title).toLowerCase().indexOf((family + ' version ' + dv).toLowerCase()) >= 0);
                        candsW.push({ rw: rw, prio: ((onRel === true) ? 0 : 1) + ((rw.kind == 'Security Updates') ? 0 : 2) });
                    }
                    candsW.sort(function (a, b) { return (a.prio - b.prio); });
                    if (candsW.length == 0) { fskipped.push({ file: kbw2, reason: 'WUA lo dice mancante ma il catalogo non offre un .msu x64 per quel KB' }); continue; }
                    var pickedW = null; var msuW = [];
                    for (var ci3 = 0; ci3 < candsW.length; ci3++) {
                        var fw2 = []; try { fw2 = await fDialogAll(candsW[ci3].rw.guid); } catch (eWd) { continue; }
                        var m2w = []; for (var fwi = 0; fwi < fw2.length; fwi++) { if (/\.msu(\?|$)/i.test(fw2[fwi].url)) { m2w.push(fw2[fwi]); } }
                        if (m2w.length > 0) { pickedW = candsW[ci3].rw; msuW = m2w; break; }
                    }
                    if (pickedW == null) { fskipped.push({ file: kbw2, reason: 'WUA dice mancante ma il catalogo non offre un .msu' }); continue; }
                    var rW = pickedW;
                    for (var fwj = 0; fwj < msuW.length; fwj++) {
                        var urlW = msuW[fwj].url; var realSizeW = await fHead(urlW);
                        var baseW = String(urlW.split('?')[0].split('/').pop() || '');
                        var realKbWm = /((?:KB|kb)\d+)/.exec(baseW); var realKbW = ((realKbWm != null) ? realKbWm[1].toUpperCase() : null);
                        var fileW = ((msuW.length == 1) ? (kbw2 + '.msu') : (kbw2 + '_f' + (fwj + 1) + '_' + baseW));
                        var tgtW = {};
                        for (var midW2 in wuMap[kbw2].targets) { tgtW[midW2] = 1; }
                        if (Object.keys(tgtW).length == 0) { continue; }
                        var entW = { package: kbw2, version: (rW.date || ''), file: fileW, url: urlW, origUrl: urlW, size: realSizeW, installed: null, targets: tgtW, catalogGuid: rW.guid, title: rW.title, realKb: realKbW, multiIdx: ((msuW.length > 1) ? ((fwj + 1) + '/' + msuW.length) : null) };
                        seenUrl[String(urlW).toLowerCase()] = entW;
                        grp.updates.push(entW);
                    }
                }
                obj.plog('catalogo windows [' + gk + ']: verdetto WUA su ' + Object.keys(grp.machWu || {}).length + ' macchina/e, KB WUA ' + Object.keys(wuMap).length);
            }
            if (cand.length > shown) { fskipped.push({ machine: '(windows ' + dv + ')', reason: 'mostrati i ' + shown + ' aggiornamenti piu recenti su ' + cand.length + ' mancanti nel catalogo' }); }
            obj.plog('catalogo windows [' + gk + ']: mancanti ' + cand.length + ' (mostrati ' + shown + ')');
        }
    };

    obj.replyCatalog = function (session, opAck, err) {
        obj.fs.readFile(obj.catalogPath, function (err2, data) {
            var cat = null;
            try { cat = JSON.parse(data); } catch (e) { }
            obj.plog('catalog read ' + ((cat != null) ? 'ok (' + ((cat.packages != null) ? cat.packages.length : '?') + ' packages)' : 'FAILED: ' + err2));
            // Template dispatcher (case 'plugin' on message.action) calls
            // pluginHandler[message.plugin][message.method](server, message):
            // plugin and method must be at the TOP level, not nested in event.
            var send = function () {
                try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgList', catalog: cat, token: obj.dlToken, opAck: opAck, error: (err2 ? String(err2) : (err || null)), binMissing: ((obj.binariesMissing != null) ? obj.binariesMissing().length : -1), binBusy: (obj.ensureBinariesBusy === true), binAttempts: (obj.ensureBinariesAttempts || 0), binError: (obj.binariesLastError || null), pluginVersion: obj.version, storeUrl: ((obj.storeUrlOverride != null) ? obj.storeUrlOverride : null) }); } catch (e) { console.log('pkgmanager: reply failed: ' + e); }
            };
            if ((cat == null) || (cat.packages == null)) { send(); return; }
            var oses = ['linux', 'windows', 'macos'];
            var work = [];
            for (var i = 0; i < cat.packages.length; i++) {
                var p = cat.packages[i];
                for (var k = 0; k < oses.length; k++) {
                    var def = p[oses[k]];
                    if (def == null) { continue; }
                    // v1.3.0: bundle (artifacts[]) or legacy single artifact.
                    var names2 = null;
                    if ((def.artifacts != null) && (def.artifacts.length > 0)) { names2 = def.artifacts; }
                    else if (def.artifact != null) { names2 = [def.artifact]; }
                    if (names2 == null) { continue; }
                    for (var n2 = 0; n2 < names2.length; n2++) { work.push({ pkgid: p.id, def: def, name: names2[n2], idx: (n2 + 1) }); }
                }
            }
            if (work.length == 0) { send(); return; }
            var done = 0;
            for (var w = 0; w < work.length; w++) {
                (function (item) { obj.pkgArtifactInfo(item.pkgid, item.name, item.idx, item.def, function () { done++; if (done == work.length) { send(); } }); })(work[w]);
            }
        });
    };

    // v1.8.0: builds the stand-alone PYTHON downloader with the scan
    // inventory EMBEDDED. Stdlib only. The generated source contains ZERO
    // backslash characters on purpose (splitlines() instead of split('\n')):
    // no escaping headaches in any direction, easy to audit.
    // v2.4.0: genera meshos-downloader-win.ps1 — downloader Windows con GUI
    // WinForms (PS 5.1+, solo ASCII per compatibilita'): piano INCORPORATO,
    // avanzamento per-file e globale, scelta cartella, Avvia/Pausa/Annulla,
    // resume dei .part via Range, sha384, manifest.json schema pkgmanager.
    obj.buildWinGuiScript = function (items) {
        var json = JSON.stringify(items);
        if (json.indexOf("'@") >= 0) { throw new Error('piano non incorporabile (sequenza @\' nel JSON)'); }
        var L = [];
        L.push('# meshos-downloader-win.ps1 (pkgmanager v2.4.0) - downloader Windows per airgap');
        L.push('#');
        L.push('# USO (macchina Windows CON internet):');
        L.push('#   1) click destro sul file -> "Esegui con PowerShell"  oppure da prompt:');
        L.push('#      powershell -NoProfile -ExecutionPolicy Bypass -File .\meshos-downloader-win.ps1');
        L.push('#      se Windows blocca il file: click destro -> Proprieta\' -> "Sblocca" -> OK');
        L.push('#   2) scegli la cartella di destinazione e premi AVVIA');
        L.push('#   3) a fine download copia TUTTI i file della cartella nello store del server');
        L.push('#      (MeshCentral -> My Files -> plugins/pkgmanager/store/<nome-bundle>/)');
        L.push('#      e nel plugin: Aggiornamenti OS -> "Importa manifest..." con manifest.json');
        L.push('');
        L.push("$ErrorActionPreference = 'Stop'");
        L.push('[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12');
        L.push("$PLAN_JSON = @'");
        L.push(json);
        L.push("'@");
        L.push('');
        L.push("Add-Type -AssemblyName System.Windows.Forms");
        L.push("Add-Type -AssemblyName System.Drawing");
        L.push("[System.Windows.Forms.Application]::EnableVisualStyles()");
        L.push('');
        L.push("$items = $PLAN_JSON | ConvertFrom-Json");
        L.push("if ($items.Count -eq 0) { [System.Windows.Forms.MessageBox]::Show('Nessun aggiornamento Windows da scaricare (piano vuoto).'); exit }");
        L.push("$script:Cancel = $false; $script:Paused = $false; $script:Running = $false");
        L.push("$script:DoneEntries = @(); $script:SkippedEntries = @()");
        L.push('');
        L.push('# --- form ---');
        L.push("$form = New-Object System.Windows.Forms.Form");
        L.push("$form.Text = 'meshos-downloader - aggiornamenti Windows (pkgmanager)'");
        L.push("$form.Size = New-Object System.Drawing.Size(760, 560)");
        L.push("$form.StartPosition = 'CenterScreen'");
        L.push("$form.FormBorderStyle = 'FixedDialog'");
        L.push('');
        L.push("$lblDest = New-Object System.Windows.Forms.Label; $lblDest.Text = 'Cartella destinazione:'; $lblDest.Location = New-Object System.Drawing.Point(12, 15); $lblDest.AutoSize = $true; $form.Controls.Add($lblDest)");
        L.push("$txtDest = New-Object System.Windows.Forms.TextBox; $txtDest.Location = New-Object System.Drawing.Point(140, 12); $txtDest.Width = 480; $txtDest.Text = (Join-Path (Get-Location) 'os-updates'); $form.Controls.Add($txtDest)");
        L.push("$btnBrowse = New-Object System.Windows.Forms.Button; $btnBrowse.Text = 'Sfoglia...'; $btnBrowse.Location = New-Object System.Drawing.Point(630, 10); $btnBrowse.Width = 100; $form.Controls.Add($btnBrowse)");
        L.push("$btnBrowse.Add_Click({ $fb = New-Object System.Windows.Forms.FolderBrowserDialog; $fb.Description = 'Cartella dove scaricare gli aggiornamenti'; if ($fb.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { $txtDest.Text = $fb.SelectedPath } })");
        L.push('');
        L.push("$lv = New-Object System.Windows.Forms.ListView; $lv.View = 'Details'; $lv.FullRowSelect = $true; $lv.GridLines = $true; $lv.Location = New-Object System.Drawing.Point(12, 45); $lv.Size = New-Object System.Drawing.Size(718, 240)");
        L.push("[void]$lv.Columns.Add('File', 220); [void]$lv.Columns.Add('KB', 90); [void]$lv.Columns.Add('Dimensione', 90); [void]$lv.Columns.Add('Stato', 160)");
        L.push("$rows = @{}");
        L.push("foreach ($it in $items) { $r = New-Object System.Windows.Forms.ListViewItem($it.file); [void]$r.SubItems.Add($it.kb); [void]$r.SubItems.Add(('{0:n1} MB' -f ($it.size / 1MB))); [void]$r.SubItems.Add('In attesa'); $lv.Items.Add($r) | Out-Null; $rows[$it.file] = $r }");
        L.push("$form.Controls.Add($lv)");
        L.push('');
        L.push("$pbAll = New-Object System.Windows.Forms.ProgressBar; $pbAll.Location = New-Object System.Drawing.Point(12, 296); $pbAll.Size = New-Object System.Drawing.Size(718, 18); $form.Controls.Add($pbAll)");
        L.push("$pbFile = New-Object System.Windows.Forms.ProgressBar; $pbFile.Location = New-Object System.Drawing.Point(12, 322); $pbFile.Size = New-Object System.Drawing.Size(718, 18); $form.Controls.Add($pbFile)");
        L.push("$lblStat = New-Object System.Windows.Forms.Label; $lblStat.Text = 'In attesa: premi AVVIA'; $lblStat.Location = New-Object System.Drawing.Point(12, 348); $lblStat.AutoSize = $true; $form.Controls.Add($lblStat)");
        L.push('');
        L.push("$btnStart = New-Object System.Windows.Forms.Button; $btnStart.Text = 'AVVIA'; $btnStart.Location = New-Object System.Drawing.Point(12, 372); $btnStart.Width = 110; $form.Controls.Add($btnStart)");
        L.push("$btnPause = New-Object System.Windows.Forms.Button; $btnPause.Text = 'PAUSA'; $btnPause.Location = New-Object System.Drawing.Point(132, 372); $btnPause.Width = 110; $btnPause.Enabled = $false; $form.Controls.Add($btnPause)");
        L.push("$btnCancel = New-Object System.Windows.Forms.Button; $btnCancel.Text = 'ANNULLA'; $btnCancel.Location = New-Object System.Drawing.Point(252, 372); $btnCancel.Width = 110; $btnCancel.Enabled = $false; $form.Controls.Add($btnCancel)");
        L.push('');
        L.push("$txtLog = New-Object System.Windows.Forms.TextBox; $txtLog.Multiline = $true; $txtLog.ReadOnly = $true; $txtLog.ScrollBars = 'Vertical'; $txtLog.Location = New-Object System.Drawing.Point(12, 410); $txtLog.Size = New-Object System.Drawing.Size(718, 100); $form.Controls.Add($txtLog)");
        L.push("function Add-Log($m) { $txtLog.AppendText('[' + (Get-Date -Format HH:mm:ss) + '] ' + $m + [Environment]::NewLine) }");
        L.push("function Set-State($file, $st) { $r = $rows[$file]; if ($r -ne $null) { $r.SubItems[3].Text = $st } }");
        L.push('');
        L.push("function Save-Manifest {");
        L.push("  $m = @{ tool = 'pkgmanager-export'; version = '2.4'; generated = (Get-Date).ToUniversalTime().ToString('o'); files = $script:DoneEntries; skipped = $script:SkippedEntries }");
        L.push("  $m | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $txtDest.Text 'manifest.json') -Encoding UTF8");
        L.push("}");
        L.push('');
        L.push("function Pump { [System.Windows.Forms.Application]::DoEvents() }");
        L.push("function Wait-Pause { while ($script:Paused -and (-not $script:Cancel)) { Start-Sleep -Milliseconds 200; Pump } }");
        L.push('');
        L.push("$btnPause.Add_Click({");
        L.push("  if ($script:Running) { $script:Paused = (-not $script:Paused); if ($script:Paused) { $btnPause.Text = 'RIPRENDI'; $lblStat.Text = 'In pausa' } else { $btnPause.Text = 'PAUSA'; $lblStat.Text = 'Download in corso...' } }");
        L.push("})");
        L.push("$btnCancel.Add_Click({ $script:Cancel = $true; Add-Log 'Annullamento richiesto...' })");
        L.push('');
        L.push("function Get-File($it, $dest) {");
        L.push("  $final = Join-Path $dest $it.file; $part = $final + '.part'");
        L.push("  $attempt = 0");
        L.push("  while ($true) {");
        L.push("    if ($script:Cancel) { return 'canceled' }");
        L.push("    Wait-Pause; if ($script:Cancel) { return 'canceled' }");
        L.push("    $attempt++;");
        L.push("    $client = New-Object System.Net.Http.HttpClient; $client.Timeout = [TimeSpan]::FromMinutes(30)");
        L.push("    try {");
        L.push("      $resumeFrom = 0; if (Test-Path -LiteralPath $part) { $resumeFrom = (Get-Item -LiteralPath $part).Length }");
        L.push("      $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $it.url)");
        L.push("      if ($resumeFrom -gt 0) { $req.Headers.Range = New-Object System.Net.Http.Headers.RangeHeaderValue($resumeFrom, $null) }");
        L.push("      $resp = $client.SendAsync($req).GetAwaiter().GetResult()");
        L.push("      $append = ($resp.StatusCode -eq [System.Net.HttpStatusCode]::PartialContent)");
        L.push("      if (-not $append -and $resp.StatusCode -ne [System.Net.HttpStatusCode]::OK) { throw ('HTTP ' + [int]$resp.StatusCode) }");
        L.push("      $stream = $resp.Content.ReadAsStreamAsync().GetAwaiter().GetResult()");
        L.push("      if ($append) { $fs = [System.IO.File]::Open($part, [System.IO.FileMode]::Append, [System.IO.FileAccess]::Write) } else { $fs = [System.IO.File]::Open($part, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write); $resumeFrom = 0 }");
        L.push("      $buf = New-Object byte[] 65536; $recv = $resumeFrom; $lastUi = 0; $pausedHit = $false");
        L.push("      while ($true) {");
        L.push("        if ($script:Cancel) { $fs.Flush(); $fs.Close(); $stream.Close(); Remove-Item -LiteralPath $part -ErrorAction SilentlyContinue; return 'canceled' }");
        L.push("        if ($script:Paused) { $fs.Flush(); $fs.Close(); $stream.Close(); $pausedHit = $true; break }");
        L.push("        $n = $stream.Read($buf, 0, $buf.Length)");
        L.push("        if ($n -le 0) { break }");
        L.push("        $fs.Write($buf, 0, $n); $recv += $n");
        L.push("        if (((Get-Date).Ticks - $lastUi) -gt 2000000) { $lastUi = (Get-Date).Ticks; $pbFile.Value = [int]([Math]::Min(100, 100 * $recv / [Math]::Max(1, $it.size))); $lblStat.Text = ('Scarico ' + $it.file + ' - ' + ('{0:n1}' -f ($recv / 1MB)) + ' / ' + ('{0:n1}' -f ($it.size / 1MB)) + ' MB'); Pump }");
        L.push("      }");
        L.push("      if (-not $pausedHit) { $fs.Flush(); $fs.Close(); $stream.Close() }");
        L.push("      $client.Dispose()");
        L.push("      if ($pausedHit) { Add-Log ($it.file + ' in pausa a ' + ('{0:n1}' -f ($recv / 1MB)) + ' MB'); continue }");
        L.push("      if ($it.size -gt 0 -and $recv -lt $it.size) { throw ('download incompleto: ' + $recv + ' / ' + $it.size) }");
        L.push("      Move-Item -LiteralPath $part -Destination $final -Force");
        L.push("      $h = (Get-FileHash -LiteralPath $final -Algorithm SHA384).Hash.ToLower()");
        L.push("      $script:DoneEntries += @{ os = 'windows'; package = $it.kb; file = $it.file; sha384 = $h; size = $it.size; targets = @($it.targets) }");
        L.push("      return 'ok'");
        L.push("    } catch {");
        L.push("      Add-Log ('tentativo ' + $attempt + ' fallito: ' + $_.Exception.Message)");
        L.push("      if ($attempt -ge 3) { return ('errore: ' + $_.Exception.Message) }");
        L.push("      Start-Sleep -Seconds 2");
        L.push("    } finally { if ($client -ne $null) { $client.Dispose() } }");
        L.push("  }");
        L.push("}");
        L.push('');
        L.push("$btnStart.Add_Click({");
        L.push("  $btnStart.Enabled = $false; $btnPause.Enabled = $true; $btnCancel.Enabled = $true; $script:Running = $true; $script:Cancel = $false; $script:Paused = $false; $btnPause.Text = 'PAUSA'");
        L.push("  $dest = $txtDest.Text; if (-not (Test-Path -LiteralPath $dest)) { New-Item -ItemType Directory -Path $dest -Force | Out-Null }");
        L.push("  Add-Log ('Destinazione: ' + $dest)");
        L.push("  $tot = $items.Count; $doneN = 0; $failN = 0");
        L.push("  foreach ($it in $items) {");
        L.push("    if ($script:Cancel) { break }");
        L.push("    Wait-Pause; if ($script:Cancel) { break }");
        L.push("    Set-State $it.file 'Verifica...'");
        L.push("    $final = Join-Path $dest $it.file");
        L.push("    if ((Test-Path -LiteralPath $final) -and ((Get-Item -LiteralPath $final).Length -eq $it.size)) {");
        L.push("      $h = (Get-FileHash -LiteralPath $final -Algorithm SHA384).Hash.ToLower()");
        L.push("      $script:DoneEntries += @{ os = 'windows'; package = $it.kb; file = $it.file; sha384 = $h; size = $it.size; targets = @($it.targets) }");
        L.push("      Add-Log ($it.file + ' gia presente: incluso nel manifest'); Set-State $it.file 'Gia presente'; $doneN++; $pbAll.Value = [int](100 * $doneN / $tot); Save-Manifest; continue");
        L.push("    }");
        L.push("    Set-State $it.file 'In corso...'");
        L.push("    $lblStat.Text = ('Scarico ' + $it.file + '...')");
        L.push("    $res = Get-File $it $dest");
        L.push("    if ($res -eq 'ok') { Set-State $it.file 'Completato'; Add-Log ($it.file + ' completato') }");
        L.push("    elseif ($res -eq 'canceled') { Set-State $it.file 'Annullato' }");
        L.push("    else { Set-State $it.file ('Errore: ' + $res); $script:SkippedEntries += @{ file = $it.file; reason = $res }; $failN++ }");
        L.push("    $doneN++; $pbAll.Value = [int](100 * $doneN / $tot); $pbFile.Value = 0; Save-Manifest; Pump");
        L.push("  }");
        L.push("  Save-Manifest");
        L.push("  $script:Running = $false; $btnPause.Enabled = $false; $btnCancel.Enabled = $false; $btnStart.Enabled = $true; $btnPause.Text = 'PAUSA'");
        L.push("  if ($script:Cancel) { Add-Log 'ANNULLATO: i file gia completati restano nella cartella'; $lblStat.Text = 'Annullato' }");
        L.push("  else { Add-Log ('FATTO: ' + $doneN + ' file pronti' + $(if ($failN -gt 0) { ', ' + $failN + ' in errore' } else { '' }) + '. Copia i file + manifest.json nello store del server, poi \"Importa manifest...\".'); $lblStat.Text = 'Completato'; [System.Windows.Forms.MessageBox]::Show('FATTO. Copia i file e manifest.json nello store del server (My Files -> plugins/pkgmanager/store/<bundle>/) e nel plugin premi Importa manifest...') }");
        L.push("})");
        L.push('');
        L.push("[void]$form.ShowDialog()");
        return L.join('\n');
    };

    obj.buildPyDownloader = function (machines) {
        var inv = [];
        for (var i = 0; i < machines.length; i++) {
            var m = machines[i];
            var info = ((m != null) && (m.osInfo != null)) ? m.osInfo : {};
            var items = [];
            if (Array.isArray(m.items)) { for (var j = 0; j < m.items.length; j++) { items.push(String(m.items[j])); } }
            inv.push({ id: String((m != null) ? (m.id || m.name || '') : ''), name: String((m != null) ? (m.name || '') : ''), os: String((m != null) ? (m.os || '') : ''), osInfo: { name: String(info.name || ''), version: String(info.version || ''), codename: String(info.codename || '') }, items: items });
        }
        var pre = `#!/usr/bin/env python3
# meshos-downloader — airgap OS-update downloader generated by the
# MeshCentral pkgmanager plugin (v1.8.0).
#
# The scan inventory is ALREADY INSIDE this file (INVENTORY below): no
# arguments, no config needed. Run it on ANY machine with internet:
#
#     python3 meshos-downloader.py             # all missing updates
#     python3 meshos-downloader.py --max 3     # cap for a test run
#
# It downloads ONLY the missing Ubuntu/Debian packages (delta vs the vendor
# security+updates indexes + the dependency closure) into os-updates/ and
# writes os-updates/manifest.json with the sha384 of every file.
#
# Then: copy EVERYTHING from os-updates/ into the MeshCentral server store
# (web UI -> My Files -> "Pacchetti (pkgmanager)" -> store/<bundle-id>/)
# and in the plugin: Aggiornamenti OS -> Gestione aggiornamenti ->
# «Importa manifest…» with that same bundle id. The server verifies every
# file and builds the OS bundle by itself.
#
# Ubuntu/Debian is the solid path; Windows/macOS machines in the inventory
# are reported as skipped (best effort: missing KBs / combo updates are
# not deducible from an installed-packages scan — use meshos-fetch or WSUS).
import datetime
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request
`;
        var post = `OUT_DIR = 'os-updates'
MAX_FILES = None
UA = 'MeshCentral-pkgmanager/1.8.0 (meshos-downloader)'

for _i in range(1, len(sys.argv)):
    if (sys.argv[_i] == '--max') and (_i + 1 < len(sys.argv)):
        try:
            MAX_FILES = int(sys.argv[_i + 1])
        except ValueError:
            print('avviso: --max non numerico, ignorato')
        break

def log(msg):
    print('[meshos-downloader] ' + str(msg))

def http_get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    return urllib.request.urlopen(req, timeout=90).read()

def sha384_of(buf):
    return hashlib.sha384(buf).hexdigest()

HAS_DPKG = shutil.which('dpkg') is not None

def ver_ge(a, b):
    if a == b:
        return True
    if HAS_DPKG:
        return subprocess.call(['dpkg', '--compare-versions', str(a), 'ge', str(b)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) == 0
    return str(a) >= str(b)

def parse_index(text):
    idx = {}
    cur = {}
    def flush():
        if ('Package' in cur) and ('Version' in cur) and ('Filename' in cur) and (cur.get('Architecture') in ('amd64', 'all')):
            idx.setdefault(cur['Package'], []).append(cur)
    for line in text.splitlines():
        if line.strip() == '':
            flush()
            cur = {}
            continue
        pos = line.find(':')
        if pos > 0:
            key = line[:pos].strip()
            val = line[pos + 1:].strip()
            if key not in cur:
                cur[key] = val
    flush()
    return idx

def best(stanzas):
    out = stanzas[0]
    for st in stanzas:
        if ver_ge(st['Version'], out['Version']):
            out = st
    return out

def dep_groups(st):
    out = []
    for grp in str(st or '').split(','):
        grp = grp.strip()
        if grp == '':
            continue
        names = []
        for alt in grp.split('|'):
            nm = alt.split('(')[0].strip()
            if nm != '':
                names.append(nm)
        if names:
            out.append(names)
    return out

manifest = {'tool': 'pkgmanager-export', 'version': '1.8', 'generated': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'files': [], 'skipped': []}
skipped = manifest['skipped']

def fetch_index(codename):
    pockets = ['https://security.ubuntu.com/ubuntu/dists/' + codename + '-security', 'https://archive.ubuntu.com/ubuntu/dists/' + codename + '-updates']
    areas = ['main', 'universe']
    idx = {}
    for pocket in pockets:
        for area in areas:
            url = pocket + '/' + area + '/binary-amd64/Packages.gz'
            text = None
            for cand in (url, url.replace('https://', 'http://')):
                try:
                    text = gzip.decompress(http_get(cand)).decode('utf-8', 'replace')
                    break
                except Exception:
                    pass
            if text is None:
                skipped.append({'machine': '(indice)', 'reason': 'indice vendor non raggiungibile: ' + url})
                continue
            for name, stanzas in parse_index(text).items():
                if name not in idx:
                    idx[name] = []
                idx[name].extend(stanzas)
    return idx

os.makedirs(OUT_DIR, exist_ok=True)
done = {}
targets_by = {}

for m in INVENTORY:
    os_name = str(m.get('os') or '').lower()
    if os_name in ('windows', 'macos', 'darwin'):
        skipped.append({'machine': str(m.get('name')), 'reason': os_name + ': best effort — KB/combo non deducibili dalla sola scansione (meshos-fetch --kb/--macos o WSUS)'})
        continue
    codename = str((m.get('osInfo') or {}).get('codename') or '').strip()
    if codename == '':
        skipped.append({'machine': str(m.get('name')), 'reason': 'codename assente nell inventario (scansione vecchia?)'})
        continue
    installed = {}
    for item in (m.get('items') or []):
        s = str(item)
        pos = s.find(' ')
        if pos > 0:
            installed[s[:pos]] = s[pos + 1:].strip()
    log('linux ' + str(m.get('name')) + ': ' + str(len(installed)) + ' pacchetti installati (Ubuntu ' + codename + ')')
    idx = fetch_index(codename)
    queue = []
    queued = {}
    def push(name, reason):
        stanzas = idx.get(name)
        if not stanzas:
            return
        cand = best(stanzas)
        key = name + '_' + cand['Version']
        if key in queued:
            return
        queued[key] = 1
        queue.append({'name': name, 'reason': reason, 'st': cand})
    for iname in installed:
        stanzas = idx.get(iname)
        if not stanzas:
            continue
        cand = best(stanzas)
        if not ver_ge(installed[iname], cand['Version']):
            push(iname, 'aggiornamento disponibile')
    seen = dict(queued)
    frontier = list(queue)
    while frontier:
        nxt = []
        for qi in frontier:
            for names in dep_groups((qi['st'].get('Depends') or '') + ',' + (qi['st'].get('Pre-Depends') or '')):
                pick = None
                for nm in names:
                    if nm in idx:
                        pick = nm
                        break
                if (pick is None) or (pick in installed) or (pick in seen):
                    continue
                seen[pick] = 1
                stz = best(idx[pick])
                key = pick + '_' + stz['Version']
                if key in queued:
                    continue
                queued[key] = 1
                item = {'name': pick, 'reason': 'dipendenza di ' + qi['name'], 'st': stz}
                queue.append(item)
                nxt.append(item)
        frontier = nxt
    log('  delta+dipendenze: ' + str(len(queue)) + ' pacchetti')
    for qi in queue:
        key = qi['name'] + '_' + qi['st']['Version']
        if key not in done:
            done[key] = {'package': qi['name'], 'version': qi['st']['Version'], 'file': qi['name'] + '_' + qi['st']['Version'] + '_' + str(qi['st'].get('Architecture') or 'amd64') + '.deb', 'orig': 'http://archive.ubuntu.com/ubuntu/' + qi['st']['Filename'], 'alt': 'http://security.ubuntu.com/ubuntu/' + qi['st']['Filename'], 'size': int(qi['st'].get('Size') or 0)}
        targets_by.setdefault(key, []).append(str(m.get('id') or m.get('name') or ''))

order = sorted(done.values(), key=lambda e: e['size'])
log('download unificato: ' + str(len(order)) + ' file distinti' + (' (cap --max ' + str(MAX_FILES) + ')' if MAX_FILES is not None else ''))
for e in order:
    if (MAX_FILES is not None) and (len(manifest['files']) >= MAX_FILES):
        skipped.append({'file': e['file'], 'reason': 'cap --max raggiunto (per il resto rilancialo senza --max)'})
        continue
    buf = None
    for cand in (e['orig'], e['alt']):
        try:
            buf = http_get(cand)
            break
        except Exception:
            pass
    if buf is None:
        skipped.append({'file': e['file'], 'reason': 'download fallito (' + e['orig'] + ')'})
        continue
    with open(os.path.join(OUT_DIR, e['file']), 'wb') as fh:
        fh.write(buf)
    key = e['package'] + '_' + e['version']
    manifest['files'].append({'os': 'linux', 'package': e['package'], 'version': e['version'], 'file': e['file'], 'sha384': sha384_of(buf), 'size': len(buf), 'targets': targets_by.get(key, [])})
    log('  ok ' + e['file'] + ' (' + str(len(buf) // 1024) + 'KB)')

with open(os.path.join(OUT_DIR, 'manifest.json'), 'w') as fh:
    json.dump(manifest, fh, indent=2)
log('fatto: ' + str(len(manifest['files'])) + ' file scaricati, ' + str(len(manifest['skipped'])) + ' saltati -> ' + OUT_DIR)
log('prossimo passo: copia ' + OUT_DIR + '/ nello store del server (My Files -> Pacchetti (pkgmanager) -> store/<id-bundle>/) e «Importa manifest…» nel plugin.')
`;
        return pre + 'INVENTORY = ' + JSON.stringify(inv) + '\n\n' + post;
    };

    // v1.9.0: compiled downloader binaries shipped with the plugin (one per
    // OS, like the meshagents). The server patches the scan inventory into
    // the binary's embedded slot (byte-for-byte, exactly like MeshCentral
    // patches the meshagent .msh) and serves it over /pkgstore.ashx.
    obj.pkgDownloaderPlatforms = ['win-x64', 'win-x86', 'linux-x64', 'linux-arm64', 'linux-arm', 'macos-x64', 'macos-arm64'];
    obj.pkgDownloaderSlot = 2097152; // 2MB inventory slot between the markers
    obj.pkgDownloaderBin = function (session, platform, machines) {
        try {
            var binPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'bin', 'meshos-downloader-' + platform + ((platform.indexOf('win') === 0) ? '.exe' : ''));
            parent.fs.readFile(binPath, function (err, data) {
                try {
                    if ((err != null) || (data == null)) { obj.replyCatalog(session, null, 'Binario del downloader non ancora disponibile per ' + platform + ' (plugins/pkgmanager/bin/): il plugin lo scarica da solo in background dal canale di aggiornamento (log del server per i dettagli). Nel frattempo usa la piattaforma «py» (script Python standalone) o copia bin/ a mano.'); return; }
                    var mstart = '__MESHOS_INVENTORY_START__';
                    var mend = '__MESHOS_INVENTORY_END__';
                    // The marker STRINGS also live in the binary as .rodata
                    // literals (Go constants): the REAL embedded slot is the
                    // occurrence whose end marker sits at the exact slot
                    // distance — iterate occurrences until it is found.
                    var sIdx = -1;
                    var probe = data.indexOf(mstart);
                    while (probe >= 0) {
                        if (data.indexOf(mend, probe + mstart.length + obj.pkgDownloaderSlot) === (probe + mstart.length + obj.pkgDownloaderSlot)) { sIdx = probe; break; }
                        probe = data.indexOf(mstart, probe + 1);
                    }
                    if (sIdx < 0) { obj.replyCatalog(session, null, 'Slot inventario non trovato nel binario ' + platform + ' (binario corrotto?).'); return; }
                    var inv = Buffer.from(JSON.stringify(machines), 'utf8');
                    if (inv.length > obj.pkgDownloaderSlot) { obj.replyCatalog(session, null, 'Inventario troppo grande (' + Math.round(inv.length / 1024) + 'KB > 2MB): esporta meno macchine per volta o usa il downloader py.'); return; }
                    var bin = Buffer.from(data); // writable copy
                    inv.copy(bin, sIdx + mstart.length); // payload + implicit \0 padding
                    var outDir = parent.path.join(obj.storePath, '_downloader');
                    try { parent.fs.rmSync(outDir, { recursive: true, force: true }); } catch (e) { }
                    parent.fs.mkdirSync(outDir, { recursive: true });
                    var fname = 'meshos-downloader-' + platform + ((platform.indexOf('win') === 0) ? '.exe' : '');
                    parent.fs.writeFileSync(parent.path.join(outDir, fname), bin);
                    obj.plog('exportdownloader -> binario ' + fname + ' (' + Math.round(bin.length / 1048576) + 'MB, inventario ' + Math.round(inv.length / 1024) + 'KB patchato nello slot)');
                    session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgDownloaderReady', platform: platform, file: fname, size: bin.length });
                } catch (e) { obj.replyCatalog(session, null, 'Patch binario fallita: ' + e); }
            });
        } catch (e) { obj.replyCatalog(session, null, 'Patch binario fallita: ' + e); }
    };

    // v1.9.6: helpers auto-aggiornamento plugin
    obj.cmpSemver = function (a, b) {
        try {
            var pa = String(a).split('.'), pb = String(b).split('.');
            for (var i = 0; i < 3; i++) { var x = parseInt(pa[i] || '0', 10) || 0, y = parseInt(pb[i] || '0', 10) || 0; if (x != y) return (x > y) ? 1 : -1; }
            return 0;
        } catch (e) { return 0; }
    };
    obj.pluginVersionFromCode = function (code) { var m = /obj\.version = '([0-9]+\.[0-9]+\.[0-9]+)'/.exec(String(code)); return m ? m[1] : null; };
    // Verifica + backup + scrittura. Il NUOVO codice NON viene eseguito qui:
    // si attiva al riavvio di MeshCentral (o con pkgmanagerAutoRestart).
    obj.pluginInstallUpdate = function (code, knownVersion, session) {
        try {
            if (vmMod == null) { obj.replyCatalog(session, null, 'Aggiornamento plugin: modulo vm non disponibile.'); return; }
            try { new vmMod.Script(String(code)); } catch (se) { obj.replyCatalog(session, null, 'Aggiornamento plugin RIFIUTATO: JavaScript non valido nel file (' + se + ').'); return; }
            var v = obj.pluginVersionFromCode(code);
            if (v == null) { obj.replyCatalog(session, null, 'Aggiornamento plugin RIFIUTATO: versione non leggibile nel file.'); return; }
            if (obj.cmpSemver(v, obj.version) < 0) { obj.replyCatalog(session, null, 'Aggiornamento plugin RIFIUTATO: la versione ' + v + ' e piu vecchia della corrente ' + obj.version + '.'); return; }
            var sha = crypto.createHash('sha384').update(String(code)).digest('hex');
            var selfPath = parent.path.join(parent.parent.datapath, 'plugins', 'pkgmanager', 'pkgmanager.js');
            var bakPath = selfPath + '.bak-' + obj.version;
            try { parent.fs.copyFileSync(selfPath, bakPath); } catch (e1) { obj.replyCatalog(session, null, 'Aggiornamento plugin: backup fallito (' + e1 + ') — niente sovrascrittura.'); return; }
            parent.fs.writeFileSync(selfPath, String(code));
            // v2.1.7: allinea la versione anche nel config.json a disco — e'
            // la fonte di verita' del check auto-restart (poll/immediato).
            try { var _cfg = JSON.parse(parent.fs.readFileSync(obj.pkgLocalConfigPath)); _cfg.version = v; parent.fs.writeFileSync(obj.pkgLocalConfigPath, JSON.stringify(_cfg, null, 2)); } catch (e2) { obj.plog('config.json non allineato alla v' + v + ': ' + e2); }
            try { if (parent.fs.existsSync(obj.updatePendingPath)) { parent.fs.unlinkSync(obj.updatePendingPath); } } catch (e2) { }
            obj._pendingUpdate = null;
            obj.plog('plugin updated ' + obj.version + ' -> ' + v + ' (backup: ' + parent.path.basename(bakPath) + ', sha384=' + sha.slice(0, 16) + '...)');
            var auto = true;
            try { var _pc = parent.parent.config.settings.plugins; auto = ((_pc == null) || (_pc.pkgmanagerAutoRestart !== false)); } catch (e3) { }
            var msg = 'Plugin aggiornato a v' + v + ' (backup: pkgmanager.js.bak-' + obj.version + ', sha384 ' + sha.slice(0, 16) + '...).';
            if (auto) { msg += ' Riavvio automatico di MeshCentral tra 3 secondi.'; setTimeout(function () { obj.plog('auto-restart per attivare la v' + v); console.log('Server restart...'); process.exit(0); }, 3000); } else { msg += ' RIAVVIA MeshCentral per attivare la nuova versione.'; }
            session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgUpdateApplied', version: v, backup: parent.path.basename(bakPath), auto: auto, msg: msg });
        } catch (e) { obj.replyCatalog(session, null, 'Aggiornamento plugin fallito: ' + e); }
    };

    obj.serveraction = function (command, session, parent2) {
        obj.plog('serveraction ' + command.pluginaction + ' from user ' + command.userid);
        var isAdmin = ((session != null) && (session.user != null) && (session.user.siteadmin === 0xFFFFFFFF));
        function deny() { try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgDenied', msg: 'Operazioni di gestione riservate agli amministratori del server.' }); } catch (e) { } }

        if (command.pluginaction == 'list') { obj.replyCatalog(session, null, null); return; }

        // v2.2.0: STATO BINARI DOWNLOADER DEL PLUGIN (bin/meshos-downloader-*)
        if (command.pluginaction == 'binstatus') {
            if (!isAdmin) { deny(); return; }
            (function () {
                var files = [];
                try { var names = parent.fs.readdirSync(obj.binDir); for (var i in names) { var f = parent.path.join(obj.binDir, names[i]); var stf = parent.fs.statSync(f); if (stf.isFile()) files.push({ name: names[i], size: stf.size }); } } catch (e1) { }
                try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgBinStatus', platforms: obj.downloaderPlatforms, missing: obj.binariesMissing(), busy: (obj.ensureBinariesBusy === true), attempts: (obj.ensureBinariesAttempts || 0), lastError: (obj.binariesLastError || null), url: obj.binariesUrl, dir: obj.binDir, files: files, version: obj.version }); } catch (e2) { }
            })();
            return;
        }
        // v2.2.0: RITENTA MANUALE dei binari downloader (azzera i tentativi)
        if (command.pluginaction == 'binretry') {
            if (!isAdmin) { deny(); return; }
            obj.ensureBinariesAttempts = 0;
            obj.plog('binretry: ritento il download dei binari del downloader su richiesta admin.');
            setTimeout(function () { try { obj.ensureBinaries(); } catch (e3) { } }, 100);
            try { obj.replyCatalog(session, null, 'Ricerca/estrazione binari del downloader rilanciata.'); } catch (e4) { }
            return;
        }
        // v2.9.0: META della run (kind/mode/machines) dal CLIENT all'avvio —
        // serve al resume: il registro dei ping non sa nemmeno CHE cosa stia
        // installando. Persistito in install-runs/inst-<rid>.json.
        if (command.pluginaction == 'instprogbegin') {
            if (!isAdmin) { return; }
            try {
                var ridB = String(command.rid || '').slice(0, 64);
                if (ridB != '') {
                    var prB = obj.installProg[ridB];
                    if (prB == null) { prB = obj.installProg[ridB] = { machs: {} }; }
                    if (prB.meta == null) {
                        var machsB = {};
                        if ((command.machines != null) && (typeof command.machines == 'object')) { for (var mkB in command.machines) { machsB[mkB] = String(command.machines[mkB]); } }
                        prB.meta = { rid: ridB, kind: String(command.kind || '?'), mode: ((command.mode != null) ? String(command.mode) : null), machines: machsB, started: Date.now(), done: false };
                        obj.plog('run install registrata: ' + ridB + ' (' + prB.meta.kind + ', ' + Object.keys(machsB).length + ' macchina/e)');
                        // v2.10.0: REGISTRO — ogni macchina della run entra nel
                        // registro con data/ora (una voce per macchina).
                        for (var mkW in machsB) { obj.watchAdd(mkW, machsB[mkW], ridB, String(command.kind || '?'), ((command.mode != null) ? String(command.mode) : null)); }
                    }
                    obj.saveRunMeta(ridB);
                }
            } catch (eB) { obj.plog('instprogbegin fallito: ' + eB); }
            return;
        }
        // v2.9.0: STATO delle run ATTIVE (per il resume dopo riavvio/refresh).
        // Non admin: risposta vuota silenziosa (niente spam pkgDenied).
        if (command.pluginaction == 'instprogstate') {
            var runs9 = [];
            if (isAdmin) {
                try {
                    for (var rid9 in obj.installProg) {
                        var pr9 = obj.installProg[rid9];
                        if ((pr9 == null) || (pr9.meta == null) || (pr9.meta.done === true)) { continue; }
                        var machsOut9 = {};
                        for (var m9 in pr9.machs) {
                            var pm9 = pr9.machs[m9];
                            if (pm9 == null) { continue; }
                            var done9 = false;
                            for (var li9 = 0; li9 < pm9.lines.length; li9++) { if (String(pm9.lines[li9]).indexOf('__pkgmInstallDone') >= 0) { done9 = true; break; } }
                            machsOut9[m9] = { seq: pm9.seq, lines: pm9.lines.slice(0), done: done9 };
                        }
                        runs9.push({ rid: rid9, kind: pr9.meta.kind, mode: pr9.meta.mode, machines: pr9.meta.machines, started: pr9.meta.started, lastAt: (pr9.lastAt || null), machs: machsOut9 });
                    }
                } catch (e9) { obj.plog('instprogstate fallito: ' + e9); }
            }
            var watch9 = [];
            try { for (var wI in obj.watch) { watch9.push(obj.watch[wI]); } watch9.sort(function (a2, b2) { return (b2.started - a2.started); }); } catch (eW9) { }
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgInstallState', runs: runs9, watch: watch9 }); } catch (eS9) { }
            return;
        }
        // v2.7.0: POLL del progresso installazione (alimentato da op=instprog).
        // Non admin: risposta vuota silenziosa (niente spam pkgDenied nel poll).
        if (command.pluginaction == 'instprog') {
            var rid8 = String(command.rid || '');
            var since8 = ((command.since != null) && (typeof command.since == 'object')) ? command.since : {};
            var out8 = {};
            var pr8 = obj.installProg[rid8];
            if ((pr8 != null) && isAdmin) {
                for (var m8 in pr8.machs) {
                    var s8 = ((since8[m8] != null) ? (parseInt(since8[m8], 10) || 0) : 0);
                    var pm8 = pr8.machs[m8];
                    if (pm8.seq > s8) { out8[m8] = { seq: pm8.seq, lines: pm8.lines.slice(s8) }; }
                }
            }
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgInstallProg', rid: rid8, machs: out8 }); } catch (eS8) { }
            return;
        }
        // v2.7.0: pulizia del registro progresso a fine run
        // v2.9.0: prima MARCA done sul disco (storico consultabile fino al
        // TTL di 24h) e poi elimina dal registro in RAM.
        if (command.pluginaction == 'instprogclear') {
            if (isAdmin) {
                var ridC8 = String(command.rid || '');
                try { var prC8 = obj.installProg[ridC8]; if ((prC8 != null) && (prC8.meta != null)) { prC8.meta.done = true; obj.saveRunMeta(ridC8); } } catch (eM8) { }
                try { delete obj.installProg[ridC8]; } catch (eC8) { }
            }
            return;
        }
        // v2.18.0: CHIUSURA MANUALE delle voci watch (tasto «chiudi»): la voce
        // esce SUBITO e la run della macchina viene marcata done. «watchclearall»
        // chiude tutte (conferma lato client).
        if (command.pluginaction == 'watchclear') {
            if (!isAdmin) { deny(); return; }
            var nidW = String(command.nid || '');
            if (nidW != '') {
                var wW = obj.watch[nidW];
                var nmW = (wW != null) ? String(wW.name || nidW) : nidW;
                var ridW = (wW != null) ? String(wW.rid || '') : '';
                obj.watchDel(nidW, 'chiusa a mano');
                try {
                    var prW = obj.installProg[ridW];
                    if ((prW != null) && (prW.machs != null) && (prW.machs[nidW] != null)) { prW.machs[nidW].done = true; }
                } catch (eC9) { }
                try { obj.appendRunLine(ridW, nmW, 'chiusa a mano dall operatore'); } catch (eC10) { }
            }
            return;
        }
        if (command.pluginaction == 'watchclearall') {
            if (!isAdmin) { deny(); return; }
            var nWA = 0;
            for (var wcA in obj.watch) { obj.watchDel(wcA, 'chiusa a mano (tutte)'); nWA++; }
            obj.plog('watchclearall: ' + nWA + ' voci chiuse a mano');
            return;
        }
        // v2.2.0: CODA DEI LOG DEL PLUGIN
        if (command.pluginaction == 'plogtail') {
            if (!isAdmin) { deny(); return; }
            var lines = obj.plogBuf.slice(-400);
            var size = null;
            try { size = parent.fs.statSync(obj.logPath).size; } catch (e5) { }
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgLogTail', lines: lines, path: (obj.logPath || ''), size: size }); } catch (e6) { }
            return;
        }

        // v2.1.9: STATO DEI BINARI AGENTE DEFAULT (agentbuilds) — il core
        // (agentbuilds.js) espone agentDefaults.status() con per-file status/
        // received/size: il pannello "Binari agente" lo rende con barra di
        // avanzamento. Aggiunto lo stato disco (agentbuilds/, agents/).
        if (command.pluginaction == 'agentbuildinfo') {
            if (!isAdmin) { deny(); return; }
            (function () {
                var out = { core: null, disk: [], tools: [] };
                try {
                    var ad = parent.parent.agentDefaults;
                    if ((ad != null) && (typeof ad.status == 'function')) {
                        var st = ad.status();
                        out.core = { busy: !!st.busy, enabled: (st.enabled !== false), errors: (st.errors || []), files: (st.files || []), updates: (st.updates || null) };
                    }
                } catch (e1) { }
                // stato disco: cache verificata agentbuilds/ e override agents/
                var scanDir = function (base, depth, acc) {
                    try {
                        if (!parent.fs.existsSync(base)) return;
                        for (var e of parent.fs.readdirSync(base)) {
                            var p = parent.path.join(base, e);
                            var stt = parent.fs.statSync(p);
                            if (stt.isDirectory()) {
                                if (depth > 0) { scanDir(p, depth - 1, acc); }
                                else {
                                    var sub = [];
                                    try { for (var e2 of parent.fs.readdirSync(p)) { var p2 = parent.path.join(p, e2); var s2 = parent.fs.statSync(p2); sub.push({ name: e2, dir: s2.isDirectory(), size: s2.isDirectory() ? null : s2.size }); } } catch (e3) { }
                                    acc.push({ name: e, dir: true, items: sub });
                                }
                            } else { acc.push({ name: e, dir: false, size: stt.size }); }
                        }
                    } catch (e4) { }
                };
                try {
                    var ab = []; scanDir(parent.path.join(parent.parent.datapath, 'agentbuilds'), 1, ab); out.disk.push({ dir: 'agentbuilds', items: ab });
                    var ag = []; scanDir(parent.path.join(parent.parent.datapath, 'agents'), 0, ag); out.disk.push({ dir: 'agents', items: ag });
                } catch (e5) { }
                try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgAgentBuild', info: out }); } catch (e6) { }
            })();
            return;
        }

        // v2.1.8: RIAVVIO DEL SERVER dal pulsante del plugin (solo admin).
        // Usa il canale del launcher: 'Server restart...' su stdout + exit(0)
        // -> il launcher rilancia il figlio in 500ms (riavvio pulito).
        if (command.pluginaction == 'serverrestart') {
            if (!isAdmin) { deny(); return; }
            obj.plog('server restart requested by ' + command.userid);
            try { obj.replyCatalog(session, null, 'Riavvio di MeshCentral tra 2 secondi…'); } catch (e) { }
            setTimeout(function () { console.log('Server restart...'); process.exit(0); }, 2000);
            return;
        }

        // v1.9.6: AUTO-AGGIORNAMENTO DEL PLUGIN — online e airgap
        if (command.pluginaction == 'pluginupdate-check') {
            if (!isAdmin) { obj.plog('denied pluginupdate-check for user ' + command.userid); deny(); return; }
            (function () {
                // v2.1.12: cache-buster — raw/Fastly e' afflitto da POP disallineati
                // (il check poteva leggere una versione vecchia e rispondere
                // "gia aggiornato" per minuti): query string diversa = cache key diversa.
                var _srcUrl = obj.updateSrcUrl + ((obj.updateSrcUrl.indexOf('?') >= 0) ? '&' : '?') + 'nocache=' + Date.now();
                var f = null; try { f = fetch(_srcUrl); } catch (e) { }
                if (f == null) { obj.replyCatalog(session, null, 'Aggiornamento plugin: fetch non disponibile su questo Node.'); return; }
                f.then(function (r) { return r.text(); }).then(function (code) {
                    var v = obj.pluginVersionFromCode(code);
                    if (v == null) { obj.replyCatalog(session, null, 'Aggiornamento plugin: la risposta del sorgente non contiene una versione valida.'); return; }
                    var sha = crypto.createHash('sha384').update(code).digest('hex');
                    var cmp = obj.cmpSemver(v, obj.version);
                    obj._pendingUpdate = ((cmp > 0) ? { code: code, sha: sha, version: v } : null);
                    obj.plog('pluginupdate-check -> corrente ' + obj.version + ', remota ' + v + ' (' + ((cmp > 0) ? 'aggiornamento disponibile' : 'gia aggiornato') + ')');
                    session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgUpdateInfo', current: obj.version, latest: v, newer: (cmp > 0), sha384: sha, url: obj.updateSrcUrl });
                }).catch(function (err) {
                    obj.plog('pluginupdate-check error: ' + err);
                    obj.replyCatalog(session, null, 'Aggiornamento plugin online fallito: ' + err + ' — se il server e airgap usa «Aggiorna plugin (file)».');
                });
            })();
            return;
        }
        if (command.pluginaction == 'pluginupdate-apply') {
            if (!isAdmin) { obj.plog('denied pluginupdate-apply for user ' + command.userid); deny(); return; }
            var pu = obj._pendingUpdate;
            if ((pu == null) || (String(command.sha || '') !== pu.sha)) { obj.replyCatalog(session, null, 'Aggiornamento plugin: nessun download in sospeso o hash non corrispondente — rifai «Aggiorna plugin (online)».'); return; }
            obj.pluginInstallUpdate(pu.code, pu.version, session);
            return;
        }
        if (command.pluginaction == 'pluginupdate-airgap-apply') {
            if (!isAdmin) { obj.plog('denied pluginupdate-airgap-apply for user ' + command.userid); deny(); return; }
            obj.fs.readFile(obj.updatePendingPath, 'utf8', function (err2, code) {
                if ((err2 != null) || (code == null) || (code == '')) { obj.replyCatalog(session, null, 'Aggiornamento plugin: nessun file caricato — usa «Aggiorna plugin (file)» e seleziona il pkgmanager.js nuovo.'); return; }
                obj.pluginInstallUpdate(code, null, session);
            });
            return;
        }

        // v1.7.0: «Scarica aggiornamenti» — INTEGRATED downloader. The SERVER
        // (this process) fetches the vendor indexes, computes the missing
        // updates for every Linux machine from the scan inventory (delta +
        // dependency closure, dpkg version compare when available), downloads
        // the .deb files DIRECTLY into store/<bundle-id>/ and then re-enters
        // serveraction as 'importmanifest' so every file is re-verified and
        // the kind:'os' bundle is built+saved through the normal admin-
        // guarded path. Managed machines never touch the internet — installs
        // keep flowing from THIS server over the LAN. Windows/macOS machines
        // are reported as skipped (best effort: meshos-fetch.js --kb/--macos).
        // v2.0.8: «osplan» — CALCOLO del piano aggiornamenti SENZA download:
        // per ogni gruppo (codename/release) union dei mancanti con versione
        // massima e stato store (presente/mancante). Risponde pkgOsPlan.
        // v2.36.0: «wuscab» — assicura wsusscn2.cab nello store (scansione WUA
        // offline + bottone «Aggiorna catalogo Windows (wsuscab2)» nel riquadro
        // «Pacchetti rilevati»). Lo store Windows e' os-updates-windows/; se il
        // cab manca lo scarica il server dal sito Microsoft (link ufficiale,
        // ~705 MB) INVIANDO IL PROGRESSO al client (ogni 3s: percentuale + MB).
        if (command.pluginaction == 'wuscab') {
            if (!isAdmin) { obj.plog('denied wuscab for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            // v2.37.0: hint host della pagina (il client lo manda col comando): e'
            // gia' l'IP con cui il browser raggiunge il server, il piu' affidabile
            // per l'URL del file server (se non e' un IP si usa la discovery LAN).
            obj.wuHintHost = (command.fileServerHint != null) ? String(command.fileServerHint) : null;
            obj.wuFileServerUrl = null; // v2.37.0: stato per-run azzerato all'INIZIO (il finally non gira su deny/lock)
            // v2.36.1: LOCK di re-entry SERVER-SIDE — due wuscab concorrenti (doppio
            // click o due tab admin) facevano correre due loop sullo STESSO .part:
            // tmpW = 'wsusscn2.cab.part-' + process.pid e' identico per il processo
            // server, quindi due download sovrascrivevano lo stesso file e il cab
            // finale poteva uscire corrotto (osfetch aveva gia' fetchBusy, v2.7.2).
            if (obj.wuCabBusy === true) { obj.plog('wuscab rifiutato: download wsusscn2.cab gia in corso'); try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsWuCab', state: 'error', msg: 'Download del catalogo gia in corso su questo server: attendi la fine.' }); } catch (eL) { } return; }
            obj.wuCabBusy = true;
            (async function () {
                try {
                    var dirW = parent.path.join(obj.storePath, 'os-updates-windows');
                    try { parent.fs.mkdirSync(dirW, { recursive: true }); } catch (e0) { }
                    var fpW = parent.path.join(dirW, 'wsusscn2.cab');
                    var needW = true; var szW = 0;
                    try { var stW = parent.fs.statSync(fpW); szW = stW.size; if (stW.isFile() && (stW.size > 100000000)) { needW = false; } } catch (e1) { }
                    if (needW) {
                        try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsWuCab', state: 'downloading', msg: 'wsusscn2.cab non e nello store: download dal sito Microsoft in corso (circa 705 MB) — attendi...' }); } catch (e2) { }
                        // v2.37.0: il server HTTP del plugin (via 2/3) si avvia SUBITO: il
                        // client deve avere l'URL gia' nei messaggi precedenti al ready, per
                        // che lo script PS lo veda sempre (anche se la scansione parte dopo).
                        obj.pkgFileServerStart(function (fsu) { obj.wuFileServerUrl = fsu; });
                        var urlW = 'https://catalog.s.download.windowsupdate.com/microsoftupdate/v6/wsusscan/wsusscn2.cab';
                        var rW = await fetch(urlW, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } });
                        if (!rW.ok) { throw new Error('HTTP ' + rW.status); }
                        var totW = 0; try { totW = parseInt(rW.headers.get('content-length'), 10) || 0; } catch (eH0) { }
                        var gotW = 0; var lastSentW = 0;
                        var tmpW = fpW + '.part-' + process.pid;
                        var wsW = parent.fs.createWriteStream(tmpW);
                        var wsWerr = null; wsW.on('error', function (eW5) { wsWerr = eW5; try { wsW.destroy(); } catch (eW6) { } });
                        for await (var chW of rW.body) {
                            var bW = Buffer.from(chW);
                            if (!wsW.write(bW)) { await new Promise(function (res) { wsW.once('drain', res); wsW.once('error', res); wsW.once('close', res); }); }
                            if (wsWerr != null) { throw wsWerr; }
                            gotW += bW.length;
                            if ((Date.now() - lastSentW) > 3000) {
                                lastSentW = Date.now();
                                var msgW = ((totW > 0) ? ('wsusscn2.cab: download ' + Math.floor((gotW / totW) * 100) + '% (' + Math.round(gotW / 1048576) + ' MB su ' + Math.round(totW / 1048576) + ' MB)...') : ('wsusscn2.cab: download in corso (' + Math.round(gotW / 1048576) + ' MB)...'));
                                try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsWuCab', state: 'downloading', got: gotW, total: totW, msg: msgW }); } catch (ePg) { }
                            }
                        }
                        await new Promise(function (res) { wsW.end(res); });
                        parent.fs.renameSync(tmpW, fpW);
                        szW = parent.fs.statSync(fpW).size;
                        obj.plog('wsusscn2.cab scaricato nello store: ' + szW + ' byte');
                    }
                    // v2.37.0: il server HTTP del plugin e' gia' attivo (avviato sopra prima
                    // del download); se e' in ascolto l'URL viaggia col messaggio ready.
                    // hintHost = host della pagina del client (IP del server in LAN).
                    try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsWuCab', state: 'ready', size: szW, name: 'wsusscn2.cab', fileServerUrl: (obj.wuFileServerUrl != null ? obj.wuFileServerUrl : obj.pkgFileServerUrl(obj.wuHintHost)), msg: 'wsusscn2.cab pronto nello store (' + Math.round(szW / 1048576) + ' MB)' }); } catch (e3) { }
                } catch (errW) {
                    obj.plog('wuscab errore: ' + errW);
                    try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsWuCab', state: 'error', msg: 'wsusscn2.cab: ' + errW }); } catch (e4) { }
                } finally {
                    obj.wuCabBusy = false; // v2.36.1: lock rilasciato SEMPRE (come osfetch v2.7.2)
                    obj.wuFileServerUrl = null; obj.wuHintHost = null; // v2.37.0: stato per-run azzerato
                }
            })();
            return;
        }

        if (command.pluginaction == 'osplan') {
            var pmachs = command.machines;
            if ((pmachs == null) || (Array.isArray(pmachs) !== true) || (pmachs.length === 0)) { obj.replyCatalog(session, null, 'Nessuna macchina nella scansione: prima fai «Scansiona macchine» dalla vista Aggiornamenti OS.'); return; }
            var pskipped = [];
            (async function () {
                try {
                    var pget = async function (url) { var r = await fetch(url, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } }); if (!r.ok) { throw new Error('HTTP ' + r.status + ' ' + url); } return Buffer.from(await r.arrayBuffer()); };
                    var plan = await obj.osPlanCompute(pmachs, pget, pskipped);
                    try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsPlan', plan: plan }); } catch (e) { }
                } catch (err) {
                    obj.plog('osplan error: ' + err);
                    try { obj.replyCatalog(session, null, 'Calcolo piano aggiornamenti fallito: ' + err); } catch (e3) { }
                }
            })();
            return;
        }

        // v2.15.0: «osmark» — MARCA «aggiornata» per singola macchina (bug
        // EOL di Mauro: la macchina e' aggiornata fino a fine vita ma il
        // catalogo elenca gli aggiornamenti post-EOL che WU non le offre
        // piu' -> «Non Aggiornata: N pacchetti» per sempre). Scrive i KB
        // mancanti della macchina nel registro non-applicabili
        // (install-runs/na.json): il piano li salta come target. «clear»
        // toglie la marca. Nessun rescan automatico (lo preme Mauro).
        if (command.pluginaction == 'osmark') {
            if (!isAdmin) { obj.plog('denied osmark for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            var mkm = command.machines;
            if ((mkm == null) || (Array.isArray(mkm) !== true) || (mkm.length === 0)) { obj.replyCatalog(session, null, 'Nessuna macchina da marcare.'); return; }
            var mAdd = 0; var mClear = 0;
            for (var omi = 0; omi < mkm.length; omi++) {
                var omn = String((mkm[omi] != null) ? (mkm[omi].name || '') : '');
                if (omn == '') { continue; }
                if (command.mark == 'clear') { if (obj.naDel(omn) === true) { mClear++; } continue; }
                var oml = ((command.kblist != null) && (mkm[omi].id != null) && Array.isArray(command.kblist[mkm[omi].id])) ? command.kblist[mkm[omi].id] : [];
                for (var omk = 0; omk < oml.length; omk++) { obj.naAdd(omn, oml[omk]); mAdd++; }
            }
            var mkmsg = ((command.mark == 'clear')
                ? ('Marca «aggiornata» tolta da ' + mClear + ' macchina/e — premi «Scansiona macchine» per ricalcolare il piano.')
                : (mAdd + ' pacchetti nel registro «non-applicabili» per quelle macchine: non saranno piu\' richiesti — premi «Scansiona macchine» per aggiornare la vista.'));
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsMark', ok: true, added: mAdd, cleared: mClear, msg: mkmsg }); } catch (eMk) { }
            obj.plog('osmark: added=' + mAdd + ' cleared=' + mClear);
            return;
        }

        // v2.0.8: «osfetch» — piano + DOWNLOAD dei SOLO file mancanti nello
        // store (store/os-updates-<codename>/), poi ripete il piano aggiornato.
        // NON crea piu' bundle nel catalogo: la vista Aggiornamenti OS lavora
        // direttamente sul piano (elenco pacchetti + stato server).
        if (command.pluginaction == 'osfetchstate') { // v2.28.3: stato del download interrogabile (sopravvive al reload della pagina)
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsFetchState', state: obj.fetchState }); } catch (e) { }
            return;
        }
        if (command.pluginaction == 'osfetch') {
            if (!isAdmin) { obj.plog('denied osfetch for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            // v2.7.2: LOCK di re-entry — due osfetch concorrenti (doppio click o
            // due tab admin) facevano correre due loop sullo STESSO .part:
            // il primo che finisce rinomina, il secondo prende ENOENT e il
            // file resta mezzo scaricato. Un download per volta sul server.
            if (obj.fetchBusy === true) { obj.plog('osfetch rifiutato: un download e gia in corso'); obj.replyCatalog(session, null, 'Un download e gia in corso su questo server: attendi la fine ( Avanzamento download ) e riprova.'); return; }
            obj.fetchBusy = true;
            // v2.28.3: STATO PERSISTENTE del download — dopo un reload della
            // pagina gli eventi di sessione non arrivano piu' al client: la
            // pagina nuova chiede questo stato (osfetchstate) e la scheda
            // Avanzamento download torna viva.
            obj.fetchState = { running: true, started: Date.now(), ftot: 0, done: 0, current: null, skipped: 0 };
            var fmachs = command.machines;
            if ((fmachs == null) || (Array.isArray(fmachs) !== true) || (fmachs.length === 0)) { obj.fetchBusy = false; obj.replyCatalog(session, null, 'Nessuna macchina nella scansione: prima fai «Scansiona macchine» dalla vista Aggiornamenti OS.'); return; }
            var fskipped = [];
            (async function () {
                try {
                    var fget = async function (url) { var r = await fetch(url, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } }); if (!r.ok) { throw new Error('HTTP ' + r.status + ' ' + url); } return Buffer.from(await r.arrayBuffer()); };
                    var plan = await obj.osPlanCompute(fmachs, fget, fskipped);
                    // v2.2.1: filtra per SELEZIONE del client (chiavi 'storeDir/file')
                    var fsel = null;
                    if (Array.isArray(command.packages)) { fsel = {}; for (var si = 0; si < command.packages.length; si++) { fsel[String(command.packages[si])] = 1; } }
                    var gkeys = plan.groupKeys; var dl = 0; var dlok = 0;
                    // v2.2.7: TOTAL prima del loop (per la barra di avanzamento)
                    var ftot = 0;
                    for (var gi2 = 0; gi2 < gkeys.length; gi2++) {
                        var grp2 = plan.groups[gkeys[gi2]];
                        if (grp2 == null) { continue; }
                        if ((grp2.os != 'linux') && (!((grp2.os == 'windows') && (grp2.updates != null) && (grp2.updates.length > 0)))) { continue; }
                        for (var ui2 = 0; ui2 < grp2.updates.length; ui2++) { var u2p = grp2.updates[ui2]; if (u2p.fu === true) { continue; } if ((u2p.inStore !== true) && ((fsel == null) || (fsel[grp2.storeDirName + '/' + u2p.file] != null))) { ftot++; } }
                    }
                    if ((obj.fetchState != null) && (obj.fetchState.running === true)) { obj.fetchState.ftot = ftot; } // v2.28.3
                    var sendProg = function (file, state, bytes, reason, ftotal) {
                        try { if ((obj.fetchState != null) && (obj.fetchState.running === true)) { obj.fetchState.current = file; if (state == 'ok') { obj.fetchState.done = dlok; } if (state == 'fail') { obj.fetchState.skipped++; } } } catch (eFS0) { } // v2.28.3
                        try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsFetchProgress', total: ftot, done: dlok, current: file, state: state, bytes: (bytes || 0), reason: (reason || null), ftotal: (ftotal || null) }); } catch (e) { }
                    };
                    sendProg(null, 'start', 0, null); // running=true sul client
                    for (var gi = 0; gi < gkeys.length; gi++) {
                        var grp = plan.groups[gkeys[gi]];
                        if (grp.os != 'linux') { if ((grp.os == 'windows') && (grp.updates != null) && (grp.updates.length > 0)) { grp.storeDirName = grp.storeDirName || 'os-updates-windows'; } else { continue; } }
                        if (grp.storeDirName == null) { fskipped.push({ machine: (grp.machNames != null && grp.machNames.length > 0) ? grp.machNames[0] : (grp.os || '?'), reason: 'store non configurato per questo gruppo' }); continue; } // v2.28.1: paracadute — niente TypeError path undefined
                        var sdir = parent.path.join(obj.storePath, grp.storeDirName);
                        try { parent.fs.mkdirSync(sdir, { recursive: true }); } catch (e) { }
                        for (var ui = 0; ui < grp.updates.length; ui++) {
                            var u = grp.updates[ui];
                            if (u.fu === true) { continue; } // v2.12.0: le righe UPGRADE non si scaricano dal piano
                            if (u.inStore === true) { continue; } // gia' presente: niente re-download
                            if ((fsel != null) && (fsel[grp.storeDirName + '/' + u.file] == null)) { continue; } // v2.2.1: non selezionato
                            if (dl > 0 && (dl % 25) === 0) { obj.plog('osfetch ... ' + dl + ' download effettuati'); }
                            dl++;
                            // v2.5.0: download in STREAMING con progresso
                            // reale (eventi 'prog' ogni ~1.5s) e sha384
                            // calcolato al volo: niente buffer da 1GB in RAM.
                            var dlOk = false; var dlBytes = 0; var dlErr = null; var tmpPath = null;
                            try {
                                // v2.7.2: pre-check — il file FINALE gia' completo (due
                                // gruppi con lo stesso storeDirName, run precedente
                                // riuscito): niente re-download, marca e vai avanti.
                                var finalPath = parent.path.join(sdir, u.file);
                                try {
                                    var stF = parent.fs.statSync(finalPath);
                                    if (stF.isFile() && (stF.size > 0) && ((u.size == null) || (u.size <= 0) || (stF.size >= u.size))) {
                                        u.sha384 = crypto.createHash('sha384').update(parent.fs.readFileSync(finalPath)).digest('hex');
                                        u.size = stF.size; u.inStore = true; dlOk = true; dlBytes = stF.size;
                                        dlok++; obj.plog('osfetch skip (gia presente): ' + grp.storeDirName + '/' + u.file);
                                        sendProg(u.file, 'ok', dlBytes, null); continue;
                                    }
                                } catch (eF) { } // assente: prosegue col download
                                var dlUrl = u.origUrl;
                                var r2 = null;
                                try { r2 = await fetch(dlUrl, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } }); } catch (eD0) { }
                                if ((r2 == null) || !r2.ok) { dlUrl = u.url; r2 = await fetch(dlUrl, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } }); }
                                if (!r2.ok) { throw new Error('HTTP ' + r2.status); }
                                var dlTotal = parseInt(r2.headers.get('content-length') || '0', 10) || (u.size || 0);
                                // v2.7.2: tmpPath UNICO per run — mai il fisso '.part':
                                // nessuna corsa possibile e niente .part orfani.
                                tmpPath = parent.path.join(sdir, u.file + '.part-' + process.pid + '-' + Math.floor(Math.random() * 1000000000));
                                var ws = parent.fs.createWriteStream(tmpPath);
                                var wsErr = null; // v2.7.2: errori del write stream (ENOSPC/e altro) -> fail pulito, non hang sul drain
                                ws.on('error', function (eW) { wsErr = eW; try { ws.destroy(); } catch (eW2) { } });
                                var hash = crypto.createHash('sha384');
                                var received = 0; var lastSend = Date.now();
                                for await (var chunk of r2.body) {
                                    var b = Buffer.from(chunk);
                                    hash.update(b); received += b.length;
                                    if (!ws.write(b)) { await new Promise(function (res) { ws.once('drain', res); ws.once('error', res); ws.once('close', res); }); }
                                    if (wsErr != null) { throw wsErr; }
                                    var now = Date.now();
                                    if (now - lastSend > 1500) { lastSend = now; sendProg(u.file, 'prog', received, null, dlTotal); }
                                }
                                if (wsErr != null) { throw wsErr; }
                                await new Promise(function (res) { ws.end(res); });
                                parent.fs.renameSync(tmpPath, finalPath);
                                tmpPath = null; // rinominato: niente cleanup
                                u.sha384 = hash.digest('hex');
                                u.size = received; u.inStore = true; dlOk = true; dlBytes = received;
                            } catch (eD) {
                                dlErr = eD;
                                if (tmpPath != null) { try { parent.fs.unlinkSync(tmpPath); } catch (eU) { } } // v2.7.2: niente .part orfani
                            }
                            if (!dlOk) { fskipped.push({ file: u.file, reason: 'download fallito (' + ((dlErr != null) ? dlErr.message : 'sconosciuto') + ')' }); sendProg(u.file, 'fail', 0, ((dlErr != null) ? dlErr.message : 'download fallito')); continue; }
                            dlok++;
                            obj.plog('osfetch ok ' + grp.storeDirName + '/' + u.file + ' (' + Math.round(dlBytes / 1024) + 'KB)');
                            sendProg(u.file, 'ok', dlBytes, null);
                        }
                    }
                    // v2.9.2: i conteggi per-macchina vanno ricalcolati DOPO i
                    // download (inStore mutato dentro il loop): senza questo il
                    // piano spedito diceva «mancanti» con i file gia' in store.
                    for (var giR = 0; giR < gkeys.length; giR++) { var grpR = plan.groups[gkeys[giR]]; if (grpR != null) { obj.osMachUpdCompute(grpR); obj.watchPrune(grpR); } } // v2.10.0: prune anche a fine download
                    sendProg(null, 'end', 0, null);
                    obj.plog('osfetch -> ' + dlok + ' scaricati, ' + fskipped.length + ' saltati');
                    // v2.28.2: i saltati in CHAT, non solo «qui sotto» nel pannello
                    var skipDetail = '';
                    if (fskipped.length > 0) {
                        var partsS = [];
                        for (var skI = 0; skI < Math.min(fskipped.length, 8); skI++) {
                            var sK2 = fskipped[skI];
                            partsS.push(((sK2.file != null) ? sK2.file : (sK2.machine || '?')) + ' (' + String(sK2.reason || '?').slice(0, 90) + ')');
                        }
                        skipDetail = ' DETTAGLIO: ' + partsS.join(' · ') + ((fskipped.length > 8) ? (' (+' + (fskipped.length - 8) + ' altri: dettaglio nel pannello)') : '');
                    }
                    var opMsg = ((ftot == 0) ? 'Tutti i pacchetti selezionati sono già nello store: nessun download necessario.' : ('Scaricati ' + dlok + ' nuovi file nello store; ' + fskipped.length + ' saltati.' + skipDetail + ((fsel != null) ? ' Selezione: ' + Object.keys(fsel).length + ' pacchetti.' : '')));
                    try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsPlan', plan: plan, opAck: opMsg }); } catch (e) { }
                } catch (err) {
                    obj.plog('osfetch error: ' + err);
                    try { obj.replyCatalog(session, null, 'Download aggiornamenti fallito: ' + err + ' — se il server e airgap usa «Esporta downloader…» nella vista Aggiornamenti OS.'); } catch (e3) { }
                } finally {
                    obj.fetchBusy = false; // v2.7.2: lock rilasciato SEMPRE
                    if (obj.fetchState != null) { obj.fetchState.running = false; obj.fetchState.finishedAt = Date.now(); } // v2.28.3
                }
            })();
            return;
        }

        // v2.1.0: «osstorelist» — elenco dei file SCARICATI nello store
        // (store/os-updates-<codename>/) per la scheda Gestione aggiornamenti
        // OS: visibilita' dei singoli pacchetti + eliminazione manuale.
        if (command.pluginaction == 'osstorelist') {
            var outStore = [];
            try {
                var storeDirs = parent.fs.readdirSync(obj.storePath);
                for (var sdi = 0; sdi < storeDirs.length; sdi++) {
                    // v2.1.1: include anche la LEGACY 'os-updates' (download
                    // pre-2.0.7, senza suffisso codename) — i suoi file erano
                    // invisibili nella scheda.
                    if ((storeDirs[sdi] !== 'os-updates') && (storeDirs[sdi].indexOf('os-updates-') !== 0)) { continue; }
                    var dirPath = parent.path.join(obj.storePath, storeDirs[sdi]);
                    var st0 = null; try { st0 = parent.fs.statSync(dirPath); } catch (e) { }
                    if ((st0 == null) || !st0.isDirectory()) { continue; }
                    var fls = parent.fs.readdirSync(dirPath);
                    var filesL = [];
                    for (var fj = 0; fj < fls.length; fj++) {
                        var st1 = null; try { st1 = parent.fs.statSync(parent.path.join(dirPath, fls[fj])); } catch (e2) { }
                        if ((st1 != null) && st1.isFile()) { filesL.push({ file: fls[fj], size: st1.size, mtime: st1.mtimeMs }); }
                    }
                    filesL.sort(function (a, b) { return (a.file < b.file ? -1 : (a.file > b.file ? 1 : 0)); });
                    outStore.push({ dir: storeDirs[sdi], files: filesL });
                }
            } catch (e3) { }
            try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgOsStoreList', store: outStore }); } catch (e4) { }
            return;
        }

        // v1.9.0: «Esporta downloader…» — COMPILED per-platform downloader
        // (like the meshagents): the server patches the scan inventory into
        // the binary's embedded slot and serves it over /pkgstore.ashx (LAN,
        // admin-only). platform 'py' keeps the v1.8.0 stand-alone Python
        // script as the documented fallback.
        // v2.4.0: 'wingui' — downloader WINDOWS con interfaccia grafica
        // (PowerShell WinForms, non compilato -> nessun falso positivo AV).
        // Il piano (calcolato dal server con la logica catalogo corretta:
        // query mirate, .msu veri, ordine SSU->LCU) viene INCORPORATO nello
        // script: sulla macchina internet non serve nessuna query al
        // catalogo. GUI: lista file, avanzamento per-file + globale,
        // scelta cartella, Avvia/Pausa(Riprendi)/Annulla, resume dei .part,
        // sha384 + manifest.json (stesso schema dell'import manifest).
        if (command.pluginaction == 'winguiexport') {
            if (!isAdmin) { obj.plog('denied winguiexport for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            var wmachs = command.machines;
            if ((wmachs == null) || (Array.isArray(wmachs) !== true) || (wmachs.length === 0)) { obj.replyCatalog(session, null, 'Nessuna macchina nella scansione: prima fai «Scansiona macchine».'); return; }
            var wskipped = [];
            (async function () {
                try {
                    var wget = async function (url) { var r = await fetch(url, { headers: { 'User-Agent': 'MeshCentral-pkgmanager/2.0' } }); if (!r.ok) { throw new Error('HTTP ' + r.status + ' ' + url); } return Buffer.from(await r.arrayBuffer()); };
                    var plan = await obj.osPlanCompute(wmachs, wget, wskipped);
                    var items = [];
                    for (var wi = 0; wi < plan.groupKeys.length; wi++) {
                        var wgrp = plan.groups[plan.groupKeys[wi]];
                        if ((wgrp == null) || (wgrp.os != 'windows')) { continue; }
                        var wnames = []; for (var wk in wgrp.machines) { wnames.push(wgrp.machines[wk]); }
                        for (var wu = 0; wu < wgrp.updates.length; wu++) {
                            var wup = wgrp.updates[wu];
                            if (wup.fu === true) { continue; } // v2.12.0: le righe UPGRADE non entrano nel downloader
                            if (wup.inStore === true) { continue; } // gia' in store sul server: niente da scaricare
                            items.push({ kb: wup.package, file: wup.file, url: wup.url, size: (wup.size || 0), title: wup.title || '', targets: wnames });
                        }
                    }
                    if (items.length == 0) { obj.replyCatalog(session, null, 'Nessun aggiornamento Windows da scaricare: i pacchetti del piano sono gia\' nello store, oppure il piano non contiene gruppi Windows. Fai «Scansiona macchine» e «Ricalcola piano».'); return; }
                    obj.plog('winguiexport -> meshos-downloader-win.ps1 (' + items.length + ' .msu incorporati)');
                    var script = obj.buildWinGuiScript(items);
                    try { session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgDownloaderReady', filename: 'meshos-downloader-win.ps1', script: script }); } catch (e) { }
                } catch (err) {
                    obj.plog('winguiexport error: ' + err);
                    try { obj.replyCatalog(session, null, 'Generazione downloader Windows fallita: ' + err); } catch (e3) { }
                }
            })();
            return;
        }
        if (command.pluginaction == 'exportdownloader') {
            if (!isAdmin) { obj.plog('denied exportdownloader for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            var xmachs = command.machines;
            if ((xmachs == null) || (Array.isArray(xmachs) !== true) || (xmachs.length === 0)) { obj.replyCatalog(session, null, 'Nessuna macchina nella scansione: prima fai «Scansiona macchine» dalla vista Aggiornamenti OS.'); return; }
            var xplat = String(command.platform || '');
            if (xplat == 'py') {
                try {
                    var xscript = obj.buildPyDownloader(xmachs);
                    obj.plog('exportdownloader -> meshos-downloader.py (' + Math.round(xscript.length / 1024) + 'KB, ' + xmachs.length + ' macchina/e incorporate)');
                    session.send({ action: 'plugin', plugin: 'pkgmanager', method: 'pkgDownloaderReady', filename: 'meshos-downloader.py', script: xscript });
                } catch (e) { obj.replyCatalog(session, null, 'Generazione downloader fallita: ' + e); }
                return;
            }
            if (obj.pkgDownloaderPlatforms.indexOf(xplat) < 0) { obj.replyCatalog(session, null, 'Piattaforma non valida: ' + xplat + '. Disponibili: ' + obj.pkgDownloaderPlatforms.join(', ') + ' (oppure py per lo script Python).'); return; }
            obj.pkgDownloaderBin(session, xplat, xmachs);
            return;
        }

        // v1.6.1: import a meshos-fetch manifest into a kind:'os' bundle.
        // Verifies every file already exists in store/<pkgid>/, builds the
        // per-OS bundle defs (artifacts[] + chained install commands with
        // {{url:N}}/{{sha384:N}} placeholders), then falls through into the
        // normal save branch (admin check + kind-aware guards included).
        if (command.pluginaction == 'importmanifest') {
            var man = command.manifest;
            if ((man == null) || (Array.isArray(man.files) !== true) || (man.files.length === 0)) { obj.replyCatalog(session, null, 'Manifest non valido (serve files[], generato da meshos-fetch).'); return; }
            var pkgid = String(command.pkgid || '');
            if (!/^[a-zA-Z0-9._-]+$/.test(pkgid)) { obj.replyCatalog(session, null, 'ID bundle non valido (lettere, numeri, . _ -).'); return; }
            var byOs = { linux: [], windows: [], macos: [] };
            var missing = [];
            for (var fi = 0; fi < man.files.length; fi++) {
                var fe = man.files[fi];
                var fname = String((fe != null) ? (fe.file || '') : '');
                if (!/^[a-zA-Z0-9._+~:-]+$/.test(fname)) { missing.push(((fname || '(vuoto)') + ' (nome non valido)')); continue; }
                var full = parent.path.join(obj.storePath, pkgid, fname);
                if (!parent.fs.existsSync(full)) { missing.push(fname); continue; }
                var os2 = String((fe != null) ? (fe.os || '') : '');
                if ((os2 != 'linux') && (os2 != 'windows') && (os2 != 'macos')) {
                    var dot2 = fname.lastIndexOf('.'); var ext2 = fname.slice(dot2 + 1).toLowerCase();
                    os2 = ((ext2 == 'deb') || (ext2 == 'rpm') || (ext2 == 'apk')) ? 'linux' : (((ext2 == 'msi') || (ext2 == 'msu') || (ext2 == 'cab')) ? 'windows' : 'macos');
                }
                byOs[os2].push(fe);
            }
            if (missing.length > 0) { obj.replyCatalog(session, null, 'File mancanti nello store — copiali in plugins/pkgmanager/store/' + pkgid + '/: ' + missing.join(', ')); return; }
            var isOsf = ((String((man != null) ? (man.tool || '') : '') == 'pkgmanager-osfetch') || (String((man != null) ? (man.tool || '') : '') == 'pkgmanager-export'));
            var skipN = (Array.isArray(man.skipped) ? man.skipped.length : 0);
            var descOsf = 'Aggiornamenti OS (downloader pkgmanager): ' + man.files.length + ' file (delta+dipendenze dalla scansione' + ((skipN > 0) ? (', ' + skipN + ' saltati: ' + String(man.skipped.slice(0, 2).map(function (s) { return String((s.machine || s.file || '?') + ' — ' + s.reason); }).join(' | ')).slice(0, 220)) : '') + ') — installazione airgap dalla LAN';
            var pkgB = { id: pkgid, name: String(command.name || pkgid), description: (isOsf ? descOsf : ('Bundle OS importato da meshos-fetch (' + String((man.generated != null) ? man.generated : '') + ') — airgap')), kind: 'os' };
            for (var osk in byOs) {
                var fl = byOs[osk];
                if (fl.length === 0) continue;
                var parts2 = [], insts2 = [];
                    // v2.0.7: linux = UN SOLO dpkg/rpm/apk per TUTTI i file
                    // (dpkg gestisce da solo l'ordine e i per-package; prima
                    // erano uno-a-uno in catena ' && ' ordinati per SIZE).
                    var debsA = [], rpmsA = [], apksA = [], othersA = [];
                for (var fk = 0; fk < fl.length; fk++) {
                    var f2 = fl[fk]; var fn = String(f2.file);
                    var dd = fn.lastIndexOf('.'); var b2 = ((dd > 0) ? fn.slice(0, dd) : fn); var e2 = fn.slice(dd + 1).toLowerCase();
                    if (osk == 'linux') {
                        parts2.push("curl -kfsSL -o /tmp/" + fn + " '{{url:" + (fk + 1) + "}}' && echo '{{sha384:" + (fk + 1) + "}}  /tmp/" + fn + "' | sha384sum -c -");
                            if (e2 == 'deb') { debsA.push('/tmp/' + fn); }
                            else if (e2 == 'rpm') { rpmsA.push('/tmp/' + fn); }
                            else if (e2 == 'apk') { apksA.push('/tmp/' + fn); }
                            else { othersA.push('/tmp/' + fn); }
                    } else if (osk == 'windows') {
                        var dst2 = '"%TEMP%\\' + fn + '"';
                        parts2.push('curl -kfsSL -o ' + dst2 + ' "{{url:' + (fk + 1) + '}}" && certutil -hashfile ' + dst2 + ' SHA384 | findstr /i "{{sha384:' + (fk + 1) + '}}"');
                        if (e2 == 'msi') { insts2.push('msiexec /i ' + dst2 + ' /qn'); }
                        else if (e2 == 'msu') { insts2.push('wusa ' + dst2 + ' /quiet /norestart'); }
                        else if (e2 == 'cab') { insts2.push('dism /Online /Add-Package /PackagePath:' + dst2 + ' /NoRestart /Quiet'); }
                        else { insts2.push(dst2 + ' /S'); }
                    } else {
                        parts2.push("curl -kfsSL -o /tmp/" + fn + " '{{url:" + (fk + 1) + "}}' && echo '{{sha384:" + (fk + 1) + "}}  /tmp/" + fn + "' | shasum -a 384 -c -");
                        if (e2 == 'pkg') { insts2.push('sudo -n installer -pkg /tmp/' + fn + ' -target /'); }
                        else if (e2 == 'app') { insts2.push('cp -R /tmp/' + fn + ' /Applications/'); }
                        else { insts2.push('sh /tmp/' + fn); }
                    }
                }
                if (osk == 'linux') {
                    if (debsA.length > 0) { insts2.push('sudo -n dpkg -i ' + debsA.join(' ')); }
                    if (rpmsA.length > 0) { insts2.push('sudo -n rpm -Uvh --force ' + rpmsA.join(' ')); }
                    if (apksA.length > 0) { insts2.push('sudo -n apk add --allow-untrusted ' + apksA.join(' ')); }
                    for (var oa = 0; oa < othersA.length; oa++) { insts2.push('sh ' + othersA[oa]); }
                }
                var cmd2 = parts2.join(' && ');
                if (insts2.length > 0) { cmd2 += ' && ' + insts2.join(' && '); }
                pkgB[osk] = { type: ((osk == 'windows') ? 1 : 3), cmd: cmd2, artifacts: fl.map(function (x) { return String(x.file); }), timeout: 900, kind: 'os' };
            }
            obj.plog('import manifest -> bundle ' + pkgid + ' (' + man.files.length + ' file)');
            command.pkg = pkgB;
            command.pluginaction = 'save';
        }

        if ((command.pluginaction == 'save') || (command.pluginaction == 'delete')) {
            if (!isAdmin) { obj.plog('denied ' + command.pluginaction + ' for user ' + command.userid + ' (not full site admin)'); deny(); return; }
            if (command.pluginaction == 'save') {
                var pkg = command.pkg;
                if ((pkg == null) || (typeof pkg.id != 'string') || (!/^[a-zA-Z0-9._-]+$/.test(pkg.id))) { obj.replyCatalog(session, null, 'ID pacchetto non valido (usa lettere, numeri, . _ -).'); return; }
                if ((typeof pkg.name != 'string') || (pkg.name.trim() == '')) { obj.replyCatalog(session, null, 'Nome pacchetto mancante.'); return; }
                var clean = { id: pkg.id, name: pkg.name.trim() };
                if (typeof pkg.description == 'string') { clean.description = pkg.description; }
                if ((typeof pkg.kind == 'string') && (pkg.kind.trim() == 'os')) { clean.kind = 'os'; } // v1.4.0
                var oses = ['linux', 'windows', 'macos'];
                for (var k = 0; k < oses.length; k++) {
                    var def = obj.sanitizeDef(pkg[oses[k]]);
                    if (def != null) { clean[oses[k]] = def; }
                }
                if ((clean.linux == null) && (clean.windows == null) && (clean.macos == null)) { obj.replyCatalog(session, null, 'Serve almeno un comando per OS.'); return; }
                for (var k2 = 0; k2 < oses.length; k2++) {
                    if ((clean[oses[k2]] != null) && (clean[oses[k2]].uninstall == null) && (String(clean[oses[k2]].kind || '') != 'os')) { obj.replyCatalog(session, null, 'Comando di disinstallazione mancante per ' + oses[k2] + ' (è obbligatoria per le app; opzionale per i bundle aggiornamenti OS).'); return; }
                }
                obj.enqueueCatalogWrite(function () { return new Promise(function (resSave) { // v2.0.7 mutex catalogo
                obj.fs.readFile(obj.catalogPath, function (err, data) {
                    var cat = null;
                    try { cat = JSON.parse(data); } catch (e) { }
                    if (cat == null) { cat = { comment: 'Managed by the pkgmanager plugin.', packages: [] }; }
                    if (cat.packages == null) { cat.packages = []; }
                    var idx = -1;
                    for (var i = 0; i < cat.packages.length; i++) { if (cat.packages[i].id == clean.id) { idx = i; break; } }
                    if (idx >= 0) { cat.packages[idx] = clean; } else { cat.packages.push(clean); }
                    obj.fs.writeFile(obj.catalogPath, JSON.stringify(cat, null, 2), function (e2) {
                        if (e2 != null) { obj.replyCatalog(session, null, 'Scrittura catalogo fallita: ' + e2); resSave(); return; }
                        obj.plog('package saved: ' + clean.id);
                        obj.replyCatalog(session, 'Pacchetto salvato: ' + clean.id, null);
                        resSave();
                    });
                }); }); });
            } else {
                var delId = String(command.id || '');
                if (!/^[a-zA-Z0-9._-]+$/.test(delId)) { obj.replyCatalog(session, null, 'ID non valido.'); return; }
                obj.enqueueCatalogWrite(function () { return new Promise(function (resDel) { // v2.0.7 mutex catalogo
                obj.fs.readFile(obj.catalogPath, function (err, data) {
                    var cat = null;
                    try { cat = JSON.parse(data); } catch (e) { }
                    if ((cat == null) || (cat.packages == null)) { obj.replyCatalog(session, null, 'Catalogo non leggibile.'); resDel(); return; }
                    var idx = -1;
                    for (var i = 0; i < cat.packages.length; i++) { if (cat.packages[i].id == delId) { idx = i; break; } }
                    if (idx < 0) { obj.replyCatalog(session, null, 'Pacchetto inesistente: ' + delId); resDel(); return; }
                    cat.packages.splice(idx, 1);
                    obj.fs.writeFile(obj.catalogPath, JSON.stringify(cat, null, 2), function (e2) {
                        if (e2 != null) { obj.replyCatalog(session, null, 'Scrittura catalogo fallita: ' + e2); resDel(); return; }
                        try { parent.fs.rmSync(parent.path.join(obj.storePath, delId), { recursive: true, force: true }); } catch (e3) { }
                        obj.plog('package deleted: ' + delId);
                        obj.replyCatalog(session, 'Pacchetto eliminato: ' + delId, null);
                        resDel();
                    });
                }); }); });
            }
            return;
        }
    };

    return obj;
};