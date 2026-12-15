# MeshCentral Package Manager (pkgmanager)

A [MeshCentral](https://github.com/Ylianst/MeshCentral) plugin for **remote package installation** on Windows, Linux and macOS agents. Catalog-driven, with **airgap installs** (devices never touch the internet: artifacts are downloaded from the MeshCentral server itself over the LAN).

Current version: **2.34.0** — requires MeshCentral **1.3.1**

> **2.34.0**: ROLLBACK — code restored to **2.29.0** exactly (ESU license ceiling included). The 2.29.1–2.33.0 additions are out: selectable ESU rows, KB5072653 prerequisite chain, WUA offline scan (wsusscn2.cab). Only the version number advances so installed plugins update back to this state.

> **2.29.0**: ESU LICENSE CEILING — the Windows catalog no longer keeps only the newest row per product line (`bestByKey`): Windows 10 22H2 rows dated after 14/10/2025 are ESU-era (their CU carries the ESU AI installer, which checks licensing over the network and, airgapped, fails at commit with 0x800f0922 → rollback). The candidate is now the newest *applicable* update (last free CU **KB5066791**, 19045.6456) like Windows Update does; blocked rows are listed in a «OLTRE IL TETTO — richiedono licenza ESU» box (informative, not selectable). The Windows scan reports `__esu:` from SoftwareLicensingProduct: on licensed machines the ESU rows stay candidates as before.

> **2.28.11**: wusa log tail decoded as **UTF-16** (`-Encoding Unicode`) with per-line printable filtering (8+ chars) and more context (tail 60) — the wusa/`/log` file is UTF-16 and the previous ANSI read turned it into binary noise, hiding the real error lines while the install itself was fine (`KB5031539.msu: OK`).

> **2.28.10**: DISM FALLBACK for `wusa 0x80240020` — if wusa refuses a package (WU_E_INSTALL_NOT_ALLOWED: pending reboot / WU busy / SSU cache copy failure), the script retries that file with `DISM /Online /Add-Package /Quiet /NoRestart` (operates via CBS directly, bypasses the WU service). DISM verdicts mapped (OK / RIAVVIO NECESSARIO / not-applicable / error + dism.log pointer). The wusa log tail was previously read as ANSI, turning the UTF-16 log into binary noise (`\u00ff\u00ff...`) that hid the real error lines. v2.28.11 actually ships that fix: the tail is decoded with `-Encoding Unicode` (UTF-16), non-printable residue is stripped per line, and only readable lines (8+ chars) are shown/pinged, with more context (tail 60).

> **2.28.9**: decisive diagnosis from Mauro — manual (interactive, as the logged user) install of the same .msu SUCCEEDS, while our wusa (which on those agents runs as SYSTEM — the fork falls back to SYSTEM, see RIGEL\\SYSTEM verdicts) shows the wizard but never completes («impossibile installare i pacchetti»). Interactive wusa as SYSTEM is a dead end; SILENT wusa as SYSTEM is the battle-tested standard (SCCM/MDT). v2.28.9 runs wusa `/quiet /norestart /log:` in BOTH modes — the "bella vista" is now the live PowerShell window itself: per-file verdicts, CBS.log activity pings and wusa log tail, instead of the wizard.

> **2.28.8**: the quoting fix worked and wusa now reports its REAL verdict — `0x80240020` (WU_E_INSTALL_NOT_ALLOWED) on every file: the machine refuses installs while a REBOOT IS PENDING (or Windows Update is busy). v2.28.8 makes it explicit: a pre-install check (WindowsUpdate\Auto Update\RebootRequired, CBS\RebootPending, PendingFileRenameOperations) declares «RIAVVIO IN SOSPESO» before touching any .msu, closes the run cleanly (marker + ping) and tells Mauro to reboot and relaunch; 0x80240020 is also added to the verdict map with the same remedy.

> **2.28.7**: first REAL verdicts from the bella vista window — every .msu failed with `wusa 87 (0x57)` (invalid parameter). Root: `Start-Process -ArgumentList` in PS 5.1 re-quotes embedded quotes (`\"` reaches wusa → unreadable command line), and `/norestart` without `/quiet` is rejected in interactive mode. Fix: wusa is now launched via `System.Diagnostics.ProcessStartInfo` with the argument string passed VERBATIM (UseShellExecute=false, WaitForExit, ExitCode) in BOTH modes; in bella vista wusa runs with NO switches at all (the wizard handles the restart); the generic ERR verdict now echoes the exact argument line used.

> **2.28.6**: v2.28.5's scheduled-task diagnosis window does NOT show on the desktop (SYSTEM tasks stay in session 0 — Mauro: «continuo a non vedere niente»). v2.28.6 makes "bella vista" ADAPTIVE on the fork verdict: in verbose mode the PASSO E (fork test, 20s cap) runs FIRST — if the fork answers, steps A-D use it again and the console windows return naturally (as 2.23-2.28.3); if it times out, the ladder continues as SYSTEM with the explicit "fork bloccata" verdict and the agent is never stuck twice. The verdict is remembered per machine (window.pkgmanagerForkVerdict) and the Windows .msu / UPGRADE launchers use it: fork alive/unknown → fork launcher (visible, like 2.27); fork declared dead → scheduled-task route (execution guaranteed, visibility not).

> **2.28.5**: the diagnosis in "bella vista" shows its overlay window again (Mauro: with v2.28.4 the overlay disappeared) — each step A-D now opens its visible console window via a SYSTEM scheduled task (auto-close, no -NoExit, agent fork untouched) AND still executes in the runcommand so the card/chat keep receiving the real output; PASSO E stays a pure fork test with no window.

> **2.28.4**: "bella vista" no longer uses the agent's USER-ONLY fork — the fork can HANG the whole agent even with a desktop user logged in (seen on Mauro's home machine, 2026-12-14: diagnosis in bella vista froze the agent while the silent mode worked). Now: the visible window is launched from a SYSTEM scheduled task (`schtasks /Create /IT /RU SYSTEM` — visible on the console, runcommand stays runAsUser 0, the fork is never touched) for the Windows .msu launcher AND the UPGRADE (setup.exe) flow; the diagnosis ladder always runs as SYSTEM (steps A-D) and a NEW PASSO E tests the user-only fork last with a 20s cap — silence = "fork bloccata su questa macchina", explicit verdict instead of a dead agent.

> **2.28.3**: osfetch progress PERSISTS across page reloads (Mauro: «li sta scaricando in background senza dare nessun avanzamento nella scheda e senza avvisare») — the download progress lived only in session events: after a reload (e.g. the plugin update itself) the new page received NOTHING while the server kept downloading. Now the server keeps a `fetchState` (running/started/ftot/done/current/skipped), answers the new `osfetchstate` plugin action, and the client asks for it at startup and every 3s while it runs: the «Avanzamento download» card is alive again after any reload («⏳ Download in corso (stato server): N/M — file corrente»), with a chat notice the first time a running download is discovered.

> **2.28.2**: osfetch summary enriched (Mauro: «ha scaricato solo 5 su 11, gli altri non li scarica») — the summary message now carries the skip list INLINE in chat (`DETAGLIO: file (motivo) · file (motivo)…`, first 8 + count of the rest), so «scaricato solo N» can never be a dead end again: the reason for every non-downloaded file is right there. Note: UPGRADE (feature-update) rows are excluded by design from the .msu download — they live in their own UPGRADE box with the setup.exe runner.

> **2.28.1**: server-side fix (Mauro's log from home: `osfetch error: TypeError [ERR_INVALID_ARG_TYPE]: The "path" argument must be of type string. Received undefined`) — in `osPlanCompute` the store-name assignment ran AFTER the `continue` for missing `storeDirName`: a brand-new LINUX group (store dir not created yet — his home machine on a new codename, first osfetch) kept `storeDirName` undefined and the whole osfetch died with the TypeError before even reaching the Windows groups. Fixed the order (linux assignment first, with a `codename || 'linux'` fallback) and added a guard in the download loop (skip + explicit fskipped reason instead of a TypeError).

> **2.28.0**: THE PARSE ERROR, finally visible thanks to the Bella-vista window (Mauro pasted it verbatim) — the install script was joined as ONE GIANT LINE (statements separated by `;`) and PowerShell 5.1 chokes parsing 6KB of nested brace-blocks on a single line (`'}` di chiusura mancante / `}` imprevisto cascade). The script is now built as a REAL multi-line .ps1 (`\r\n` between statements; blocks span lines: `if($probeOk) {` / `foreach … {` / `try {` / `} catch {` / `} else {` each on their own line; the fragile outer try/catch spanning many elements is GONE — errors surface via the per-file catch and the v2.26.0 scream). The launcher now defines `$rid` (the file was `pkgm-.ps1` with an empty rid, and pings carried an empty rid). ROOT CAUSE of the entire airgap silence saga: a STRAY `)` in the wusa exit-code chain (`installa prima l SSU')}` — one extra paren in an elseif branch) made the WHOLE script fail to parse: it never ran, never pinged, never opened wusa — and its buffered parse-error result was invisible until 2.26.0. Mauro's Bella-vista window finally put the parse error on screen. Tests now include a brace/paren BALANCE audit with PowerShell string semantics (`''` escaping) on both the silent script and the decoded Bella-vista window script — an unbalanced generated script can never ship again.

> **2.27.0**: BELLA VISTA CLI (Mauro's own design: «esegui come utente una cli di powershell… così abbiamo tutto sott'occhio») — in Bella vista the install no longer runs INSIDE the agent (which buffers the output and hides everything). The runcommand writes the complete install script to `%TEMP%\pkgm-<rid>.ps1` (base64-embedded, UTF-8) and opens a VISIBLE PowerShell window on the console (`-NoExit -File`): the window executes the WHOLE flow — the .msu download with curl's progress bar VISIBLE (the `2>$null` silencer is dropped in Bella vista), wusa, verdicts, DISM check — live, line by line, with pings still feeding the panel. The window stays open (-NoExit) and is titled «PKG Manager — installazione»; close it manually when done. Silent mode (no checkbox) is unchanged (agent-run, bounded).

> **2.26.0**: visibility fix (Mauro: «continua a non succedere niente» with all four channels proven healthy) — the agent BUFFERS the runcommands output: the result arrives only at script end, and if the script dies young (PowerShell parse error) its result text was stored in the d2 registry and shown NOWHERE (the watch filter dropped it, the summary only counts). Now a result WITHOUT the `__pkgmInstallDone` marker but with parse-error signatures («In riga:… car:», «termine non riconosciuto», ParseException, not recognized as cmdlet) is: screamed in chat («⚠ SCRIPT di installazione MAI PARTITO su <macchina> — errore PowerShell: …»), pushed into the watch as a always-visible `SCRIPT-ERR:` line (new filter condition, ✗ icon), marks the machine done and releases the server registry (done-ping). A parse error can no longer be invisible.

> **2.25.2**: PASSO D refined (Mauro's run: «HTTP OK (codice 403)» was misleading) — the probe now carries the store token: HTTP **400** = reachable AND token valid (400 «Bad path» is the expected answer for a bare request) → downloads and pings are authorized; HTTP **403** = the server REFUSES the token (pings/downloads die right there → reload the page for a fresh token and relaunch); curl exit ≠ 0 = unreachable (network/DNS). The earlier tokenless 403 proved only HTTP-level reachability.

> **2.25.1**: the diagnostic ladder gains PASSO D — reachability of the server over HTTP FROM THE MACHINE (`curl --connect-timeout 6 --max-time 12` against `pkgstore.ashx`, using the machine base URL incl. the `pkgmanagerStoreUrl` override): A proved the agent channel, B the child process, C DISM — but the machine→server HTTP channel (the one .msu downloads and progress pings use) was never tested by the ladder, and it is exactly the channel that can be dead while everything else works. D names it: HTTP OK, or the curl exit code with the fix hint (`pkgmanagerStoreUrl`). Ladder is now A→B→C→D.

> **2.25.0**: fix (Mauro: «la diagnosi funziona perfettamente, anche in bella vista; il lancio aggiornamenti non va, non vedo niente») — the install script could hang SILENTLY before wusa: the machine downloads the .msu from the server with a curl WITHOUT timeouts (a network that drops packets = curl stuck forever) and the BITS fallback could stall for minutes; the progress pings use the same machine→server channel, so if the machines cannot reach the browser origin (DNS/proxy), NOTHING is visible — no window, no verdict, «in corso» forever, while the diagnose (no downloads, no pings) works. Fixes: (1) a reachability PROBE at script start (`curl --connect-timeout 6 --max-time 12`): if the machine cannot reach the server it says so LOUDLY («PROBLEMA DI RETE: la macchina NON raggiunge il server a …») and skips cleanly to the marker; (2) the .msu download is bounded (curl ×2 with `--connect-timeout 8 --max-time 600`, BITS now in a job capped at 120s); (3) the ISO download bounded at 1h; (4) NEW override `settings.plugins.pkgmanagerStoreUrl` (config.json of MeshCentral, then restart): the URL the MACHINES must reach (e.g. `http://<lan-ip>:<porta>`) — delivered to the client in the `pkgList` reply and used for every machine-side URL (pings, .msu/ISO download) while the browser keeps its own origin.

> **2.24.0**: fix (Mauro: «in fondo dice completata 4/4, nel pannello in corso — non so altro») — the completion summary LIED: `pkgD2PollSummary` counted machines that had STARTED answering (first streamed chunk, within 40s) and printed «completata» while wusa was still installing. Now it counts machines that FINISHED (the `__pkgmInstallDone` marker in the run registry) plus verdict counts (✓ OK / ↻ RIAVVIO / ✗ ERR); while still running it polls every 5s and only speaks at all-done or cap («a cap tempo: X/Y finite, Z ancora in corso — wusa sui cumulativi può mettere 10-60 min»). Also: when a machine finishes via the D2 result channel, the browser itself sends the done-ping to release the server-side watch registry (new `pkgWatchDonePing`, also used by the refusal path) — the machine's own curl ping channel can be dead without blocking the verdict or the cleanup.

> **2.23.3**: fix (preventive, before Mauro's real install test) — the airgap install's post-wusa DISM verification (`Dism /Get-Packages` to confirm the KB is Installed) was synchronous and unbounded: exactly the same wall that silenced the diagnostic. Now it runs in a job capped at 30s (`Start-Job` + `Wait-Job -Timeout 30`): on timeout it prints «verifica DISM oltre 30s — saltata (l esito wusa resta valido)» instead of stalling the run; the wusa exit code remains the primary verdict.

> **2.23.2**: style (Mauro: «hai messo la scritta nera su sfondo nero») — the Diagnostica card assumed a light theme; Mauro's is dark. Card text is now WHITE on the dark background (timestamps, machine name, body #fff), separators `#666`, empty state `#ccc`, header hint `#aaa`; the waiting entry stays on its yellow chip (dark text on light chip = readable on both themes).

> **2.23.1**: fix (Mauro: «Diagnosi fallita: TypeError: obj.pkgOsDiagStep is not a function») — the 2.23.0 ladder called internal functions as `obj.pkgOsDiagStep()` / stored state on `obj.pkgOsDiagSteps`. That works in the raw file but NOT in the browser: MeshCentral's `refreshJS` rebuilds the client handler from the exports list by copying each function's SOURCE (`fn.toString()`) into a generated `pluginHandlerBuilder` where `obj` is the generated top-level object, NOT `obj.pkgmanager` — closures die, wrong-level references break. Fix per the file's own convention: ladder state moved to `window.pkgmanagerDiagSteps` (client global, like `pkgmanagerD2`/`pkgmanagerDiagLog`), internal calls via `pluginHandler.pkgmanager.*`. The test suite now includes a BRIDGE SIMULATION (rebuilds the handler exactly like `prepExports` does and runs the whole A→B→C ladder through it) so this class of bug is caught before release.

> **2.23.0**: method change (Mauro: «fai ordine nella mente… ordine e disciplina») — no more single-shot diagnosis. The «Diagnostica macchina» button now runs an automatic LADDER A->B->C: one runcommand per step, 45s answer window each, auto-advance on every reply. A = channel + instant checks (SESSIONE/UTENTE/POWERSHELL/CURL/WUSA), NO child processes; B = a real child process (wusa -? opened 2s and killed); C = DISM in a job capped at 15s. Rationale: scripts that died at PARSE always answered instantly (the error WAS the answer), while valid scripts went silent — so the killer ingredient is INSIDE execution. The ladder isolates it: if a step gets no answer in 45s, the chat names exactly which ingredient killed the return (step A silent = agent doesn't answer even a pure echo -> check agent version/health; B or C silent = the child-process/job ingredient). If all three answer: «SCALETTA COMPLETA — canale SANO», and the suspicion moves to the install script itself.

> **2.22.0**: fix (Mauro: «la diagnosi non va più, eppure poco fa funzionava») — root cause: the DIAGNOSTIC script itself was too SLOW. The DISM `/Get-Packages` count ran synchronously and unbounded: on busy VMs it exceeded the 120s runcommands window, the agent killed the script and returned NOTHING (with the earlier parse-error scripts the result came back instantly, which is why «prima funzionava»). DISM now runs in a background job capped at 25s (`Start-Job`/`Wait-Job -Timeout 25` → «DISM: TIMEOUT 25s» instead of hanging), the whole script is bounded ≤ ~30s, and it prints its own elapsed time (`FINE DIAGNOSI — durata Ns`). Also: the Diagnostica card text is now dark and readable (was 11px gray), and the waiting entry is highlighted.

> **2.21.2**: fix (Mauro: «la diagnosi è stata avviata ma non vedo niente nella scheda») — silence about a missing ANSWER is now impossible: pressing «Diagnostica macchina» immediately puts «IN ATTESA DI RISPOSTA (fino a 60s)…» into the Diagnosi card, and if no answer arrives within 60s the chat says explicitly «NESSUNA risposta in 60s — l'agente non ha eseguito né risposto» (try the checkbox in the other state). A received answer marks the run answered and fills the card + chat as before.

> **2.21.1**: fix — a SECOND PowerShell 7 ternary had slipped through the 2.20.1 audit, in the diagnostic's real GUI-launch test (`…?'PROCESSO VIVO…':'processo terminato subito'`), aborting the whole script with a parse error again (Mauro's second DIAGNOSI). Rewritten 5.1-safe (`$guiMsg=…; if(…){…}; Write-Output …`) and the audit is now systematic: no generated PS script may contain `)?'` ternaries.

> **2.21.0**: UI (Mauro: «riducimi "Avanzamento aggiornamenti", e a destra facci entrare un'altra scheda "Diagnostica"») — the full-width 280px update-progress panel is now a two-card row: left «Avanzamento aggiornamenti» shrunk to 200px (scroll kept), right a new «Diagnostica» card with the «Diagnostica macchina» button, a hint line, and a monospace log of the last 10 diagnoses (timestamp + node, newest first, refill on every render). Diagnose results still arrive in chat too.

> **2.20.1**: fix (Mauro's DIAGNOSI output itself proved the channel works — the parse error came back in chat) — the diagnostic script used a PowerShell 7 ternary (`$cu!=null ? … : …`) which Windows PowerShell 5.1 cannot parse: the parse error aborted the whole diagnostic before any answer. Rewritten 5.1-safe (`if($cu -eq $null)…else…`); audited every generated PS script for 5.1-incompatible syntax (ternaries, `!=null`). Everything else unchanged — press «Diagnostica macchina» again: now the real answers (sessione/utente/curl/wusa/DISM/GUI test) will arrive.

> **2.20.0**: new — «Diagnostica macchina» button next to the airgap install button (Mauro still sees nothing and suspects a silent error in the airgap flow). It runs a MINIMAL runcommand on the FIRST checked+online machine and reports the answer straight into chat: canale runcommands (does it arrive/run at all), SESSIONE (Console vs RDP) and utente, PowerShell version, curl.exe present, wusa.exe present, DISM working (Installed count), and a REAL GUI launch test (`wusa -?`, opened and killed) that proves whether windows can appear in that session. With «Bella vista» ON it runs exactly like the GUI flow (`runAsUser: 2`); with it OFF exactly like silent (`0`) — so one click discriminates «the channel/checkbox path is broken» from «the airgap script fails». The result is delivered as a chat message (`DIAGNOSI <node>: …`) regardless of panels.

> **2.19.0**: diagnostics for the «Bella vista» reports (Mauro: users ARE logged in but nothing appears on screen; airgap install may fail silently) — (1) every verbose run now pings `sessione: … - utente: …` at start: it shows whether the script runs in the machine CONSOLE (windows visible only there — RDP sessions see their own desktop) and as which user; (2) verbose `.msu` installs run wusa with a dedicated `/log:` and tail the last 12 lines of that log into the panel (real wusa errors, not just exit codes); (3) EVERY airgap install (silent too) now verifies the outcome against the servicing engine itself: `Dism /Online /Get-Packages /Format:Table` matched on the file's KBs → «CONFERMATO Installed (DISM)» / state / «NON trovato in DISM» pinged in the panel. UI wording updated: windows appear on the physical CONSOLE, not RDP.

> **2.18.1**: fix (Mauro: «non ho avviato l'aggiornamento di tutte le macchine ma di una sola, e comunque è partito il controllo su tutte») — the run-start registration (`instprogbegin`) was sending the WHOLE machine group (`names` = every machine of the selected OS group) instead of just the run's machines, so the watch registry gained ghost entries for machines that were never selected (one real run + 23 phantom rows). Now only the selected machines are registered; the `runcommands` itself was already correct (`nodeids: picked`). Phantom entries from before are cleared with the «chiudi tutte» button (2.18.0).

> **2.18.0**: fix (Mauro: 24 machines stuck «in corso…» in the watch list with zero output, and «I strongly suspect the updates never start») — root cause: with the «Bella vista» checkbox on, the `.msu`/ISO flows run `runAsUser: 2` (UserOnly); on machines with no logged-in user the agent REFUSES the command and no script/ping ever runs. The refusal used to be closed only by the browser; now the server closes it itself: `routeAgentCommand` is wrapped so any agent refusal («can't execute», «Run commands failed») marks the machine's run done, writes a `RIFIUTATO DALL'AGENTE: …` line into the persisted run log, and removes the watch entry — even with the browser closed. Plus manual control: every watch row gets a «chiudi» link and the panel header a «chiudi tutte» (both admin-only, `watchclear`/`watchclearall`), and rows with no signal for 10+ minutes show a red «NESSUN SEGNALE dalla macchina» badge with the likely reason. Reminder: «Bella vista» needs a logged-in user on the machine (windows appear and must be confirmed there); on headless/lab machines keep the checkbox OFF (silent works as SYSTEM).

> **2.17.0**: fix (Mauro: «non viene rilevata la iso di windows 10 22H2») — ISO detection hardened: the name signature now also accepts `w10` (e.g. `W10_22H2.iso`), the search now covers EVERY sub-folder of the plugin store (before: only `store/` and `store/os-updates-windows/`, so an ISO placed anywhere else silently disappeared), the store-relative directory is derived for real instead of hard-coded, and — most importantly — when an upgrade row exists but the ISO is not recognized while .iso files ARE present in the store, the plan now SAYS it: the UI shows the exact files found with a rename suggestion (`win10.iso`), the log does the same. Nothing about the upgrade itself changed; note the upgrade row appears only for machines below the family's latest release (the 22H2 group has nothing to upgrade — the ISO is for the 1909 group).

> **2.16.0**: new — «Bella vista» checkbox at the top of the OS-updates view (Mauro: run updates either silent or in plain sight to diagnose failures). OFF (default) = exactly as before: everything `/quiet`, commands run as the agent (SYSTEM). ON = **visible installs on the machine**: the airgap `.msu` flow runs `wusa.exe` WITHOUT `/quiet` (its dialog appears and is confirmed on the machine), the offline ISO upgrade runs `setup.exe` WITHOUT `/quiet` (the full visible wizard), and both run with `runAsUser: 2` (UserOnly) so the GUI lands on the logged-in user's desktop; with no logged-in user the agent REFUSES immediately («no user session») instead of hanging an invisible dialog in session 0 — the client now auto-closes such refused runs (panel + watch released). Linux gets `set -x` (full command echo in the panel; stays agent-run because `sudo -n` cannot run from a user session) and the Windows Update online flow gets per-update sizes (COM has no windows: detail = panel output). State lives in `window` (page refresh returns to silent = safe default).

> **2.15.0**: new — per-machine «Segna aggiornata» button in the OS-updates machine list (Mauro's bug: a fully-updated Windows 10 EOL machine kept showing «Non Aggiornata: 3 pacchetti», because the Microsoft catalog keeps listing post-EOL updates — the December 2026 LCU and .NET CUs offered to ESU machines only — which WUA will never offer to the machine again). Marking writes the machine's missing KBs into the persistent non-applicable registry (`install-runs/na.json`), the same registry WUA rejections already populate: the plan skips them for that machine, it turns «Aggiornata», and the watch entry clears on rescan. Reversible («Togli marca»): e.g. once an ESU licence is installed, unmark and the catalog rows come back. No automatic rescan (Mauro presses it), the confirmation message says so. Server handler `osmark` requires full site admin; plan now carries `machNa` per group so the UI knows who is marked.

> **2.14.1**: fix (Mauro: «il tasto di installazione online fa partire ancora lo script con tutte le macchine da tenere d'occhio») — the machine pick of ALL install buttons («Aggiorna online (Windows Update)», «Installa da store locale (airgap)», Linux `.deb` install, «Installa upgrade offline (ISO)») now EXCLUDES machines already under an install run (the «Macchine da tenere d'occhio» watch registry): no second run on top of an active one. Skipped machines are listed by name in every message («GIÀ IN CORSO (registro «da tenere d'occhio»), saltate: …») and in the «nessuna macchina» refusal. Nothing else changes: selection checkboxes stay explicit (default none).

> **2.14.0**: ONE store dir per Windows (Mauro: «attualmente ho 3 cartelle di os-updates-windows una per ogni service pack, facciamone una unica, per sistema operativo») — `storeDirName` for Windows groups is now the single `os-updates-windows` (same as the upgrade-ISO dir): no more `os-updates-windows-22h2`/`-1909`/… per service pack, consistent with the v2.13.0 principle (SP/build are mutable, the dir belongs to the OS). AUTOMATIC + IDEMPOTENT migration runs on every plan compute (plan and osfetch): .msu files from the old per-SP dirs are MOVED into `os-updates-windows/` (same-name collision: the bigger file wins, matching the size gate), emptied old dirs are removed, untouched: Linux `os-updates-<codename>`, the upgrade ISO, loose files in the store root. Plan row keys, download destination and install URLs all use the unified dir. BONUS FIX (found while testing P5): the expected-name pick for Windows `.msu` rows is now keyed by the REAL KB of the file, not by the DownloadDialog file index — the dialog lists the multi `.msu` files (e.g. .NET 3.5+4.8+4.8.1 `KB5139773`) in a NON-STABLE order, so the awaited `_f1_` name could pair with the wrong KB and a file already in the store showed up as «missing» again (download loop). Nothing to do by hand: at the next «Scansiona macchine»/«Ricalcola piano» the folders merge by themselves and the plan stays truthful (no «mancanti» storm).
>
> **2.13.0**: Dropdown cleanup (Mauro: «elimina dal menu a tendina della scheda Aggiornamenti OS la versione del service pack e la build — versioni che cambiano con gli aggiornamenti, non possono far parte del filtro; le specifiche per macchina stanno in Scansiona macchine») — the «Sistema operativo» selector and the «[gruppo: …]» row hints now show the OS NAME ONLY for Windows/macOS groups; the per-machine version/build specs stay in «Scansiona macchine» (they were already there). Linux groups keep version+codename in the label (the codename is the release identity — two releases of the same distro must stay distinguishable in the filter). Group KEYS are untouched: selection/scope/store dirs/plan logic identical.
>
> **2.12.1**: Correct download guidance — the UPGRADE box now points to the PUBLIC Microsoft multi-edition ISO (`software-download/windows10iso`), which VERIFIED contains «Windows 10 Pro for Workstations» (edition list: Home/Home N/Pro/Pro N/**Pro for Workstations**/Pro N for Workstations/Pro Education±N/Education±N): no VLSC/business media needed for the in-place upgrade; language must match the machines.
>
> **2.12.0**: Offline service-pack upgrade — Mauro: «nei sistemi windows non viene mai effettuato l'upgrade al service pack successivo» and online/offline must stay INDEPENDENT yet do the same things. The plan now carries an UPGRADE row for every Windows 10 group below the family's last known release (22H2): target = machines under it, never the ones already at the top (22H2 IS the final Windows 10 release — no row for it; Windows Server excluded). The verified offline path is the FEATURE UPDATE MEDIA (what WSUS syncs under Classification «Upgrades»): the enablement .msu is NOT in the Update Catalog (KB5015684 page: «Catalog: No») and from 1909- «cannot be manually installed — bundled... with the feature update», so a per-version .msu chain cannot exist offline. The store plays WSUS: a Windows 10 x64 ISO (the PUBLIC multi-edition ISO from `www.microsoft.com/it-it/software-download/windows10iso` — verified to include «Pro for Workstations» too; same language as the machines; VLSC business media works as well) dropped in `store/` or `store/os-updates-windows/` (any >100MB `*10*` ISO) is picked up by the plan (relative dir, real sha384+size gate) and the UPGRADE box shows a single «Installa upgrade offline (ISO)» button: the agent downloads the ISO (sha384 checked), Mount-DiskImage's it and runs `setup.exe /auto upgrade /quiet /noreboot /eula accept /dynamicupdate disable` (flags per MS Learn; airgap: setup never touches Windows Update; in-place, apps/data/settings stay; MANUAL reboot, then «Scansiona macchine» for the fresh verdict). FU rows are NOT .msu: they never enter the wusa install, the plan download or the missing count — separate row type. The online mode (WUA COM) stays untouched and independent.
>
> **2.11.1**: No auto-rescan (Mauro: «puoi anche lasciare che prema io il tasto per il rescan, basta che funzioni») — at run completion the client only REMEMBERS to press «Scansiona macchine» for the fresh verdict; nothing is ever scanned automatically. The manual flow is complete: the scan poll recomputes the plan as answers arrive, and the NA-registry coverage from 2.11.0 keeps the verdict honest.
>
> **2.11.0**: Always-fresh verdict (Mauro: «le macchine fanno tutti i passaggi ma risultano sempre non aggiornate») — two fixes: (1) a KB wusa refuses — NON APPLICABILE 0x80240017 (the .NET 4.8.1 CU on machines without that runtime) or GIA' INSTALLATO 2359297 — never appears in Get-HotFix, so the plan row stayed «mancante» forever and the machine never turned «Aggiornata»: the instprog ping now records the covered KBs per machine (install-runs/na.json, persisted) and the plan skips them as targets; (2) the verdict is computed from the plan and the plan from the scan — nothing recomputed it after the install, so it stayed frozen: when a run completes on ALL its machines (and no other run is in flight), the client triggers ONE re-scan (one-shot per run — not the old ghost-generating autoRescan).
>
> **2.10.3**: Same-URL dedup — the plan no longer lists the SAME .msu twice. Two catalog rows can offer one byte-identical file under two expected names (KB5137288 single «.NET 3.5 and 4.8» row and KB5139773_f1 of the multi «3.5, 4.8 and 4.8.1» row share one URL, as do KB5137285/_f2): the plan carried BOTH, so having the file under one name left the other row «mancante» forever. osCatalogWindows now dedupes per URL, merges per-machine targets, and keeps as expected file name the one already present and whole in the store (files already downloaded stay valid). Missing rows show the expected store path+name (tooltip).
>
> **2.10.2**: The «Sistema operativo» dropdown is wired: changing it re-renders the packages AND machines lists for the selected group, and the packages panel shows only that group's packages.
>
> **2.10.1**: Group-scoped view — «Macchine scansionate» shows only the machines of the selected OS group; «tutte/nessuna» ticks only those; the machines header counts the group.
>
> **2.10.0**: Persistent watch registry (install-runs/watch.json) — one entry per machine started, removed when the run ends or the machine turns Aggiornata; client keeps a simple cache; no ghost runs after a server restart; autoRescan removed.
>
> **2.7.1**: Group auto-switch on install — checked machines living in another OS group no longer yield "nessuna macchina selezionata": the plan selector jumps to the group owning them (most picks wins if they span groups, exclusions listed). Machine rows show a "[gruppo: …]" hint when there is more than one group.
>
> **2.7.0**: Real-time install progress — the agent buffers command output and delivers it only at the end, so installs looked frozen until the final dump. The install scripts now PING the server over HTTP at every step (op=instprog, same token as downloads): per-file download start, wusa start, per-KB decoded outcome, WUA search/download/install phases, dpkg phases, done marker. The client polls every 2s and the panel renders live per-machine lines with a per-file dedup plus an activity clock that turns into a red "no progress for Xm" freeze warning after 3 minutes of silence. Works for «Installa da store locale (airgap)», «Aggiorna online (Windows Update)» and the Linux dpkg path.
>
> **2.6.2**: Incremental plan during scan — one hung machine no longer blocks the rest: the plan is computed with the machines that already answered, and recalculated automatically as new answers arrive; machines without an answer are excluded from the plan (row stays "in attesa…") instead of being included with an empty inventory.
>
> **2.6.1**: Windows plan supersession — the plan downloads only the newest cumulative/SSU/.NET row per product line instead of every month listed by the catalog (a machine with a newer build of the same line is considered covered and not a target); wusa 0x80240017 is decoded as "NON APPLICABILE" (covered by a newer build or pending reboot) instead of a red error.
>
> **2.6.0**: "Macchine scansionate" rework — per-machine update state instead of inventory entries: green "Aggiornata" / red "Non Aggiornata", plus row-end counts: green "pacchetti disponibili" (missing and already in store) / red "pacchetti mancanti" (still to download). Windows plan targets now reflect the machines that actually lack each KB.
>
> **2.5.0**: real-time progress — streamed downloads with live per-file byte progress (MB + % bar, events every 1.5s); the "Avanzamento aggiornamenti" panel is now dedicated to real-time install progress only (per-machine + per-KB live state "installazione in corso..." → final outcome; the missing summary lives in "Pacchetti rilevati", dpkg audit moved to the Machines panel).
>
> **2.4.2**: fix — the top-bar tab label rename to "Info" had not been applied in 2.4.1 (escape mismatch); now applied.
>
> **2.4.1**: UI — the "Download plugin" view is now called "Info"; the "Binari agente (core MeshCentral)" section is removed and the plugin log ("Log plugin", auto-loaded on open) takes its place.
>
> **2.4.0**: NEW Windows airgap downloader — "Esporta downloader" now offers "WINDOWS - GUI PowerShell (.ps1)": a non-compiled, AV-friendly PowerShell WinForms app with the update plan EMBEDDED (computed server-side with the corrected v2.3.0 catalog logic). GUI: file list, per-file + overall progress bars, destination folder picker, START/PAUSE(RESUME)/CANCEL buttons, .part resume via HTTP Range, SHA384 per file, manifest.json in the pkgmanager import schema. The compiled binaries keep handling Linux machines only (as before, documented in the dropdown).
>
> **2.3.2**: store integrity — files SMALLER than the expected size (truncated by a server restart mid-write) are no longer treated as in-store and get re-downloaded; the download queue itself does not auto-resume after a restart (re-press "Scarica selezionati": only missing files are fetched).
>
> **2.3.1**: UI — the store-install button is now labelled "Installa da store locale (airgap)".
>
> **2.3.0**: WINDOWS UPDATE REWORK. Root cause of the failed installs identified with live catalog evidence: the generic catalog query returned only Dynamic Updates (auxiliary .cab payloads sharing the LCU KB number) and an ESU prep package — never the real LCUs; the plan downloaded .cab files saved as .msu (wusa exit 2) and a 0x80242017 (needs newer SSU). Now: targeted quoted queries ("Cumulative Update", "Servicing Stack Update"), exact kind filter (Security Updates/Update Rollups), Dynamic Update exclusion, .msu-only download URLs, SSU-first ordering, 0-byte store files re-downloaded, honest exit-code table. NEW: "Aggiorna online (Windows Update)" — complete online updates via the Windows Update Agent COM API on the machine itself (Windows decides applicability, ordering and bundling; per-update results + reboot flag; no catalog, no store needed).
>
> **2.2.24**: Delta packages excluded from the Microsoft catalog plan (they cannot install standalone — wusa exit 2 ERROR_FILE_NOT_FOUND); small positive exit codes are now classified as Win32 errors instead of success; when every machine completes, an automatic re-scan verifies the real outcome and refreshes the missing list.
>
> **2.2.23**: wusa exit-code mapping — 2359302 (0x240006, WU_S_REBOOT_REQUIRED) is SUCCESS with reboot pending, not an error; the previous fleet-wide "ERR" was actually a completed install. Map now: 0 OK · 3010/2359302 OK-RIAVVIO NECESSARIO · 2359297 già installato · any positive WU success code · negative = real failure with hex code.
>
> **2.2.22**: PowerShell if-chain fix — the generated script joins lines with "; ", which turned the elseif chain after wusa into standalone statements ("Termine 'elseif' non riconosciuto") that fired AFTER wusa ran, masking the real exit code. Chain is now a single statement; invariant I6 added to the release script.
>
> **2.2.21**: deterministic version re-sync — opening the OS view re-requests the catalog (pkgList → handshake → one-shot auto-reload when the in-memory client code is older than the server), and «Installa aggiornamenti» refuses to run stale client logic with a clear reload hint instead of producing mysterious errors.
>
> **2.2.20**: Windows per-KB download fixed — Invoke-WebRequest (.NET HttpWebRequest) dies with "Connessione sottostante chiusa / operazione di invio" against the modern Node TLS stack; the download now uses native curl.exe first, BITS as fallback, and on failure reports the exact tool + exit code (curl(35)=TLS, curl(7)=connect, curl(28)=timeout...) in the progress section.
>
> **2.2.19**: the bottom section becomes «Avanzamento aggiornamenti» — per-machine install state (in attesa / in corso / completata) fed live from runcommands output, per-KB outcome lines for Windows (✓ OK, ↻ RIAVVIO NECESSARIO, = già installato, ✗ ERR), global progress bar; both Windows (PowerShell) and Linux (shell) install commands emit a __pkgmInstallDone end marker per machine. With no active install the section falls back to the missing-packages summary.
>
> **2.2.18**: the Windows install flow is inlined inside pkgOsPlanInstall — no cross-function calls, so a version-skewed browser (old plugin client code in memory after an update) can no longer fail with "not a function". The pkgClientVersion handshake (2.2.17) now covers auto-reload for all future updates.
>
> **2.2.17**: client/server version handshake — after an update+restart the browser kept running the OLD plugin client code (the page never re-fetches pluginHandler.js), producing mysterious "not a function" errors against a NEW server. pkgList now compares the server version with the version baked into the client code and forces exactly ONE page reload per target version.
>
> **2.2.16**: fixed "obj.pkgOsInstallWindows is not a function" — pkgOsInstallWindows was missing from obj.exports (same class as v2.2.2). New invariant I5 in tools/release.sh (tools/test-exports.js): every obj.pkg* function and every pluginHandler.pkgmanager.* reference must be exported, so a missing client function can never ship again.
>
> **2.2.15**: WINDOWS INSTALL — «Installa aggiornamenti» on a Windows group now works: for the checked+online machines it fetches the .msu files from the server store (pkgstore.ashx, token-authenticated), verifies SHA384 on the machine, and runs wusa /quiet /norestart (no automatic reboot — exit 3010 reports "RIAVVIO NECESSARIO", 2359302 "già installato"). Per-KB outcome lines land in the d2 results dialog. pkgMsg now scrolls into view.
>
> **2.2.14**: machine selection for installation — checkboxes in «Macchine scansionate» (default UNCHECKED, "tutte/nessuna" links, live counter) drive «Installa aggiornamenti»: only checked and online machines receive the commands. No accidental fleet-wide updates; safe staged rollouts on a small group of machines first.
>
> **2.2.13**: the flex row wrapping Macchine/Pacchetti was never closed — Riassunto and the message div became flex children (the summary showed up on the left). Row closed properly; div-balance check added to the test.
>
> **2.2.12**: exact grid — left column «Macchine scansionate» full height (600px); right column split in two halves: top «Pacchetti rilevati» (300px) and «Avanzamento download» beneath it filling the remaining half; «Riassunto mancanti» underneath everything, full page width.
>
> **2.2.11**: the "Piano aggiornamenti" section is removed — the unified «Pacchetti rilevati» pane and the «Riassunto mancanti» replace it; the OS group selector stays on top and the dpkg-audit warning moved into the summary. Install actions keep working off the plan data.
>
> **2.2.10**: store check for every OS — inStore/sha384 is now computed for Windows groups too (it previously ran only for Linux, so .msu files already in the store were re-downloaded on every «Scarica selezionati»); explicit message when everything selected is already in the store. Layout: Macchine scansionate left (full height), right column = Pacchetti rilevati (310px) with Avanzamento download (240px, scrollable) beneath it.
>
> **2.2.9**: the whole «Aggiornamenti OS» page scrolls (viewport-height wrapper with its own scrollbar), so every section and report stays reachable; sections keep their fixed heights and internal scrolling.
>
> **2.2.8**: «Macchine scansionate» and «Pacchetti rilevati» are side by side again (flex row 1:1.5), as fixed-height sections; the rest of the v2.2.7 stack (Avanzamento download, Piano, Riassunto) is unchanged.
>
> **2.2.7**: the OS view is a stack of fixed-position sections (dropdown selector on top, then Macchine scansionate · Pacchetti rilevati · NEW Avanzamento download · Piano · Riassunto mancanti at the bottom), each with a fixed height and its own internal scroll — content no longer shifts the layout, the page scrolls freely. osfetch reports per-file download progress (bar, done/total, per-file ok/fail lines) to the new section.
>
> **2.2.6**: fixed bottom "Riassunto mancanti" bar in the OS view — per release: machines, missing count, bytes to download, in-store count, selected; totals row; updates on every plan/selection change. All long lists are scrollable now (machines box and plan table capped at 420px like the packages box), so long inventories no longer push the summary out of view.
>
> **2.2.5**: UNIFIED OS PLAN — Windows machines are now first-class: the server queries the Microsoft Update Catalog for each Windows release ("Windows 10 Version 22H2"), lists missing updates (KB not installed on at least one machine of the group) with title, date, size and resolved download URL, and «Scarica selezionati» saves the .msu files in the store exactly like Linux .deb (same checkboxes, same store view os-updates-windows-<release>). «Esporta downloader…» remains only for airgap servers. Install (.msu push + wusa) is the next step, not wired yet.
>
> **2.2.4**: honest empty plan — with only Windows/macOS machines the right pane no longer claims "all machines are up to date" (the plan covers Linux only); it points to «Esporta downloader…» instead. Download button hidden at zero rows.
>
> **2.2.3**: the per-machine "Scansione aggiornamenti OS" table was removed — version OS, inventory count and status are shown in the "Macchine scansionate" rows.
>
> **2.2.2**: fix — the two-pane OS view rendered empty boxes: `pkgOsMachinesRender`/`pkgOsPkgsRender`/`pkgOsPkgsToggle`/`pkgOsPkgsSelAll` were missing from `obj.exports`, so MeshCentral never serialized them to the browser (the new view called them → undefined → swallowed error → empty panes, on any browser).
>
> **2.2.1**: OS updates two-pane view — left: scanned machines (OS/codename, missing count, dpkg ⚠), right: detected packages (unique per release, deduplicated across machines) with per-package checkboxes, select-all (missing only), already-in-store rows shown as ✓ and non-selectable, and a "Scarica selezionati" button under the list that downloads ONLY the checked packages (osfetch accepts a `packages` filter). The old "Scarica i mancanti sul server" top button is removed.
>
> **2.2.0**: dedicated "Download plugin" tab — (1) plugin version + online/file update + server restart, (2) "Binari del downloader" section with the plugin's own compiled-binary state (7 platforms, files, source URL, last error, "Ritenta installazione" that resets the attempt counter), (3) "Binari agente (core MeshCentral)" clearly separated from the plugin binaries, (4) "Log del plugin" — the plugin now keeps its own detailed log: ring buffer of 500 lines in memory + `pkgmanager.log` in datapath (rotated at 1 MB), every server-side action logged, tail visible from the UI. All plugin server `console.log` lines now flow through the logger.
>
> **2.1.12**: cache-buster on the self-update check — raw/Fastly POPs can be out of sync for minutes (the check answered "already updated" against a stale copy); each check now fetches a unique URL so the version is always read fresh.
>
> **2.1.11**: fix downloader binaries — extraction no longer shells out to `unzip` (absent in minimal LXC containers, which made `ensureBinaries` fail silently and the banner stick on "7 piattaforme mancanti"): now pure-Node yauzl (resolved from the server parentpath, since the plugin lives outside node_modules); retries also on extraction errors; the last error is shown in the banner.
>
> **2.1.10**: fix — `pkgAgentBuild` handler used the wrong signature (`(message)` instead of the UI convention `(server, message)`), so the "Binari agente" panel never populated after clicking Aggiorna.
>
> **2.1.9**: "Binari agente" section in the plugin tab — shows the core's `agentDefaults.status()` (agentbuilds.js): per-file state with a real progress bar while downloading (`received`/`size`), core errors, and the on-disk state (`agentbuilds/` verified cache, `agents/` overrides). Answers "are the agent binaries downloaded or still downloading?" — especially on LXC containers without egress, where files stay `Unavailable` and the panel shows why.
>
> **2.1.8**: "Riavvia server" button in the plugin admin view (admin-only server action via the launcher channel, clean restart in 2s) — handy for the one-time transition restart and as a test trigger.
>
> **2.1.7**: auto-restart everywhere — 60s poll inside the plugin (catches screen-installs where the old cached module keeps running, and the airgap file channel), self-update now aligns config.json and defaults to auto-restart ON (`pkgmanagerAutoRestart: false` to opt out), and every restart goes through the launcher channel (clean restart, no "unexpected exit").
>
> **2.1.6**: auto-restart — after installing/updating the plugin from the Plugins screen, the server restarts automatically (~2s later) so the new code is actually loaded. The restart uses the official launcher channel ("Server restart..." on stdout). Disable with `"autoRestartOnUpdate": false` in config.json.
>
> **2.1.5**: fix — the store package list in "Gestione aggiornamenti OS" never rendered (type mismatch between the osstorelist reply and the render: window.pkgmanagerOsStore.store was read from an array).
>
> **2.1.4**: pure-JS Debian version comparator (`verDebCmp`) — the plan no longer depends on dpkg being installed on the MeshCentral server. The old string fallback compared "4.10" < "4.9" and caused phantom updates + reinstall loops (xxd case). Validated against dpkg on critical cases and 141 real versions (tools/test-vercmp.js, in CI).
>
> **2.1.3**: ghost-package fix — the Linux inventory now reads ONLY actually-installed packages (`dpkg-query ${db:Status-Abbrev}` filtered to `ii/hi` states): removed-but-not-purged packages no longer appear as "updates available" (they made the plan reinstall them; classic loop with xxd/vim). Plan header shows the scan timestamp as staleness hint.
>
> **2.1.2**: plan transparency — each package in the OS-update plan shows the REASON (plain update vs NEW dependency pulled in by an updated package); the count can legitimately exceed `apt upgrade` (which doesn't count new dependencies). The scan also detects inconsistent dpkg state (`dpkg --audit`) and warns on machines with unsatisfied dependencies (e.g. after an interrupted upgrade) — those machines need `apt --fix-broken install` or a plan install.
>
> **2.1.1**: the store listing now includes the LEGACY `os-updates` folder (downloads made before v2.0.7 had no codename suffix) — those files were invisible in "Gestione aggiornamenti OS".
>
> **2.1.0**: "Gestione aggiornamenti OS" completed — the store packages downloaded by «Scarica i mancanti» (or copied for airgap) are now LISTED per release (`os-updates-<codename>`) with per-file **delete**; OS filter available in this view too; «Ricarica store» button; the imported airgap bundles section is unchanged.
>
> **2.0.9**: per-group machine selection (checkbox list per OS group, default all; install only on the picked machines — offline ones are excluded and reported) and the compiled downloader export button is back in the OS view (airgap flow).
>
> **2.0.8**: OS-updates view redesigned — no more opaque bundle packages: after a scan the view shows a **per-OS dropdown** (one group per distro release), the **package list** with installed (min) vs candidate version and **server status** (✓ available / ✗ missing), a download button for the missing files only, and direct install from the plan (single dpkg with all debs) on the group's machines. The plan is computed server-side (`osplan`) and auto-refreshes after scan and after download. osfetch no longer creates catalog bundles; the airgap manifest import path (bundles) is unchanged.
>
> **2.0.7**: OS-update bundles rework — «Scarica aggiornamenti» now creates **ONE bundle PER DISTRO RELEASE** (`os-updates-<codename>`, named e.g. "Aggiornamenti OS — Ubuntu 26.04 (resolute)"); packages are deduped per NAME keeping the MAX version (machines at different levels converge to the same newest state); install runs ONE `dpkg -i` with all debs (dpkg handles ordering); bundle contents are visible per OS with an expandable file list (admin page + OS view); catalog writes are serialized (multiple bundles saved concurrently no longer lose each other). No more prompts.
>
> **2.0.6**: scan info fixes — Windows version column now shows the REAL release from the registry (DisplayVersion, e.g. "25H2 (10.0.26300)"; the old column showed the Windows API version "10.0.x" even on Windows 11) and Linux os-release values are quote-stripped (VERSION_ID arrives quoted, e.g. "26.04"; the codename is used verbatim in the vendor repo URLs).
>
> **2.0.5**: scan fix — pkgOsScan crashed silently since v2.0.2 (pkgD2Pending called before the node list existed, plus a dead reference to the fork-only d2runPending): the "Scansiona macchine" button did nothing on official MeshCentral. Regression covered by tools/test-client.js (end-to-end client simulation, also run in CI).
>
> **2.0.4**: crash-proof guard — at every server startup the plugin forces its local config.json (and the DB record) to the canonical self-referencing URLs and verifies the REMOTE config.json is self-referencing, logging a loud error if a bad release ever breaks the invariant again (the invariant violation is what crash-looped Node 24 when opening the plugins screen).
>
> **2.0.3**: update-source repoint — `updateSrcUrl` (self-update check) and `binariesUrl` (downloader binaries auto-install) now point at this repo (they still referenced the archived fork branch, so the update check always said the plugin was current).
>
> **2.0.2**: self-contained runcommands reply plumbing — the OS-update scanner and installs no longer depend on the `d2run*` patch of the forked UI. On an official MeshCentral the scan previously stayed "waiting" forever (nothing collected the replies); the plugin now wraps `meshserver.onMessage` once and collects its own replies (`window.pkgmanagerD2`). On the forked UI both mechanisms coexist.
>
> **2.0.1**: OS classification fix — machines are classified by agent type (`node.agent.id`) before the `os_title` text fallback, so Windows machines without populated OS info are no longer mistaken for Linux.

> **2.0.1**: OS classification fix — machines are classified by agent type (`node.agent.id`) before the `os_title` text fallback, so Windows machines without populated OS info are no longer mistaken for Linux.

## Install from the MeshCentral Plugin Manager

**My Server → Plugins → Add/Install**, paste this URL (same format as the official plugins: the URL of the raw `config.json`):

```
https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/config.json
```

MeshCentral fetches the config, reads `downloadUrl` and installs the plugin (`pkgmanager.js`). Restart the server afterwards (or accept the restart prompt).

> **⚠️ Servers without GitHub access (airgap / firewall)**
> If your MeshCentral server cannot reach `raw.githubusercontent.com`, installation fails with an error about the config.json. In that case:
>
> ```bash
> # On the MeshCentral server machine
> mkdir -p /tmp/pkginstall && cd /tmp/pkginstall
> curl -sLO https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/config.json
> curl -sLO https://raw.githubusercontent.com/hitclawagent/MeshCentral-pkgmanager/main/pkgmanager-code-latest.zip
> python3 -m http.server 8077 &
> ```
> then paste this into the Plugin Manager: `http://127.0.0.1:8077/config.json`
>
> Note: the Plugin Manager update check also fetches the `configUrl` from GitHub, so on a server without outbound access it will report errors too — expected, not a plugin bug.

## Manual install (full airgap)

Download `pkgmanager-code-latest.zip` (or a release asset), copy it to the server, then:

- extract `pkgmanager.js` and `config.json` into `<meshcentral>/plugins/pkgmanager/`
- restart MeshCentral

## What it does

- **Package catalog** managed by admins (per-OS: Windows cmd / PowerShell, Linux/macOS shell) with mandatory install **and uninstall** commands, auto-generated from presets for `.deb`, `.rpm`, `.apk`, `.msi`, `.exe`, `.pkg`, `.app`, `.sh`
- **Install/Delete packages** with multi-select: target checkboxes (with OS filter), batch install/delete in a single results dialog
- **Airgap**: artifacts are uploaded to the server (server-side store); devices download from **this** server over the LAN and verify **SHA-384** before installing (`{{url}}` / `{{sha384}}` placeholders in commands)
- **OS update management**: per-OS versions + version-check commands, an "installed vs available" matrix, and one-click update of outdated packages
- **Package builder**: guided wizard with browser artifact upload, live ID check, multi-OS merge
- Installs ride MeshCentral's rights-checked `runcommands` channel: output returns in the standard results dialog
- The artifact store is browsable from the "Pacchetti (pkgmanager)" folder in My Files for admins

## Menu

The plugin adds three tabs to the top gray bar (core-style):

- **Installazione pacchetti** — all users
- **Gestione pacchetti** — full site admins only
- **Creazione pacchetti** — full site admins only
- plus an **"Aggiorna plugin"** tab with the update buttons and the current version

## Repository layout

```
pkgmanager.js              # full plugin code (server + client)
config.json                # plugin manifest (configUrl/downloadUrl for the Plugin Manager)
pkgmanager-code-latest.zip # install package (js + config), stable filename
tools/meshos-downloader/   # Go source of the per-OS downloader
tools/meshos-fetch.js      # server-side artifact fetch/verify
```

## Releases

Versioned assets are available in [Releases](https://github.com/hitclawagent/MeshCentral-pkgmanager/releases):

- `pkgmanager-code-X.Y.Z.zip` — plugin code only (for the Plugin Manager)
- `pkgmanager-full-X.Y.Z.zip` — plugin + per-OS downloader binaries (full airgap)

## License

Internal/lab use. Built on the MeshCentral 1.3.1 plugin API.
