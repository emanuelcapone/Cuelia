# Deploy su Asus con Komodo

Cuelia è pubblicato su https://cuelia.chiesasiloe.it tramite il tunnel Cloudflare esistente su Asus.

## Risorse
- Stack Komodo: [cuelia](https://komodo.nickmalik.dev/stacks/6b0570917a62df59034fff8d).
- Action: [cuelia-release-deploy](https://komodo.nickmalik.dev/actions/6b0573037a62df59034fffea).
- Compose di riferimento: [deploy/compose.komodo.yaml](../deploy/compose.komodo.yaml).
- Script dell'action: [deploy/komodo-action.js](../deploy/komodo-action.js).
- Ingress nello stack cloudflare-tunnel: cuelia.chiesasiloe.it → http://127.0.0.1:8005.
- PostgreSQL e media usano volumi dello stack; il database non pubblica porte.

Compose e script sono conservati nel repository come riferimento: le copie operative sono configurate in Komodo. Quando cambiano questi file, aggiornare anche le risorse corrispondenti prima della release.

## Rilascio
1. Integrare la PR in main con CI verde.
2. Creare un tag versione non ancora usato, per esempio v0.1.1.
3. Il workflow Publish container valida il tag, esegue la CI e pubblica l'immagine su GHCR.
4. Il job Deploy Cuelia on Asus invia una richiesta firmata HMAC al webhook dedicato.
5. L'action accetta solo il repository ChiesaSiloe/Cuelia e l'immagine Cuelia con tag versione valido; aggiorna CUELIA_TAG e CUELIA_DEPLOYMENT, preservando le altre variabili, quindi distribuisce tramite Komodo.
6. Il job attende che /api/v1/info riporti il tag e l'identificativo del proprio run e che /health/ready risponda con database=ready. Un webhook accettato non basta a considerare concluso il deploy.

Il deploy usa la credenziale GHCR già configurata in Komodo. Il secret GitHub Actions KOMODO_CUELIA_WEBHOOK_SECRET deve contenere la chiave HMAC della sola action Cuelia; non usare le credenziali amministrative di Komodo.

I deploy GitHub sono serializzati dal gruppo di concorrenza cuelia-production; anche il listener Komodo accoda le richieste della stessa action. Evitare di rilasciare versioni diverse contemporaneamente se serve un ordine preciso.

## Operazioni manuali e ripristino
Sul server, km è già configurato. Per ridistribuire la versione selezionata:

```sh
km deploy stack cuelia
```

Confermare l'esecuzione quando richiesto. Per un rollback cambiare CUELIA_TAG nell'ambiente dello stack alla versione precedente, poi ridistribuire e verificare health check e immagine del container. Conservare POSTGRES_PASSWORD e i volumi: non distruggere lo stack per aggiornare l'applicazione.

Se DeployStack fallisce, l'action ripristina la selezione del tag precedente ma non lo ridistribuisce automaticamente: una migrazione può avere cambiato lo schema. Controllare i log di migrate, lo storico Drizzle e la compatibilità prima di un retry o rollback manuale. Il rollback dell'immagine non annulla le modifiche al database.

## Diagnostica
- Il job si ferma prima del webhook: controllare CI, push GHCR e presenza del secret.
- Webhook 401: verificare la corrispondenza delle chiavi HMAC, senza stamparle nei log.
- Timeout in attesa della versione: controllare i log dell'action e dello stack in Komodo.
- App sana in localhost ma errore pubblico: controllare ingress e connettività del tunnel.
- Le migrazioni PostgreSQL sono eseguite dal servizio one-shot migrate prima dell'avvio dell'applicazione; consultare la procedura sotto.
- Configurare nello stack Komodo la variabile `BETTER_AUTH_SECRET` (una stringa casuale di almeno 32 caratteri) e mantenere allineato `deploy/compose.komodo.yaml` con il compose operativo in Komodo affinché le sessioni di accesso restino valide anche dopo i riavvii del container.


## Migrazioni prima dell'applicazione

Lo stack aggiornato deve usare lo stesso tag per app e migrate. Sequenza: db healthy → migrate exit 0 → app → readiness PostgreSQL. `migrate` usa il runner compilato `npm run db:migrate:deploy` e non richiede dipendenze di sviluppo. Le migrazioni SQL e il journal sono inclusi nell'immagine.

- Impostare `CUELIA_AUTO_MIGRATE=false` nell'app e mantenere `depends_on.migrate.condition=service_completed_successfully`.
- Inserire solo `migrate` negli Ignore Services di Komodo, perché l'uscita 0 è prevista; mantenere il vincolo Compose e il controllo degli errori del deploy. Non ignorare app o db.
- Usare `/health/ready` anche nel Post Deploy di Komodo e nel controllo pubblico; richiedere `database=ready`.
- CUELIA_DEPLOYMENT sul servizio migrate cambia per ogni run GitHub, così anche un retry dello stesso tag ricrea il servizio.
- Bundle SQL/journal mancanti, DB non raggiungibile o SQL non valido devono bloccare il rilascio. Leggere i log senza stampare variabili private.

### Prima attivazione della nuova configurazione

Non applicare il nuovo comando a una vecchia immagine che non lo contiene. Preparare prima la PR e l'immagine della nuova release; allineare Compose, action, Ignore Services e Post Deploy in Komodo insieme all'attivazione di quella release. Non ridistribuire lo stack con il vecchio tag durante il passaggio. Le modifiche in Git da sole non aggiornano le copie UI Defined di Komodo.

Prima di migrare un DB esistente verificare backup ripristinabile di PostgreSQL e volume media e controllare la presenza della storia `drizzle.__drizzle_migrations`. Se le tabelle esistono senza una storia coerente, fermarsi e valutare una baseline verificata: non saltare migrazioni né inserire record di storico fittizi per forzare il deploy.

Il backup JSON dalla UI copre canti, scalette e temi: non sostituisce il backup completo del DB, degli utenti e dei file media. Privilegiare modifiche additive compatibili con la versione in esecuzione; le rimozioni incompatibili richiedono un rilascio separato. Non eseguire downgrade SQL automaticamente.
