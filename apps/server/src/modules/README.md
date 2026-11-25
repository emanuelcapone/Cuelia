# Moduli backend

Moduli Fastify del monolite Cuelia:

- **`auth`** (implementato): Better Auth + Drizzle ORM (`user`, `session`, `account`, `verification`, `workspace`, `share_group`, `share_group_member`), configurazione iniziale amministratore, multi-amministratore isolato con condivisione a doppio accesso, gestione utenti e ruoli (`admin`, `operator`, `remote`, `viewer`), preferenza lingua per utente e guardie REST/Socket.IO.
- **`songs`** (implementato, `RF-01`): libreria dei canti isolata per workspace (`song`), sezioni strutturate, ordine di esecuzione predefinito, ricerca Unicode su titolo/testo/autore/tag, duplicazione, archiviazione, controllo concorrenza ottimistica (`version`) e importazione OpenLyrics XML, ChordPro e JSON.
- Prossimi moduli da aggiungere: `schedules`, `live`, `displays`, `themes`, `bible` e `media`.

Ogni modulo possiede routes, service e repository quando necessari e viene registrato in `app.ts`.
