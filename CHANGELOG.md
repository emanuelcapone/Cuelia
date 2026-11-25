# Changelog — Cuelia

Tutte le modifiche rilevanti al progetto vengono documentate in questo file, passo dopo passo.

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
