# API REST e integrazioni

Le API operano nella stessa applicazione, anche in LAN senza cloud obbligatorio. Prefisso: `/api/v1`. Ogni feature applicativa deve avere un accesso REST documentato e testato; Socket.IO trasporta aggiornamenti realtime e offre un ingresso alternativo agli stessi comandi live. Non è necessario aprire la regia o collegare un client Socket.IO per usare le API.

## Autenticazione e autorizzazione

Usare un utente dedicato con il ruolo minimo necessario. Login: `POST /api/v1/auth/sign-in`, JSON `{ "identifier": "nomeutente-o-email", "password": "..." }`. La risposta include `token` e `user`; inviare `Authorization: Bearer <token>` nelle richieste successive. Si tratta di una sessione con scadenza, non di una API key permanente: gestire `401` rifacendo il login. Non salvare token/password nel repository o nei log. L'accesso iniziale e la creazione degli utenti seguono i percorsi documentati nella [guida d'uso](uso.md).

I comandi live richiedono `live:control` (admin, operator e remote; viewer escluso). `workspaceId` è opzionale: se assente viene usato lo spazio dell'utente. Deve sempre appartenere agli spazi accessibili; le condivisioni revocate sono verificate a ogni comando. Un utente remote può controllare solo spazi che consentono il controllo remoto. Il ruolo e l'isolamento non cambiano scegliendo HTTP invece di WebSocket.

## Regia senza interfaccia

- `GET /api/v1/live/state?workspaceId=<id>` restituisce `{ state, displays }`.
- `GET /api/v1/live/launch-links?workspaceId=<id>&baseUrl=<url>` restituisce `{ workspaceId, baseUrl, isLoopbackRequest, detectedLanUrls, links }` con i collegamenti e i QR Code SVG per `remote`, `main`, `stage`, `obs` e `lyrics`. Se la richiesta arriva su `localhost`/`127.0.0.1` e non viene passato `baseUrl`, propone automaticamente il primo IP LAN rilevato.
- `GET /api/v1/live/qr?target=<remote|main|stage|obs|lyrics>&workspaceId=<id>&baseUrl=<url>&format=<svg|png|json>` genera il QR Code per la singola destinazione (`svg` di default, `png` oppure `json` con `{ workspaceId, target, path, url, qrSvg }`). Restituisce `400` (`INVALID_QR_TARGET`, `INVALID_QR_FORMAT`, `INVALID_BASE_URL`), `401` se non autenticato o `403` (`FORBIDDEN_WORKSPACE`).
- `POST /api/v1/live/commands` riceve `LiveCommandPayload` e restituisce `LiveCommandAck` (tipi in `packages/contracts/src/index.ts`): `{ ok: true, role, state, displays }`, oppure `{ ok: false, error, role? }`.
- `POST /api/v1/live/preview`, JSON `{ "item": <ScheduleItem> }`, restituisce `{ slides }` senza modificare lo stato Live. Usa la stessa sanitizzazione e generazione di `go_live`.
- `POST /api/v1/translations/draft`, JSON `{ "text": "...", "targetLanguage": "en" }`, restituisce `{ text, targetLanguage }`. Richiede autenticazione; ammette `it`/`en` e massimo 32.000 caratteri. È la bozza deterministica offline del client, da revisionare e salvare tramite le API dei contenuti; non è un servizio di traduzione generale.

Esempi con `CUELIA_URL` impostato al proprio server e `CUELIA_TOKEN` ottenuto dal login:

```sh
curl --fail-with-body "$CUELIA_URL/api/v1/live/state" \
  -H "Authorization: Bearer $CUELIA_TOKEN"

curl --fail-with-body "$CUELIA_URL/api/v1/live/commands" \
  -H "Authorization: Bearer $CUELIA_TOKEN" -H 'Content-Type: application/json' \
  -d '{"action":"set_mode","outputMode":"black"}'

curl --fail-with-body "$CUELIA_URL/api/v1/live/commands" \
  -H "Authorization: Bearer $CUELIA_TOKEN" -H 'Content-Type: application/json' \
  -d '{"action":"go_live","item":{"id":"welcome","kind":"custom_text","title":"Benvenuti","customBody":"Iniziamo tra poco"}}'
```

Per una scaletta esistente: leggerla con `GET /api/v1/schedules/:id`, scegliere un elemento da `schedule.items` e inviarlo come `item` con `scheduleId` e `scheduleTitle`. `go_live` genera le slide e riporta l'uscita in modalità normale (se `item.kind === 'countdown'`, avvia e proietta anche il timer configurato in `item.countdownConfig`).

Tutti gli action seguenti sono disponibili in `POST /api/v1/live/commands`; aggiungere `workspaceId` per uno spazio condiviso:

| Action | Campi principali |
| --- | --- |
| `go_live` | `item` (ScheduleItem), `scheduleId?`, `scheduleTitle?`, `slideIndex?` |
| `next`, `prev` | Nessuno |
| `goto` | `slideIndex` intero >= 0 (limitato all'ultima slide) |
| `set_mode` | `outputMode`: `normal`, `black`, `clear`, `logo` |
| `set_theme` | `themeId`: ID del tema nello spazio oppure null |
| `set_background_video` | `backgroundVideoUrl`: URL media locale oppure null |
| `set_logo_image` | `logoImageUrl`: URL media locale dell'immagine logo oppure null |
| `control_video` | `videoControl`: vedere `VideoControlAction` nei contratti |
| `set_countdown` | `countdown`: `command?`, `durationSeconds?`, `label?`, `showOnMain?`, `showOnStage?`, `position?`, `size?`, `format?`, `style?` |
| `set_announcement` | `announcement`: `{ text, active?, style?, position? }` oppure null |
| `set_automation` | `automation`: `{ mode?, provider?, language?, confidenceThreshold?, allowSectionJumps? }` |
| `ingest_transcript` | `transcript`: testo oppure `{ text, final?, provider? }` |
| `set_subtitles` | `showSubtitles`: boolean (ometterlo commuta il valore) |
| `set_stage_message` | `stageMessage`: testo, vuoto per cancellare |
| `clear_live` | Nessuno (non cancella tema, countdown o annuncio) |
| `assign_display_profile` | `displayId`, `profile`: `main`, `stage`, `obs`, `lyrics` |

La risposta conferma lo stato del server, non l'avvenuto rendering fisico su un monitor. Le uscite devono essere connesse e vengono aggiornate tramite Socket.IO; gli URL manuali sono nella guida d'uso. La lista `displays` contiene i dispositivi attualmente connessi; l'assegnazione di un profilo non apre nuove finestre.

Come nel canale realtime, il salvataggio dello stato live è tentato prima del broadcast; un errore transitorio di persistenza non interrompe la proiezione. Una risposta positiva non certifica quindi il salvataggio durevole. L'assegnazione display riguarda la connessione corrente.

## Errori e retry

Per i comandi live: `400` input/comando non valido o automazione disabilitata; `401` sessione assente/scaduta; `403` permesso, workspace o controllo remoto negato; `404` tema o display inesistente. Leggere sempre il campo `error`, anche nelle risposte non 2xx. Gli endpoint automazione esistenti mantengono il codice legacy `WORKSPACE_FORBIDDEN`; i comandi live usano `FORBIDDEN_WORKSPACE`.

I comandi non hanno chiavi di idempotenza. Dopo un timeout leggere lo stato prima di ritentare: `next`, `prev`, i toggle video e `set_subtitles` senza valore possono produrre un secondo effetto. Preferire un valore esplicito (`goto`, `set_mode`, `showSubtitles`) e serializzare i comandi di un'integrazione; non è prevista una transazione tra più chiamate. I contenuti persistenti usano i propri controlli di versione: gestire i conflitti senza sovrascrivere alla cieca.

## Mappa di copertura

| Funzione | Ingresso REST |
| --- | --- |
| Sessione, utenti, ruoli, preferenze | `/auth/sign-in`, `/me`, `/me/preferences`, `/users` e relative operazioni |
| Spazi, configurazione, condivisioni | `/workspaces`, `/workspaces/:workspaceId/config`, `/workspaces/sharing` |
| Canti, import, stile/video, duplicazione, archivio | `/songs` (incl. `themeId`, `backgroundVideoId`, `backgroundVideoUrl`, `layout`), `/songs/import`, `/songs/import-batch`, `/songs/:id/duplicate`, `/songs/:id/archive` |
| Scalette e relativo ordine/elementi | `/schedules`, PATCH `/schedules/:id`, duplicazione e archivio |
| Temi e tema predefinito | `/themes`, `/themes/:id`, `/themes/:id/default` |
| Media e file | `/media`, `/media/:id`, `/media/:id/file` |
| Bibbia, ricerca, passi e import | `/bible/translations`, `PATCH /bible/translations/:id` e sottorisorse `books`, `passage`, `search`, `import` |
| Backup/restore logico dello spazio | `/workspaces/:id/backup`, `/workspaces/:id/backup/restore` (non sostituisce il backup PostgreSQL/media) |
| Regia, video, annunci, countdown, sottotitoli, profili display | `/live/state`, `/live/commands`, `/live/launch-links`, `/live/qr` |
| Anteprima e bozza traduzione | `/live/preview`, `/translations/draft` |
| Configurazione STT e testo trascritto da sistemi terzi | `/automation/config`, `/automation/transcript` oppure i corrispondenti comandi live |

La tabella individua le famiglie; metodi, payload e permessi CRUD esistenti sono definiti nei rispettivi `*-plugin.ts` e nei contratti condivisi. Non è ancora disponibile una specifica OpenAPI completa generata.

## Limiti del dispositivo e sviluppi futuri

Fullscreen, scelta del monitor/apertura finestre, microfono STT, registrazione audio e download locale richiedono un browser attivo, capacità hardware e consenso dell'utente. Attualmente non esiste un agente di dispositivo comandabile via REST per queste operazioni. Anche preferenze locali del renderer (zoom/tema personale Mobile Lyrics) restano nel browser. Non presentarle come automatizzabili da remoto: per aggiungere tale capacità occorrono un protocollo esplicito verso il dispositivo e riscontri di esecuzione, rispettando i permessi browser.

Le future feature applicative devono nascere con contratto REST e test senza UI. Il controllo di hardware/browser va progettato con un client esplicito e limiti documentati, senza promettere che una chiamata al server possa concedere permessi sul dispositivo.
