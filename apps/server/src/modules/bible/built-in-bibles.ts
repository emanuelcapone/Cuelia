import type { StoredBibleBook } from '../../db/schema.js';

export interface FullBibleTranslation {
  id: string;
  workspaceId: string | null;
  code: string;
  name: string;
  language: string;
  isBuiltIn: boolean;
  books: StoredBibleBook[];
  createdAt: string;
}

/**
 * Curated offline public-domain Bible excerpts (Riveduta 1927 IT & World English Bible EN)
 * immediately available without Internet; full translations can be imported per workspace
 * via JSON, Zefania XML or OSIS XML.
 */
export const BUILT_IN_BIBLES: readonly FullBibleTranslation[] = [
  {
    id: 'builtin_riv_1927',
    workspaceId: null,
    code: 'RIV',
    name: 'Bibbia Riveduta 1927 (Selezione culto)',
    language: 'it',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    books: [
      {
        id: 'GEN',
        name: 'Genesi',
        aliases: ['gen', 'gn', 'genesis'],
        chapters: {
          '1': {
            '1': 'Nel principio Iddio creò i cieli e la terra.',
            '2': 'La terra era informe e vuota, le tenebre coprivano la faccia dell’abisso, e lo spirito di Dio aleggiava sulla superficie delle acque.',
            '3': 'E Dio disse: «Sia la luce!» E la luce fu.',
            '4': 'Dio vide che la luce era buona; e Dio separò la luce dalle tenebre.',
            '5': 'Dio chiamò la luce «giorno», e le tenebre «notte». Così fu sera, poi fu mattina: e fu il primo giorno.',
          },
        },
      },
      {
        id: 'PSA',
        name: 'Salmi',
        aliases: ['sal', 'salmo', 'ps', 'psa', 'psalms', 'psalm'],
        chapters: {
          '23': {
            '1': 'L’Eterno è il mio pastore, nulla mi mancherà.',
            '2': 'Egli mi fa giacere in verdeggianti paschi, mi guida lungo le acque chete.',
            '3': 'Egli mi ristora l’anima, mi conduce per sentieri di giustizia, per amor del suo nome.',
            '4': 'Quand’anche camminassi nella valle dell’ombra della morte, io non temerei male alcuno, perché tu sei meco; il tuo bastone e la tua verga sono quelli che mi consolano.',
            '5': 'Tu apparecchi davanti a me la mensa al cospetto dei miei nemici; tu ungi il mio capo con olio; la mia coppa trabocca.',
            '6': 'Certo, beni e benignità m’accompagneranno tutti i giorni della mia vita; ed io abiterò nella casa dell’Eterno per lunghi giorni.',
          },
          '27': {
            '1': 'L’Eterno è la mia luce e la mia salvezza; di chi temerò? L’Eterno è il baluardo della mia vita; di chi avrò paura?',
            '4': 'Una cosa ho chiesto all’Eterno, e quella ricerco: ch’io dimori nella casa dell’Eterno tutti i giorni della mia vita, per contemplare la bellezza dell’Eterno, e ammirare il suo tempio.',
          },
          '91': {
            '1': 'Chi dimora nel ritiro dell’Altissimo alberga all’ombra dell’Onnipotente.',
            '2': 'Io dico all’Eterno: Tu sei il mio rifugio e la mia fortezza, il mio Dio, in cui confido!',
          },
          '100': {
            '1': 'Giubilate all’Eterno, abitanti di tutta la terra!',
            '2': 'Servite all’Eterno con letizia, presentatevi a lui con canti di gioia.',
            '3': 'Riconoscete che l’Eterno è Dio; egli ci ha fatti, e noi siamo suoi; siam suo popolo e gregge del suo pascolo.',
            '4': 'Entrate nelle sue porte con ringraziamento, nei suoi cortili con lode; celebratelo, benedite il suo nome.',
            '5': 'Poiché l’Eterno è buono; la sua benignità dura in eterno, e la sua fedeltà per ogni età.',
          },
          '121': {
            '1': 'Io alzo gli occhi ai monti: onde mi verrà l’aiuto?',
            '2': 'Il mio aiuto vien dall’Eterno, che ha fatto il cielo e la terra.',
            '3': 'Egli non permetterà che il tuo piè vacilli; colui che ti guarda non sonnecchierà.',
            '4': 'Ecco, colui che guarda Israele non sonnecchierà né dormirà.',
          },
        },
      },
      {
        id: 'ISA',
        name: 'Isaia',
        aliases: ['is', 'isa', 'isaiah'],
        chapters: {
          '40': {
            '28': 'Non lo sai tu? Non l’hai tu udito? L’Eterno è l’Iddio d’eternità, il creatore degli estremi confini della terra; egli non si affatica e non si stanca; la sua intelligenza è imperscrutabile.',
            '29': 'Egli dà forza allo stanco, e accresce vigore a colui ch’è spossato.',
            '31': 'Ma quelli che sperano nell’Eterno acquistano nuove forze, s’alzano a volo come aquile; corrono e non si stancano, camminano e non s’affaticano.',
          },
        },
      },
      {
        id: 'MAT',
        name: 'Matteo',
        aliases: ['mt', 'mat', 'matt', 'matthew'],
        chapters: {
          '5': {
            '3': 'Beati i poveri in ispirito, perché di loro è il regno de’ cieli.',
            '4': 'Beati quelli che fanno cordoglio, perché essi saranno consolati.',
            '5': 'Beati i mansueti, perché essi erederanno la terra.',
            '6': 'Beati quelli che sono affamati ed assetati della giustizia, perché essi saranno saziati.',
            '7': 'Beati i misericordiosi, perché a loro misericordia sarà fatta.',
            '8': 'Beati i puri di cuore, perché essi vedranno Iddio.',
            '9': 'Beati quelli che s’adoprano alla pace, perché essi saranno chiamati figliuoli di Dio.',
            '14': 'Voi siete la luce del mondo; una città posta sopra un monte non può rimaner nascosta.',
          },
          '6': {
            '9': 'Voi dunque pregate così: Padre nostro che sei nei cieli, sia santificato il tuo nome;',
            '10': 'venga il tuo regno; sia fatta la tua volontà anche in terra com’è fatta nel cielo.',
            '11': 'Dacci oggi il nostro pane cotidiano;',
            '12': 'e rimettici i nostri debiti come anche noi li abbiamo rimessi ai nostri debitori;',
            '13': 'e non ci esporre alla tentazione, ma liberaci dal maligno.',
          },
          '28': {
            '18': 'E Gesù, accostatosi, parlò loro, dicendo: Ogni potestà m’è stata data in cielo e sulla terra.',
            '19': 'Andate dunque, ammaestrate tutti i popoli, battezzandoli nel nome del Padre e del Figliuolo e dello Spirito Santo,',
            '20': 'insegnando loro d’osservar tutte quante le cose che v’ho comandate. Ed ecco, io sono con voi tutti i giorni, sino alla fine dell’età presente.',
          },
        },
      },
      {
        id: 'JHN',
        name: 'Giovanni',
        aliases: ['gv', 'gio', 'giov', 'jn', 'jhn', 'john'],
        chapters: {
          '1': {
            '1': 'Nel principio era la Parola, e la Parola era con Dio, e la Parola era Dio.',
            '2': 'Essa era nel principio con Dio.',
            '3': 'Ogni cosa è stata fatta per mezzo di lei; e senza di lei neppure una delle cose fatte è stata fatta.',
            '4': 'In lei era la vita, e la vita era la luce degli uomini.',
            '5': 'E la luce splende nelle tenebre, e le tenebre non l’hanno ricevuta.',
            '14': 'E la Parola è stata fatta carne ed ha abitato fra noi, piena di grazia e di verità; e noi abbiam contemplata la sua gloria, gloria come quella dell’Unigenito venuto da presso al Padre.',
          },
          '3': {
            '16': 'Poiché Iddio ha tanto amato il mondo, che ha dato il suo unigenito Figliuolo, affinché chiunque crede in lui non perisca, ma abbia vita eterna.',
            '17': 'Infatti Iddio non ha mandato il suo Figliuolo nel mondo per giudicare il mondo, ma perché il mondo sia salvato per mezzo di lui.',
            '18': 'Chi crede in lui non è giudicato; chi non crede è già giudicato, perché non ha creduto nel nome dell’unigenito Figliuolo di Dio.',
          },
          '14': {
            '1': 'Il vostro cuore non sia turbato; abbiate fede in Dio, e abbiate fede anche in me!',
            '6': 'Gesù gli disse: Io son la via, la verità e la vita; nessuno viene al Padre se non per mezzo di me.',
            '27': 'Io vi lascio pace; vi do la mia pace. Io non vi do come il mondo dà. Il vostro cuore non sia turbato e non si sgomenti.',
          },
        },
      },
      {
        id: 'ROM',
        name: 'Romani',
        aliases: ['rm', 'rom', 'romans'],
        chapters: {
          '8': {
            '1': 'Non v’è dunque ora alcuna condanna per quelli che sono in Cristo Gesù.',
            '28': 'Or noi sappiamo che tutte le cose cooperano al bene di quelli che amano Dio, i quali sono chiamati secondo il suo proponimento.',
            '31': 'Che diremo dunque a queste cose? Se Dio è per noi, chi sarà contro di noi?',
            '38': 'Poiché io son persuaso che né morte, né vita, né angeli, né principati, né cose presenti, né cose future, né potestà,',
            '39': 'né altezza, né profondità, né alcun’altra creatura potranno separarci dall’amore di Dio, che è in Cristo Gesù, nostro Signore.',
          },
          '12': {
            '1': 'Io vi esorto dunque, fratelli, per le compassioni di Dio, a presentare i vostri corpi in sacrificio vivente, santo, accettevole a Dio; il che è il vostro culto razionale.',
            '2': 'E non vi conformate a questo secolo, ma siate trasformati mediante il rinnovamento della vostra mente, affinché conosciate qual sia la volontà di Dio, la buona, accettevole e perfetta volontà.',
          },
        },
      },
      {
        id: '1CO',
        name: '1 Corinzi',
        aliases: ['1cor', '1 co', '1 cor', '1co', '1 corinthians'],
        chapters: {
          '13': {
            '4': 'La carità è paziente, è benigna; la carità non invidia; la carità non si vanta, non si gonfia,',
            '5': 'non si comporta in modo sconveniente, non cerca il proprio interesse, non s’inasprisce, non sospetta il male,',
            '6': 'non gode dell’ingiustizia, ma gioisce con la verità;',
            '7': 'soffre ogni cosa, crede ogni cosa, spera ogni cosa, sopporta ogni cosa.',
            '8': 'La carità non verrà mai meno.',
            '13': 'Or dunque queste tre cose durano: fede, speranza, carità; ma la più grande di esse è la carità.',
          },
        },
      },
      {
        id: 'PHP',
        name: 'Filippesi',
        aliases: ['fil', 'fl', 'php', 'phil', 'philippians'],
        chapters: {
          '4': {
            '4': 'Rallegratevi del continuo nel Signore. Da capo dico: Rallegratevi.',
            '6': 'Non siate con ansietà solleciti di cosa alcuna; ma in ogni cosa siano le vostre richieste rese note a Dio in preghiera e supplicazione con azioni di grazie.',
            '7': 'E la pace di Dio che sopravanza ogni intelligenza, guarderà i vostri cuori e i vostri pensieri in Cristo Gesù.',
            '13': 'Io posso ogni cosa in Colui che mi fortifica.',
          },
        },
      },
      {
        id: 'REV',
        name: 'Apocalisse',
        aliases: ['ap', 'apoc', 'rev', 'revelation'],
        chapters: {
          '21': {
            '1': 'Poi vidi un nuovo cielo e una nuova terra, poiché il primo cielo e la prima terra erano scomparsi, e il mare non era più.',
            '3': 'E udii una gran voce dal trono, che diceva: Ecco il tabernacolo di Dio con gli uomini; ed egli abiterà con loro, ed essi saranno suoi popoli, e Dio stesso sarà con loro e sarà loro Dio;',
            '4': 'e asciugherà ogni lagrima dagli occhi loro e la morte non sarà più; né ci sarà più cordoglio, né grido, né dolore, poiché le cose di prima sono passate.',
          },
        },
      },
    ],
  },
  {
    id: 'builtin_web_en',
    workspaceId: null,
    code: 'WEB',
    name: 'World English Bible (Worship selection)',
    language: 'en',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    books: [
      {
        id: 'GEN',
        name: 'Genesis',
        aliases: ['gen', 'gn', 'genesi'],
        chapters: {
          '1': {
            '1': 'In the beginning, God created the heavens and the earth.',
            '2': 'The earth was formless and empty. Darkness was on the surface of the deep and God’s Spirit was hovering over the surface of the waters.',
            '3': 'God said, “Let there be light,” and there was light.',
          },
        },
      },
      {
        id: 'PSA',
        name: 'Psalms',
        aliases: ['ps', 'psa', 'psalm', 'salmi', 'sal'],
        chapters: {
          '23': {
            '1': 'Yahweh is my shepherd: I shall lack nothing.',
            '2': 'He makes me lie down in green pastures. He leads me beside still waters.',
            '3': 'He restores my soul. He guides me in the paths of righteousness for his name’s sake.',
            '4': 'Even though I walk through the valley of the shadow of death, I will fear no evil, for you are with me. Your rod and your staff, they comfort me.',
            '5': 'You prepare a table before me in the presence of my enemies. You anoint my head with oil. My cup runs over.',
            '6': 'Surely goodness and loving kindness shall follow me all the days of my life, and I will dwell in Yahweh’s house forever.',
          },
          '100': {
            '1': 'Shout for joy to Yahweh, all you lands!',
            '2': 'Serve Yahweh with gladness. Come before his presence with singing.',
            '3': 'Know that Yahweh, he is God. It is he who has made us, and we are his. We are his people, and the sheep of his pasture.',
            '4': 'Enter into his gates with thanksgiving, and into his courts with praise. Give thanks to him, and bless his name.',
            '5': 'For Yahweh is good. His loving kindness endures forever, his faithfulness to all generations.',
          },
        },
      },
      {
        id: 'JHN',
        name: 'John',
        aliases: ['jn', 'jhn', 'gv', 'giovanni'],
        chapters: {
          '1': {
            '1': 'In the beginning was the Word, and the Word was with God, and the Word was God.',
            '4': 'In him was life, and the life was the light of men.',
            '14': 'The Word became flesh, and lived among us. We saw his glory, such glory as of the one and only Son of the Father, full of grace and truth.',
          },
          '3': {
            '16': 'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.',
            '17': 'For God didn’t send his Son into the world to judge the world, but that the world should be saved through him.',
            '18': 'He who believes in him is not judged. He who doesn’t believe has been judged already, because he has not believed in the name of the one and only Son of God.',
          },
          '14': {
            '6': 'Jesus said to him, “I am the way, the truth, and the life. No one comes to the Father, except through me.”',
          },
        },
      },
      {
        id: 'ROM',
        name: 'Romans',
        aliases: ['rom', 'rm', 'romani'],
        chapters: {
          '8': {
            '1': 'There is therefore now no condemnation to those who are in Christ Jesus.',
            '28': 'We know that all things work together for good for those who love God, to those who are called according to his purpose.',
            '31': 'What then shall we say about these things? If God is for us, who can be against us?',
          },
        },
      },
      {
        id: 'PHP',
        name: 'Philippians',
        aliases: ['php', 'phil', 'fil', 'filippesi'],
        chapters: {
          '4': {
            '6': 'In nothing be anxious, but in everything, by prayer and petition with thanksgiving, let your requests be made known to God.',
            '7': 'And the peace of God, which surpasses all understanding, will guard your hearts and your thoughts in Christ Jesus.',
            '13': 'I can do all things through Christ, who strengthens me.',
          },
        },
      },
    ],
  },
];
