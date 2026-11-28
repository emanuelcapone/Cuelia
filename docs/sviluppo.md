# Guida per lo sviluppo

## Stato e struttura

Il codice include autenticazione e ruoli, spazi di lavoro, canti, scalette, temi, Bibbia, media, regia e display realtime, controllo remoto e backup applicativo. I requisiti restano in [visione prodotto](visione-prodotto.md); le operazioni utente sono in [guida d'uso](uso.md). Verificare il comportamento della release in uso prima di assumere disponibili tutte le evoluzioni previste.

- `apps/web/src`: React, interfaccia e renderer.
- `apps/server/src`: API, autorizzazioni, servizi e repository.
- `apps/server/src/db/schema.ts`: schema Drizzle.
- `apps/server/drizzle`: migrazioni SQL e metadati versionati.
- `packages/contracts/src`: contratti condivisi.

## Avvio locale con dati persistenti

Prerequisiti: Node.js 24, npm e Docker Compose.

```sh
npm ci
cp .env.example .env
```

Impostare nella `.env` POSTGRES_PASSWORD, aggiornare DATABASE_URL con la stessa password e scegliere BETTER_AUTH_SECRET stabile di almeno 32 caratteri. Per il frontend di sviluppo usare BETTER_AUTH_URL=http://localhost:5173.

Creare `compose.dev.yaml` locale (ignorato da Git):

```yaml
services:
  db:
    ports:
      - "127.0.0.1:5432:5432"
```

```sh
docker compose -f compose.yaml -f compose.dev.yaml up -d db
npm run db:migrate
npm run dev
```

Vite usa http://localhost:5173 e inoltra API/Socket.IO al server su porta 3000. DATABASE_URL punta a localhost per Node locale e al servizio `db` nei container. Senza DATABASE_URL il server usa archivi in memoria, utili per test e prove: non sono persistenti. Con DATABASE_URL, l'avvio locale applica per default le migrazioni; `CUELIA_AUTO_MIGRATE=false` delega la gestione a un runner separato.

## Modificare lo schema

1. Modificare `schema.ts` e generare SQL/metadati con `npm run db:generate`.
2. Revisionare SQL e impatto sui dati. Non rigenerare o riscrivere la storia già rilasciata.
3. Applicare con `npm run db:migrate` su un DB di sviluppo e verificare dati esistenti.
4. Committare schema, SQL, journal e snapshot insieme alla funzionalità.

Il runner applica solo migrazioni pendenti tramite Drizzle e serializza le esecuzioni con un advisory lock PostgreSQL. Non genera SQL in produzione. La mancanza del bundle o un errore sono bloccanti. La cancellazione della cartella non è un modo per disabilitare le migrazioni.

## Build e container

```sh
npm run build
npm start
# Configurazione .env come sopra
# Per il container app impostare BETTER_AUTH_URL all'URL servito (es. http://localhost:3000).
docker compose up --build -d
```

L'immagine finale contiene solo dipendenze runtime, build e migrazioni. `npm run db:migrate:deploy` esegue il runner compilato. Compose usa la stessa immagine per `migrate` e `app`; attende PostgreSQL healthy, poi il completamento di `migrate`, quindi avvia l'app con migrazioni automatiche disabilitate. Media e DB restano in volumi persistenti.

Per usare un'immagine già pubblicata, impostare CUELIA_IMAGE=ghcr.io/chiesasiloe/cuelia:<tag> nell'ambiente, scaricare entrambi i servizi app e migrate e avviare lo stack con `--no-build`. Non eseguire `down -v` su dati da conservare.

## Verifica

Eseguire i controlli di [AGENTS.md](../AGENTS.md). La CI costruisce e prova l'immagine reale con PostgreSQL: DB vuoto, prefisso precedente delle migrazioni, dati preservati, riapplicazione, concorrenza, errore SQL e blocco dell'app su bundle mancante. `bash scripts/test-container-migrations.sh` riproduce questi test dopo `docker build -t cuelia:ci .`: usa solo progetti/volumi CI temporanei.

`/health/live` verifica il processo; `/health/ready` verifica l'accesso al database (503 se indisponibile). Nei deploy persistenti richiedere anche `database=ready`, non `database=memory`.

## UI, adapter e documentazione

Usare le risorse italiano/inglese in i18n.ts. Tenere i componenti shadcn in `apps/web/src/components/ui` e gli adapter storage/STT dietro i contratti condivisi. Le API monitor avanzate restano opzionali; mantenere URL display apribili manualmente.

Aggiornare nello stesso PR documentazione di sviluppo, [guida d'uso](uso.md), deploy e changelog quando coinvolti. Per rilascio, backup e recupero su Asus consultare [la guida Komodo](deploy-komodo.md).

## Contratti REST e servizi condivisi

Ogni feature deve essere pilotabile via REST; seguire il requisito API-first in AGENTS.md e aggiornare [la guida API](api.md). I comandi della regia transitano da `live-command-service.ts`: autorizzazione, workspace, temi, esecuzione, salvataggio e broadcast sono condivisi da REST, Socket.IO e dagli endpoint automazione. Aggiungere lì le regole comuni, evitando implementazioni parallele nei trasporti. I test `live-rest.test.ts` verificano controllo senza UI, persistenza, propagazione ai display e accessi negati. Preview e traduzioni sono trasformazioni senza effetti sul Live.
