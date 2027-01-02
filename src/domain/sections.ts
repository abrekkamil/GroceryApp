import { INGREDIENTS } from './ingredients';
import { nameKey, rawWords, tokens } from './match';
import type { AisleId } from './types';

/**
 * Which section of the shop an unknown item belongs in. "Lemon tea" is not a
 * product the app knows, but tea is with the drinks. This says where to look
 * for it and nothing else: it never gives the item a product, a size or a price.
 */
export interface Place {
  aisle: AisleId;
  /** The product whose picture suits it. Null for the picture of the section. */
  like: string | null;
}

/** Words that are not products of their own, in English and in Italian. */
const WORDS: [aisle: AisleId, like: string | null, en: string, it?: string][] = [
  ['fruit-veg', 'apple', 'fruit|satsumas|nectarine|papaya|passion fruit|grapefruit|lychee', 'frutta|frutto|pompelmo|nettarina|nettarine'],
  ['fruit-veg', 'strawberry', 'berry|blackberry|blackcurrant|cranberry|gooseberry', 'bacche'],
  ['fruit-veg', null, 'vegetable|veg|veggie|salad|greens|salad greens|runner beans|sugar snaps|mangetout|edamame|okra|watercress|cress|endive|chicory|yam|plantain|coleslaw|stir fry|root veg|sprout|iceberg|little gem|romaine', 'verdura|verdure|ortaggi|insalate|cicoria|scarola|zucchina|cavoletti'],
  ['fruit-veg', 'parsley', 'herb|tarragon|marjoram', 'erbe|odori|erbette'],
  ['fruit-veg', 'coconut-milk', 'coconut', 'cocco'],
  ['fruit-veg', 'sweetcorn', 'baby corn'],
  ['fruit-veg', null, 'flowers|bouquet|house plant', 'fiori'],

  ['meat-fish', 'whole-chicken', 'chicken|turkey|duck|goose|poultry|hen|chicken nugget|nugget', 'pollo|tacchino|anatra|gallina|faraona'],
  ['meat-fish', 'beef-steak', 'meat|beef|pork|lamb|veal|venison|rabbit|mince|burger|beefburger|meatball|kebab|rib|brisket|sirloin|liver|kidney|pate|joint|cold cuts|deli meat|sliced meat|haggis|kofte|kofta|doner|gyros|schnitzel', 'carne|manzo|maiale|agnello|vitello|vitellone|coniglio|cinghiale|hamburger|polpetta|polpette|fegato|trippa|svizzera|svizzere|cotoletta|cotolette|arrosto|affettato|affettati|salumi|salume|tagliata|arrosticini'],
  ['meat-fish', 'sausage', 'hot dog|frankfurter|pepperoni|black pudding|nduja|sucuk|merguez|kabanos', 'wurstel|salamella|cotechino'],
  ['meat-fish', 'bacon', 'gammon|lardon', 'lardo|porchetta'],
  ['meat-fish', 'salmon', 'fish|trout|mackerel|sardine|herring|kipper|plaice|sole|hake|halibut|monkfish|tilapia|pollock|basa|eel|sushi|fish cake', 'pesce|trota|sgombro|sogliola|nasello|platessa|baccala|stoccafisso|pesce spada|rombo|polpo|seppia|seppie'],
  ['meat-fish', 'prawns', 'seafood|shellfish|crab|lobster|scallop|oyster|octopus|crab stick', 'frutti di mare|crostacei|granchio|aragosta|scampi|capesante|ostriche|surimi'],

  ['dairy-eggs', 'cheddar', 'cheese|brie|camembert|stilton|blue cheese|red leicester|edam|gouda|manchego|cottage cheese|wensleydale|babybel|paneer|labneh|string cheese', 'formaggio|formaggi|formaggini|taleggio|asiago|caciotta|caciocavallo|primo sale|robiola|stracciatella|certosa|fiocchi di latte'],
  ['dairy-eggs', 'yogurt', 'kefir|skyr|quark|custard|milkshake|trifle|rice pudding|creme brulee|pudding|dessert|ayran|lassi|buttermilk|falafel', 'budino|budini|dessert|crema pasticcera|panna cotta|tiramisu'],
  ['dairy-eggs', 'butter', 'ghee|spread|lurpak', 'strutto'],

  ['bakery', 'croissant', 'pastry|danish|pain au chocolat|cinnamon bun', 'brioche|pasta frolla|pasticcini|sfogliatelle'],
  ['bakery', 'bread-rolls', 'bun|bagel|crumpet|teacake|scone|roll|sandwich|toast|sourdough|loaf|brioche|english muffin|breadcake|bap|barm|simit|pretzel bun|flatbread|chapati|roti|taco', 'pagnotta|rosetta|tramezzino|tramezzini|taralli|schiacciata|crostini|piadine|pancarre'],
  ['bakery', null, 'cake|muffin|cupcake|doughnut|donut|pancake|waffle|brownie|pie|tart|flan|crumble|cheesecake|flapjack|swiss roll|hot cross bun|mince pie|panettone|pandoro|eclair|strudel|gingerbread|shortbread|baklava|churro|macaron', 'torta|torte|crostata|crostate|ciambella|ciambelle|ciambellone|colomba|dolce|dolci|bignè|cannoli|castagnaccio|krapfen|bombolone|bomboloni|crepes'],

  ['pasta-rice', 'pasta', 'fresh pasta|stuffed pasta|vermicelli|lasagna sheet', 'pasta fresca|pasta ripiena|cannelloni|agnolotti|cappelletti|conchiglie|tortelli|tortelloni|maccheroncini'],
  ['pasta-rice', 'noodles', 'ramen|udon|soba|pot noodle|super noodle'],
  ['pasta-rice', 'rice', 'grain|buckwheat|millet|risotto|microwave rice|jasmine rice|wild rice|sushi rice', 'risotto|miglio|grano saraceno'],
  ['pasta-rice', 'lentils', 'pulse|lentil|dal|dhal', 'legumi|legume'],

  ['tins-jars', 'chopped-tomatoes', 'soup|broth|minestrone|tinned food|spaghetti hoop|pasta sauce', 'zuppa|zuppe|minestra|minestrone|vellutata|vellutate|sugo|sugo pronto|ragu|scatolame'],
  ['tins-jars', 'kidney-beans', 'bean|haricot bean|pinto bean|mixed bean|refried bean', 'fagiolo|fagioli|lupini'],
  ['tins-jars', 'gherkins', 'pickle|pickled onion|sauerkraut|kimchi|jalapeno|chutney|piccalilli', 'sottaceti|sottoli|giardiniera|crauti'],
  ['tins-jars', 'jam', 'preserve|lemon curd|compote|marmite|vegemite|biscoff|biscoff spread', 'composta'],

  ['baking', 'walnuts', 'nut|mixed nut|pecan|brazil nut|macadamia|chestnut|trail mix', 'frutta secca|castagne|noci pecan|noccioline'],
  ['baking', 'mixed-seeds', 'seed|chia seed|chia|linseed|flaxseed|pumpkin seed|sunflower seed|poppy seed', 'semi|semi di chia|semi di lino|semi di zucca'],
  ['baking', null, 'sprinkles|food colouring|icing|marzipan|cake mix|baking|baking ingredient|cream of tartar|custard powder|jelly|dried fruit|prune|currant|fondant', 'pasta di zucchero|marzapane|preparato per torte|vanillina|prugne secche|codette|lievito'],
  ['baking', 'honey', 'syrup|agave|treacle|molasses|sweetener|stevia', 'sciroppo|dolcificante'],

  ['snacks', 'dark-chocolate', 'chocolate|choc|cadbury|kinder|kitkat|easter egg|truffle|advent calendar', 'cioccolato|cioccolata|cioccolatini|cioccolatino|uova di pasqua|uovo di pasqua|praline'],
  ['snacks', 'sweets', 'gum|chewing gum|candy|toffee|fudge|haribo|jelly bean|jelly baby|lollipop|marshmallow|liquorice|nougat|mint sweets', 'gomma da masticare|gomme da masticare|chewing gum|torrone|liquirizia|lecca lecca|gommose'],
  ['snacks', 'crisps', 'snack|pretzel|dorito|pringle|pork scratching|prawn cracker|poppadom|twiglet', 'snack|salatini|stuzzichini|tarallini'],
  ['snacks', 'biscuits', 'cookie|biscuit|cereal bar|granola bar|protein bar|snack bar|oatcake|wafer|jaffa cake|breakfast', 'merenda|merendina|merendine|wafer|barretta|barrette|colazione|amaretti|cantucci|cantuccini'],
  ['snacks', 'cereal', 'weetabix|bran|bran flake|shreddie|cheerio|rice krispies|coco pop|porridge'],

  ['oils-spices', 'hot-sauce', 'sauce|dressing|salad dressing|dip|salsa|guacamole|relish|marinade|sriracha|horseradish|tartare sauce|sweet chilli sauce|mayo', 'salse|salsa|condimento|condimenti'],
  ['oils-spices', 'black-pepper', 'spice|seasoning|salt and pepper|salt pepper|peppercorn|stuffing|fajita mix|taco mix|taco seasoning|sumac|zaatar|star anise|vanilla pod|allspice|msg', 'spezie|spezia|sale e pepe|aromi|anice stellato'],
  ['oils-spices', 'olive-oil', 'rapeseed oil|avocado oil|cooking oil|cooking spray', 'olio per friggere'],
  ['oils-spices', 'balsamic-vinegar', 'vinegar'],
  ['oils-spices', 'stock', 'bouillon|stock pot', 'dadi'],

  ['frozen', 'frozen-pizza', 'pizza|calzone', 'pinsa|pizze|pizzette|calzoni'],
  ['frozen', 'ice-cream', 'ice lolly|lolly|sorbet|magnum', 'gelati|ghiaccioli|ghiacciolo|sorbetto|granita'],
  ['frozen', null, 'ice|ice cube|bag of ice|freezer food', 'ghiaccio|cubetti di ghiaccio|surgelati|surgelato'],
  ['frozen', 'frozen-chips', 'fries|sweet potato fries|potato waffle|hash brown|wedges|onion ring|tater tot|dumpling|gyoza|spring roll|samosa|arancini', 'crocchette di patate|arancino|suppli'],

  ['drinks', null, 'drink|soft drink|fizzy drink|energy drink|lemonade|squash drink|orange squash|lemon squash|fruit squash|blackcurrant squash|apple squash|ribena|cordial|fanta|sprite|pop|ginger ale|red bull|monster|lucozade|kombucha|iced tea|mixer|protein shake', 'bibita|bibite|bevanda|bevande|aranciata|limonata|gassosa|chinotto|te freddo|integratore|integratori'],
  ['drinks', 'fruit-juice', 'juice|smoothie|nectar', 'succo|succhi|spremuta|centrifugato'],
  ['drinks', 'red-wine', 'wine|rose wine|mulled wine|port|sherry|vermouth|aperol|campari|sangria', 'vino|vini|amaro|limoncello|grappa|liquore|liquori|vin santo'],
  ['drinks', 'prosecco', 'champagne|cava|gin|vodka|whisky|whiskey|tequila|liqueur|baileys|spirits|cocktail|alcohol', 'cocktail|alcolici'],
  ['drinks', 'beer', 'ale|stout|ipa|guinness', 'birrette'],
  ['drinks', 'coffee', 'coffee pod|coffee capsule|nespresso pod|nespresso|dolce gusto|decaf|cappuccino', 'capsule caffe|cialde|cialde caffe|orzo solubile|cappuccino'],
  ['drinks', 'cocoa', 'hot chocolate|drinking chocolate|ovaltine|horlicks|milo', 'cioccolata calda|cioccolata in tazza'],

  ['household', 'shower-gel', 'toiletries|lotion|moisturiser|moisturizer|sun cream|suncream|sunscreen|sunblock|after sun|shaving foam|shaving cream|shaving gel|aftershave|perfume|gel|lip balm|balm|vaseline|nail varnish|nail polish|nail file|nail clipper|make up|makeup|make up remover|mascara|lipstick|concealer|bubble bath|bath bomb|bath salt|baby oil|baby powder|baby lotion|comb|hairbrush|hair tie|hair dye|dry shampoo|cleanser|toner|serum|micellar water|tweezers', 'crema solare|crema mani|crema viso|crema corpo|schiuma da barba|dopobarba|profumo|trucco|trucchi|struccante|doposole|burro di cacao|smalto|lacca|acetone|olio per bambini|forcine|pettine|acqua micellare|igiene'],
  ['household', 'toothpaste', 'mouthwash|mouth wash|floss|dental floss|interdental brush|denture', 'collutorio|filo interdentale|scovolini'],
  ['household', 'sanitary-pads', 'tampon|panty liner|liner|sanitary|period pad|menstrual cup', 'tamponi|salvaslip|assorbente'],
  ['household', 'shower-gel', 'condom|lube|lubricant|contraceptive|pregnancy test', 'preservativo|preservativi|profilattici|lubrificante|test di gravidanza'],
  ['household', 'shower-gel', 'medicine|paracetamol|ibuprofen|nurofen|melatonin|lactase|probiotic|electrolyte|protein powder|whey|creatine|collagen|contact lens|lens solution|aspirin|painkiller|plaster|bandage|first aid|antiseptic|antiseptic cream|vitamin|supplement|cough syrup|cough sweet|cold and flu|lemsip|calpol|antihistamine|hay fever tablet|throat sweet|thermometer|prescription|strepsil|rennie|gaviscon|hand sanitiser|hand sanitizer|face mask', 'farmaci|medicine|medicina|medicinali|tachipirina|aspirina|cerotto|cerotti|vitamine|vitamina|sciroppo per la tosse|disinfettante|garze|termometro|fermenti lattici|gel mani|igienizzante|igienizzante mani|mascherine|ricetta medica|farmacia'],
  ['household', 'tissues', 'cotton wool|cotton bud|cotton pad|paper|wrapping paper|wipe|tissue paper|serviette', 'cotone|cotton fioc|ovatta|dischetti di cotone|carta|carta regalo|carta assorbente|salviette|salviettine'],
  ['household', 'nappies', 'nappy|baby food|baby formula|formula|baby milk|dummy|baby wipe', 'pannolino|omogeneizzati|omogeneizzato|latte in polvere|ciuccio|pappa'],
  ['household', 'bin-bags', 'sandwich bag|freezer bag|food bag|carrier bag|shopping bag|ziplock bag|bin liner|bin|bag for life', 'sacchetti|sacchetti freezer|sacchetti gelo|buste|busta della spesa'],
  ['household', 'laundry-detergent', 'detergent|stain remover|laundry|washing capsule|persil|colour catcher|clothes peg', 'detersivo|detersivi|smacchiatore|acchiappacolore|mollette|bucato'],
  ['household', null, 'cleaner|cleaning product|cleaning|dettol|febreze|flash|cif|cleaning spray|disinfectant|bathroom spray|duster|cloth|dishcloth|j cloth|mop|broom|brush|scourer|limescale remover|descaler|drain unblocker|polish|air freshener|rubber glove|glove|washing up|rinse aid|dishwasher salt|furniture polish|fly spray|insect repellent|insect spray|mosquito spray|mothball|oven cleaner|glass cleaner|weedkiller', 'detergente|detergenti|pulizia|anticalcare|brillantante|sale per lavastoviglie|sale lavastoviglie|straccio|stracci|panno|panni|scopa|mocio|guanti|deodorante per ambienti|insetticida|antizanzare|alcol|ammoniaca|sgorgatore|spray'],
  ['household', null, 'candle|birthday candle|tealight|tea light|match|lighter|firelighter|charcoal|towel|tea towel|apron|knife|knives|fork|spoon|cutlery|plate|bowl|mug|glass|wine glass|straw|pan|frying pan|saucepan|baking tray|baking tin|cake tin|cake case|oven glove|cutter|peeler|grater|tin opener|bottle opener|corkscrew|container|lunch box|tupperware|lid|sellotape|tape|glue|superglue|pen|pencil|notebook|envelope|stamp|birthday card|greeting card|card|gift bag|gift wrap|wrapping|balloon|toy|magazine|newspaper|fuse|extension lead|charger|cable|plug|screw|nail|compost|bulb|lightbulb|sock|tight|umbrella|hanger', 'candela|candele|candeline|fiammiferi|accendino|carbonella|asciugamano|asciugamani|strofinaccio|strofinacci|piatti di carta|piatti|bicchieri|bicchieri di carta|posate|cannucce|coltello|pentola|padella|contenitori|nastro adesivo|colla|penna|penne a sfera|quaderno|busta da lettere|francobolli|palloncini|biglietto di auguri|giornale|rivista|presa|cavo|caricatore|terriccio|ombrello|stuzzicadenti|accendifuoco|calzini'],
  ['household', 'cat-food', 'pet food|pet|bird seed|flea treatment|fish food|hamster food|rabbit food', 'animali|antipulci|cibo per pesci'],
];

/** For whom or what it is settles the section: a dog's biscuits are not with the biscuits. */
const NOT_FOOD =
  /\b(?:cat|kitten|dog|puppy|gatt[oi]|gattin[oi]|can[ei]|cagnolin[oi]|cuccioli?|face|hand|body|hair|toilet|bathroom|laundry|dishwasher|washing|viso|mani|corpo|capelli|wc|lavatrice|lavastoviglie)\b/;
const BUT_FOOD = /\bhot dog\b|\bangel hair\b|\bhand (?:cooked|made|picked)\b/;
const FROZEN = /\b(?:frozen|surgelat[oaie]|congelat[oaie])\b/;
const TINNED = /\b(?:tinned|canned|in scatola)\b/;
/** What follows says who it is for or what comes with it, not what it is. */
const ASIDE = /^(?:for|with|without|in|from|on|per|con|senza)$/;
/** In Italian the thing comes before what it is made of: "torta di mele". In English it comes last. */
const ITALIAN = /\b(?:d[ei]|del|dell[oae]|dei|degli|al|all[oae]|ai|agli)\b|\b(?:d|all|dell)['’]/i;

interface Known {
  places: Map<string, Place>;
  italian: Set<string>;
  longest: number;
}

let known: Known | null = null;

/** Made when first needed, so that it does not slow down opening the app. */
function load(): Known {
  const places = new Map<string, Place>();
  const italian = new Set<string>();
  const add = (names: string[], place: Place) => {
    for (const key of names.map(nameKey)) if (key && !places.has(key)) places.set(key, place);
  };
  for (const i of INGREDIENTS) {
    add([i.en, i.it, ...i.names], { aisle: i.aisle, like: i.id });
    if (!tokens(i.en).includes(nameKey(i.it))) italian.add(nameKey(i.it));
  }
  for (const [aisle, like, en, it = ''] of WORDS) {
    // "Veggies" and "glasses" are not read as the plurals of "veggie" and "glass".
    add(en.split('|').flatMap((w) => [w, `${w}s`, `${w}es`]), { aisle, like });
    for (const name of it.split('|')) if (!places.has(nameKey(name))) italian.add(nameKey(name));
    add(it.split('|'), { aisle, like });
  }
  return { places, italian, longest: Math.max(...[...places.keys()].map((k) => k.split(' ').length)) };
}

/** The first thing with a place, from the end of the name or from its start. */
function find(words: string[], fromEnd: boolean, { places, longest }: Known): Place | undefined {
  for (let skip = 0; skip < words.length; skip++) {
    for (let size = Math.min(longest, words.length - skip); size > 0; size--) {
      const start = fromEnd ? words.length - skip - size : skip;
      const place = places.get(words.slice(start, start + size).join(' '));
      if (place) return place;
    }
  }
  return undefined;
}

export function placeOf(name: string): Place {
  known ??= load();
  const exact = known.places.get(nameKey(name));
  if (exact) return exact;

  const raw = rawWords(name);
  const aside = raw.findIndex((w, n) => n > 0 && ASIDE.test(w));
  const words = tokens((aside < 0 ? raw : raw.slice(0, aside)).join(' '));
  const inItalian = ITALIAN.test(name) || words.some((w) => known!.italian.has(w));
  const place = find(words, !inItalian, known) ?? { aisle: 'other', like: null };

  const all = tokens(name).join(' ');
  if (NOT_FOOD.test(all) && !BUT_FOOD.test(all)) {
    return place.aisle === 'household' ? place : { aisle: 'household', like: null };
  }
  if (FROZEN.test(raw.join(' '))) return { ...place, aisle: 'frozen' };
  if (TINNED.test(raw.join(' '))) return { ...place, aisle: 'tins-jars' };
  return place;
}
