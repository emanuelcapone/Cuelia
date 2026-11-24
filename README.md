# Cuelia

Scaffold TypeScript per una regia multimediale web, local-first e multilingua.
Questo repository contiene la struttura e la pipeline, non le funzionalità del prodotto.

## Avvio sviluppo

Prerequisiti: Node.js 24, npm e Docker Compose per PostgreSQL.

```sh
cp .env.example .env
# Aggiungere POSTGRES_PASSWORD alla .env e aggiornare DATABASE_URL con la stessa password.
npm ci
docker compose up -d db
npm run dev
```

Regia: http://localhost:5173 · Display: /display/main e /display/stage.
API: http://localhost:3000/api/v1/info · Liveness: /health/live.
Vite inoltra API e Socket.IO al backend; gli asset e le traduzioni sono locali.

## Struttura

| Percorso | Responsabilità |
| --- | --- |
| apps/web/src | SPA, traduzioni, componenti UI e renderer delle uscite |
| apps/server/src | Fastify, health check, realtime e moduli backend |
| apps/server/src/db | Factory Drizzle/PostgreSQL e schema da definire |
| packages/contracts/src | Tipi e interfacce condivise, STT e storage |
| tests/e2e | Smoke test di navigazione e lingua |
| docs | Visione prodotto e guida per lo sviluppo |

## Controlli

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm start` serve il build di produzione (API, SPA e renderer sullo stesso host).
Per schema e migrazioni: `npm run db:generate` e `npm run db:migrate`, con DATABASE_URL nella .env o nell'ambiente.
Lo schema è vuoto: non sono necessarie migrazioni nello scaffold.

## Container

```sh
# Impostare POSTGRES_PASSWORD in .env prima dell'avvio.
docker compose up --build -d
```

App su http://localhost:3000, PostgreSQL e media in volumi persistenti. Il DB non espone porte: per sviluppo locale aggiungere un override Compose con `127.0.0.1:5432:5432` (vedi docs/sviluppo.md).
L'autenticazione e le funzionalità live sono ancora da sviluppare; il binding predefinito è localhost.
Liveness non verifica PostgreSQL. Nessuna dipendenza esterna è necessaria a runtime per la pagina iniziale.

## Branch e release

- Sviluppare su `feature/<nome>` (oppure `fix/` e `chore/`), poi aprire PR verso `main`.
- La CI esegue lint, typecheck, test, build, E2E e smoke test Docker senza pubblicare immagini.
- Dopo integrazione in `main`, creare un tag `vMAJOR.MINOR.PATCH` (es. `v0.1.0`) o `v0.1.0-rc.1`.
- Il tag deve riferirsi a un commit presente in `main`. La pipeline ripete i controlli e pubblica `ghcr.io/chiesasiloe/cuelia:<tag>` e un tag SHA.
- Non viene creato `latest`: il deploy usa una versione esplicita. La pipeline non esegue deploy su un server.

```sh
git switch main
git pull --ff-only
git tag v0.1.0
git push origin v0.1.0
# Sull'host, dopo autenticazione GHCR se il package è privato:
CUELIA_IMAGE=ghcr.io/chiesasiloe/cuelia:v0.1.0 docker compose pull app
CUELIA_IMAGE=ghcr.io/chiesasiloe/cuelia:v0.1.0 docker compose up -d --no-build app
```

La pubblicazione usa GITHUB_TOKEN con packages:write, senza PAT salvati nel repository.
Eventuali policy dell'organizzazione devono consentire GitHub Actions e la creazione dei package GHCR.
La protezione di main non è configurata dallo scaffold: richiedere PR e i check `Quality checks` e `Container smoke test` nelle impostazioni del repository.

Leggere [AGENTS.md](AGENTS.md), [visione prodotto](docs/visione-prodotto.md) e [guida sviluppo](docs/sviluppo.md).
