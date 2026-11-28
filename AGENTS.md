# Cuelia — Istruzioni per gli agenti

## Prodotto e perimetro
Leggere [la visione prodotto](docs/visione-prodotto.md) prima di intervenire. Rispettare le priorità MVP e aggiornare la documentazione quando cambia il comportamento previsto.

## Stack tecnologico
- **Linguaggio:** TypeScript end-to-end.
- **Frontend:** React + Vite, SPA responsive.
- **UI:** Tailwind CSS + shadcn/ui, con dark mode.
- **Backend:** Node.js + Fastify, API REST e canale realtime Socket.IO.
- **Database:** PostgreSQL per canti, scalette, configurazioni e utenti.
- **ORM:** Drizzle ORM per schema e migrazioni.
- **Realtime:** Socket.IO su WebSocket per sincronizzare regia e display.
- **Rendering:** HTML5, CSS3 e Canvas API.
- **Media storage:** filesystem locale, con astrazione per storage S3-compatible.
- **Autenticazione:** Better Auth, con ruoli e permessi.
- **Multi-monitor:** Window Management API ove supportata, fullscreen e finestre browser indipendenti.
- **Automazione AI:** modulo separato con interfaccia indipendente dal provider STT (Gemini Live, Whisper o modelli locali).
- **Streaming:** OBS Browser Source tramite URL dedicati.
- **Testing:** Vitest per unit/integration test; Playwright per E2E.
- **Observability:** Pino per logging strutturato e health checks.
- **Deployment:** Docker Compose, self-hosted e local-first.
- **CI/CD:** GitHub Actions per test, build e pubblicazione delle immagini Docker.
- **Architettura:** monolite modulare, API-first, senza microservizi nell'MVP.

## Principi di implementazione
- Separare logicamente frontend, backend e renderer delle uscite, mantenendoli distribuibili come un'unica applicazione.
- Garantire regia manuale offline in LAN, senza dipendenze cloud obbligatorie, con più display e un singolo host.
- Conservare l'ultima slide sui display disconnessi e risincronizzare lo stato alla riconnessione.
- Mantenere Preview e Live indipendenti; l'automazione AI non deve bloccare il controllo manuale.
- Prevedere un'alternativa manuale per i browser privi della Window Management API.
- Progettare l'interfaccia multilingua fin dall'MVP: stringhe in risorse di traduzione locali, fallback esplicito e lingua dell'interfaccia separata da quella dei contenuti.
- Validare gli input e autorizzare i comandi sia REST sia realtime; non inserire segreti nel codice o nei log.
- Eseguire i controlli pertinenti alle modifiche e documentarne l'esito; non dichiarare eseguiti test non disponibili.

## API-first — requisito per ogni feature
- Ogni funzionalità applicativa deve poter essere letta e pilotata tramite API REST versionate (`/api/v1`), per integrazioni con sistemi terzi e automatismi, senza aprire la UI o mantenere una connessione Socket.IO.
- Definire contratto, input/output, errori, autenticazione, permessi e ambito workspace prima dell'interfaccia. Condividere i servizi applicativi tra REST e realtime: WebSocket integra notifiche e sincronizzazione, non può essere l'unico modo di eseguire un'operazione.
- Una feature non è completa senza copertura REST, test HTTP di successo/errore e autorizzazione, e aggiornamento della [guida API](docs/api.md). Nella PR indicare endpoint e gap colmati; controllare anche le funzioni esistenti toccate dalla modifica.
- Documentare concorrenza, versioni e retry per i comandi con effetti collaterali; non duplicare logica di dominio nel frontend o creare scorciatoie che aggirino RBAC e isolamento dei workspace.
- Le capacità del dispositivo (microfono, registrazione locale, fullscreen, posizionamento finestre) richiedono consenso e supporto del browser: documentare questo confine e gli eventuali gap. Una nuova funzione di orchestrazione remota del dispositivo deve includere un contratto REST e un client autorizzato; non dichiararla disponibile finché non implementata.

## Flusso di sviluppo
1. Leggere questa guida, la visione prodotto e [la guida operativa](docs/sviluppo.md). Verificare lo stato del repository prima di modificare file.
2. Partire da `main` aggiornato e lavorare su `feature/<nome>`; usare `fix/<nome>` o `chore/<nome>` per correzioni e manutenzione. Integrare tramite PR verso `main`.
3. Limitare ogni PR a un risultato verificabile. Aggiungere traduzioni italiano/inglese, migrazioni e documentazione quando pertinenti; mantenere il lockfile aggiornato se cambiano le dipendenze.
4. Eseguire i controlli pertinenti prima del push; per modifiche applicative usare i comandi sotto. Per sole modifiche documentali verificare link, percorsi e coerenza con script e workflow.
5. Nella PR descrivere comportamento, requisito RF/RNF pertinente, verifiche e impatti operativi. Correggere i fallimenti della CI prima dell'integrazione.
6. Dopo il merge verificare la CI di `main`. Un merge non pubblica immagini e non avvia deploy.

Prerequisiti: Node.js 24 e npm. `npm ci` installa le versioni del lockfile; `npm run dev` avvia web e server. Per PostgreSQL locale seguire docs/sviluppo.md.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

La build precede gli E2E perché Playwright avvia il server di produzione con `npm start`.
La CI (`.github/workflows/ci.yml`) parte su push a `main`, `feature/**`, `fix/**`, `chore/**` e su PR verso `main`; esegue anche build e smoke test Docker senza push al registry.
I check sono `Quality checks` e `Container smoke test`. Le protezioni di branch sono configurazioni GitHub: non presumere che siano attive.

## Flusso di rilascio
1. Scegliere una versione non ancora usata nel formato `vMAJOR.MINOR.PATCH` oppure `vMAJOR.MINOR.PATCH-rc.N`.
2. Integrare le modifiche in `main`, verificare la CI e creare il tag sul commit da rilasciare. Controllare i tag remoti prima di procedere.
3. Fare push del tag: `.github/workflows/release.yml` verifica formato e appartenenza del commit alla storia di `main`, ripete la CI e pubblica solo se tutti i controlli passano.
4. Verificare che `Publish container` completi anche il job `Deploy Cuelia on Asus`: dopo il push GHCR, il webhook dedicato attiva Komodo e il job attende tag e deploymentId del proprio run su /api/v1/info e il controllo /health/ready con database=ready. Riportare versione, link al run ed esito.
5. Se fallisce, leggere i log e correggere su un nuovo branch. Non spostare o sovrascrivere tag di release già pubblicati; usare una nuova versione quando cambia il codice.

```sh
git switch main
git pull --ff-only
git fetch --tags
# Esempio: usare v0.1.1 solo se non è già presente.
git tag v0.1.1
git push origin v0.1.1
```

La versione dell'immagine deriva dal tag Git, non dal campo version di package.json.
Il workflow usa `GITHUB_TOKEN` con `packages: write`; non aggiungere PAT o credenziali al repository.
Non viene pubblicato il tag Docker `latest`; il deploy usa una versione esplicita e viene eseguito dal job successivo alla pubblicazione. La creazione di una GitHub Release è facoltativa: per la pipeline basta il push del tag.

## Deploy su Asus
Seguire [la guida Komodo](docs/deploy-komodo.md). Il webhook cuelia-release-deploy può aggiornare solo lo stack Cuelia; mantenere le credenziali amministrative fuori da GitHub e dal codice. Conservare variabili private e volumi. Il tunnel esistente inoltra cuelia.chiesasiloe.it a 127.0.0.1:8005. Mantenere allineati deploy/compose.komodo.yaml e deploy/komodo-action.js con le copie operative in Komodo.

## Migrazioni del database
- Ogni modifica persistente allo schema richiede una migrazione Drizzle generata durante lo sviluppo, revisionata e committata con SQL, journal e snapshot. Non modificare migrazioni già rilasciate né usare `drizzle-kit push` come procedura di deploy.
- Usare `npm run db:generate` per generare e `npm run db:migrate` per applicare in sviluppo. In produzione usare `npm run db:migrate:deploy` nell'immagine della stessa release dell'app, senza dipendere da drizzle-kit/tsx.
- Conservare `apps/server/drizzle` nell'immagine finale. File o journal mancanti, bundle vuoto ed errori SQL devono produrre un errore bloccante; non introdurre salti silenziosi.
- In Compose mantenere l'ordine db healthy → migrate completato con successo → app. Disabilitare le migrazioni nell'app di produzione con `CUELIA_AUTO_MIGRATE=false`; il runner usa un advisory lock PostgreSQL per serializzare esecuzioni concorrenti.
- Per cambi a schema, migrazioni, immagine o orchestrazione verificare l'immagine finale su PostgreSQL vuoto, avanzamento da migrazioni precedenti con dati conservati, riapplicazione, concorrenza e blocco dell'app su errore. Il job Container smoke test esegue questi controlli.
- Prima del rilascio verificare backup ripristinabile e compatibilità con la versione precedente. Il rollback di un'immagine non annulla lo schema; non automatizzare downgrade SQL o adozione di tabelle prive di storico Drizzle. Preferire migrazioni additive e separare rimozioni incompatibili in rilasci successivi.

## Documentazione tecnica e d'uso
- Ogni PR deve mantenere allineati codice, configurazione e documentazione. Aggiornare nello stesso cambiamento ciò che è interessato, senza rimandarlo a un'attività futura.
- Per sviluppo e operazioni aggiornare README, docs/sviluppo.md, docs/deploy-komodo.md, esempi di configurazione e queste istruzioni quando cambiano comandi, dipendenze, schema, API, deploy o procedure di recupero.
- Per l'uso del prodotto aggiornare docs/uso.md quando cambiano schermate, percorsi, permessi, flussi o limiti visibili agli utenti. Mantenere nomi e passaggi coerenti con l'interfaccia italiana e inglese.
- Aggiornare la visione prodotto se cambia il perimetro/requisito e CHANGELOG.md per modifiche rilevanti. Distinguere funzionalità implementate, obiettivi e limitazioni: non presentare una funzionalità prevista come disponibile.
- Verificare link, percorsi, comandi ed esempi; nella PR indicare le pagine aggiornate oppure perché non serve modificarle. La documentazione d'uso non sostituisce il backup completo di PostgreSQL e media.
