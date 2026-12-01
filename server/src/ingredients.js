// Canonical ingredients. Recipes reference these ids, and offers are matched to them.
//
// unit    – what recipes measure in: 'g', 'ml' or 'stk'
// normal  – [pack size in unit, kr] ≈ normal shelf price, used when nothing is on offer
// gPerStk – grams per piece, lets us convert between weight offers and piece recipes
// pcsAs   – how many recipe units one offer "piece" holds (a garlic head = 10 fed)
// minAmount – smallest pack of the raw ingredient; smaller packs are pålæg or snacks
//             ("Kyllingebryst 80 g" is sliced cold cuts, not chicken breast)
// match   – regex run against the offer heading; not – regex that vetoes a match
// staple  – basisvare: never priced unless the user turns it on for a recipe
// convert – how recipe units become ours: stk / skive / daase / pakke (in our unit),
//           density (g per ml), mlPerStk, gPerStk (for imported recipes, see parse-ingredient.js)

const L = 'a-zæøåéèü';
// Whole word with Danish-aware boundaries ("ris" but not "risalamande").
const word = (s) => new RegExp(`(?<![${L}])(?:${s})(?![${L}])`, 'i');
const has = (s) => new RegExp(s, 'i');

export const CATEGORIES = {
  gront: 'Frugt & grønt',
  kod: 'Kød',
  fisk: 'Fisk',
  mejeri: 'Mejeri & æg',
  brod: 'Brød',
  kolonial: 'Kolonial',
  frost: 'Frost',
  drikke: 'Drikke',
  basis: 'Basisvarer'
};

export const INGREDIENTS = {
  // Kød
  hakket_okse: {
    name: 'hakket oksekød', convert: { pakke: 500 }, unit: 'g', cat: 'kod', normal: [500, 45], minAmount: 250,
    match: has('(hakket|hk\\.).{0,20}okse|oksefars|hakket kødkvæg'),
    not: has('pålæg|burger|bøf|kebab|lasagne|bolognese|frikadel|færdig')
  },
  hakket_svin: {
    name: 'hakket svinekød', unit: 'g', cat: 'kod', normal: [500, 32], minAmount: 250,
    match: has('(hakket|hk\\.).{0,20}(svine|grise)kød|svinefars'),
    not: has('kalv|okse|pålæg|færdig')
  },
  hakket_grisekalv: {
    name: 'hakket grise- og kalvekød', unit: 'g', cat: 'kod', normal: [500, 38], minAmount: 250,
    match: has('(gris|grise|svine)-? ?(og|&|/) ?kalv|kalve?-? ?(og|&) ?(grise|svine|flæsk)|flæske?- og kalv|frikadellefars'),
    not: has('pålæg|færdig|frikadeller(?!fars)')
  },
  hakket_kylling: {
    name: 'hakket kyllingekød', unit: 'g', cat: 'kod', normal: [400, 30], minAmount: 250,
    match: has('(hakket|hk\\.).{0,20}kylling|kyllingefars'),
    not: has('pålæg|færdig')
  },
  kyllingebryst: {
    name: 'kyllingebryst', convert: { stk: 150 }, unit: 'g', cat: 'kod', normal: [400, 40], minAmount: 200,
    match: has('kyllingebryst|kyllingefilet'),
    not: has('inderfilet|pålæg|skiver|nugget|paner|røget|kebab|salat|wings|spyd|tikka|grillet|stegt|med mozzarella|flødekartof')
  },
  kyllingelaar: {
    name: 'kyllingelår', convert: { stk: 120 }, unit: 'g', cat: 'kod', normal: [1000, 45], minAmount: 300,
    match: has('kylling.{0,10}(over|under)?lår|lårfilet|kyllingeoverlår|kyllingeunderlår|kyllingeben'),
    not: has('pålæg|paner|nugget|grillet|stegt|wings')
  },
  hel_kylling: {
    name: 'hel kylling', convert: { stk: 1400 }, unit: 'g', cat: 'kod', normal: [1400, 60], minAmount: 800,
    match: has('hel(e)? .{0,15}kylling|kylling,? hel'),
    not: has('grillet|grillkylling|stegt|pålæg|lår|bryst|vinger|hakket')
  },
  flaesk: {
    name: 'flæsk i skiver', convert: { skive: 50, stk: 50 }, unit: 'g', cat: 'kod', normal: [500, 32], minAmount: 200,
    match: has('flæsk i skiver|stegeflæsk|flæskeskiver|skiveskåret.{0,10}flæsk|brystflæsk'),
    not: has('pålæg|sprødt|snack|chips')
  },
  koteletter: {
    name: 'svinekoteletter', convert: { stk: 180 }, unit: 'g', cat: 'kod', normal: [1000, 60], minAmount: 250,
    match: has('kotelet'),
    not: has('nakke|lam|kalv|okse|røget|hamburgerryg')
  },
  svinemorbrad: {
    name: 'svinemørbrad', convert: { stk: 450 }, unit: 'g', cat: 'kod', normal: [500, 55], minAmount: 300,
    match: has('mørbrad'),
    not: has('okse|kalv|lam|bøf|pålæg|sauce|sovs|færdig|a la creme')
  },
  oksestrimler: {
    name: 'oksekød i strimler', convert: { stk: 150 }, unit: 'g', cat: 'kod', normal: [400, 55], minAmount: 200,
    match: has('okse.{0,10}strimler|strimler.{0,10}okse|oksekød i strimler|wokstrimler af okse'),
    not: has('pålæg|færdig')
  },
  bacon: {
    name: 'bacon', convert: { skive: 20, stk: 20 }, unit: 'g', cat: 'kod', normal: [200, 22],
    match: word('bacon|baconskiver|bacontern|baconstrimler'),
    not: has('chips|snack|ost|pålæg|dressing|bites|smagt|krydderi|kødpølse|med bacon|m/bacon')
  },
  polser: {
    name: 'pølser', convert: { stk: 80 }, unit: 'g', cat: 'kod', normal: [500, 30], minAmount: 200,
    match: has('pølser|wienerpølse|frankfurter|grillpølse|hotdogpølse'),
    not: has('chorizo|salsiccia|brunch|kål|pålæg|cocktail|spege|salami|rulle|leverpostej|pølsebrød|pølsehorn|dyre|medister|mini')
  },
  medister: {
    name: 'medisterpølse', convert: { stk: 600 }, unit: 'g', cat: 'kod', normal: [600, 40], minAmount: 250,
    match: has('medister'),
    not: has('pålæg|færdig|røget|sylte|blodpølse|salami')
  },

  oksekod_tern: {
    name: 'oksekød i tern', unit: 'g', cat: 'kod', normal: [500, 60], minAmount: 300,
    match: has('gullasch|oksekød i tern|okseterninger|oksetern|okse i tern|grydeklar.{0,10}okse|oksegryde.?kød'),
    not: has('hakket|strimler|burger|bøf|suppe|færdig|dåse|konserves|pålæg')
  },
  // Fisk
  laks: {
    name: 'laks', convert: { stk: 125 }, unit: 'g', cat: 'fisk', normal: [400, 70], minAmount: 150,
    match: word('laks|laksefilet|lakseside|laksefileter|laksestykker|laksefars|laksebøf'),
    not: has('røget|gravad|pålæg|salat|sushi|paté|frikadel|smørepålæg|koldrøget|varmrøget|rogn|snack|kats?emad|hunde|indbagt|fars|røræg|asparges|rossini|i citron')
  },
  hvid_fisk: {
    name: 'hvid fisk', convert: { stk: 125 }, unit: 'g', cat: 'fisk', normal: [400, 55], minAmount: 150,
    match: has('fiskefilet|pangasius|kulmule|hvid fisk|(?<![a-zæøå])sej(filet|fileter)?(?![a-zæøå])'),
    not: has('paner|røget|rogn|lever|frikadel|fiskepinde|pålæg|tempura|gratin|fars|frit|indbagt')
  },
  fiskepinde: {
    name: 'fiskepinde', unit: 'g', cat: 'frost', normal: [450, 35],
    match: has('fiskepinde'),
    not: has('mini|snack')
  },
  tun: {
    name: 'tun på dåse', convert: { daase: 185, stk: 185 }, unit: 'g', cat: 'kolonial', normal: [185, 15],
    match: word('tun|tunfisk|tun i vand|tun i olie|tunstykker'),
    not: has('salat|mousse|pålæg|kats?emad|hund|snack|sushi|steak')
  },

  rejer: {
    name: 'rejer', convert: { density: 0.7 }, unit: 'g', cat: 'fisk', normal: [400, 45], minAmount: 150,
    match: has('rejer'),
    not: has('tiger|kæmpe|chips|salat|cocktail|tempura|dim ?sum|wonton|surimi|krabbe|pålæg|sandwich|nudel|sushi|tærte|panere|indbagt|m\/rejer|med rejer|sild')
  },
  // Mejeri & æg
  aeg: {
    name: 'æg', unit: 'stk', cat: 'mejeri', normal: [10, 32], gPerStk: 60,
    match: word('æg|skrabeæg|frilandsæg|økologiske æg|buræg|skrabeæg|æggebakke'),
    not: has('påske|chokolade|kinder|salat|nudler|pasta|pålæg|mayo|overraskelse|snaps|likør')
  },
  flode: {
    name: 'fløde', unit: 'ml', cat: 'mejeri', normal: [250, 14],
    match: has('piskefløde|madlavningsfløde|kokkefløde|(?<![a-zæøå])fløde(?![a-zæøå])'),
    not: has('flødeost|flødeis|is(?![a-zæøå])|bolle|kaffe|chokolade|karamel|kartofler|ost|skum|sprøjte|spray|likør')
  },
  creme_fraiche: {
    name: 'creme fraiche', convert: { density: 1 }, unit: 'g', cat: 'mejeri', normal: [200, 12],
    match: has('cr[eè]me ?fra[iî]che|cremefraiche|fraiche'),
    not: has('paprika|dressing|dress\\.|dip|sauce|chips')
  },
  maelk: {
    name: 'mælk', unit: 'ml', cat: 'mejeri', normal: [1000, 13],
    match: has('(?<![a-zæøå])(sød|let|mini|skummet|kærnemælk|økologisk )?mælk(?![a-zæøå])|minimælk|letmælk|sødmælk|skummetmælk'),
    not: has('chokolade|kakao|kokos|havre|plante|mandel|soja|ris|pulver|kærne|snitte|bøtte|is(?![a-zæøå])|drik|kondens|brød|bolle')
  },
  kokosmaelk: {
    name: 'kokosmælk', convert: { daase: 400 }, unit: 'ml', cat: 'kolonial', normal: [400, 12],
    match: has('kokosmælk|coconut milk|kokosfløde'),
    not: has('drik|is(?![a-zæøå])|yoghurt')
  },
  yoghurt: {
    name: 'yoghurt naturel', convert: { density: 1 }, unit: 'g', cat: 'mejeri', normal: [1000, 18],
    match: has('yoghurt naturel|naturel yoghurt'),
    not: has('græsk|tyrkisk|skyr|drik|frugt|vanilje|jordbær|müsli|granola|is(?![a-zæøå])')
  },
  revet_ost: {
    name: 'revet ost', convert: { density: 0.4 }, unit: 'g', cat: 'mejeri', normal: [175, 18],
    match: has('revet ost|revet .{0,20}ost|pizzaost|gratinost|ost.{0,10}revet|reven ost|pizza ?topping'),
    not: has('gulerod|kokos|citron|appelsin|ingefær|parmesan|mozzarella|cheddar')
  },
  mozzarella: {
    name: 'mozzarella', convert: { stk: 125 }, unit: 'g', cat: 'mejeri', normal: [125, 10],
    match: has('mozzarella'),
    not: has('revet|stick|snack|pizza|sandwich|burrata')
  },
  feta: {
    name: 'feta', convert: { stk: 200 }, unit: 'g', cat: 'mejeri', normal: [200, 16],
    match: has('feta|salattern|salatost|hvid ost i tern|græsk salatost'),
    not: has('dressing|dip|pesto|salat med|tærte')
  },
  parmesan: {
    name: 'parmesan', convert: { density: 0.4 }, unit: 'g', cat: 'mejeri', normal: [100, 22],
    match: has('parmesan|parmigiano'),
    not: has('chips|kiks|snack|dressing|pesto')
  },
  smor: {
    name: 'smør', convert: { density: 0.95 }, unit: 'g', cat: 'basis', normal: [250, 22], staple: true,
    match: has('(?<![a-zæøå])smør(?![a-zæøå])|smørbar|bagemargarine|plantesmør'),
    not: has('smørrebrød|pålæg|kakao|jordnød|peanut|cookie|kage|kiks|brød|hvidløgssmør|kryddersmør|baguette|flute|croissant')
  },

  // Frugt & grønt
  kartofler: {
    name: 'kartofler', convert: { stk: 100 }, unit: 'g', cat: 'gront', normal: [2000, 22],
    match: has('kartofler|kartoffel(?!mos|chips|salat|mel)|bagekartof|nye kartofler|kartofler'),
    not: has('skruer|i glas|chips|mos|salat|både|pommes|fritter|frit|rösti|røsti|pinsa|gratin|sticks|snack|søde|sød kartof|bataljon|flødekartof|kroketter|hasselback|frost|frossen')
  },
  sode_kartofler: {
    name: 'søde kartofler', unit: 'g', cat: 'gront', normal: [1000, 25], gPerStk: 400,
    match: has('søde kartof|sød kartof|sødkartof'),
    not: has('chips|fritter|frit|frost|frossen|mos|snack')
  },
  loeg: {
    name: 'løg', unit: 'stk', cat: 'gront', normal: [10, 12], gPerStk: 100,
    match: word('løg|gule løg|løg i net'),
    not: has('rød|skalotte|forårs|purløg|stegte|ristede|syltede|ringe|chips|sovs|sauce|dip|pulver|suppe|marmelade|kryddersalt')
  },
  forarsloeg: {
    name: 'forårsløg', unit: 'stk', cat: 'gront', normal: [1, 8],
    match: has('forårsløg'),
    not: has('dip|chips')
  },
  hvidloeg: {
    name: 'hvidløg', unit: 'stk', cat: 'gront', normal: [30, 12], gPerStk: 5, pcsAs: 10, label: 'fed',
    match: word('hvidløg|hvidløgsfed'),
    not: has('smør|brød|flute|grissini|dressing|dip|sauce|pulver|granulat|salt|olie|pasta|chips|pesto|aioli|gyros|mørbrad|kotelet|flæsk|kylling|med hvidløg|/hvidløg|i chili|& urter|philadelphia|krydderolie|crouton')
  },
  gulerod: {
    name: 'gulerødder', unit: 'stk', cat: 'gront', normal: [12, 12], gPerStk: 85,
    match: has('gulerod|gulerødder|gulerød'),
    not: has('juice|kage|revne|revet|salat|snack|stænger|chips|mos|mix|blanding|frost|ærter')
  },
  broccoli: {
    name: 'broccoli', unit: 'stk', cat: 'gront', normal: [1, 15], gPerStk: 400,
    match: has('broccoli|brocolli'),
    not: has('blomkål|rosenkål|broccolini|asparges|frost|frossen|blanding|wok|mix|tærte|suppe|mos|ris(?![a-zæøå])|-ris|sris')
  },
  blomkaal: {
    name: 'blomkål', unit: 'stk', cat: 'gront', normal: [1, 15], gPerStk: 700,
    match: has('blomkål'),
    not: has('frost|frossen|ris|mos|blanding|mix|suppe|gratin|broccoli|rosenkål')
  },
  hvidkaal: {
    name: 'hvidkål', unit: 'stk', cat: 'gront', normal: [1, 14], gPerStk: 900,
    match: has('hvidkål'),
    not: has('salat|coleslaw|frost|stuvet')
  },
  peberfrugt: {
    name: 'peberfrugt', unit: 'stk', cat: 'gront', normal: [1, 7], gPerStk: 160,
    match: has('peberfrugt|(?<![a-zæøå])(rød|gul|grøn|orange|gul/orange|øko\\.) peber(?![a-zæøå])'),
    not: has('grillede|syltede|frost|pesto|spread|chips|pulver|dip|hummus|fyldte|skinke|sauce|mix')
  },
  agurk: {
    name: 'agurk', unit: 'stk', cat: 'gront', normal: [1, 8], gPerStk: 350,
    match: word('agurk|agurker|slangeagurk|snackagurker'),
    not: has('syltede|asie|salat|pickles|cornichon')
  },
  tomater: {
    name: 'tomater', convert: { daase: 400 }, unit: 'g', cat: 'gront', normal: [500, 20], gPerStk: 100,
    match: has('(?<![a-zæøå])tomater|cherrytomat|snacktomat|blommetomat|cocktailtomat|bøftomat|vintomat'),
    not: has('cherry|blomme|cocktail|hakkede|flåede|dåse|soltørrede|passata|ketchup|pur[eé]|suppe|sauce|pesto|juice|tørrede|på glas')
  },
  hakkede_tomater: {
    name: 'hakkede tomater', convert: { daase: 400 }, unit: 'g', cat: 'kolonial', normal: [400, 7],
    match: has('hakkede tomater|tomater på dåse|tomater i tern'),
    not: has('suppe|ketchup|chili sauce')
  },
  tomatpure: {
    name: 'tomatpuré', convert: { daase: 140, density: 1.1 }, unit: 'g', cat: 'kolonial', normal: [140, 9],
    match: has('tomatpur'),
    not: has('suppe')
  },
  squash: {
    name: 'squash', unit: 'stk', cat: 'gront', normal: [1, 10], gPerStk: 300,
    match: has('squash|courgette|zucchini'),
    not: has('butternut|spaghetti|saft|drik|frost|nudler|spaghetti|sirup|kage|tuborg|coca|fanta|schweppes|sodavand|pepsi|faxe')
  },
  champignon: {
    name: 'champignon', convert: { density: 0.5 }, unit: 'g', cat: 'gront', normal: [250, 15],
    match: has('champignon'),
    not: has('tørrede|suppe|sauce|sovs|dåse|konserv|ristede|marinerede|på glas|pizza|frost|paté|pate|postej|pålæg|sky|risotto')
  },
  spinat: {
    name: 'spinat', convert: { density: 0.3, pakke: 200 }, unit: 'g', cat: 'gront', normal: [200, 16],
    match: has('spinat'),
    not: has('juice|baby|frost|frossen|hakket|flødestuvet|tærte|lasagne|pizza|pande|bøf|fyldt|tortellini|ravioli|wrap|dip|indbagt|laks|rejer|sauce|risotto|fettuccine|pasta')
  },
  salat: {
    name: 'salat', convert: { density: 0.1 }, unit: 'g', cat: 'gront', normal: [150, 15], gPerStk: 250,
    match: has('salat ?mix|salatblanding|salathoved|blandet salat|frisk salat|salatbuket|babyleaf'),
    not: has('kartoffel|pasta|tun|æg|reje|høns|italiensk|waldorf|skaldyr|kylling|cæsar|caesar|dressing|bowl|kartofel|prosciutto|pizza')
  },
  majs: {
    name: 'majs', convert: { daase: 300, density: 0.6 }, unit: 'g', cat: 'kolonial', normal: [300, 10],
    match: word('majs|majskorn|majskolber?|sukkermajs|perlemajs'),
    not: has('polenta|chips|mel|popcorn|snack|stivelse|tortilla|nachos|kiks|crisps|pops')
  },
  aerter: {
    name: 'ærter', convert: { density: 0.6 }, unit: 'g', cat: 'frost', normal: [450, 16],
    match: has('(?<![a-zæøåk])ærter(?![a-zæøå])|grønne ærter|haveærter'),
    not: has('sukker|slik|kikærter|snack|wasabi|mos|suppe|split')
  },
  groenne_bonner: {
    name: 'grønne bønner', convert: { density: 0.5 }, unit: 'g', cat: 'frost', normal: [450, 18],
    match: has('grønne bønner|haricots? verts?|bønner, grønne'),
    not: has('snack|kaffe')
  },
  kikaerter: {
    name: 'kikærter', convert: { daase: 400 }, unit: 'g', cat: 'kolonial', normal: [400, 9],
    match: has('kikærter'),
    not: has('snack|chips|hummus|mel|ristede')
  },
  bonner: {
    name: 'bønner', convert: { daase: 400 }, unit: 'g', cat: 'kolonial', normal: [400, 9],
    match: has('kidneybønner|sorte bønner|chilibønner|bønner i chili|hvide bønner|(?<![a-zæøå])bønner(?![a-zæøå])'),
    not: has('kaffe|grønne|snack|chips|vanilje|haricot|asparges|edamame|helbønner|hele bønner|espresso')
  },
  linser: {
    name: 'røde linser', convert: { density: 0.85 }, unit: 'g', cat: 'kolonial', normal: [500, 20],
    match: word('røde (split)?linser|linser,? røde'),
    not: has('kontakt|chips|snack|pasta|suppe')
  },
  porre: {
    name: 'porre', unit: 'stk', cat: 'gront', normal: [1, 6], gPerStk: 250,
    match: word('porre|porrer'),
    not: has('suppe|tærte|frost|farser')
  },
  citron: {
    name: 'citron', unit: 'stk', cat: 'gront', normal: [1, 4], gPerStk: 110,
    match: word('citron|citroner'),
    not: has('saft|vand|te|kage|peber|marmelade|is|sodavand|drik|tærte|curd|likør|øl|lemonade|marineret|kylling|med citron|rosmarin|yoghurt|cheasy|fromage')
  },
  lime: {
    name: 'lime', unit: 'stk', cat: 'gront', normal: [1, 4], gPerStk: 70,
    match: word('lime|limefrugt|limefrugter'),
    not: has('sodavand|vand|juice|saft|kondi|cola|øl|cider|chips|is|drik|sirup|7up|sprite|pepsi|mojito|tonic')
  },
  avocado: {
    name: 'avocado', unit: 'stk', cat: 'gront', normal: [1, 8], gPerStk: 170,
    match: has('avocado'),
    not: has('creme|dip|guacamole|olie|frost|frossen')
  },
  ingefaer: {
    name: 'frisk ingefær', convert: { stk: 30, density: 0.6 }, unit: 'g', cat: 'gront', normal: [100, 6],
    match: has('ingefær'),
    not: has('marmelade|shot|juice|kage|drik|te|øl|syltet|kiks|pulver|chokolade|bolsje|ale|lemon|stødt')
  },
  mango: {
    name: 'mango', unit: 'stk', cat: 'gront', normal: [1, 10], gPerStk: 350,
    match: word('mango|mangoer'),
    not: has('juice|chutney|is(?![a-zæøå])|drik|smoothie|saft|lassi|dressing|tørret|sorbet|sodavand|naturens|pind')
  },
  krydderurter: {
    name: 'friske krydderurter', convert: { mlPerStk: 100, gPerStk: 30, kvist: 0.2 }, unit: 'stk', cat: 'gront', normal: [1, 14], label: 'bundt',
    match: word('krydderurter|persille|basilikum|dild|koriander|purløg|mynte'), gPerStk: 30, minAmount: 0.9,
    not: has('thai|tørret|pesto|frost|frossen|smør|salt|olie|rod|ost|sauce|stødt|\\(hel\\)|frø|dellen|juice|te(?![a-zæøå])|pastil|choko')
  },
  frost_gront: {
    name: 'frosne grøntsager', unit: 'g', cat: 'frost', normal: [750, 18],
    match: has('wokgrøntsager|wokblanding|grøntsagsblanding|frosne grøntsager|grøntsager.{0,10}frost|harvest best grøntsager|wok ?mix'),
    not: has('suppe|lasagne|pizza|færdig')
  },

  // Kolonial & brød
  ris: {
    name: 'ris', convert: { density: 0.85 }, unit: 'g', cat: 'kolonial', normal: [1000, 18],
    match: has('(?<![a-zæøå])ris(?![a-zæøå])|jasminris|parboiled|langkornet'),
    not: has('basmati|risotto|grød|brune|fuldkorn|risalamande|riskiks|à la|grød|blomkål|broccoli|papir|nudler|mel|chips|mælk|drik|kager|kiks|snack|vafler|crisp|cuisine|creme|risbar|riceup')
  },
  pasta: {
    name: 'pasta', convert: { density: 0.5 }, unit: 'g', cat: 'kolonial', normal: [500, 12],
    match: has('(?<![a-zæøå])pasta(?![a-zæøå])|spaghetti|penne|fusilli|farfalle|tagliatelle|makaroni|rigatoni|linguine|skruer|pastaskruer'),
    not: has('kartof|frisk|fuldkorn|salat|sauce|pesto|færdigret|lasagne|tortellini|ravioli|fyldt|squash|suppe|snack|ret(?![a-zæøå])')
  },
  lasagneplader: {
    name: 'lasagneplader', convert: { stk: 20 }, unit: 'g', cat: 'kolonial', normal: [500, 16],
    match: has('lasagneplade|lasagnaplade'),
    not: has('frisk')
  },
  nudler: {
    name: 'nudler', convert: { stk: 60, pakke: 250 }, unit: 'g', cat: 'kolonial', normal: [250, 12],
    match: has('ægnudler|udon|(?<![a-zæøå])nudler(?![a-zæøå])|hvedenudler|wok ?nudler'),
    not: has('ris|fuldkorn|instant|cup|kop|suppe|snack|mama|yum|squash|samyang|nissin|koka|indomie|shin|smag')
  },
  tortillas: {
    name: 'tortillas', convert: { pakke: 8 }, unit: 'stk', cat: 'brod', normal: [8, 16], gPerStk: 40,
    match: has('tortilla|wraps'),
    not: has('chips|nachos|snack|crisps|pizza|færdig')
  },
  burgerboller: {
    name: 'burgerboller', unit: 'stk', cat: 'brod', normal: [4, 16], gPerStk: 65,
    match: has('burgerbolle|burgerbrød|briochebolle|hamburgerbolle|bøfbolle|briocheburger'),
    not: null
  },
  pita: {
    name: 'pitabrød', unit: 'stk', cat: 'brod', normal: [6, 14], gPerStk: 70,
    match: has('pita'),
    not: has('chips|snack|pizza')
  },
  pizzadej: {
    name: 'pizzadej', convert: { stk: 400 }, unit: 'g', cat: 'kolonial', normal: [400, 16],
    match: has('pizzadej|pizzabund|pizza dej'),
    not: null
  },
  tacokrydderi: {
    name: 'tacokrydderi', convert: { pakke: 28, density: 0.5 }, unit: 'g', cat: 'kolonial', normal: [28, 9],
    match: has('taco ?krydder|taco ?mix|taco seasoning|tacokrydderi|taco spice'),
    not: null
  },
  karrypasta: {
    name: 'rød karrypasta', convert: { density: 1 }, unit: 'g', cat: 'kolonial', normal: [100, 16],
    match: has('karry ?pasta|curry ?paste|red curry|rød karry|green curry|grøn karry'),
    not: has('suppe|færdigret|thaibox|blanding|lækkert|mix|sauce')
  },
  pesto: {
    name: 'pesto', convert: { density: 1, pakke: 190 }, unit: 'g', cat: 'kolonial', normal: [190, 22],
    match: word('pesto|pesto genovese|pesto rosso|pesto verde'),
    not: has('peberfrugt|ajvar|chips|pasta med|tortellini|ravioli')
  },

  remoulade: {
    name: 'remoulade', unit: 'g', cat: 'kolonial', normal: [375, 15],
    match: word('remoulade'),
    not: has('karry|chips')
  },
  rodbeder: {
    name: 'rødbeder', unit: 'g', cat: 'gront', normal: [1000, 15], gPerStk: 150,
    match: has('rødbede'),
    not: has('syltede|skiver|glas|kogte|chips|juice|hummus|carpaccio|salat|bowl|tærte')
  },
  // Basisvarer – ikke med i prisen, medmindre brugeren slår dem til
  salt: {
    name: 'salt', convert: { density: 1.2 }, unit: 'g', cat: 'basis', normal: [1000, 8], staple: true,
    match: word('salt|havsalt|bordsalt|fint salt'),
    not: has('flage|groft|chips|lår|stykke|kød|snack|mix|focaccia|nød|peanut|smør|mandler|lakrids|karamel|salty')
  },
  peber: {
    name: 'peber', convert: { density: 0.5 }, unit: 'g', cat: 'basis', normal: [50, 18], staple: true,
    match: has('sort peber|peber,? sort|kværnet peber|peberkorn|stødt peber|hel peber'),
    not: has('sauce|skinke|bøf|salami|ost|mix|paté|pate|postej|grønne peber')
  },
  olie: {
    name: 'olie', unit: 'ml', cat: 'basis', normal: [1000, 30], staple: true,
    match: has('rapsolie|solsikkeolie|madolie|stegeolie'),
    not: has('krydder|oliven &|i olie|chili|hvidløg|spray|dressing|tun|sild|sardin')
  },
  hvedemel: {
    name: 'hvedemel', convert: { density: 0.55 }, unit: 'g', cat: 'basis', normal: [1000, 10], staple: true,
    match: word('hvedemel|bage hvedemel'),
    not: has('fuldkorn|gluten')
  },
  sukker: {
    name: 'sukker', convert: { density: 0.85 }, unit: 'g', cat: 'basis', normal: [1000, 12], staple: true,
    match: word('sukker|stødt melis'),
    not: has('squash|saft|nul sukker|u/sukker|m/sukker|uden sukker|vanilje|flormelis|farin|kandis|sukkerfri')
  },
  bouillon: {
    name: 'bouillon', convert: { mlPerStk: 500, stk: 1 }, unit: 'stk', cat: 'basis', normal: [12, 15], staple: true, label: 'terning', gPerStk: 10,
    match: has('bouillon'),
    not: has('suppe|ret|flydende|fond')
  },
  eddike: {
    name: 'eddike', unit: 'ml', cat: 'basis', normal: [500, 10], staple: true,
    match: has('eddike'),
    not: has('cider|balsam|vin|æble|ris|sild|agurk|rødbede')
  },
  soja: {
    name: 'sojasauce', unit: 'ml', cat: 'basis', normal: [150, 15], staple: true,
    match: has('soja ?sauce|sojasovs|soya ?sauce|(?<![a-zæøå])soja(?![a-zæøå])'),
    not: has('dressing|marinade|bønner|drik|mælk|yoghurt|fars|hakket')
  },
  honning: {
    name: 'honning', convert: { density: 1.4 }, unit: 'g', cat: 'basis', normal: [450, 30], staple: true,
    match: has('honning'),
    not: has('akacie|melon|kyl|lårfilet|chili|sennep|dressing|kage|müsli|granola|yoghurt|skinke|marinade')
  },
  paprika: {
    name: 'paprika', convert: { density: 0.45 }, unit: 'g', cat: 'basis', normal: [45, 10], staple: true,
    match: word('paprika|sød paprika|mild paprika'),
    not: has('røget|chips|chorizo|pølse|ost|snack|m/')
  },
  spidskommen: { name: 'spidskommen', convert: { density: 0.45 }, unit: 'g', cat: 'basis', normal: [33, 20], staple: true, match: has('spidskommen'), not: null },
  karry: {
    name: 'karry', convert: { density: 0.45 }, unit: 'g', cat: 'basis', normal: [35, 11], staple: true,
    match: word('karry|karrypulver|currypulver|karry madras'),
    not: has('sild|salat|bidder|pasta|sauce|ketchup|dressing|kylling|ret|mayo|paste')
  },
  oregano: { name: 'oregano', convert: { density: 0.2 }, unit: 'g', cat: 'basis', normal: [10, 7], staple: true, match: word('oregano'), not: has('øko') },
  timian: { name: 'timian', convert: { density: 0.2 }, unit: 'g', cat: 'basis', normal: [30, 8], staple: true, match: word('timian|tørret timian'), not: has('frisk|potte') },
  chili: {
    name: 'chiliflager', convert: { density: 0.4 }, unit: 'g', cat: 'basis', normal: [40, 16], staple: true,
    match: has('chiliflager|chili flager|knust chili'),
    not: null
  },
  rasp: { name: 'rasp', convert: { density: 0.4 }, unit: 'g', cat: 'basis', normal: [200, 10], staple: true, match: word('rasp'), not: has('panko') },

  // Added with the imported recipes (Arla, Valdemarsro, Madens Verden, Mummum).
  spegeskinke: {
    name: 'spegeskinke', unit: 'g', cat: 'kod', normal: [100, 22], convert: { skive: 15, stk: 15 },
    match: has('spegeskinke|lufttørret skinke'), not: has('pølse|salami')
  },
  skinke: {
    name: 'skinke i tern', unit: 'g', cat: 'kod', normal: [300, 30], convert: { skive: 20 }, minAmount: 100,
    match: has('skinketern|skinke i tern|skinkekød'), not: has('spege|serrano|parma|røget pålæg|salat')
  },
  andebryst: {
    name: 'andebryst', unit: 'g', cat: 'kod', normal: [350, 60], convert: { stk: 350 },
    match: has('andebryst|andelår|andeconfit'), not: has('fedt|pålæg')
  },
  halloumi: {
    name: 'halloumi', unit: 'g', cat: 'mejeri', normal: [200, 22], convert: { stk: 200 },
    match: has('halloumi|grillost'), not: null
  },
  mayonnaise: {
    name: 'mayonnaise', unit: 'g', cat: 'kolonial', normal: [375, 18], convert: { density: 0.95 },
    match: has('mayonnaise|(?<![a-zæøå])mayo(?![a-zæøå])'), not: has('chili|remoulade|salat|dressing|aioli')
  },
  vin: {
    name: 'vin', unit: 'ml', cat: 'drikke', normal: [750, 50],
    match: has('hvidvin|rødvin|kogevin|madlavningsvin'), not: has('eddike|sauce|gløgg|suppe|alkoholfri'), maxAmount: 1000
  },
  aeble: {
    name: 'æbler', unit: 'stk', cat: 'gront', normal: [6, 20], gPerStk: 150,
    match: word('æbler?|æble'), not: has('juice|most|chips|kage|eddike|mos|saft|cider|tørrede')
  },
  appelsin: {
    name: 'appelsin', unit: 'stk', cat: 'gront', normal: [1, 4], gPerStk: 200,
    match: word('appelsiner?'), not: has('juice|saft|marmelade|chokolade|drik')
  },
  ananas: {
    name: 'ananas', unit: 'g', cat: 'kolonial', normal: [500, 15], convert: { daase: 500, stk: 1200 },
    match: has('ananas'), not: has('juice|saft|tørret')
  },
  granataeble: {
    name: 'granatæble', unit: 'stk', cat: 'gront', normal: [1, 15], gPerStk: 300,
    match: has('granatæble'), not: has('juice|saft|melasse')
  },
  bladselleri: {
    name: 'bladselleri', unit: 'stk', cat: 'gront', normal: [1, 12], gPerStk: 400, convert: { kvist: 0.12 },
    match: has('bladselleri|stilkselleri'), not: null
  },
  knoldselleri: {
    name: 'knoldselleri', unit: 'stk', cat: 'gront', normal: [1, 12], gPerStk: 600,
    match: has('knoldselleri|(?<![a-zæøå])selleri(?![a-zæøå])'), not: has('blad|stilk|salt|salat')
  },
  graeskar: {
    name: 'græskar', unit: 'stk', cat: 'gront', normal: [1, 25], gPerStk: 1000,
    match: has('græskar(?!kerner)'), not: has('hokkaido|butternut|kerner|suppe|frø|olie|baguette|boller|brød|solsikke')
  },
  frisk_chili: {
    name: 'frisk chili', unit: 'stk', cat: 'gront', normal: [3, 10], gPerStk: 15,
    match: has('^(øko\\.? |friske? )?(rød(e)? |grøn(ne)? )?chili(peber|pebre|er)?( mix| rød| grøn| øko\\.?)*$'),
    not: has('sauce|flager|pulver|krydderi|con carne|sin carne|chips|olie|ketchup|mayo|nødder|pasta|chok|pølse|dip|bønner')
  },
  jalapenos: {
    name: 'jalapeños', unit: 'g', cat: 'kolonial', normal: [200, 15],
    match: has('jalape'), not: has('chips|dip|ost')
  },
  pak_choi: {
    name: 'pak choi', unit: 'stk', cat: 'gront', normal: [2, 15], gPerStk: 150,
    match: has('pak ?choi|bok ?choy'), not: null
  },
  bonnespirer: {
    name: 'bønnespirer', unit: 'g', cat: 'gront', normal: [200, 12],
    match: has('bønnespirer|mungbønnespirer|bønnespire'), not: null
  },
  nodder: {
    name: 'nødder', unit: 'g', cat: 'kolonial', normal: [200, 22], convert: { density: 0.6 },
    match: has('nøddemix|blandede nødder|nøddeblanding'),
    not: has('chokolade|smør|mel|drik|mælk|olie|is(?![a-zæøå])|kage|bar(?![a-zæøå])|mix med')
  },
  kapers: {
    name: 'kapers', unit: 'g', cat: 'kolonial', normal: [100, 12], convert: { density: 0.7 },
    match: has('kapers'), not: null
  },
  oliven: {
    name: 'oliven', unit: 'g', cat: 'kolonial', normal: [200, 15], convert: { density: 0.6 },
    match: has('oliven(?!olie)'), not: has('olie|tapenade')
  },
  chilisauce: {
    name: 'chilisauce', unit: 'ml', cat: 'kolonial', normal: [300, 18],
    match: has('chilisauce|chili sauce'),
    not: has('sweet|sød|sriracha|chips|dip|verde|bønner')
  },
  woksauce: {
    name: 'woksauce', unit: 'ml', cat: 'kolonial', normal: [250, 25],
    match: has('woksauce|wok sauce'), not: has('chips|kylling|marineret|vinger')
  },
  nachos: {
    name: 'nachos', unit: 'g', cat: 'kolonial', normal: [200, 15],
    match: has('nachos|tortilla ?chips'), not: has('ost|dip|sauce')
  },
  brod: {
    name: 'brød', unit: 'g', cat: 'brod', normal: [500, 20], convert: { skive: 40, stk: 300 }, minAmount: 200,
    match: has('franskbrød|surdejsbrød|sandwichbrød|(?<![a-zæøå])brød(?![a-zæøå])'),
    not: has('boller|rasp|chips|krutonger|knæk|pita|naan|tortilla|burger|pølse|kage|med smør|hvidløg|fyldt|pizza|bake.?off|mix')
  },
  butterdej: {
    name: 'butterdej', unit: 'g', cat: 'frost', normal: [450, 18], convert: { pakke: 275, stk: 275 },
    match: has('butterdej|smørdej'), not: null
  },
  havregryn: { name: 'havregryn', unit: 'g', cat: 'basis', normal: [1000, 15], staple: true, convert: { density: 0.4 }, match: has('havregryn'), not: has('drik|bar|granola') },
  sesam: { name: 'sesamfrø', unit: 'g', cat: 'basis', normal: [100, 12], staple: true, convert: { density: 0.6 }, match: has('sesam'), not: has('olie|bolle|brød') },
  sennep: { name: 'sennep', unit: 'g', cat: 'basis', normal: [300, 12], staple: true, convert: { density: 1 }, match: has('sennep'), not: has('dijon|sød|frø|sild|pulver') },
  ketchup: { name: 'ketchup', unit: 'g', cat: 'basis', normal: [500, 15], staple: true, convert: { density: 1 }, match: has('ketchup'), not: null },
  gaer: { name: 'gær', unit: 'g', cat: 'basis', normal: [50, 3], staple: true, convert: { pakke: 50, stk: 50 }, match: has('(?<![a-zæøå])gær(?![a-zæøå])|tørgær'), not: null }
};

// ---------------------------------------------------------------------------------
// Én ingrediens er én bestemt vare. Står der basilikum i opskriften, hedder varen
// basilikum – i retten, på indkøbslisten og i prisopslaget. De generelle navne
// længere oppe (pasta, salat, friske krydderurter …) bruges kun, når opskriften
// selv er generel. Nye varer tilføjes her og får et navn i ingredient-aliases.js.
// ---------------------------------------------------------------------------------
const NOT_HERB = 'tørret|tørrede|pesto|frost|frossen|smør|salt|olie|rod|rødder|ost|dressing|sauce|krydderi|glas|stødt|\\(hel\\)|frø|dip|chips|pølse|skinke|laks|sild|dellen|juice|shot|pastil|tygge|chokolade|choko|bolsje|æble|lime|citron|is(?![a-zæøå])';
// A bunch or a pot is one; by weight 30 g is one. Less than that is a jar of the dried herb.
const herb = (name, key, o = {}) => ({
  name, unit: 'stk', cat: 'gront', label: 'bundt', normal: [1, 14], gPerStk: 30, minAmount: 0.9,
  convert: { mlPerStk: 100, gPerStk: 30, kvist: 0.2 },
  match: word(key), not: has(NOT_HERB), ...o
});
const spice = (name, key, o = {}) => ({
  name, unit: 'g', cat: 'basis', staple: true, normal: [30, 14], maxAmount: 150,
  convert: { density: 0.45, stk: 2 }, match: has(key), not: null, ...o
});
const item = (name, cat, unit, normal, key, not = null, o = {}) => ({
  name, unit, cat, normal, match: has(key), not: not ? has(not) : null, ...o
});

Object.assign(INGREDIENTS, {
  // Friske krydderurter
  persille: herb('persille', 'persille|kruspersille', { not: has(NOT_HERB + '|bredbl') }),
  bredbladet_persille: herb('bredbladet persille', 'bredbladet persille|persille,? bredbl\\.?(adet)?|persille bredbladet'),
  koriander: herb('frisk koriander', 'koriander'),
  basilikum: herb('basilikum', 'basilikum', { not: has(NOT_HERB + '|thai') }),
  dild: herb('dild', 'dild'),
  mynte: herb('mynte', 'mynte'),
  purlog: herb('purløg', 'purløg'),
  frisk_timian: herb('frisk timian', 'timian', { match: has('(frisk|potte|øko).{0,12}timian|timian.{0,12}(potte|frisk)'), not: has('tørret|stødt|glas') }),
  frisk_rosmarin: herb('frisk rosmarin', 'rosmarin', { match: has('(frisk|potte|øko).{0,12}rosmarin|rosmarin.{0,12}(potte|frisk)'), not: has('tørret|stødt|glas|kartof|kylling|skinke') }),
  frisk_salvie: herb('frisk salvie', 'salvie', { not: has('tørret|stødt|glas|bolsje|pastil') }),
  frisk_oregano: herb('frisk oregano', 'oregano', { match: has('(frisk|potte|øko).{0,12}oregano|oregano.{0,12}(potte|frisk)'), not: has('tørret|stødt|glas') }),
  citrongraes: item('citrongræs', 'gront', 'stk', [2, 15], 'citrongræs|lemongrass', 'pasta|te(?![a-zæøå])|olie', { convert: { mlPerStk: 15, kvist: 1 } }),
  ramslog: herb('ramsløg', 'ramsløg', { not: has('pesto|ost|salt|olie|pølse') }),

  // Kød og fisk
  kylling: item('kylling', 'kod', 'g', [400, 40], 'kyllingebryst|kyllingefilet|kyllingeinderfilet', 'pålæg|skiver|nugget|paner|røget|kebab|salat|wings|spyd|tikka|grillet|stegt', { minAmount: 200 }),
  kyllingeinderfilet: item('kyllingeinderfilet', 'kod', 'g', [400, 42], 'kylling.{0,6}inderfilet|inderfilet', 'pålæg|paner|nugget|røget|okse|svin|gris|kalkun', { minAmount: 200, convert: { stk: 50 } }),
  kyllingeoverlaar: item('kyllingeoverlår', 'kod', 'g', [600, 40], 'kyllingeoverlår|overlår', 'kalkun|pålæg|paner|grillet|stegt', { minAmount: 300, convert: { stk: 150 } }),
  kalkunbryst: item('kalkunbryst', 'kod', 'g', [400, 45], 'kalkunbryst|kalkunfilet|kalkunschnitz', 'pålæg|skiver|røget|paner', { minAmount: 200, convert: { stk: 150 } }),
  oksekod: item('oksekød', 'kod', 'g', [400, 60], 'oksekød i strimler|okse.{0,10}strimler|oksekød i tern|okseinderlår|okseklump', 'hakket|pålæg|færdig|burger', { minAmount: 200 }),
  oksemorbrad: item('oksemørbrad', 'kod', 'g', [400, 160], 'oksemørbrad|okse ?mørbrad', 'pålæg|sauce', { minAmount: 150, convert: { stk: 180 } }),
  oksefilet: item('oksefilet', 'kod', 'g', [400, 110], 'oksefilet', 'pålæg|røget', { minAmount: 150, convert: { stk: 200 } }),
  flanksteak: item('flanksteak', 'kod', 'g', [500, 90], 'flank ?steak', null, { minAmount: 200, convert: { stk: 500 } }),
  ribeye: item('ribeye', 'kod', 'g', [300, 90], 'rib ?eye', 'burger', { minAmount: 150, convert: { stk: 250 } }),
  oksetykkam: item('oksetykkam', 'kod', 'g', [1000, 110], 'tykkam', null, { minAmount: 400 }),
  nakkefilet: item('nakkefilet', 'kod', 'g', [1000, 60], 'nakkefilet', 'pålæg|røget|kotelet|pulled', { minAmount: 300 }),
  nakkekoteletter: item('nakkekoteletter', 'kod', 'g', [600, 40], 'nakkekotelet', 'røget|marinere', { minAmount: 250, convert: { stk: 180 } }),
  svinekam: item('svinekam', 'kod', 'g', [1000, 60], 'svinekam|flæskesteg|kamsteg', 'pålæg|færdig|skiver', { minAmount: 400 }),
  skinkestrimler: item('skinkestrimler', 'kod', 'g', [400, 35], 'skinkestrimler|skinke i strimler|wokstrimler', 'okse|kylling|pålæg', { minAmount: 200 }),
  hamburgerryg: item('hamburgerryg', 'kod', 'g', [500, 40], 'hamburgerryg', 'pålæg|skiver', { minAmount: 200 }),
  serranoskinke: item('serranoskinke', 'kod', 'g', [80, 22], 'serrano', 'pølse|salami|chips', { convert: { skive: 15, stk: 15 } }),
  parmaskinke: item('parmaskinke', 'kod', 'g', [80, 30], 'parma|prosciutto', 'pølse|salami|cotto|pizza', { convert: { skive: 15, stk: 15 } }),
  guanciale: item('guanciale', 'kod', 'g', [150, 35], 'guanciale|pancetta', null),
  chorizo: item('chorizo', 'kod', 'g', [200, 25], 'chorizo', 'pålæg|skiver|chips|pizza|ost', { convert: { stk: 100 } }),
  salsiccia: item('salsiccia', 'kod', 'g', [400, 40], 'salsiccia', 'pizza|pålæg', { minAmount: 200, convert: { stk: 100 } }),
  cocktailpolser: item('cocktailpølser', 'kod', 'g', [300, 22], 'cocktailpølser', null),
  brunchpolser: item('brunchpølser', 'kod', 'g', [350, 28], 'brunchpølser', null, { convert: { stk: 30 } }),
  kaalpolser: item('kålpølser', 'kod', 'g', [400, 35], 'kålpølse', null, { convert: { stk: 100 } }),
  tigerrejer: item('tigerrejer', 'fisk', 'g', [300, 50], 'tigerreje|kæmpereje|vannamei', 'tempura|panere|chips|sushi|laks|blæksprutte', { minAmount: 100, convert: { stk: 15 } }),
  torsk: item('torsk', 'fisk', 'g', [400, 60], 'torsk', 'rogn|lever|paner|røget|frikadel|fiskepinde|pålæg|tempura|gratin|fars|indbagt|klipfisk', { minAmount: 150, convert: { stk: 125 } }),
  roedspaette: item('rødspættefilet', 'fisk', 'g', [400, 55], 'rødspætte', 'paner|pålæg|fyldt', { minAmount: 150, convert: { stk: 100 } }),
  sej: item('mørksej', 'fisk', 'g', [400, 45], '(?<![a-zæøå])(mørk)?sej(filet|fileter)?(?![a-zæøå])', 'sprødbagt|paner|indbag|røget|fars|rejer|laks', { minAmount: 150, convert: { stk: 125 } }),
  kuller: item('kuller', 'fisk', 'g', [400, 55], 'kuller', 'paner|røget', { minAmount: 150, convert: { stk: 125 } }),
  hellefisk: item('hellefisk', 'fisk', 'g', [300, 70], 'hellefisk', 'røget|pålæg', { minAmount: 100, gPerStk: 125, convert: { stk: 125 } }),
  torskerogn: item('torskerogn', 'fisk', 'g', [200, 20], 'torskerogn', 'salat|pålæg', { convert: { daase: 200, stk: 200 } }),
  fiskefars: item('fiskefars', 'fisk', 'g', [400, 35], 'fiskefars', 'laks'),
  tunbof: item('tunbøf', 'fisk', 'g', [250, 50], 'tunbøf|tunsteak|tun ?steak', null, { convert: { stk: 125 } }),
  roeget_laks: item('røget laks', 'fisk', 'g', [100, 25], '(?<!varm)røget laks|koldrøget laks', 'varmrøget|salat|paté|smørepålæg'),
  varmroeget_laks: item('varmrøget laks', 'fisk', 'g', [125, 30], 'varmrøget laks', 'salat|paté'),
  ansjoser: item('ansjoser', 'fisk', 'g', [50, 15], 'ansjos', 'oliven|pizza', { convert: { stk: 4 } }),

  // Mejeri
  piskeflode: item('piskefløde', 'mejeri', 'ml', [250, 14], 'piskefløde', 'spray|sprøjte|skum|is(?![a-zæøå])'),
  madlavningsflode: item('madlavningsfløde', 'mejeri', 'ml', [250, 10], 'madlavningsfløde|kokkefløde|madfløde|mad fløde', 'ost'),
  flodeost: item('flødeost naturel', 'mejeri', 'g', [200, 14], 'flødeost|philadelphia', 'hvidløg|urter|purløg|peber|laks|rejer|ananas|chili|skinke|kage|pikant|karse|løg', { convert: { density: 1 } }),
  hvidlogsflodeost: item('hvidløgsflødeost', 'mejeri', 'g', [125, 14], 'flødeost.{0,25}hvidløg|hvidløg.{0,15}flødeost|philadelphia.{0,20}hvidløg', null, { whole: true, convert: { density: 1 } }),
  pikant_flodeost: item('pikant flødeost', 'mejeri', 'g', [125, 14], 'flødeost.{0,14}pikant|pikant.{0,14}flødeost', null, { whole: true, convert: { density: 1 } }),
  mascarpone: item('mascarpone', 'mejeri', 'g', [250, 18], 'mascarpone', 'is(?![a-zæøå])|kage|tiramisu', { convert: { density: 1 } }),
  creme_fraiche_18: item('creme fraiche 18 %', 'mejeri', 'g', [200, 12], '(cr[eè]me ?fra[iî]che|cremefraiche|fraiche).{0,12}18 ?%', 'dressing|dip|paprika', { convert: { density: 1 } }),
  creme_fraiche_38: item('creme fraiche 38 %', 'mejeri', 'g', [200, 15], '(cr[eè]me ?fra[iî]che|cremefraiche|fraiche).{0,12}38 ?%', 'dressing|dip', { convert: { density: 1 } }),
  graesk_yoghurt: item('græsk yoghurt', 'mejeri', 'g', [1000, 25], 'græsk.{0,8}yog|yoghurt.{0,10}græsk|yoghurt 10 ?%|tyrkisk yoghurt', 'drik|frugt|vanilje|jordbær|honning|müsli|granola|is(?![a-zæøå])', { convert: { density: 1 } }),
  skyr: item('skyr naturel', 'mejeri', 'g', [1000, 22], 'skyr', 'vanilje|jordbær|bær|frugt|drik|müsli|kokos|pære|æble|mango|blåbær|hindbær|citron', { convert: { density: 1 } }),
  kvark: item('kvark', 'mejeri', 'g', [450, 14], 'kvark', 'vanilje|frugt|bær', { convert: { density: 1 } }),
  cheddar: item('cheddar', 'mejeri', 'g', [200, 22], 'cheddar', 'chips|snack|burger(?!ost)|dip|sauce|pølse|nachos', { convert: { density: 0.4, skive: 20 } }),
  havarti: item('havarti', 'mejeri', 'g', [300, 28], 'havarti', 'pålæg', { convert: { density: 0.4, skive: 20 } }),
  hytteost: item('hytteost', 'mejeri', 'g', [450, 16], 'hytteost', 'ananas|purløg|karse', { convert: { density: 1 } }),
  ricotta: item('ricotta', 'mejeri', 'g', [250, 14], 'ricotta', 'ravioli|tortellini|pasta|spinat', { convert: { density: 1 } }),
  burrata: item('burrata', 'mejeri', 'g', [125, 20], 'burrata', 'pizza', { convert: { stk: 125 } }),
  revet_mozzarella: item('revet mozzarella', 'mejeri', 'g', [175, 16], 'revet.{0,10}mozzarella|mozzarella.{0,10}revet|pizzaost|pizza ?topping', null, { convert: { density: 0.4 } }),
  pastaost: item('pastaost', 'mejeri', 'g', [100, 20], 'pastaost|parmesan|grana padano|parmigiano', 'chips|kiks|snack|dressing|pesto', { convert: { density: 0.4 } }),
  pecorino: item('pecorino', 'mejeri', 'g', [150, 30], 'pecorino', 'pesto|chips', { convert: { density: 0.4 } }),

  // Frugt & grønt
  roedloeg: item('rødløg', 'gront', 'stk', [5, 10], '(?<![a-zæøå])rødløg', 'syltede|stegte|ristede|marmelade|chutney|dip', { gPerStk: 100 }),
  skalotteloeg: item('skalotteløg', 'gront', 'stk', [8, 12], 'skalotteløg|bananskalotte', 'syltede|stegte|ristede', { gPerStk: 30 }),
  syltede_roedloeg: item('syltede rødløg', 'kolonial', 'g', [300, 18], 'syltede rødløg|rødløg,? syltede|pickled.{0,8}løg', null, { convert: { density: 0.6 } }),
  spidskaal: item('spidskål', 'gront', 'stk', [1, 14], 'spidskål', 'rød|salat|coleslaw|frost|stuvet', { gPerStk: 800 }),
  roed_spidskaal: item('rød spidskål', 'gront', 'stk', [1, 18], 'rød spidskål|spidskål,? rød', 'salat|coleslaw', { gPerStk: 800 }),
  groenkaal: item('grønkål', 'gront', 'g', [200, 15], 'grønkål', 'frost|frossen|stuvet|chips|suppe|pesto', { convert: { density: 0.15 }, gPerStk: 300 }),
  savoykaal: item('savoykål', 'gront', 'stk', [1, 18], 'savoykål', null, { gPerStk: 800 }),
  rosenkaal: item('rosenkål', 'gront', 'g', [500, 15], 'rosenkål', 'frost|frossen|blomkål|broccoli'),
  broccolini: item('broccolini', 'gront', 'g', [200, 20], 'broccolini|aspargesbroccoli|bimi', null, { convert: { stk: 200 } }),
  persillerod: item('persillerod', 'gront', 'stk', [3, 15], 'persillerod|persillerødder', 'chips|mos', { gPerStk: 120 }),
  roed_peberfrugt: item('rød peberfrugt', 'gront', 'stk', [1, 7], 'peberfrugt|(?<![a-zæøå])rød peber(?![a-zæøå])', 'grøn|gul|orange|mix|trio|grillede|syltede|frost|pesto|spread|chips|pulver|dip|hummus|fyldte|skinke|sauce|ajvar|spids|snack', { gPerStk: 160 }),
  groen_peberfrugt: item('grøn peberfrugt', 'gront', 'stk', [1, 7], 'grøn(ne)? peber|peberfrugt.{0,8}grøn', 'grillede|syltede|frost|sauce|korn', { gPerStk: 160 }),
  gul_peberfrugt: item('gul peberfrugt', 'gront', 'stk', [1, 7], 'gul(e)? peber|peberfrugt.{0,8}gul', 'grillede|syltede|frost|sauce', { gPerStk: 160 }),
  cherrytomater: item('cherrytomater', 'gront', 'g', [250, 15], 'cherrytomat|cherry ?tomat', 'dåse|hakkede|soltørrede|tørrede|sauce|på glas', { gPerStk: 15 }),
  blommetomater: item('blommetomater', 'gront', 'g', [500, 18], 'blommetomat', 'dåse|hakkede|flåede|soltørrede|sauce', { gPerStk: 70 }),
  cocktailtomater: item('cocktailtomater', 'gront', 'g', [250, 15], 'cocktailtomat', 'dåse|soltørrede', { gPerStk: 30 }),
  soltorrede_tomater: item('soltørrede tomater', 'kolonial', 'g', [280, 20], 'soltørrede tomater|tørrede tomater', 'pesto|ost|pølse|brød|dip|hummus|tapenade', { convert: { density: 0.6, stk: 8, pakke: 280 } }),
  aubergine: item('aubergine', 'gront', 'stk', [1, 12], 'aubergine', 'grillede|dip|pesto|frost|lasagne|moussaka', { gPerStk: 300 }),
  hokkaido: item('hokkaidogræskar', 'gront', 'stk', [1, 20], 'hokkaido', 'suppe|kerner', { gPerStk: 1000 }),
  butternut: item('butternut squash', 'gront', 'stk', [1, 20], 'butternut', 'suppe|frost', { gPerStk: 1000 }),
  svampe: item('svampe', 'gront', 'g', [250, 15], 'champignon|østershatte|portobello|svampe(?!suppe)', 'tørrede|suppe|sauce|sovs|dåse|konserv|ristede|marinerede|på glas|pizza|frost|paté|pate|postej|pålæg|sky|risotto', { convert: { density: 0.5 } }),
  toerrede_svampe: item('tørrede karl johan-svampe', 'kolonial', 'g', [20, 25], 'karl johan|tørrede svampe', 'risotto|sauce|suppe'),
  babyspinat: item('babyspinat', 'gront', 'g', [150, 15], 'baby ?spinat', 'frost|frossen', { convert: { density: 0.3 } }),
  frossen_spinat: item('frossen spinat', 'frost', 'g', [450, 14], 'spinat', 'juice|øko\\. spinat|^spinat$|baby|frisk|flødestuvet|stuvet|tærte|lasagne|pizza|pande|bøf|fyldt|tortellini|ravioli|wrap|dip|indbagt|laks|rejer|sauce|risotto|fettuccine|pasta|pesto', { minAmount: 300 }),
  rucola: item('rucola', 'gront', 'g', [75, 12], 'rucola|ruccola', 'pesto|pizza|mix', { convert: { density: 0.1 } }),
  hjertesalat: item('hjertesalat', 'gront', 'stk', [2, 14], 'hjertesalat|salathjerter|little gem', null, { gPerStk: 150 }),
  romainesalat: item('romainesalat', 'gront', 'stk', [1, 16], 'romaine', 'cæsar|caesar|kylling', { gPerStk: 300 }),
  feldsalat: item('feldsalat', 'gront', 'g', [100, 15], 'feldsalat', null, { convert: { density: 0.1 } }),
  kroelsalat: item('krølsalat', 'gront', 'stk', [1, 14], 'krølsalat|lollo', null, { gPerStk: 200 }),
  icebergsalat: item('icebergsalat', 'gront', 'stk', [1, 12], 'iceberg', 'mix|strimlet|snittet', { gPerStk: 400 }),
  edamame: item('edamamebønner', 'frost', 'g', [400, 22], 'edamame', 'snack|ristede|tørrede|pasta|spaghetti', { convert: { density: 0.6 } }),
  sukkeraerter: item('sukkerærter', 'gront', 'g', [150, 15], 'sukkerærter|slikærter', 'frost|mix|blanding', { convert: { density: 0.4 } }),
  groenne_asparges: item('grønne asparges', 'gront', 'g', [250, 25], 'asparges', 'hvide|glas|dåse|suppe|bønner|tærte|broccoli|kartofler|frost|skinke|mini|snitter|høns|indbagt|risotto|slik|røræg', { convert: { stk: 25, bundt: 250 } }),
  syltede_agurker: item('syltede agurker', 'kolonial', 'g', [550, 14], 'syltede agurker|agurker,? syltede|drueagurker|cornichon|pickles', 'burger(?!agurk)|remoulade', { convert: { density: 0.6, stk: 30 } }),
  mangochutney: item('mangochutney', 'kolonial', 'g', [300, 20], 'mango ?chutney', null, { convert: { density: 1.2 } }),
  ananasjuice: item('ananasjuice', 'drikke', 'ml', [1000, 15], 'ananasjuice|ananas ?saft', null),
  roed_chili: item('rød chili', 'gront', 'stk', [3, 10], '^(øko\\.? |friske? )?(rød(e)? |grøn(ne)? )?chili(peber|pebre|er)?( mix| rød| grøn| øko\\.?)*$', 'grøn|sauce|flager|pulver|krydderi|con carne|sin carne|chips|olie|ketchup|mayo|nødder|pasta|chok|pølse|dip|bønner|ost|tun|stødt|majs|kylling|sild', { gPerStk: 15 }),
  groen_chili: item('grøn chili', 'gront', 'stk', [3, 10], '^(øko\\.? |friske? )?(grøn(ne)? chili(peber|pebre|er)?|chili(peber|er)? grøn)( øko\\.?)?$', 'sauce|dip|ost|jalape', { gPerStk: 15 }),

  // Kolonial
  basmatiris: item('basmatiris', 'kolonial', 'g', [1000, 22], 'basmati', 'færdig|kogt|mikro|express|2 min|ret(?![a-zæøå])', { convert: { density: 0.85 } }),
  risottoris: item('risottoris', 'kolonial', 'g', [500, 20], 'risotto ?ris|arborio|carnaroli', 'færdig|mix', { convert: { density: 0.85 } }),
  brune_ris: item('brune ris', 'kolonial', 'g', [1000, 20], 'brune ris|fuldkornsris|ris,? brune', 'færdig|kogt|mikro', { convert: { density: 0.85 } }),
  perlespelt: item('perlespelt', 'kolonial', 'g', [500, 18], 'perlespelt', 'salat|færdig', { convert: { density: 0.85 } }),
  bulgur: item('bulgur', 'kolonial', 'g', [500, 15], 'bulgur', 'salat|færdig|ret(?![a-zæøå])', { convert: { density: 0.85 } }),
  quinoa: item('quinoa', 'kolonial', 'g', [400, 25], 'quinoa', 'salat|færdig|bar(?![a-zæøå])|chips|brød|bolle|kiks|kogt', { convert: { density: 0.75 } }),
  couscous: item('couscous', 'kolonial', 'g', [500, 15], 'cous ?cous', 'salat|færdig|ret(?![a-zæøå])', { convert: { density: 0.75 } }),
  polenta: item('polenta', 'kolonial', 'g', [500, 18], 'polenta', 'fritter|færdig', { convert: { density: 0.7 } }),
  spaghetti: item('spaghetti', 'kolonial', 'g', [500, 10], 'spaghetti', 'fuldkorn|frisk|sauce|squash|bolognese|carbonara|færdig|dåse|ret(?![a-zæøå])', { convert: { density: 0.5 } }),
  penne: item('penne', 'kolonial', 'g', [500, 10], 'penne', 'fuldkorn|frisk|sauce|salat|færdig|arrabiata|ret(?![a-zæøå])', { convert: { density: 0.5 } }),
  pastaskruer: item('pastaskruer', 'kolonial', 'g', [500, 10], 'fusilli|pastaskruer|pasta ?skruer', 'kartoffel|fuldkorn|frisk|salat|færdig|træ|skrue(?!r)|bit|beslag|gips', { convert: { density: 0.5 } }),
  fuldkornspasta: item('fuldkornspasta', 'kolonial', 'g', [500, 12], 'fuldkorn.{0,12}(pasta|spaghetti|penne|fusilli|skruer)|(pasta|spaghetti|penne|fusilli).{0,12}fuldkorn', 'frisk|salat|færdig', { convert: { density: 0.5 } }),
  fettuccine: item('fettuccine', 'kolonial', 'g', [500, 14], 'fettuc|tagliatelle', 'frisk|funghi|sauce|færdig|spinat|ret(?![a-zæøå])', { convert: { density: 0.5 } }),
  orzo: item('orzo (pastaris)', 'kolonial', 'g', [500, 14], 'orzo|pastaris|risoni', 'salat|færdig', { convert: { density: 0.8 } }),
  frisk_pasta: item('frisk pasta', 'mejeri', 'g', [400, 16], 'frisk.{0,10}(pasta|tagliatelle|fettuc|spaghetti|penne)|(pasta|tagliatelle|fettuccine|pappardelle|spaghetti).{0,4}\\(frisk', 'tortellini|ravioli|fyldt|lasagne|sauce', { minAmount: 200 }),
  tortellini: item('frisk tortellini', 'mejeri', 'g', [250, 16], 'tortellini|tortelloni', 'salat|suppe|sauce'),
  ravioli: item('ravioli', 'mejeri', 'g', [250, 18], 'ravioli', 'dåse|salat|sauce'),
  friske_lasagneplader: item('friske lasagneplader', 'mejeri', 'g', [250, 14], 'frisk.{0,10}lasagne ?plade|lasagne ?plader.{0,10}frisk', null, { convert: { stk: 40 } }),
  risnudler: item('risnudler', 'kolonial', 'g', [250, 15], 'risnudler|ris ?nudler|rice noodle', 'instant|cup|kop|suppe', { convert: { stk: 60, pakke: 250 } }),
  fuldkornsnudler: item('fuldkornsnudler', 'kolonial', 'g', [250, 15], 'fuldkorn.{0,6}nudler', 'instant|cup', { convert: { stk: 60, pakke: 250 } }),
  suppenudler: item('suppenudler', 'kolonial', 'g', [250, 12], 'suppenudler|suppehorn|suppe ?pasta', null),
  tortillachips: item('tortillachips', 'kolonial', 'g', [200, 15], 'tortilla ?chips|nachos', 'ost|dip|sauce'),
  ciabattaboller: item('ciabattaboller', 'brod', 'stk', [4, 16], 'ciabattabolle|ciabatta.{0,10}boller|ciabattastykker', null, { gPerStk: 90 }),
  fladbroed: item('fladbrød', 'brod', 'stk', [4, 16], 'fladbrød|flatbread|libanesisk brød', 'pizza|chips', { gPerStk: 80 }),
  naan: item('naanbrød', 'brod', 'stk', [2, 16], 'naan', 'pizza|chips', { gPerStk: 130 }),
  groft_brod: item('groft brød', 'brod', 'g', [600, 22], 'groft brød|grovbrød|fuldkornsbrød|kernebrød|grov(e)? .{0,12}brød', 'rasp|chips|knæk|toast|pita|burger|pølse|rug', { minAmount: 200, convert: { skive: 40, stk: 600 } }),
  rugbroed: item('rugbrød', 'brod', 'g', [900, 20], 'rugbrød', 'chips|knæk|rasp|snack|toast', { minAmount: 300, convert: { skive: 50, stk: 900 } }),
  landbroed: item('landbrød', 'brod', 'g', [600, 25], 'landbrød|surdejsbrød|lyst brød', 'rasp|chips|knæk|toast', { minAmount: 300, convert: { skive: 40, stk: 600 } }),
  flute: item('flute', 'brod', 'g', [300, 12], '(?<![a-zæøå])flute|baguette', 'hvidløg|smør|fyldt|pizza|chips|ost', { minAmount: 150, convert: { stk: 300, skive: 20 } }),
  toastbroed: item('toastbrød', 'brod', 'g', [600, 14], 'toastbrød|sandwichbrød|toast ?brød|hvedetoast|fuldkornstoast', 'chips|rasp|pariser', { minAmount: 300, convert: { skive: 30, stk: 600 } }),
  ciabatta: item('ciabatta', 'brod', 'g', [300, 16], 'ciabatta', 'bolle|hvidløg|fyldt|sandwich', { minAmount: 150, convert: { stk: 300 } }),
  taertedej: item('tærtedej', 'frost', 'g', [275, 18], 'tærtedej|tærtebund', null, { convert: { pakke: 275, stk: 275 } }),
  filodej: item('filodej', 'frost', 'g', [250, 20], 'filodej|fillodej|filo ?dej', null, { gPerStk: 35, convert: { pakke: 250, stk: 35 } }),
  groen_pesto: item('grøn pesto', 'kolonial', 'g', [190, 22], 'pesto', 'rosso|rød|peberfrugt|tomat|ajvar|chips|pasta med|tortellini|ravioli|ost|pølse|salat', { convert: { density: 1, pakke: 190 } }),
  roed_pesto: item('rød pesto', 'kolonial', 'g', [190, 22], 'pesto rosso|rød pesto|pesto.{0,10}(rød|tomat)', 'chips|ost', { convert: { density: 1, pakke: 190 } }),
  peberfrugtpesto: item('peberfrugtpesto', 'kolonial', 'g', [190, 22], 'peberfrugt ?pesto|pesto.{0,12}peberfrugt|ajvar', null, { convert: { density: 1, pakke: 190 } }),
  sorte_oliven: item('sorte oliven', 'kolonial', 'g', [200, 15], 'sorte oliven|oliven,? sorte|kalamata', 'olie|tapenade', { convert: { density: 0.6 } }),
  chilimayo: item('chilimayo', 'kolonial', 'g', [250, 20], 'chili ?mayo|sriracha ?mayo', null, { convert: { density: 0.95 } }),
  flaaede_tomater: item('flåede tomater', 'kolonial', 'g', [400, 7], 'flåede tomater', null, { convert: { daase: 400 } }),
  passata: item('tomatpassata', 'kolonial', 'g', [500, 10], 'passata', null, { convert: { daase: 500, density: 1 } }),
  pizzasauce: item('pizzasauce', 'kolonial', 'g', [400, 12], 'pizza ?sauce|pizzatomat', null, { convert: { daase: 400, density: 1 } }),
  pastasauce: item('pastasauce', 'kolonial', 'g', [400, 15], 'pasta ?sauce', 'carbonara|ost|fløde', { convert: { daase: 400, density: 1 } }),
  kidneybonner: item('kidneybønner', 'kolonial', 'g', [400, 9], 'kidneybønner|kidney beans', 'chili|snack', { convert: { daase: 400 } }),
  sorte_bonner: item('sorte bønner', 'kolonial', 'g', [400, 9], 'sorte bønner|black beans', 'chili|sauce|snack', { convert: { daase: 400 } }),
  hvide_bonner: item('hvide bønner', 'kolonial', 'g', [400, 9], 'hvide bønner|cannellini|butter ?beans', 'tomat|chili', { convert: { daase: 400 } }),
  bonner_chili: item('bønner i chilisauce', 'kolonial', 'g', [400, 10], 'chilibønner|bønner i chili|chili beans', null, { whole: true, convert: { daase: 400 } }),
  belugalinser: item('belugalinser', 'kolonial', 'g', [400, 20], 'beluga', 'salat|færdig', { convert: { density: 0.85 } }),
  groenne_linser: item('grønne linser', 'kolonial', 'g', [500, 18], 'grønne linser|puy|anicia', 'salat|suppe', { convert: { density: 0.85 } }),
  sweet_chilisauce: item('sød chilisauce', 'kolonial', 'ml', [300, 18], 'sweet chili|sød chili', 'thaibox|chips|dip|ost|kylling|nødder|mayo|peanuts', null),
  sriracha: item('sriracha', 'kolonial', 'ml', [250, 22], 'sriracha', 'mayo|chips|nødder'),
  sambal_oelek: item('sambal oelek', 'kolonial', 'ml', [200, 15], 'sambal', null),
  tacosauce: item('tacosauce', 'kolonial', 'ml', [230, 14], 'taco ?sauce|salsa(?![a-zæøå])', 'chips|verde|dip.{0,5}ost'),
  teriyakisauce: item('teriyakisauce', 'kolonial', 'ml', [250, 25], 'teriyaki', 'thaibox|chips|kylling|marineret|vinger|laks|nudler|bøf'),
  hoisinsauce: item('hoisinsauce', 'kolonial', 'ml', [250, 25], 'hoisin', 'and(?![a-zæøå])|kylling'),
  barbecuesauce: item('barbecuesauce', 'kolonial', 'ml', [400, 20], 'bbq.{0,3}sauce|barbecue ?(sauce|sovs)|barbecue(?![a-zæøå])', 'chips|kylling|marineret|vinger|ribs|spareribs|pulled|krydderi|rub'),
  // A bottle, not a 3 l bag-in-box, for a splash in the sauce.
  hvidvin: item('hvidvin', 'drikke', 'ml', [750, 50], 'hvidvin', 'eddike|sauce|alkoholfri|rødvin|rosso', { maxAmount: 1000 }),
  roedvin: item('rødvin', 'drikke', 'ml', [750, 50], 'rødvin', 'eddike|sauce|alkoholfri|gløgg|suppe|hvidvin', { maxAmount: 1000 }),
  portvin: item('portvin', 'drikke', 'ml', [750, 80], 'portvin', 'sild|ost'),
  pinjekerner: item('pinjekerner', 'kolonial', 'g', [60, 22], 'pinjekerner', null, { convert: { density: 0.6 } }),
  mandler: item('mandler', 'kolonial', 'g', [200, 25], 'mandler', 'salt|chokolade|choko|brændte|ristede|røgede|mel|drik|smør|olie|is(?![a-zæøå])|kage|bar(?![a-zæøå])|flager|marcipan|chili', { convert: { density: 0.6 } }),
  saltmandler: item('saltede mandler', 'kolonial', 'g', [150, 25], 'saltmandler|saltede mandler|mandler.{0,22}salt', 'usalt|karamel|chokolade|lakrids', { whole: true, convert: { density: 0.6 } }),
  graeskarkerner: item('græskarkerner', 'kolonial', 'g', [200, 20], 'græskarkerner', 'olie|brød|bolle|knæk', { convert: { density: 0.6 } }),
  hasselnodder: item('hasselnødder', 'kolonial', 'g', [200, 28], 'hasselnød', 'chokolade|choko|creme|smør|mel|drik|is(?![a-zæøå])|kage|bar(?![a-zæøå])|nougat|granola|sirup|flager', { convert: { density: 0.6 } }),
  cashewnodder: item('cashewnødder', 'kolonial', 'g', [200, 28], 'cashew', 'salt|chokolade|smør|drik|is(?![a-zæøå])|bar(?![a-zæøå])|chili|ristede|chicken|kylling|honning|mix', { convert: { density: 0.6 } }),
  saltede_cashewnodder: item('saltede cashewnødder', 'kolonial', 'g', [150, 25], 'cashew.{0,20}(m\\. salt|saltede)|saltede.{0,12}cashew', 'usalt|honning|chokolade', { whole: true, convert: { density: 0.6 } }),
  peanuts: item('saltede peanuts', 'kolonial', 'g', [250, 15], 'peanuts|jordnødder', 'smør|butter|chokolade|choco|cookie|sauce|karamel|chili|bar(?![a-zæøå])|is(?![a-zæøå])|m&m|flips', { convert: { density: 0.6 } }),
  hoerfro: item('hørfrø', 'kolonial', 'g', [500, 15], 'hørfrø', 'olie|brød|knæk', { convert: { density: 0.65 } }),
  solsikkekerner: item('solsikkekerner', 'kolonial', 'g', [500, 15], 'solsikkekerner', 'brød|bolle|knæk|olie', { convert: { density: 0.6 } }),
  cashewsmor: item('cashewnøddesmør', 'kolonial', 'g', [200, 35], 'cashew.{0,6}smør|cashew ?butter', null, { convert: { density: 1 } }),
  sesamolie: item('sesamolie', 'kolonial', 'ml', [250, 30], 'sesamolie', null),
  chiliolie: item('chiliolie', 'kolonial', 'ml', [200, 30], 'chili ?olie|chili ?crisp|crispy chili', 'hvidløg i'),

  // Basisvarer – skjult som standard, kan slås til i retten
  olivenolie: item('olivenolie', 'basis', 'ml', [500, 45], 'olivenolie', 'krydder|i olie|chili|hvidløg|spray|dressing|tun|sild|sardin|trøffel|citron', { staple: true }),
  rapsolie: item('rapsolie', 'basis', 'ml', [1000, 25], 'rapsolie', 'spray|krydder|smør', { staple: true }),
  groft_salt: item('groft salt', 'basis', 'g', [1000, 10], 'groft .{0,12}salt|salt.{0,14}groft', 'krydder|urter|hvidløg|peber|filter', { staple: true, whole: true, convert: { density: 1.2 } }),
  flagesalt: item('flagesalt', 'basis', 'g', [125, 25], 'flagesalt|flage ?salt|maldon', 'røget|chili|urter', { staple: true, convert: { density: 0.6 } }),
  peberkorn: item('peberkorn', 'basis', 'g', [50, 18], 'peberkorn|hel peber', 'sauce|grønne|rosa', { staple: true, convert: { density: 0.5 } }),
  balsamico: item('balsamico', 'basis', 'ml', [500, 25], 'balsamico|balsamisk|balsamicoeddike', 'glace|glaze|creme|crema|dressing|hvid', { staple: true }),
  balsamicoglace: item('balsamicoglace', 'basis', 'ml', [250, 22], 'balsamico ?(glace|glaze|creme|crema)|crema di balsam|glace.{0,6}balsam', null, { staple: true }),
  aeblecidereddike: item('æblecidereddike', 'basis', 'ml', [500, 18], 'æblecidereddike|æbleeddike|æble ?cider ?eddike', null, { staple: true }),
  riseddike: item('riseddike', 'basis', 'ml', [150, 18], 'riseddike|ris ?eddike|rice vinegar', null, { staple: true }),
  roedvinseddike: item('rødvinseddike', 'basis', 'ml', [500, 15], 'rødvinseddike', null, { staple: true }),
  hvidvinseddike: item('hvidvinseddike', 'basis', 'ml', [500, 15], 'hvidvinseddike', null, { staple: true }),
  groentsagsbouillon: item('grøntsagsbouillon', 'basis', 'stk', [12, 15], 'grøn(t)?sagsbouillon|bouillon.{0,10}grøn(t)?sag', 'flydende|fond|suppe', { staple: true, label: 'terning', gPerStk: 10, convert: { mlPerStk: 500, stk: 1 } }),
  hoensebouillon: item('hønsebouillon', 'basis', 'stk', [12, 15], '(hønse|kylling(e)?)bouillon|bouillon.{0,10}(høns|kylling)', 'flydende|fond|suppe', { staple: true, label: 'terning', gPerStk: 10, convert: { mlPerStk: 500, stk: 1 } }),
  oksebouillon: item('oksebouillon', 'basis', 'stk', [12, 15], 'oksebouillon|bouillon.{0,10}okse', 'flydende|fond|suppe', { staple: true, label: 'terning', gPerStk: 10, convert: { mlPerStk: 500, stk: 1 } }),
  kalvebouillon: item('kalvebouillon', 'basis', 'stk', [12, 15], 'kalvebouillon|bouillon.{0,10}kalv', 'flydende|fond|suppe', { staple: true, label: 'terning', gPerStk: 10, convert: { mlPerStk: 500, stk: 1 } }),
  kalvefond: item('kalvefond', 'basis', 'ml', [200, 23], 'kalve(køds)?fond|fond.{0,10}kalv', null, { staple: true }),
  kyllingefond: item('kyllingefond', 'basis', 'ml', [200, 23], '(kylling(e)?|hønse)fond|fond.{0,10}(kylling|høns)', null, { staple: true }),
  majsstivelse: item('majsstivelse', 'basis', 'g', [400, 15], 'majsstivelse|maizena', null, { staple: true, convert: { density: 0.55 } }),
  fuldkornshvedemel: item('fuldkornshvedemel', 'basis', 'g', [1000, 14], 'fuldkorn.{0,4}hvedemel|hvedemel.{0,10}fuldkorn|fuldkornsmel', null, { staple: true, convert: { density: 0.55 } }),
  rugmel: item('rugmel', 'basis', 'g', [1000, 14], 'rugmel', null, { staple: true, convert: { density: 0.55 } }),
  grahamsmel: item('grahamsmel', 'basis', 'g', [1000, 14], 'grahamsmel', null, { staple: true, convert: { density: 0.55 } }),
  tipo00: item('tipo 00-mel', 'basis', 'g', [1000, 18], 'tipo ?00|pizzamel|pastamel', null, { staple: true, convert: { density: 0.55 } }),
  mandelmel: item('mandelmel', 'kolonial', 'g', [200, 30], 'mandelmel', null, { convert: { density: 0.45 } }),
  brun_farin: item('brun farin', 'basis', 'g', [500, 12], 'brun farin|(?<![a-zæøå])farin(?![a-zæøå])', null, { staple: true, convert: { density: 0.85 } }),
  akaciehonning: item('akaciehonning', 'basis', 'g', [350, 35], 'akaciehonning|akacie ?honning', null, { staple: true, convert: { density: 1.4 } }),
  dijonsennep: item('dijonsennep', 'basis', 'g', [200, 15], 'dijon', 'dressing|mayo', { staple: true, convert: { density: 1 } }),
  soed_sennep: item('sød sennep', 'basis', 'g', [300, 12], 'sød (fransk )?sennep|sennep.{0,3}\\(sød', 'sild|dressing', { staple: true, convert: { density: 1 } }),
  fiskesauce: item('fiskesauce', 'basis', 'ml', [200, 20], 'fiskesauce|fish ?sauce', null, { staple: true }),
  engelsk_sauce: item('engelsk sauce', 'basis', 'ml', [150, 15], 'engelsk sauce|worcester', 'chips', { staple: true }),
  panko: item('pankorasp', 'basis', 'g', [200, 18], 'panko', 'rejer|kylling|paneret', { staple: true, convert: { density: 0.25 } }),
  roeget_paprika: spice('røget paprika', 'røget paprika|paprika,? røget', { not: has('chips|pølse|ost|snack') }),
  gurkemeje: spice('gurkemeje', 'gurkemeje', { not: has('rod|shot|juice|te(?![a-zæøå])|drik|latte') }),
  garam_masala: spice('garam masala', 'garam masala', { not: has('sauce|ret(?![a-zæøå])|kylling') }),
  cayennepeber: spice('cayennepeber', 'cayenne'),
  chilipulver: spice('stødt chili', 'chilipulver|stødt chili|chili,? stødt', { not: has('con carne|mix') }),
  citronpeber: spice('citronpeber', 'citronpeber'),
  muskatnod: spice('muskatnød', 'muskat'),
  kanel: spice('stødt kanel', 'kanel', { not: has('grød|knækbrød|brud|æble|snegl|stang|stænger|sukker|kage|bolle|gifler|kiks|te(?![a-zæøå])|müsli|granola|hel') }),
  kardemomme: spice('kardemomme', 'kardemomme', { not: has('bolle|kage|snurre') }),
  nelliker: spice('nelliker', 'nellike'),
  fennikelfro: spice('fennikelfrø', 'fennikelfrø|fennikel,? frø', { not: has('te(?![a-zæøå])') }),
  safran: spice('safran', 'safran', { normal: [1, 20], not: has('ris|bolle') }),
  bagepulver: spice('bagepulver', 'bagepulver', { normal: [100, 8], convert: { density: 0.9 } }),
  sennepsfro: spice('sennepsfrø', 'sennepsfrø|sennepskorn'),
  sumak: spice('sumak', 'sumak|sumac'),
  vaniljepulver: spice('vaniljepulver', 'vaniljepulver|vanilje ?pulver', { normal: [10, 30] }),
  stoedt_koriander: spice('stødt koriander', 'stødt koriander|koriander,? stødt|korianderfrø'),
  stoedt_ingefaer: spice('stødt ingefær', 'stødt ingefær|ingefær,? stødt', { not: has('shot|kiks|kage') }),
  toerret_basilikum: spice('tørret basilikum', 'basilikum', { normal: [10, 15], maxAmount: 40, convert: { density: 0.2 }, not: has('frisk|potte|pesto|øko\\. basilikum$|sauce|tomat|ost|olie') }),
  toerret_mynte: spice('tørret mynte', 'tørret mynte|mynte,? tørret', { normal: [10, 10], convert: { density: 0.2 } }),
  toerret_rosmarin: spice('rosmarin', 'rosmarin', { normal: [20, 8], maxAmount: 80, convert: { density: 0.3 }, not: has('frisk|potte|kartof|kylling|skinke|olie|salt') }),
  toerret_salvie: spice('salvie', 'salvie', { normal: [10, 10], convert: { density: 0.2 }, not: has('frisk|potte|te(?![a-zæøå])') }),
  laurbaer: spice('laurbærblade', 'laurbær', { normal: [5, 10], convert: { density: 0.2, stk: 0.2, kvist: 0.2 } }),
  loegpulver: spice('løgpulver', 'løgpulver|løg ?granulat'),
  hvidlogspulver: spice('hvidløgspulver', 'hvidløgspulver|hvidløg ?granulat|hvidløg,? pulver'),
  // Tilbehør
  sherry: item('sherry', 'drikke', 'ml', [750, 70], 'sherry', 'eddike', { maxAmount: 1000 }),
  sherryeddike: item('sherryeddike', 'basis', 'ml', [250, 25], 'sherryeddike|sherry ?eddike|vinagre de jerez', null, { staple: true }),
  majskolber: item('majskolber', 'gront', 'stk', [2, 15], 'majskolbe', 'mini|baby|frost|frossen|chips|popcorn', { gPerStk: 250 }),
  roedkaal: item('rødkål', 'gront', 'stk', [1, 15], '(?<![a-zæøå])rødkål(shoved)?(?![a-zæøå]*(salat|glas|syltet|færdig))', 'syltet|glas|færdig|salat|stuvet|frost|spidskål', { gPerStk: 1000 }),
  rodfrugter: item('rodfrugter', 'gront', 'g', [1000, 20], 'rodfrugt', 'chips|mos|suppe|frost|frossen|tærte|fritter|hasselback', { minAmount: 400 }),
  rosiner: item('rosiner', 'kolonial', 'g', [250, 15], 'rosin', 'chokolade|bolle|brød|kage|müsli|granola|rom'),
  tranebaer: item('tørrede tranebær', 'kolonial', 'g', [150, 18], 'tranebær', 'juice|saft|sauce|gele|chokolade|müsli|granola|bar(?![a-zæøå])|frost|frossen|frisk'),
  abrikoser: item('tørrede abrikoser', 'kolonial', 'g', [200, 25], 'abrikos', 'marmelade|syltetøj|juice|nektar|dåse|kage|yoghurt'),
  svesker: item('svesker', 'kolonial', 'g', [250, 22], 'sveske', 'grød|mos|kage|juice'),
  frugt_noedder: item('frugt- og nøddemix', 'kolonial', 'g', [200, 25], 'frugt.{0,6}(og|&).{0,6}nød|studenterhavre|trail ?mix|nøddemix med frugt', 'chokolade|bar(?![a-zæøå])'),
  grillede_peberfrugter: item('grillede peberfrugter', 'kolonial', 'g', [280, 18], 'grillede peberfrugt|peberfrugt.{0,12}grillede|peberfrugter i olie', 'pesto|dip|hummus|ost', { convert: { density: 0.8 } }),
  sirup: item('sirup', 'basis', 'g', [500, 15], '(mørk|lys) sirup|(?<![a-zæøå])sirup(?![a-zæøå])', 'ahorn|agave|dadel|kaffe|is(?![a-zæøå])|pandekage|squash|saft', { staple: true, convert: { density: 1.4 } }),
  brondkarse: herb('brøndkarse', 'brøndkarse|(?<![a-zæøå])karse', { normal: [1, 12] }),
  oelandshvedemel: item('ølandshvedemel', 'basis', 'g', [1000, 25], 'ølandshvede|øland', null, { staple: true, convert: { density: 0.55 } }),
  nigellafroe: spice('nigellafrø', 'nigella|sortkommen'),
  krydderiblanding: spice('italiensk krydderiblanding', 'italiensk krydderi|italian (spice|seasoning)|krydderiblanding.{0,10}itali')
});

// General names: used only when the recipe itself is general ("pasta", "krydderurter").
// A shop product that is both spaghetti and pasta counts as the specific one.
for (const id of ['kylling', 'oksekod', 'hvid_fisk', 'flode', 'creme_fraiche', 'revet_ost', 'krydderurter', 'svampe', 'salat',
  'peberfrugt', 'frisk_chili', 'bonner', 'ris', 'pasta', 'nudler', 'brod', 'pesto', 'oliven', 'chilisauce', 'woksauce', 'vin',
  'nodder', 'olie', 'bouillon', 'eddike', 'pastaost', 'graeskar', 'tomater']) INGREDIENTS[id].generic = true;

// The specific kinds of a general name. A recipe line that names one of them in
// brackets or after a comma ("2 bouillonterninger (grøntsagsbouillon)", "pasta, fx
// penne") is that kind. On the shopping list a general need is bought as a kind the
// week already buys or you have at home ("fløde" in one dish, "piskefløde" in another
// → one line of piskefløde). Only kinds in the same unit are listed.
export const VARIANTS = {
  flode: ['piskeflode', 'madlavningsflode'],
  bouillon: ['groentsagsbouillon', 'hoensebouillon', 'oksebouillon', 'kalvebouillon'],
  olie: ['rapsolie', 'olivenolie', 'sesamolie'],
  pasta: ['spaghetti', 'penne', 'pastaskruer', 'fettuccine', 'fuldkornspasta'],
  ris: ['basmatiris', 'brune_ris'],
  creme_fraiche: ['creme_fraiche_18', 'creme_fraiche_38'],
  tomater: ['cherrytomater', 'blommetomater', 'cocktailtomater'],
  kylling: ['kyllingebryst', 'kyllingeinderfilet', 'kyllingeoverlaar'],
  oksekod: ['oksestrimler', 'oksekod_tern', 'ribeye', 'oksefilet', 'oksemorbrad'],
  peberfrugt: ['roed_peberfrugt', 'groen_peberfrugt', 'gul_peberfrugt'],
  frisk_chili: ['roed_chili', 'groen_chili'],
  pesto: ['groen_pesto', 'roed_pesto'],
  oliven: ['sorte_oliven'],
  vin: ['hvidvin', 'roedvin'],
  pastaost: ['parmesan', 'pecorino'],
  revet_ost: ['havarti', 'cheddar', 'revet_mozzarella'],
  svampe: ['champignon'],
  // "salat" is weighed, the heads are counted: the kind is used for the recipe line only.
  salat: ['icebergsalat', 'hjertesalat', 'romainesalat', 'kroelsalat', 'rucola'],
  krydderurter: ['persille', 'bredbladet_persille', 'dild', 'purlog', 'basilikum', 'koriander', 'mynte', 'frisk_timian', 'timian', 'brondkarse']
};
for (const [id, kinds] of Object.entries(VARIANTS)) INGREDIENTS[id].variants = kinds;
