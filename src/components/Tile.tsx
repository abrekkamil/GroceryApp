import type { KindId } from '../domain/cookbook';
import { ingredientById } from '../domain/ingredients';
import type { AisleId } from '../domain/types';

/** Pictures make a line quicker to spot in the shop. They come with the phone,
 *  so they work without a signal. */
const BY_AISLE: Record<AisleId, string> = {
  'fruit-veg': '🥬',
  'meat-fish': '🍖',
  'dairy-eggs': '🥛',
  bakery: '🍞',
  'pasta-rice': '🍝',
  'tins-jars': '🥫',
  baking: '🧁',
  snacks: '🍪',
  'oils-spices': '🫙',
  frozen: '🧊',
  drinks: '🥤',
  household: '🧽',
  other: '🛒',
};

const BY_ITEM: Record<string, string> = {
  onion: '🧅', 'red-onion': '🧅', shallot: '🧅', garlic: '🧄', potato: '🥔', 'sweet-potato': '🍠',
  carrot: '🥕', courgette: '🥒', cucumber: '🥒', aubergine: '🍆', 'bell-pepper': '🫑', chilli: '🌶️',
  tomato: '🍅', 'cherry-tomato': '🍅', broccoli: '🥦', cauliflower: '🥦', mushroom: '🍄',
  'green-beans': '🫛', peas: '🫛', squash: '🎃', avocado: '🥑', ginger: '🫚', lemon: '🍋', lime: '🍋',
  orange: '🍊', apple: '🍎', 'apple-granny-smith': '🍏', 'apple-golden': '🍏', banana: '🍌', basil: '🌿', parsley: '🌿', coriander: '🌿', mint: '🌿',
  rosemary: '🌿', thyme: '🌿', sage: '🌿', rocket: '🌿', asparagus: '🌿',
  'chicken-breast': '🍗', 'chicken-thigh': '🍗', 'beef-mince': '🥩', 'pork-mince': '🥩', 'beef-steak': '🥩',
  sausage: '🌭', bacon: '🥓', pancetta: '🥓', guanciale: '🥓', salmon: '🐟', cod: '🐟', prawns: '🦐',
  butter: '🧈', egg: '🥚', parmesan: '🧀', grana: '🧀', pecorino: '🧀', mozzarella: '🧀', cheddar: '🧀',
  feta: '🧀', ricotta: '🧀', mascarpone: '🧀', tortilla: '🫓', 'puff-pastry': '🥐',
  rice: '🍚', basmati: '🍚', 'risotto-rice': '🍚', couscous: '🍚', oats: '🥣', lentils: '🫘', noodles: '🍜',
  'chopped-tomatoes': '🥫', passata: '🥫', chickpeas: '🫘', 'butter-beans': '🫘', 'kidney-beans': '🫘',
  cannellini: '🫘', tuna: '🐟', anchovy: '🐟', olives: '🫒', 'coconut-milk': '🥥', 'peanut-butter': '🥜',
  honey: '🍯', cocoa: '🍫', 'dark-chocolate': '🍫', almonds: '🌰', walnuts: '🌰', 'pine-nuts': '🌰',
  'plain-flour': '🌾', 'bread-flour': '🌾', 'self-raising-flour': '🌾',
  'olive-oil': '🫒', 'coconut-oil': '🥥', salt: '🧂', 'black-pepper': '🧂', stock: '🍲',
  mandarin: '🍊', pear: '🍐', grapes: '🍇', strawberry: '🍓', blueberry: '🫐', raspberry: '🫐', peach: '🍑',
  apricot: '🍑', cherries: '🍒', melon: '🍈', watermelon: '🍉', kiwi: '🥝', pineapple: '🍍', mango: '🥭',
  'corn-cob': '🌽', sweetcorn: '🌽', 'plum-tomatoes': '🍅', 'whole-chicken': '🍗', 'chicken-drumstick': '🍗',
  'chicken-wings': '🍗', 'mixed-mince': '🥩', 'stewing-beef': '🥩', 'beef-joint': '🥩', 'veal-escalope': '🥩',
  chorizo: '🌭', speck: '🥓', 'sea-bass': '🐟', 'sea-bream': '🐟', haddock: '🐟', 'smoked-haddock': '🐟',
  'smoked-salmon': '🐟', 'tuna-steak': '🐟', sardines: '🐟', mackerel: '🐟', squid: '🦑', mussels: '🦪', clams: '🦪',
  'seafood-mix': '🦐', 'cream-cheese': '🧀', 'goats-cheese': '🧀', gorgonzola: '🧀', fontina: '🧀',
  provolone: '🧀', scamorza: '🧀', stracchino: '🧀', burrata: '🧀', gruyere: '🧀', emmental: '🧀', halloumi: '🧀',
  'cheese-slices': '🧀', baguette: '🥖', croissant: '🥐', 'burger-buns': '🍔', pitta: '🫓', naan: '🫓',
  focaccia: '🫓', 'pizza-dough': '🍕', 'frozen-pizza': '🍕', 'rice-noodles': '🍜', 'brown-rice': '🍚',
  borlotti: '🫘', 'black-beans': '🫘', 'baked-beans': '🫘', 'red-lentils': '🫘', 'split-peas': '🫛',
  jam: '🍓', peanuts: '🥜', pistachios: '🌰', hazelnuts: '🌰', cashews: '🌰', 'hazelnut-spread': '🍫',
  'milk-chocolate': '🍫', 'chocolate-chips': '🍫', cereal: '🥣', muesli: '🥣', granola: '🥣', popcorn: '🍿',
  sweets: '🍬', 'ice-cream': '🍨', 'frozen-chips': '🍟', crisps: '🍟', coffee: '☕', 'instant-coffee': '☕',
  tea: '🍵', 'green-tea': '🍵', 'herbal-tea': '🍵', 'still-water': '💧', 'sparkling-water': '💧', water: '💧',
  beer: '🍺', cider: '🍺', prosecco: '🥂', 'red-wine': '🍷', 'white-wine': '🍷', marsala: '🍷', 'orange-juice': '🍊',
  'toilet-paper': '🧻', 'kitchen-roll': '🧻', 'hand-soap': '🧼', shampoo: '🧴', conditioner: '🧴', 'shower-gel': '🧴',
  'washing-up-liquid': '🧴', 'laundry-detergent': '🧺', 'fabric-softener': '🧺', toothbrush: '🪥', toothpaste: '🪥',
  razors: '🪒', batteries: '🔋', 'light-bulbs': '💡', 'cat-food': '🐈', 'cat-litter': '🐈', 'dog-food': '🐕',
  nappies: '👶', 'baby-wipes': '👶', 'bin-bags': '🗑️',
  'chilli-flakes': '🌶️', paprika: '🌶️', bay: '🌿', oregano: '🌿',
};

export const Tile = ({ id, aisle }: { id: string | null; aisle: AisleId }) => (
  <span className="tile" data-aisle={aisle} aria-hidden="true">
    {BY_ITEM[id ?? ''] ?? BY_ITEM[ingredientById.get(id ?? '')?.kindOf ?? ''] ?? BY_AISLE[aisle]}
  </span>
);

const BY_KIND: Record<KindId, [picture: string, aisle: AisleId]> = {
  pasta: ['🍝', 'pasta-rice'],
  rice: ['🍚', 'pasta-rice'],
  meat: ['🥩', 'meat-fish'],
  fish: ['🐟', 'frozen'],
  veg: ['🍆', 'fruit-veg'],
  soup: ['🍲', 'tins-jars'],
  light: ['🍳', 'baking'],
  salad: ['🥗', 'fruit-veg'],
  sweet: ['🍰', 'drinks'],
};

/** The picture for a dish. Recipes the user wrote get a book. */
export function KindTile({ kind }: { kind: KindId | undefined }) {
  const [picture, aisle] = kind ? BY_KIND[kind] : ['📖', 'other'];
  return (
    <span className="tile" data-aisle={aisle} aria-hidden="true">
      {picture}
    </span>
  );
}
