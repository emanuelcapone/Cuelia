# Changelog — Cuelia

Tutte le modifiche rilevanti al progetto vengono documentate in questo file, passo dopo passo.

---

## API-first e controllo REST della regia (non rilasciato)

- Reso esplicito in AGENTS.md e nella checklist PR il requisito REST per ogni feature applicativa, con test, permessi e documentazione nello stesso cambiamento (RF-14).
- Aggiunti POST /api/v1/live/commands, /api/v1/live/preview e /api/v1/translations/draft; tutti i comandi live ora disponibili via HTTP.
- Unificata l'esecuzione dei comandi REST, Socket.IO e automazione; mantenuti controllo workspace, RBAC, persistenza e broadcast ai display.
- Aggiunta la guida API con esempi, copertura e limiti delle funzioni locali del browser.

## Migrazioni nel deploy e documentazione (2026-11-28)

- Incluso il bundle Drizzle nell'immagine finale e aggiunto il runner runtime senza dipendenze di sviluppo.
- Aggiunto il servizio migrate, obbligatorio prima di app; errori e artefatti mancanti bloccano l'avvio, con advisory lock per runner concorrenti.
- Rafforzati CI con PostgreSQL reale, verifica upgrade/idempotenza/errori e health check di readiness; rimosso il rollback automatico dell'immagine dopo errori del deploy.
- Aggiornate le istruzioni agenti, la guida tecnica e di deploy; aggiunta la guida d'uso con i limiti delle funzioni attuali.

---

## [Passo 10] — Vista Mobile Lyrics (`/display/lyrics`), Sottotitoli multilingua / Traduzione contenuti, Bibbia bilingue e Registrazione audio sessione live (`docs/visione-prodotto.md` §2.2) (2026-11-26)

### Vista Mobile Lyrics in sola lettura per sala e pubblico (`profile: 'lyrics'`, `/display/lyrics` e `/lyrics`)
- Esteso `OUTPUT_PROFILES` in `packages/contracts/src/index.ts` con il quarto profilo di uscita **`lyrics` (`Mobile Lyrics`)** e registrate in `apps/web/src/App.tsx` e `apps/web/src/renderer/DisplayPage.tsx` le rotte **`/display/lyrics?workspace=...`** e **`/lyrics?workspace=...`**.
- Aggiunto in `apps/web/src/renderer/OutputRenderer.tsx` il layout dedicato **Mobile Lyrics** per smartphone e tablet dei partecipanti in sala:
  - Visualizzazione in sola lettura di tutte le slide del canto o del passo attivo, con evidenziazione della slide attualmente **IN ONDA**, etichetta sezione e sottotitolo nella seconda lingua.
  - Controlli personali sul dispositivo per **ridurre/aumentare la dimensione del testo** (`A-` / `A+`, 4 livelli) e commutare tra **Tema chiaro** e **Tema scuro** senza influenzare gli altri display.
- Aggiunti nella sezione uscite della **Regia live** (`LiveControlPanel.tsx`) i pulsanti **Apri Mobile Lyrics (`/display/lyrics`)** e **Copia URL Mobile Lyrics**, oltre alla possibilità di riassegnare da remoto qualsiasi display connesso al profilo `Mobile Lyrics`.

### Sottotitoli multilingua, traduzione canti e proiezione Bibbia bilingue
- Esteso `SongSection` con il campo opzionale **`translationLyrics`** e `ScheduleItem` con **`customSecondaryBody`**, propagati automaticamente in `Slide.secondaryText` da `generateSongSlides` e `generateCustomSlides`.
- Aggiunto in `packages/contracts/src/index.ts` il generatore deterministico offline **`translateWorshipText(text, 'en' | 'it')`** e integrati nei pannelli **Libreria canti** (`SongLibraryPanel.tsx`) e **Scalette** (`SchedulesPanel.tsx`) i pulsanti rapidi **+ Traduci bozza EN** e **+ Traduci bozza IT** per generare con un clic una bozza di traduzione riga per riga (modificabile liberamente).
- Esteso il pannello **Bibbia** (`BiblePanel.tsx`) e `biblePassageToScheduleItem` con il selettore **Traduzione secondaria bilingue (sottotitolo)**: permette di affiancare due traduzioni bibliche (es. `Riveduta 1927 (IT)` + `World English Bible (EN)`) allineando automaticamente ogni versetto primario con il corrispondente versetto tradotto in `Slide.secondaryText`.
- Aggiunto in `LiveStateSnapshot` e `LiveHub` il comando realtime **`set_subtitles` (`showSubtitles`)** con pulsante rapido **Sottotitoli multilingua: Attivi / Nascosti** nella barra del monitor **LIVE** (`LiveControlPanel.tsx`), sincronizzato in tempo reale su **Display principale**, **Monitor palco**, **Overlay OBS** e **Mobile Lyrics**.

### Registrazione audio della sessione live
- Aggiunta nella **Regia live** (`LiveControlPanel.tsx`) la scheda **Registrazione audio sessione**:
  - Cattura audio locale direttamente nel browser tramite `MediaRecorder` (con fallback WAV PCM locale quando l'ambiente non espone un ingresso microfonico hardware).
  - Controlli **Avvia registrazione**, **Pausa** / **Riprendi**, **Termina registrazione**, cronometro `MM:SS` in tempo reale e link di **Scarica registrazione audio** a fine sessione.

---

## [Passo 9] — Automazione intelligente delle slide e riconoscimento del cantato (`RF-12`, `UC-06`) (2026-11-26)

### Motore di riconoscimento del testo cantato e predizione della sezione successiva (`RF-12`)
- Aggiunto in `packages/contracts/src/index.ts` il motore di allineamento testuale e predizione musicale **`matchTranscriptToSlides`**, progettato per il riconoscimento vocale durante i canti dal vivo:
  - Normalizzazione Unicode NFD senza diacritici né punteggiatura, combinata con *recall/precision* lessicale, sovrapposizione di bigrammi di parole, similarità Jaccard sui trigrammi di caratteri (robusta alle trascrizioni STT parziali o imprecise) e continuità contestuale rispetto alla slide in onda (`currentSlideIndex`).
  - Stima della **posizione corrente nel brano** (`matchedSlideIndex`, `matchedSectionLabel`, `confidence` `0..1`) e **predizione della sezione probabile successiva** (`predictedNextSlideIndex`, `predictedNextSectionLabel`), inclusa la ripresa automatica del ritornello (`chorus`) al termine dell'ultima strofa o del bridge.
  - Gestione di **ripetizioni, salti di sezione e ritornelli spontanei** tramite il flag configurabile `allowSectionJumps` (salti liberi verso ritornello/bridge oppure avanzamento sequenziale prudente).

### Astrazione provider STT (`SpeechToTextProvider`) e API Realtime / REST (`RF-12`)
- Definita l'astrazione indipendente dal motore di *speech-to-text* (`STT_PROVIDERS`: `browser_speech` Web Speech API locale, `local_whisper` Whisper / STT locale via HTTP/WebSocket, `gemini_live` Gemini Live STT, `manual_feed` simulazione o testo diretto).
- Esteso `LiveHub` (`apps/server/src/modules/live/live-hub.ts`) con i comandi `set_automation` e `ingest_transcript` e creato il modulo Fastify `apps/server/src/modules/automation/automation-plugin.ts` con gli endpoint REST `POST /api/v1/automation/config` e `POST /api/v1/automation/transcript` (utilizzabili anche da worker Whisper/STT esterni in LAN con autenticazione Bearer e isolamento per spazio di lavoro).

### Pannello di controllo Automazione in Regia Live e disattivazione immediata (`RF-12`)
- Aggiunto in `apps/web/src/components/LiveControlPanel.tsx` il pannello **Automazione intelligente slide (Riconoscimento cantato)**:
  - Scelta della modalità: **Disattivata (`off`)**, **Assistita / Suggerimento (`assist`)** (evidenzia la slide rilevata e la sezione successiva prevista con pulsante rapido *Vai alla slide rilevata*) e **Automatica (`auto`)** (avanza automaticamente quando la confidenza raggiunge la soglia `35%..80%`).
  - Cattura microfonica diretta nel browser tramite **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) e campo di invio rapido / simulazione di frase cantata per test e regia assistita.
  - Pulsante **Disattiva subito** sempre accessibile per spegnere istantaneamente l'automazione e il microfono senza mai bloccare il controllo manuale né interrompere le uscite di proiezione attive.

---

## [Passo 8] — Riproduzione video con controlli playback, Presentazioni PDF multipagina, Timer/Countdown live, Banner annunci e Uscita Overlay OBS (`RF-11`) (2026-11-26)

### Riproduzione di video caricati e controlli essenziali di playback (`RF-11`)
- Esteso `SCHEDULE_ITEM_KINDS` in `packages/contracts/src/index.ts` con l'elemento autonomo **`video`** (`Slide.videoUrl`) oltre ai video di sfondo in loop dei canti.
- Aggiunto lo stato autorevole `LiveStateSnapshot.videoPlayback` (`playing`, `muted`, `loop`, `restartCount`) e il comando realtime `control_video` (`play`, `pause`, `restart`, `toggle_mute`, `toggle_loop`) in `LiveHub`, con barra di controllo playback dedicata nella **Regia live** (`LiveControlPanel.tsx`) e nel **Telecomando mobile** (`RemoteControlPanel.tsx`) sincronizzata con `<video>` su `OutputRenderer.tsx`.

### Presentazioni PDF multipagina (`RF-11`)
- Esteso `inspectMediaBuffer` in `apps/server/src/modules/media/media-storage.ts` per validare i file **PDF (`application/pdf`)** tramite firma binaria `%PDF-` (fino a 24 MB) e contare automaticamente il numero di pagine (`estimatePdfPageCount`).
- Aggiunto il tipo di elemento in scaletta **`presentation`** (`Slide.pdfUrl`, `Slide.pdfPage`, `ScheduleItem.pageCount` configurabile da `1` a `200`): ogni pagina del PDF diventa una slide navigabile (`Precedente` / `Successiva` / salto diretto) in `SlidePreviewStage.tsx`, `SchedulesPanel.tsx`, `LiveControlPanel.tsx` e `OutputRenderer.tsx`.

### Timer, Countdown e Banner annunci in sovrimpressione (`RF-11`)
- Aggiunto in `LiveHub` e `LiveStateSnapshot` il **Timer / Countdown live** (`set_countdown`: `start`, `pause`, `resume`, `reset`, `stop`, con preset rapidi `1m`, `3m`, `5m`, `10m`, `15m`, durata personalizzata, etichetta e visibilità indipendente su **Display principale / OBS** e **Monitor palco**).
- Aggiunto il **Banner annunci in sovrimpressione** (`set_announcement`: testo libero, posizione `In basso` o `In alto`, stile `Banner fisso` o `Scorrevole`) che compare in diretta sopra il canto o il passo attivo senza interrompere la proiezione.

### Uscita dedicata Overlay OBS per lo streaming (`RF-11`)
- Aggiunto il terzo profilo di uscita **`obs` (`Overlay OBS`)** sulla rotta dedicata **`/display/obs?workspace=...`** (selezionabile anche da remoto nel registro dei display connessi):
  - Sfondo completamente trasparente (`backgroundColor: 'transparent'`) pronto per **OBS Browser Source**.
  - Sottotitolo lower-third elegante con card semitrasparente (`backdrop-blur`), supporto ai 10 font e alla dissolvenza configurabile (`fadeDurationMs`), oltre a countdown e banner annunci in sovrimpressione.

---

## [Migliorie MVP] — Modelli di tema pronti, 10 font e tipografia avanzata, Dissolvenza uscite e Video di sfondo per i canti (2026-11-25)

### Galleria modelli di tema pronti (`THEME_PRESETS`) e tipografia avanzata (`RF-06`)
- Aggiunti in `packages/contracts/src/index.ts` e in `apps/web/src/components/ThemesPanel.tsx` **8 modelli di tema pronti all'uso** (*Notte Stellata*, *Oro Liturgico*, *Smeraldo Bosco*, *Ambra Acustico*, *Velluto Imperiale*, *Sala Grande Alto Contrasto*, *Cinema Sottotitoli (In basso)*, *Luce Diurna / Conferenza*), caricabili nell'editor o creabili con un clic.
- Espansa la personalizzazione tipografica del testo proiettato da 4 a **10 famiglie di font** (`Sans-serif moderno`, `Umanista`, `Geometrico`, `Serif classico`, `Editoriale`, `Slab Serif`, `Display palco`, `Condensato`, `Arrotondato`, `Monospace`), con controlli dedicati per **peso testo** (`Normale`, `Semigrassetto`, `Grassetto`), **corsivo**, **spaziatura lettere** (`Compatta`, `Normale`, `Ampia`) e **posizione verticale** (`In alto`, `Al centro`, `In basso (Sottotitolo)`).

### Dissolvenza morbida su Nero, Logo e Pulisci testo (`RF-05`, `RF-06`)
- Aggiunta a `ThemeOutputStyle` la durata configurabile della dissolvenza (`fadeDurationMs`: `Istantanea`, `Rapida 0,3 s`, `Morbida 0,6 s`, `Cinematografica 1,0 s`).
- Riprogettato il renderer del **Display principale** (`apps/web/src/renderer/OutputRenderer.tsx`) e il monitor 16:9 della **Regia live** (`apps/web/src/components/LiveControlPanel.tsx`) su livelli sovrapposti persistenti con transizione CSS `transition-opacity`: il passaggio tra `In onda`, `Pulisci testo (solo sfondo)`, `Logo` e `Nero` avviene in dissolvenza fluida senza smontare il contenitore né interrompere la riproduzione di eventuali video di sfondo.

### Video in loop come sfondo ai canti e ai temi (`RF-06`, `RF-08`)
- Esteso il modulo media (`apps/server/src/modules/media/media-storage.ts`, `media-plugin.ts`, `apps/web/src/components/MediaPanel.tsx`) per accettare video in loop **MP4 (H.264)** e **WebM (VP8/VP9)** fino a 24 MB con verifica binaria dei magic bytes (`ftyp` per MP4, `1A 45 DF A3` per WebM) e streaming HTTP `206 Partial Content` (`Accept-Ranges: bytes` / `Content-Range`).
- Possibilità di impostare un video in loop muto (`<video autoPlay loop muted playsInline>`):
  - **Nel tema grafico** (`backgroundType: 'video'`) con velo scuro di leggibilità regolabile.
  - **Per singolo canto o elemento in scaletta** (`SchedulesPanel.tsx` → selettore *Video di sfondo (canto)* con anteprima immediata in `SlidePreviewStage.tsx`).
  - **Al volo durante la Regia live** (`LiveControlPanel.tsx` → comando realtime `set_background_video` per attivare, cambiare o rimuovere il video di sfondo mentre si proietta il testo).

---

## [Passo 7] — Controllo remoto mobile/tablet, Persistenza stato live e Backup spazio (RF-09, RF-10, RNF-08 — Completamento MVP) (2026-11-25)

### Persistenza stato live al riavvio (`RF-10`, Criterio MVP #9)
- Aggiunta in `apps/server/src/db/schema.ts` la tabella PostgreSQL `live_state` legata allo spazio di lavoro (con cancellazione a cascata) e generata la migrazione `apps/server/drizzle/0005_live_state_persistence.sql`, applicata automaticamente all'avvio del server.
- Creato `apps/server/src/modules/live/live-state-repository.ts` (`DrizzleLiveStateRepository` e `MemoryLiveStateRepository`) e aggiornati `live-hub.ts`, `live-plugin.ts` e `app.ts`: ogni variazione dello stato in onda (scaletta, slide, modalità di uscita, tema attivo e messaggio palco) viene salvata su database e ripristinata automaticamente al riavvio del server/container, così i display riconnessi riprendono esattamente dall'ultima slide.

### Controllo remoto ottimizzato per mobile e tablet (`RF-09`)
- Creato il pannello touch-first `apps/web/src/components/RemoteControlPanel.tsx`, accessibile sia dalla nuova scheda **Telecomando** (scheda predefinita per il ruolo `Operatore remoto`) sia tramite la rotta dedicata **`/remote`** (salvabile nei preferiti del telefono o tablet, con schermata di accesso integrata).
- Controlli progettati per l'uso con una mano in sala o sul palco: pulsanti touch grandi per `Precedente` / `Successiva`, navigazione con gesture di scorrimento orizzontale (swipe) sulla slide corrente, **Blocca tocco / Sblocca comandi** contro tocchi accidentali (`RNF-06`), passaggio rapido tra elementi della scaletta (`Elemento prec.` / `Elemento succ.` ed elenco scaletta tappabile), salto diretto alle slide, modalità uscita (`In onda`, `Nero`, `Pulisci testo`, `Logo`, `Interrompi Live`), selettore **Tema attivo** e invio rapido di avvisi al **Monitor palco**.
- Applicato lato server il controllo dell'opzione di spazio `Consenti controllo remoto` (`allowRemoteControl`): quando l'amministratore la disattiva, gli utenti con ruolo `remote` non possono inviare comandi di proiezione (`REMOTE_CONTROL_DISABLED`), mentre amministratori e operatori di regia mantengono il pieno controllo.
- Aggiunti nella sezione uscite della **Regia live** (`LiveControlPanel.tsx`) i pulsanti rapidi **Apri Telecomando (`/remote`)** e **Copia URL Telecomando**.

### Backup e ripristino spazio di lavoro (`RNF-08`)
- Creato il modulo backend `apps/server/src/modules/backup/backup-plugin.ts` con gli endpoint riservati agli amministratori dello spazio (`users:manage`):
  - `GET /api/v1/workspaces/:id/backup`: esporta in un unico file JSON canti, scalette, temi e impostazioni dello spazio, senza mai includere password, token o credenziali utente.
  - `POST /api/v1/workspaces/:id/backup/restore`: valida ogni canto, scaletta e tema del file prima del ripristino e rimuove eventuali riferimenti a immagini/temi appartenenti a spazi diversi.
- Creato il pannello `apps/web/src/components/WorkspaceBackupPanel.tsx` nella scheda **Spazio e sicurezza** (visibile solo agli amministratori) con download diretto del backup JSON e ripristino da file locale con riepilogo dettagliato.
- Aggiornato `stage: 'mvp'` su `/api/v1/info`, aggiunte tutte le traduzioni italiano/inglese (`apps/web/src/i18n.ts`), estesi i test di integrazione Vitest (`apps/server/src/app.test.ts`), i test E2E Playwright (`tests/e2e/scaffold.spec.ts`) e `apps/server/src/modules/README.md`.

### Note operative per il deploy in produzione (Asus / Komodo)
- Al prossimo deploy il server applicherà automaticamente la migrazione SQL `0005_live_state_persistence.sql` sul database PostgreSQL (nessuna azione manuale richiesta; il volume persistente `media:/app/data/media` è già configurato in `deploy/compose.komodo.yaml`).

---

## [Passo 6] — Temi grafici, Bibbia offline e Libreria immagini (RF-06, RF-07, RF-08) (2026-11-25)

### Schema database e migrazione SQL
- Aggiunte in `apps/server/src/db/schema.ts` le tabelle PostgreSQL isolate per spazio di lavoro: `theme`, `bible_translation` e `media_asset` (con cancellazione a cascata legata allo spazio).
- Riallineato il registro migrazioni Drizzle (`apps/server/drizzle/meta/_journal.json`, includendo la voce mancante per `0003_username_and_schedules`) e generata la migrazione `apps/server/drizzle/0004_themes_bible_media.sql`, applicata automaticamente all'avvio del server.

### Temi grafici riutilizzabili (`RF-06`)
- Estesi i contratti condivisi (`packages/contracts/src/index.ts`) con `PresentationTheme`, `ThemeOutputStyle`, `DEFAULT_MAIN_THEME_STYLE`, `DEFAULT_STAGE_THEME_STYLE` e comando live `set_theme`.
- Creato il modulo backend `apps/server/src/modules/themes/` (`theme-validator.ts`, `theme-repository.ts`, `themes-plugin.ts`) con CRUD completo, concorrenza ottimistica (`version`), impostazione tema predefinito (`POST /api/v1/themes/:id/default`) e verifica di proprietà delle immagini di sfondo nello stesso spazio.
- Creato il pannello web `apps/web/src/components/ThemesPanel.tsx` (nuova scheda **Temi** in `App.tsx`) con editor separato e anteprima 16:9 side-by-side per **Display principale** e **Monitor palco** (sfondo pieno, sfumatura o immagine dalla libreria con velo scuro di leggibilità, font, scala testo, interlinea, colori, allineamento, margini, ombra, etichetta sezione e visibilità riferimento).
- Integrato il selettore **Tema attivo** in diretta nella **Regia live** (`LiveControlPanel.tsx`), il selettore **Tema elemento** (override per singolo elemento) nelle **Scalette** (`SchedulesPanel.tsx`) e il rendering completo dei temi separati su `OutputRenderer.tsx` (Display principale e Monitor palco).

### Bibbia offline (`RF-07`)
- Creato il modulo backend `apps/server/src/modules/bible/` (`built-in-bibles.ts`, `bible-parser.ts`, `bible-repository.ts`, `bible-plugin.ts`):
  - Selezioni bibliche di pubblico dominio integrate e subito disponibili offline: **Riveduta 1927 (`RIV`, Italiano)** e **World English Bible (`WEB`, English)**.
  - Importazione di traduzioni bibliche personalizzate isolate per spazio nei formati **JSON Cuelia**, **Zefania XML** e **OSIS XML** (con sanificazione sicura XML).
  - Ricerca immediata per riferimento umano (es. `Giovanni 3:16-18`, `Salmi 23`), navigazione libro/capitolo/intervallo versetti e ricerca testuale Unicode senza dipendenze cloud.
- Creato il pannello web `apps/web/src/components/BiblePanel.tsx` (nuova scheda **Bibbia** in `App.tsx`) con anteprima slide per gruppo di versetti, **Invia Live** immediato, aggiunta diretta a una scaletta esistente e pannello di importazione traduzioni.

### Libreria immagini e proiezione media (`RF-08`)
- Creato il modulo backend `apps/server/src/modules/media/` (`media-storage.ts`, `media-repository.ts`, `media-plugin.ts`):
  - Astrazione `LocalMediaStorage` (su disco locale, configurabile tramite `MEDIA_DIR`) e `MemoryMediaStorage` (in memoria per test), predisposta per storage S3-compatible.
  - Caricamento immagini raster (PNG, JPEG, WebP, GIF fino a 8 MB) con verifica dei byte reali del file (blocco di file falsificati o SVG), estrazione dimensioni e servizio dei file confinato allo spazio di lavoro con intestazione `X-Content-Type-Options: nosniff`.
- Creato il pannello web `apps/web/src/components/MediaPanel.tsx` (nuova scheda **Immagini** in `App.tsx`) con caricamento file, modalità di adattamento schermo senza distorsioni (`contain`, `cover`, `fill`), galleria filtrabile, **Invia Live** immediato, aggiunta alle scalette e riutilizzo come sfondo nei **Temi**.
- Aggiornati `SchedulesPanel.tsx`, `SlidePreviewStage.tsx`, `LiveControlPanel.tsx` e `OutputRenderer.tsx` per l'anteprima e la proiezione a pieno schermo delle immagini.
- Aggiornato `stage: 'media'` su `/api/v1/info`, traduzioni IT/EN (`apps/web/src/i18n.ts`), test Vitest (`apps/server/src/app.test.ts`), test E2E Playwright (`tests/e2e/scaffold.spec.ts`) e `apps/server/src/modules/README.md`.

### Note operative per il deploy in produzione (Asus / Komodo)
- Al prossimo deploy il server applicherà automaticamente la migrazione SQL `0004_themes_bible_media.sql` sul database PostgreSQL (e le tabelle precedenti già presenti vengono riconosciute senza perdite).
- Per conservare le immagini caricate tra un riavvio e l'altro del container Docker, assicurarsi che la cartella `MEDIA_DIR` (predefinita `storage/media`) sia montata su un volume persistente in Komodo.

---

## [Passo 5] — Regia live (Preview/Live) e Uscite multischermo sincronizzate (RF-04, RF-05, RF-10) (2026-11-25)

### Contratti condivisi e stato Live autorevole (`RF-10`)
- Estesi i contratti condivisi in `packages/contracts/src/index.ts` con `LIVE_OUTPUT_MODES` (`normal`, `black`, `clear`, `logo`), `LiveOutputMode`, `ConnectedDisplay`, `LiveStateSnapshot`, `LiveCommandAction`, `LiveCommandPayload` e `LiveCommandAck`.
- Creato il modulo backend `apps/server/src/modules/live/`:
  - `live-hub.ts`: stato di proiezione autorevole lato server per singolo spazio di lavoro con versione monotonica, gestione di tutti i comandi live (`go_live`, `next`, `prev`, `goto`, `set_mode`, `set_stage_message`, `clear_live`, `assign_display_profile`) e registro dei display connessi (`DisplayRegistry`).
  - `live-plugin.ts`: endpoint autenticato `GET /api/v1/live/state?workspaceId=...` e gestione Socket.IO con sincronizzazione immediata verso regia e display, verifica del permesso `live:control` (`admin`, `operator`, `remote`) e rivalidazione degli spazi accessibili a ogni comando (così la revoca di una condivisione ha effetto immediato).
  - I display si collegano in sola lettura al proprio spazio tramite URL dedicato (`/display/main?workspace=...` o `/display/stage?workspace=...`), senza poter inviare comandi di regia e restando completamente isolati dagli altri spazi.
- Collegato `LiveHub` in `apps/server/src/app.ts` e aggiornato `stage: 'live'` su `/api/v1/info`.

### Console di Regia live (`RF-04`)
- Creato il componente `apps/web/src/components/LiveControlPanel.tsx` e aggiunta la scheda **Regia live** in `apps/web/src/App.tsx` (scheda predefinita all'accesso per il ruolo `remote`):
  - **Preview e Live indipendenti**: selezione della scaletta attiva o ricerca rapida di un canto dalla libreria per prepararlo in Preview senza interrompere ciò che è in onda.
  - **Comandi rapidi di proiezione**: `Invia Live`, `Interrompi Live`, `Precedente` / `Successiva`, salto diretto a qualsiasi slide, riquadro `Prossima slide`, modalità uscita (`In onda`, `Nero`, `Pulisci testo`, `Logo`) e invio avvisi testuali in tempo reale al **Monitor palco**.
  - **Scorciatoie da tastiera configurabili** (salvate in `localStorage`, disabilitate automaticamente mentre si scrive nei campi di testo).
  - **Gestione uscite e display connessi**: elenco live dei monitor collegati con selettore per cambiare da remoto il profilo (`Display principale` ↔ `Monitor palco`), link diretti di apertura e pulsanti di copia rapida degli URL (pronti anche per OBS Browser Source).

### Uscite multischermo sincronizzate e resilienza offline (`RF-05`, `RNF-02`)
- Aggiornato `apps/web/src/renderer/OutputRenderer.tsx` con due layout distinti:
  - **Display principale (`main`)**: proiezione pulita a pieno schermo su sfondo nero, senza elementi di interfaccia, con supporto a modalità `In onda`, `Nero`, `Pulisci testo`, `Logo` e regole di impaginazione slide.
  - **Monitor palco (`stage`)**: barra superiore con titolo, sottotitolo, stato dell'uscita principale, contatore slide e orologio live; banner di avviso regia; slide corrente in evidenza; riquadro inferiore **Prossima slide** per musicisti e relatori.
- Creato `apps/web/src/renderer/DisplayPage.tsx` per le rotte `/display/main` e `/display/stage`:
  - Mantenimento dell'ultima slide valida in caso di breve disconnessione (`sessionStorage`, senza mai oscurare lo schermo) e risincronizzazione automatica al ripristino della connessione.
  - Pulsante a comparsa e doppio clic per attivare/disattivare la modalità **Schermo intero**.
- Aggiornate traduzioni IT/EN (`apps/web/src/i18n.ts`), test Vitest (`apps/server/src/app.test.ts`), test Playwright E2E (`tests/e2e/scaffold.spec.ts`) e `apps/server/src/modules/README.md`.

### Note operative per il deploy in produzione (Asus / Komodo)
- Nessuna nuova migrazione SQL richiesta per questo passo: lo stato live e il registro dei display connessi sono gestiti in tempo reale lato server.

---

## [Passo 4] — Accesso con username (email opzionale), Editor slide e Gestione scalette (RF-02, RF-03) (2026-11-25)

### Accesso con username ed email opzionale
- Aggiunta la colonna `username` (univoca e opzionale) nella tabella `user` (`apps/server/src/db/schema.ts`) e generata la quarta migrazione SQL Drizzle in `apps/server/drizzle/0003_username_and_schedules.sql` (applicata automaticamente all'avvio del server).
- Estesi i contratti condivisi (`packages/contracts/src/index.ts`) con `AuthUser.username`, `AuthUser.email: string | null` e helper `formatUserIdentifier`.
- Aggiornato il modulo backend `auth` (`user-repository.ts`, `auth-service.ts`, `auth-plugin.ts`):
  - Creazione amministratore iniziale, nuovo amministratore isolato e utenti di spazio con **solo username**, **solo email** oppure **entrambi** (se l'email è omessa, viene gestito un identificatore interno mai esposto nell'interfaccia).
  - Nuovo endpoint `POST /api/v1/auth/sign-in` che accetta **email o username** + password senza rivelare quali account esistono.
  - Condivisione a doppio accesso (`POST /api/v1/workspaces/sharing/co-sign`) aggiornata per accettare anche lo **username** degli amministratori partner.
- Aggiornati i form web (`AuthForms.tsx`, `UserManagementPanel.tsx`, `WorkspaceSharingPanel.tsx`, `App.tsx`, `auth-api.ts`) con campo Username, campo Email opzionale e accesso tramite Email o Username.

### Editor slide e Gestione scalette (`RF-02`, `RF-03`)
- Aggiunti i contratti condivisi e i generatori deterministici in `packages/contracts/src/index.ts`: `SlideLayoutConfig`, `DEFAULT_SLIDE_LAYOUT`, `generateSongSlides`, `generateCustomSlides`, `generateScheduleItemSlides`, `Schedule`, `ScheduleItem` e `ScheduleSongSnapshot`.
  - Supporto alle **interruzioni slide manuali (`---`)**, divisione su righe vuote, limite righe massime per slide (`maxLinesPerSlide`), allineamento, dimensione testo, etichetta sezione e tutto maiuscolo.
- Aggiunta in `apps/server/src/db/schema.ts` la tabella PostgreSQL `schedule` (isolata per `workspace_id`, con `items` in `jsonb`, archiviazione e concorrenza ottimistica `version`).
- Implementato il modulo backend `apps/server/src/modules/schedules/` (`schedule-validator.ts`, `schedule-repository.ts`, `schedules-plugin.ts`) con persistenza Drizzle PostgreSQL e in-memory:
  - `GET /api/v1/schedules`, `GET /api/v1/schedules/:id`, `POST /api/v1/schedules`, `PATCH /api/v1/schedules/:id` (con controllo `expectedVersion` → `409 VERSION_CONFLICT`), `POST /api/v1/schedules/:id/duplicate` e `PATCH /api/v1/schedules/:id/archive`.
  - Protetto con permesso RBAC `schedule:write` (`admin` e `operator`) e isolamento rigoroso per spazio di lavoro.
- Creati i componenti frontend `SlidePreviewStage.tsx` (anteprima proiezione 16:9 scura con navigazione slide e griglia miniature) e `SchedulesPanel.tsx` (nuova scheda **Scalette e slide** in `App.tsx`):
  - Creazione, ricerca, duplicazione e archiviazione scalette; riordino elementi tramite drag-and-drop e pulsanti accessibili Su/Giù.
  - Aggiunta canti dalla libreria, slide personalizzate/avvisi e passi biblici testuali.
  - **Copia locale del canto nella scaletta**: ogni canto inserito in scaletta conserva una propria copia modificabile (testo, interruzioni `---`, impaginazione e ordine delle sezioni) senza alterare il canto originale in libreria, con pulsante rapido per ripristinarlo dalla libreria.
- Aggiornate traduzioni IT/EN (`apps/web/src/i18n.ts`), test Vitest (`apps/server/src/app.test.ts`), test Playwright E2E (`tests/e2e/scaffold.spec.ts`) e `apps/server/src/modules/README.md`.

### Note operative per il deploy in produzione (Asus / Komodo)
- La nuova migrazione `0003_username_and_schedules.sql` viene eseguita **automaticamente all'avvio del container** senza passaggi manuali.

---

## [Passo 3] — Libreria dei canti, sezioni strutturate, ricerca e importazione (RF-01) (2026-11-25)

### Database e migrazioni (PostgreSQL + Drizzle ORM)
- Aggiunta in `apps/server/src/db/schema.ts` la tabella PostgreSQL `song` con isolamento per spazio (`workspace_id` con `ON DELETE CASCADE`), metadati (titolo, autore, lingua del contenuto separata dalla lingua UI, tonalità, copyright, CCLI, note di regia), campi `jsonb` (`tags`, `sections`, `default_order`), testo normalizzato per la ricerca (`search_text`), archiviazione (`archived`), versione per concorrenza ottimistica (`version`) e indici dedicati.
- Generata la terza migrazione SQL Drizzle in `apps/server/drizzle/0002_songs_library.sql` (con relativi metadata).
- Estesi i contratti condivisi in `packages/contracts/src/index.ts` con `SONG_SECTION_TYPES`, `SongSection`, `Song`, `SongInput` e `SongImportFormat`.

### Modulo backend `songs` (REST API, ricerca e importazione)
- Implementato `apps/server/src/modules/songs/` (`song-parser.ts`, `song-repository.ts`, `songs-plugin.ts`) con doppia modalità di persistenza (Drizzle PostgreSQL quando `DATABASE_URL` è configurata, repository in memoria per test e anteprima senza DB):
  - `GET /api/v1/songs` e `GET /api/v1/songs/:id`: elenco, ricerca Unicode insensibile agli accenti su titolo, testo, autore e tag (`?q=`), filtro per tag (`?tag=`), filtro archiviati (`?includeArchived=true`) e isolamento rigoroso per spazio di lavoro.
  - `POST /api/v1/songs` e `PATCH /api/v1/songs/:id`: creazione e modifica di canti strutturati con controllo di concorrenza ottimistica (`expectedVersion` → `409 VERSION_CONFLICT` in caso di modifica concorrente).
  - `POST /api/v1/songs/:id/duplicate` e `PATCH /api/v1/songs/:id/archive`: duplicazione rapida e archiviazione/ripristino senza perdita di dati.
  - `POST /api/v1/songs/import`: importazione sicura (limite 200 KB e massimo 100 canti, rimozione di dichiarazioni `DOCTYPE`/`ENTITY`) nei formati **OpenLyrics / Quelea XML** (con supporto `<verseOrder>` e `<br/>`), **ChordPro / testo con etichette** (con rimozione automatica degli accordi in linea) e **JSON Cuelia** (singolo o batch).
- Tutte le operazioni di scrittura richiedono il permesso `library:write` (`admin` e `operator`); gli utenti `remote` e `viewer` restano in sola lettura. Un amministratore non può leggere né modificare i canti di uno spazio non condiviso.

### Interfaccia Web (React + Tailwind + i18n IT/EN)
- Creato il pannello `apps/web/src/components/SongLibraryPanel.tsx` e il client tipizzato `apps/web/src/lib/songs-api.ts`:
  - Layout studio a due colonne con ricerca in tempo reale, filtro per tag, filtro archiviati e lista dei canti.
  - Editor completo per metadati, sezioni strutturate (Strofa, Ritornello, Pre-Chorus, Bridge, Intro, Outro, Tag) e **ordine di esecuzione predefinito** personalizzabile (es. Strofa 1 → Ritornello → Strofa 2 → Ritornello).
  - Duplicazione, archiviazione/ripristino, **esportazione JSON** e pannello **Importa canti** (da file `.xml`, `.cho`, `.txt`, `.json` o incollando il testo).
- Aggiornato `apps/web/src/App.tsx` con navigazione a schede (**Libreria canti** | **Spazio e sicurezza**), mantenendo il selettore dello spazio attivo condiviso e la compatibilità completa light/dark.
- Aggiunte tutte le traduzioni in italiano e inglese in `apps/web/src/i18n.ts`.

### Test e documentazione
- Aggiornati e ampliati i test Vitest (`apps/server/src/app.test.ts`) su CRUD canti, conflitti di versione, ricerca Unicode, duplicazione, archiviazione, importazione XML/ChordPro/JSON, RBAC e isolamento tra spazi prima/dopo la co-firma.
- Aggiornati i test Playwright E2E (`tests/e2e/scaffold.spec.ts`) e `apps/server/src/modules/README.md`.

### Infrastruttura, migrazioni automatiche e fix CI E2E
- Aggiunta l'esecuzione automatica e idempotente delle migrazioni Drizzle all'avvio del server (`apps/server/src/db/client.ts` + `apps/server/src/app.ts`) quando `DATABASE_URL` è presente, includendo `apps/server/drizzle/` nell'immagine runtime di `Dockerfile`: in produzione su Asus/Komodo le tabelle vengono create e aggiornate automaticamente al deploy senza comandi SQL manuali.
- Aggiornati `deploy/compose.komodo.yaml`, `compose.yaml` e `docs/deploy-komodo.md` con `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`.
- Risolta la violazione strict mode di Playwright in `tests/e2e/scaffold.spec.ts` (selettori `exact: true` per evitare ambiguità tra la card sessione e la lista utenti) e allineate le etichette E2E con `apps/web/src/i18n.ts`.

### Note operative per il deploy in produzione (Asus / Komodo)
- Le migrazioni SQL (`0000`, `0001`, `0002`) ora vengono applicate **automaticamente all'avvio del container**.
- Nello stack Komodo su Asus, aggiornare il compose con le due righe `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` presenti in `deploy/compose.komodo.yaml` e impostare una chiave casuale di almeno 32 caratteri in `BETTER_AUTH_SECRET` così gli utenti non vengono disconnessi a ogni riavvio.

---

## [Passo 2.1] — Multi-amministratore con spazi isolati e condivisione a doppio accesso (2026-11-25)

### Database e migrazioni (PostgreSQL + Drizzle ORM)
- Aggiunte in `apps/server/src/db/schema.ts` le tabelle `workspace`, `share_group` e `share_group_member` e la colonna `user.workspace_id` con foreign key `ON DELETE CASCADE` e indici.
- Generata la seconda migrazione SQL Drizzle in `apps/server/drizzle/0001_admin_workspaces_and_sharing.sql`.
- Estesi i contratti condivisi in `packages/contracts/src/index.ts` con `WorkspaceConfig`, `WorkspaceSummary`, `ShareGroupSummary` e `workspaceIds` nell'handshake realtime.

### Isolamento tra amministratori e co-firma con doppio accesso (Backend)
- Aggiunto l'endpoint `POST /api/v1/auth/register-admin` per creare un **nuovo amministratore indipendente** direttamente dalla schermata iniziale, ciascuno con il proprio spazio di lavoro (`workspace`) completamente privato e isolato.
- Isolati sul server tutti gli endpoint di gestione utenti (`/api/v1/users*`), configurazione spazio (`/api/v1/workspaces*`) e le room Socket.IO per `workspaceId`: un amministratore non può vedere, modificare o eliminare utenti, configurazioni o sessioni di altri amministratori non condivisi.
- Aggiunti gli endpoint di configurazione spazio (`GET /api/v1/workspaces`, `PATCH /api/v1/workspaces/:workspaceId/config`) con impostazioni di regia (nome spazio, tema predefinito, controllo remoto, Stage View e nota di sessione).
- Implementato il flusso di **condivisione a doppio/multiplo accesso (`POST /api/v1/workspaces/sharing/co-sign`)**:
  - Verifica lato server tramite `scrypt` (`better-auth/crypto`) sia la password dell'amministratore attualmente loggato sia le credenziali (`email` + `password`) di uno o più amministratori partner (supportando 2, 3 o più amministratori).
  - Rifiuta credenziali errate o account non amministratori senza esporre quali email esistono.
  - Solo a verifica riuscita collega gli spazi in un `share_group`, rendendo visibili e modificabili in comune configurazioni, sessioni e utenti.
- Aggiunto `DELETE /api/v1/workspaces/sharing/:groupId` per revocare la condivisione in qualsiasi momento e ripristinare immediatamente l'isolamento privato.

### Interfaccia Web (React + Tailwind + i18n IT/EN)
- Aggiornata la schermata iniziale (`apps/web/src/components/AuthForms.tsx`) con due schede: **Accedi** e **Nuovo amministratore** (con nome spazio opzionale e avviso sull'isolamento privato).
- Aggiunto il pannello `apps/web/src/components/WorkspaceSharingPanel.tsx` per gestire la configurazione dello spazio/sessione e attivare o revocare la condivisione tra 2 o più amministratori tramite verifica congiunta delle credenziali.
- Aggiunto il selettore **Spazio attivo** in `apps/web/src/App.tsx` (visibile quando sono collegati più spazi) e aggiornato `UserManagementPanel.tsx` per operare sullo spazio selezionato.
- Aggiunte tutte le nuove traduzioni in italiano e inglese in `apps/web/src/i18n.ts`.

### Test
- Estesi i test automatici Vitest (`apps/server/src/app.test.ts`) su isolamento tra amministratori A/B/C, blocco cross-workspace su REST e Socket.IO, verifica co-firma a 3 amministratori e revoca della condivisione.
- Aggiornati i test Playwright E2E (`tests/e2e/scaffold.spec.ts`) sul flusso completo di registrazione secondo amministratore isolato e condivisione tramite doppio accesso.

---

## [Passo 2] — Autenticazione, utenti, ruoli e protezione REST/Socket.IO (2026-11-25)

### Database e migrazioni (PostgreSQL + Drizzle ORM)
- Definito lo schema PostgreSQL in `apps/server/src/db/schema.ts` con le tabelle `user`, `session`, `account` e `verification` (compatibili con Better Auth), includendo i campi Cuelia `role` (default `viewer`) e `locale` (default `it`), chiavi esterne con `ON DELETE CASCADE` e indici.
- Generata la prima migrazione SQL Drizzle in `apps/server/drizzle/0000_init_auth.sql` (con metadata in `apps/server/drizzle/meta/`).
- Aggiornato `apps/server/src/db/client.ts` per passare lo schema a Drizzle, gestire gli errori del pool PostgreSQL ed esporre `checkReady()` (`SELECT 1`).
- Aggiunto l'endpoint `GET /health/ready` mantenendo `GET /health/live` indipendente dal database.

### Autenticazione, ruoli e sicurezza (Better Auth + RBAC)
- Aggiunti i contratti condivisi di autenticazione e permessi in `packages/contracts/src/index.ts` per i 4 ruoli di prodotto:
  - `admin` (`users:manage`, `library:write`, `schedule:write`, `live:control`, `display:view`)
  - `operator` (`library:write`, `schedule:write`, `live:control`, `display:view`)
  - `remote` (`live:control`, `display:view`)
  - `viewer` (`display:view`)
- Implementato il modulo backend `apps/server/src/modules/auth/` (`user-repository.ts`, `auth-service.ts`, `auth-plugin.ts`):
  - Integrazione **Better Auth** con adapter Drizzle su PostgreSQL (quando `DATABASE_URL` è configurata) e adapter in-memory per test/sviluppo locale senza DB.
  - Plugin `bearer()` + sessioni cookie `HttpOnly` e controlli origine sulle mutazioni cookie.
  - Registrazione pubblica `/api/auth/sign-up/*` bloccata (`403 SIGNUP_DISABLED`).
  - Flusso **Configurazione iniziale amministratore** (`GET /api/v1/auth/bootstrap-status`, `POST /api/v1/auth/bootstrap`) attivo solo quando il database ha 0 utenti e bloccato automaticamente dopo la creazione del primo amministratore.
  - Endpoint autenticati `GET /api/v1/me` e `PATCH /api/v1/me/preferences` (salvataggio lingua interfaccia per utente, `RF-13`).
  - Endpoint riservati ad `admin` (`GET/POST /api/v1/users`, `PATCH /api/v1/users/:id/role`, `DELETE /api/v1/users/:id`) con protezione contro l'auto-eliminazione e contro la rimozione o il declassamento dell'ultimo amministratore.
- Aggiunto middleware di autenticazione e autorizzazione su **Socket.IO** in `apps/server/src/app.ts`:
  - Le connessioni `director` richiedono sessione autenticata all'handshake (`UNAUTHORIZED` altrimenti).
  - Le connessioni `display` restano in sola lettura (`viewer`).
  - I comandi `live:command` verificano sessione e permesso `live:control` sul server.

### Interfaccia Web (React + Tailwind + i18n IT/EN)
- Aggiunti i form accessibili di **Configurazione iniziale amministratore** e **Login** (`apps/web/src/components/AuthForms.tsx`).
- Aggiunto il pannello amministrativo **Utenti e ruoli** (`apps/web/src/components/UserManagementPanel.tsx`) per creare utenti, cambiare ruoli e rimuovere account con conferma inline.
- Aggiornato `apps/web/src/App.tsx` con sessione attiva, permessi visibili, sincronizzazione della lingua per utente e client API tipizzato (`apps/web/src/lib/auth-api.ts`) con token bearer solo in memoria.
- Estese le traduzioni in italiano e inglese in `apps/web/src/i18n.ts`.

### Configurazione, test e documentazione
- Aggiornato `.env.example` con le variabili segnaposto `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`.
- Aggiornato `apps/server/src/modules/README.md`.
- Estesi i test automatici Vitest (`apps/server/src/app.test.ts`) su bootstrap, login, RBAC, preferenze e autorizzazione Socket.IO.
- Estesi i test Playwright E2E (`tests/e2e/scaffold.spec.ts`) sul flusso completo di configurazione iniziale, creazione operatore e accesso RBAC.

### Note operative per il deploy in produzione (Asus / Komodo)
- Prima o subito dopo il rilascio su produzione con PostgreSQL, eseguire le migrazioni Drizzle (`npm run db:migrate`) contro il database e configurare una variabile `BETTER_AUTH_SECRET` casuale (almeno 32 caratteri) nello stack Komodo.

---

## [Passo 1] — Verifica ambiente e predisposizione database locale (2026-11-25)

- Analizzata l'architettura del repository (`apps/web`, `apps/server`, `packages/contracts`, `docs`, `compose.yaml`, `deploy/`).
- Verificati i controlli di base dello scaffold (`lint`, `typecheck`, `test`, `build`).
- Creato il file template `.env.example` con le variabili segnaposto per PostgreSQL (`POSTGRES_PASSWORD`, `DATABASE_URL`) e configurazione del server locale.
