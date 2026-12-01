# Usare Cuelia

Questa guida descrive i flussi presenti nel codice. Le etichette tra parentesi sono quelle dell'interfaccia inglese; le funzioni visibili dipendono dal ruolo e dallo spazio selezionato. Per installazione e aggiornamenti leggere [sviluppo](sviluppo.md) e [deploy](deploy-komodo.md).

## Accedere e scegliere lo spazio

1. Aprire Cuelia nel browser e scegliere lingua e tema.
2. Alla prima configurazione creare l'amministratore indicando nome, username o email, password e nome dello spazio. Per accedere successivamente usare username o email e password.
3. La registrazione di un nuovo amministratore crea uno spazio privato distinto: non permette di entrare automaticamente nello spazio di un'altra squadra. Per aggiungere operatori a uno spazio esistente usare la gestione utenti dell'amministratore.
4. Se si dispone di più spazi, selezionare quello dell'evento prima di modificare contenuti o controllare le uscite.

| Ruolo | Operazioni principali |
| --- | --- |
| Amministratore (Admin) | Utenti, contenuti, scalette, regia e configurazione dello spazio |
| Operatore (Operator) | Contenuti, scalette e controllo della proiezione |
| Remoto (Remote) | Controllo della proiezione con i permessi assegnati |
| Visualizzatore (Viewer) | Consultazione e visualizzazione, senza comandi live |

In **Spazio e sicurezza (Workspace & security)** l'amministratore gestisce utenti, ruoli e impostazioni. Le operazioni di condivisione tra spazi richiedono il flusso di conferma previsto nell'interfaccia.

## Preparare l'evento

1. In **Libreria canti (Song library)** creare o importare i canti. Verificare titolo, sezioni, testo, lingua e ordine di esecuzione; controllare l'anteprima dopo le modifiche.
2. In **Media** caricare immagini, video, PDF o presentazioni PowerPoint (`.ppt`, `.pptx`, `.pps`, `.ppsx`, `.odp`) e verificarne il risultato (è possibile caricare file anche direttamente dalla tab **Media** nella **Regia live**).
3. In **Temi (Themes)** preparare font, colori, sfondi e impaginazione.
4. In **Bibbia (Bible)** importare una o più traduzioni (JSON, Zefania XML o OSIS XML), rinominarle se necessario e impostare l'eventuale versione favorita (`★`). Durante la proiezione è possibile cambiare traduzione direttamente da Preview o Live.
5. In **Scalette e slide (Schedules & slides)** creare la scaletta dell'evento, aggiungere gli elementi, riordinarli e salvarla. Verificare l'impaginazione e i contenuti prima del live.

## Collegare i display

Aprire le uscite dai pulsanti della **Regia live (Live control)**: gli URL includono lo spazio selezionato. Usare questi link anche quando si apre il display su un dispositivo diverso.

| Uscita | Percorso | Destinazione |
| --- | --- | --- |
| Principale | `/display/main?workspace=<id>` | Proiettore/schermo sala |
| Palco | `/display/stage?workspace=<id>` | Monitor dei musicisti |
| OBS | `/display/obs?workspace=<id>` | Browser Source nella composizione video |
| Mobile Lyrics | `/display/lyrics?workspace=<id>` | Smartphone/tablet del pubblico, in sola lettura |

Posizionare la finestra sul monitor desiderato e attivare lo schermo intero. La gestione automatica dei monitor dipende dal browser: i link restano utilizzabili con posizionamento manuale. Verificare dalla regia i display collegati e il profilo assegnato.

Per aprire **Telecomando** o uno dei monitor direttamente da telefono o iPad, usare il pulsante **QR Code (Telefono / iPad)** nella sezione display della **Regia live** (oppure **QR Code** nell'intestazione del **Telecomando**): se la regia è aperta su `localhost`, è possibile selezionare uno degli indirizzi IP LAN rilevati o inserire l'URL raggiungibile in rete prima di inquadrare il codice.

## Gestire la proiezione

1. All'accesso, la schermata iniziale è **Regia live (Live control)** con vista a tre colonne: a sinistra la **Scaletta del culto** e la libreria rapida (**Canti**, **Bibbia**, **Media**), al centro **Preview** (elenco slide sopra e anteprima 16:9 sotto) e a destra **Live** (elenco slide, controlli modalità e monitor 16:9). Digitando nei campi di ricerca della libreria rapida si apre il menu a tendina per selezionare rapidamente canti, libri e capitoli della Bibbia o file media.
2. Dalla libreria rapida in basso è possibile caricare in Preview, aggiungere (`+`) oppure **trascinare direttamente nella scaletta** canti, passi biblici e media; nella scaletta è inoltre possibile **riordinare gli elementi** trascinandoli (`⋮⋮`) o tramite i pulsanti `↑` / `↓`. Se nessuna scaletta è selezionata, l'aggiunta o il rilascio crea automaticamente una nuova scaletta. È inoltre possibile creare (`+ Nuova`) o rimuovere la scaletta selezionata, rimuovere singoli elementi (`×`) e svuotare la Preview (`Pulisci`).
3. Il **Countdown** si configura nella sezione dedicata in basso (**Timer & Countdown** — durata, titolo opzionale, posizione, dimensione, formato e stile) e può essere **trascinato direttamente nella scaletta** o aggiunto con `+ Aggiungi a scaletta`; quando è proiettato in Live scorre in tempo reale in un unico riquadro, può essere messo in pausa, riavviato o fermato direttamente dal pannello **Live** e, se privo di titolo, mostra esclusivamente il timer.
4. In tutte le aree di caricamento file (**Media**, **Regia live**, **Libreria canti**, **Bibbia** e **Backup**) è supportato il **drag & drop**. Nella sezione **Media** e nella tab **Media** della **Regia live**, qualsiasi immagine caricata può essere impostata come **Logo** (`Imposta come Logo` / `Logo`) da mostrare al posto del nome dello spazio quando si attiva la modalità **Logo**.
5. Nella tab **Bibbia** della **Regia live** è possibile selezionare una o più **traduzioni aggiuntive sotto il testo** da mostrare in formato più piccolo sotto i versetti principali, e cercare i libri in qualsiasi lingua (es. `Giovanni` o `John`).
6. Nella **Libreria canti** (e direttamente da Preview per il canto selezionato) è possibile associare a ogni canzone uno **stile/tema proprio**, la formattazione delle slide e un **video di sfondo dedicato**; nella sezione **Temi** è possibile impostare sfondi a tinta unita, gradiente, **immagine** o **video** caricandoli anche direttamente tramite drag & drop.
7. È possibile contrassegnare i canti preferiti (`★`) e la versione della Bibbia favorita (`★`), nonché importare più file canto contemporaneamente nella **Libreria canti** ricavando automaticamente titolo e testo dal nome e dal contenuto dei file.
3. Preparare la slide in **Preview**; usare il comando **Invia Live** (o doppio click su una slide/elemento) per cambiare ciò che vede la sala.
3. Avanzare o tornare indietro, oppure selezionare direttamente la slide. Usare i comandi di schermo nero, pulizia testo o logo quando necessari.
4. Per il controllo da telefono usare **Telecomando (Remote)** o il percorso `/remote`, accedendo con un utente autorizzato.
5. Se un display perde la connessione, conserva l'ultimo stato disponibile e tenta la riconnessione. Il contenuto rimasto visibile non prova che la connessione sia ancora attiva: controllare lo stato in regia.

Video, presentazioni, countdown, annunci, sottotitoli e registrazione audio hanno controlli dedicati nella regia e nelle scalette. Provare i media e la compatibilità del browser prima dell'evento. La registrazione audio viene scaricata dal browser a fine sessione: conservarne il file.

## Automazione e traduzioni

Iniziare con l'automazione **Disattivata** o **Assistita**, verificando testo riconosciuto, slide e soglia di confidenza prima di passare alla modalità automatica. Il comando **Disattiva subito** consente di tornare al controllo manuale. I provider STT richiedono disponibilità e configurazione del relativo servizio; la modalità browser dipende dal browser e può richiedere Internet.

Le bozze di traduzione vanno revisionate. Le funzioni offline basate su dizionario non garantiscono una traduzione completa o corretta di qualsiasi testo. Controllare anche l'allineamento del testo secondario prima di mostrare i sottotitoli.

## Salvare e recuperare i contenuti

L'amministratore può esportare e ripristinare un backup JSON dello spazio: comprende canti, scalette e temi. Il ripristino richiede un file compatibile; verificare i contenuti e ricollegare i riferimenti media quando necessario.

Questo file non include l'intero database, gli account e i file multimediali: per un ripristino completo del servizio occorrono backup PostgreSQL e media gestiti dall'operatore del server. Con il server in modalità memoria i dati non sopravvivono al riavvio.

Per problemi di avvio o aggiornamento, comunicare all'amministratore la versione in uso e l'errore visibile; diagnosi del database e migrazioni sono descritte nella [guida di deploy](deploy-komodo.md).

## Integrazioni e automatismi

Un sistema esterno autorizzato può preparare contenuti e controllare la regia con le [API REST](api.md), senza tenere aperta l'interfaccia operatore. Le uscite devono essere aperte sui rispettivi dispositivi per visualizzare i cambiamenti. Microfono, registrazione audio locale, fullscreen e disposizione delle finestre richiedono ancora interazione e consenso sul dispositivo; questi controlli locali non sono attualmente orchestrabili da REST.
