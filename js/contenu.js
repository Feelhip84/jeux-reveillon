// Contenu des jeux. Tout est modifiable ici : ajoute, retire ou change des lignes.
window.JEUX = [
  { id: 'plein', titre: 'Plein Volume !', sous: 'Le party musical. Les équipes buzzent avec leur cell.', type: 'buzz', couleur: '#ff2e88' },
  { id: 'toune', titre: 'Connais-tu ta toune ?', sous: 'Quiz de culture musicale. Buzz et dis ta réponse au micro.', type: 'quiz', deck: 'toune', couleur: '#22d3ee' },
  { id: 'oreille', titre: "L'oreille absolue", sous: "La télé fait jouer un extrait. Buzz et dis le titre ou l'interprète.", type: 'audio', couleur: '#a78bfa' },
  { id: 'yeux', titre: 'À qui sont ces yeux ?', sous: 'Une pochette d\'album vue de très près. Le zoom recule petit à petit.', type: 'image', mode: 'zoom', couleur: '#4ade80' },
  { id: 'pixels', titre: 'Dans les pixels', sous: '30 secondes par pochette. Elle se précise, buzz et dis l\'artiste ou le titre.', type: 'image', mode: 'pixel', couleur: '#ffc83d' },
  { id: 'hockey', titre: "Dans l'alignement !", sous: 'Le Canadien et la LNH. Buzz et dis ta réponse au micro.', type: 'quiz', deck: 'hockey', couleur: '#e11d48' },
  { id: 'enfants', titre: 'Le party des enfants', sous: 'Questions en images pour les petits. Buzz et dis le mot.', type: 'quiz', deck: 'enfants', couleur: '#fb923c' }
];

// Plein Volume : manches sans extrait (tour = une équipe à la fois, buzz = premier qui buzze)
window.PLEIN = {
  manches: [
    { id: 'mime', titre: 'Mime ta toune', regle: "Une personne de l'équipe voit un titre sur son cell et le mime. Son équipe a 60 secondes pour trouver.", tour: true, duree: 60 },
    { id: 'peau', titre: 'Dans la peau de…', regle: "Une personne voit un nom sur son cell et l'imite. Son équipe a 60 secondes pour trouver.", tour: true, duree: 60 },
    { id: 'envers', titre: 'Sens dessus dessous', regle: 'Un titre réécrit apparaît. Buzzez et dites le vrai titre au micro.', tour: false },
    { id: 'trois', titre: 'Trois titres, une voix', regle: 'Trois chansons du même interprète. Buzzez et nommez-le au micro.', tour: false },
    { id: 'mot', titre: 'Le mot disparu', regle: 'Il manque un mot. Buzzez et dites-le au micro.', tour: false },
    { id: 'libre', titre: 'Extrait mystère', regle: "La télé fait jouer un extrait. Buzzez et dites le titre ou l'interprète au micro.", tour: false }
  ],
  mime: ['Le petit renne au nez rouge', 'Vive le vent', 'Petit papa Noël', 'Mon beau sapin', 'La danse des canards', 'Macarena', 'YMCA', 'Dancing Queen', 'Thriller', 'Gangnam Style', 'Ma cabane au Canada', 'Highway to Hell', 'Toune d\'automne', 'Les étoiles filantes', 'Let It Snow', 'We Will Rock You', 'Bohemian Rhapsody', 'Jingle Bell Rock'],
  peau: ['Céline Dion', 'Elvis Presley', 'Michael Jackson', 'Le père Noël', 'Freddie Mercury', 'Mick Jagger', 'Shakira', 'Ginette Reno', 'Mariah Carey', 'Elvis Gratton', 'Jean Leloup', 'Robert Charlebois', 'Tina Turner', 'Lady Gaga', 'Garou', 'Madonna'],
  envers: [
    ['Minuscule papa de décembre', 'Petit papa Noël'],
    ['Souffle, souffle, souffle, l\'air froid', 'Vive le vent'],
    ['Mon joli conifère', 'Mon beau sapin'],
    ['Le cerf au museau écarlate', 'Le petit renne au nez rouge'],
    ['Le 25 décembre tout blanc', 'Noël blanc'],
    ['Les habitants de ma nation', 'Les gens de mon pays · Gilles Vigneault'],
    ['Les générations qui déraillent', 'Dégénérations · Mes Aïeux'],
    ['La complainte de l\'homme d\'affaires', 'Le blues du businessman · Starmania'],
    ['La planète est en pierre', 'Le monde est stone · Starmania'],
    ['Banal', 'Ordinaire · Robert Charlebois'],
    ['Les astres qui passent vite', 'Les étoiles filantes · Les Cowboys Fringants'],
    ['Chant national de la tendresse', 'Hymne à l\'amour · Édith Piaf'],
    ['Tout ce que je veux pour Noël, c\'est toi', 'All I Want for Christmas Is You · Mariah Carey'],
    ['Le Noël passé', 'Last Christmas · Wham!'],
    ['Le rock des clochettes', 'Jingle Bell Rock · Bobby Helms'],
    ['On se déhanche autour du sapin', 'Rockin\' Around the Christmas Tree · Brenda Lee']
  ],
  trois: [
    ['Pour que tu m\'aimes encore · My Heart Will Go On · L\'amour existe encore', 'Céline Dion'],
    ['Les étoiles filantes · Toune d\'automne · Plus rien', 'Les Cowboys Fringants'],
    ['Je ne suis qu\'une chanson · Ça commence · Un peu plus haut, un peu plus loin', 'Ginette Reno'],
    ['Seigneur · Father on the Go · Fréquenter l\'oubli', 'Kevin Parent'],
    ['N\'importe quoi · Mon ange · Terre promise', 'Éric Lapointe'],
    ['1990 · Isabelle · Edgar', 'Jean Leloup'],
    ['Opium · Sèche tes pleurs · Rêver mieux', 'Daniel Bélanger'],
    ['Hero · Fantasy · All I Want for Christmas Is You', 'Mariah Carey'],
    ['Bohemian Rhapsody · Don\'t Stop Me Now · We Will Rock You', 'Queen'],
    ['Dancing Queen · Mamma Mia · Waterloo', 'ABBA'],
    ['Lindberg · Ordinaire · Je reviendrai à Montréal', 'Robert Charlebois'],
    ['Julie · Tassez-vous de d\'là · La rue Principale', 'Les Colocs'],
    ['Livin\' on a Prayer · It\'s My Life · Always', 'Bon Jovi']
  ],
  mot: [
    ['Il est né le divin enfant, jouez hautbois, ___ musettes', 'résonnez'],
    ['Mon beau sapin, roi des ___', 'forêts'],
    ['Les anges dans nos campagnes ont entonné l\'hymne des ___', 'cieux'],
    ['Minuit, chrétiens, c\'est l\'heure ___', 'solennelle'],
    ['Vive le vent, vive le vent, vive le vent d\'___', 'hiver'],
    ['Petit papa Noël, quand tu descendras du ___', 'ciel'],
    ['Au clair de la lune, mon ami ___', 'Pierrot'],
    ['Alouette, gentille alouette, alouette je te ___', 'plumerai'],
    ['À la claire fontaine, m\'en allant ___', 'promener'],
    ['Ah ! vous dirai-je, ___', 'maman'],
    ['Le bon roi Dagobert a mis sa culotte à l\'___', 'envers'],
    ['Frère Jacques, frère Jacques, dormez-___ ?', 'vous']
  ],
  libre: [
    'Reconnais la mélodie : fais jouer 2, 4 ou 8 secondes',
    'Face-à-face : un extrait, une personne par équipe au buzzer',
    'À qui la voix ? Fais jouer une reprise',
    'Micro coupé : tout le monde chante, coupe le son, reprends plus loin',
    'Le grand sprint : titre ET interprète pour le point'
  ]
};

// Quiz : [question, [choix…], index de la bonne réponse, (autres mots acceptés au micro, facultatif)]
window.QUIZ = {
  toune: [
    ['Qui chante « My Heart Will Go On », la chanson du film Titanic ?', ['Shania Twain', 'Céline Dion', 'Mariah Carey', 'Whitney Houston'], 1],
    ['De quel pays vient le groupe ABBA ?', ['Norvège', 'Danemark', 'Suède', 'Finlande'], 2],
    ['Quel groupe québécois chante « Les étoiles filantes » ?', ['Les Colocs', 'Mes Aïeux', 'Les Cowboys Fringants', 'Kaïn'], 2],
    ['« Bohemian Rhapsody » est une chanson de quel groupe ?', ['Queen', 'The Beatles', 'Led Zeppelin', 'The Rolling Stones'], 0],
    ['Qui chante « All I Want for Christmas Is You » ?', ['Céline Dion', 'Britney Spears', 'Mariah Carey', 'Whitney Houston'], 2],
    ['Quel instrument jouait Ringo Starr chez les Beatles ?', ['La basse', 'La batterie', 'La guitare', 'Le piano'], 1],
    ['« Dégénérations », c\'est quel groupe ?', ['Mes Aïeux', 'Les Charbonniers de l\'enfer', 'La Bottine souriante', 'Les Trois Accords'], 0],
    ['Combien de cordes a une guitare classique standard ?', ['4', '5', '6', '8'], 2],
    ['Qui a écrit « Les gens de mon pays » ?', ['Félix Leclerc', 'Gilles Vigneault', 'Robert Charlebois', 'Claude Dubois'], 1],
    ['Quel chanteur est surnommé « le King » ?', ['Elvis Presley', 'Michael Jackson', 'Frank Sinatra', 'Johnny Cash'], 0],
    ['« Last Christmas » est une chanson de quel groupe ?', ['Duran Duran', 'Wham!', 'Culture Club', 'Tears for Fears'], 1],
    ['Quel album de Michael Jackson est le plus vendu de l\'histoire ?', ['Bad', 'Off the Wall', 'Dangerous', 'Thriller'], 3],
    ['Qui interprète « Je ne suis qu\'une chanson » ?', ['Ginette Reno', 'Diane Dufresne', 'Céline Dion', 'Isabelle Boulay'], 0],
    ['« Petit papa Noël » a été popularisée par…', ['Charles Aznavour', 'Tino Rossi', 'Joe Dassin', 'Yves Montand'], 1],
    ['Quel groupe de Montréal chante « Wake Up » ?', ['Simple Plan', 'Arcade Fire', 'Half Moon Run', 'The Dears'], 1],
    ['Combien de touches a un piano standard ?', ['76', '82', '88', '96'], 2],
    ['De quelle comédie musicale vient « Le blues du businessman » ?', ['Notre-Dame de Paris', 'Starmania', 'Les Misérables', 'Don Juan'], 1],
    ['Qui chante « Shape of You » ?', ['Shawn Mendes', 'Justin Bieber', 'Ed Sheeran', 'Harry Styles'], 2],
    ['Avant sa carrière solo, Beyoncé faisait partie de quel groupe ?', ['TLC', 'Destiny\'s Child', 'Spice Girls', 'The Pussycat Dolls'], 1],
    ['Qui chante « Rockin\' Around the Christmas Tree » ?', ['Brenda Lee', 'Dolly Parton', 'Doris Day', 'Peggy Lee'], 0]
  ],
  hockey: [
    ['Combien de coupes Stanley le Canadien a-t-il gagnées ?', ['18', '21', '24', '27'], 2],
    ['En quelle année le Canadien a-t-il gagné sa dernière coupe Stanley ?', ['1986', '1989', '1993', '1996'], 2],
    ['Quel gardien a mené le Canadien à la coupe en 1986 et en 1993 ?', ['Ken Dryden', 'Patrick Roy', 'Jacques Plante', 'Carey Price'], 1],
    ['Quel joueur était surnommé « le Rocket » ?', ['Henri Richard', 'Maurice Richard', 'Guy Lafleur', 'Jean Béliveau'], 1],
    ['Qui était surnommé « le Gros Bill » ?', ['Jean Béliveau', 'Larry Robinson', 'Bob Gainey', 'Serge Savard'], 0],
    ['Quel numéro portait Guy Lafleur ?', ['4', '9', '10', '33'], 2],
    ['Combien de coupes Stanley Henri Richard a-t-il gagnées comme joueur ?', ['8', '9', '10', '11'], 3],
    ['Comment s\'appelle la mascotte du Canadien ?', ['Youppi !', 'Bouledogue', 'Carlton', 'Harvey'], 0],
    ['Où jouait le Canadien avant le Centre Bell ?', ['Le Colisée', 'Le Forum de Montréal', 'Le Stade olympique', 'L\'aréna Maurice-Richard'], 1],
    ['Contre qui le Canadien jouait-il la « Bataille du Québec » ?', ['Bruins de Boston', 'Maple Leafs de Toronto', 'Nordiques de Québec', 'Sénateurs d\'Ottawa'], 2],
    ['Combien de minutes dure une période de hockey dans la LNH ?', ['15', '20', '25', '30'], 1],
    ['Combien de joueurs par équipe sur la glace, gardien compris, à forces égales ?', ['5', '6', '7', '8'], 1],
    ['Quelle équipe a battu le Canadien en finale de la coupe Stanley en 2021 ?', ['Avalanche du Colorado', 'Lightning de Tampa Bay', 'Golden Knights de Vegas', 'Blues de St. Louis'], 1],
    ['Qui le Canadien a-t-il choisi au tout premier rang du repêchage 2022 ?', ['Juraj Slafkovský', 'Cole Caufield', 'Kirby Dach', 'Kaiden Guhle'], 0],
    ['Le trophée du meilleur buteur de la saison dans la LNH porte le nom de…', ['Jean Béliveau', 'Guy Lafleur', 'Maurice Richard', 'Wayne Gretzky'], 2],
    ['Qui détient le record de buts en carrière dans la LNH ?', ['Wayne Gretzky', 'Gordie Howe', 'Alex Ovechkin', 'Jaromír Jágr'], 2]
  ],
  enfants: [
    ['Quel animal fait « meuh » ?', ['🐷', '🐮', '🐔', '🐶'], 1, ['vache', 'veau', 'boeuf']],
    ['Qui apporte les cadeaux à Noël ?', ['🎅', '🧙', '🤶', '⛄'], 0, ['pere noel', 'santa', 'noel']],
    ['Quel animal tire le traîneau du père Noël ?', ['🐴', '🐕', '🦌', '🐻'], 2, ['renne', 'rudolph', 'caribou', 'chevreuil']],
    ['De quelle couleur est le nez de Rudolph ?', ['🔵', '🟢', '🟡', '🔴'], 3, ['rouge']],
    ['Combien de pattes a une araignée ?', ['4', '6', '8', '10'], 2, ['huit']],
    ['Quel fruit est jaune et courbé ?', ['🍎', '🍌', '🍇', '🍓'], 1, ['banane']],
    ['Avec quoi on fait un bonhomme de neige ?', ['🏖️', '❄️', '🍂', '🌧️'], 1, ['neige']],
    ['Quel animal fait « cocorico » ?', ['🐓', '🦆', '🐦', '🦉'], 0, ['coq', 'poule', 'poulet']],
    ['Qu\'est-ce qu\'on met tout en haut du sapin ?', ['🧦', '🎁', '⭐', '🕯️'], 2, ['etoile']],
    ['Combien font 2 + 3 ?', ['4', '5', '6', '7'], 1, ['cinq']],
    ['Quel animal a le plus long cou ?', ['🦒', '🐭', '🐱', '🐰'], 0, ['girafe']],
    ['Où vit le pingouin ? Dans le…', ['🌵 désert', '🧊 froid', '🌴 tropique', '🏙️ ville'], 1, ['glace', 'banquise', 'pole', 'neige']]
  ]
};

// Chansons que la télé fait jouer (extraits de 30 secondes trouvés en ligne au moment de jouer).
// [interprète, titre]. Ajoute ou retire des lignes au besoin.
window.CHANSONS = [
  ['Mariah Carey', 'All I Want for Christmas Is You'], ['Wham!', 'Last Christmas'], ['Brenda Lee', "Rockin' Around the Christmas Tree"],
  ['Bobby Helms', 'Jingle Bell Rock'], ['Michael Bublé', "It's Beginning to Look a Lot Like Christmas"], ['José Feliciano', 'Feliz Navidad'],
  ['Bing Crosby', 'White Christmas'], ['Tino Rossi', 'Petit Papa Noël'], ['Andy Williams', "It's the Most Wonderful Time of the Year"],
  ['Paul McCartney', 'Wonderful Christmastime'], ['Chuck Berry', 'Run Rudolph Run'], ['Burl Ives', 'A Holly Jolly Christmas'],
  ['Ariana Grande', 'Santa Tell Me'], ['Darlene Love', 'Christmas (Baby Please Come Home)'], ['The Pogues', 'Fairytale of New York'],
  ['Les Cowboys Fringants', 'Les étoiles filantes'], ['Mes Aïeux', 'Dégénérations'], ['Céline Dion', "Pour que tu m'aimes encore"],
  ['Robert Charlebois', 'Lindberg'], ['Les Colocs', 'Julie'], ['Jean Leloup', '1990'], ['Kevin Parent', 'Seigneur'],
  ['Éric Lapointe', "N'importe quoi"], ['Daniel Bélanger', 'Opium'], ['Isabelle Boulay', 'Parle-moi'], ['Marjo', 'Chats sauvages'],
  ['Beau Dommage', 'La complainte du phoque en Alaska'], ['Harmonium', 'Pour un instant'], ['Kaïn', 'Embarque ma belle'],
  ['Les Trois Accords', 'Hawaïenne'], ['Roch Voisine', 'Hélène'], ['Garou', 'Seul'], ['Cœur de pirate', 'Comme des enfants'],
  ['Corneille', "Parce qu'on vient de loin"], ['Ginette Reno', 'Un peu plus haut, un peu plus loin'], ['Paul Piché', "Heureux d'un printemps"],
  ['Queen', 'Bohemian Rhapsody'], ['ABBA', 'Dancing Queen'], ['Michael Jackson', 'Billie Jean'], ['Bon Jovi', "Livin' on a Prayer"],
  ['Whitney Houston', 'I Wanna Dance with Somebody'], ['Journey', "Don't Stop Believin'"], ['Village People', 'Y.M.C.A.'],
  ['Shania Twain', "Man! I Feel Like a Woman!"], ['Bryan Adams', "Summer of '69"], ['The Weeknd', 'Blinding Lights'],
  ['Pharrell Williams', 'Happy'], ['Toto', 'Africa'], ['Cyndi Lauper', 'Girls Just Want to Have Fun'], ['a-ha', 'Take On Me'],
  ['Gloria Gaynor', 'I Will Survive'], ['Survivor', 'Eye of the Tiger'], ['Dua Lipa', 'Levitating'], ['Taylor Swift', 'Shake It Off']
];
