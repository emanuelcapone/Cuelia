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
