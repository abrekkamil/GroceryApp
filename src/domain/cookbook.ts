import { INGREDIENTS, ingredientById } from './ingredients';
import { buildMatcher } from './match';
import { parseLine } from './parse';
import { search } from './search';
import type { Ingredient, ParsedLine } from './types';

export type KindId = 'pasta' | 'rice' | 'meat' | 'fish' | 'veg' | 'soup' | 'light' | 'salad' | 'sweet';

export const KINDS: { id: KindId; name: string }[] = [
  { id: 'pasta', name: 'Pasta' },
  { id: 'rice', name: 'Rice and grains' },
  { id: 'meat', name: 'Meat' },
  { id: 'fish', name: 'Fish' },
  { id: 'veg', name: 'Vegetables' },
  { id: 'soup', name: 'Soups and beans' },
  { id: 'light', name: 'Eggs and quick' },
  { id: 'salad', name: 'Salads and sides' },
  { id: 'sweet', name: 'Breakfast and sweet' },
];

export interface Dish {
  id: string;
  en: string;
  it: string;
  kind: KindId;
  servings: number;
  /** Ingredient lines, separated by commas. */
  text: string;
}

const of =
  (kind: KindId) =>
  (id: string, en: string, it: string, text: string, servings = 4): Dish => ({ id, en, it, kind, servings, text });

const pasta = of('pasta');
const rice = of('rice');
const meat = of('meat');
const fish = of('fish');
const veg = of('veg');
const soup = of('soup');
const light = of('light');
const salad = of('salad');
const sweet = of('sweet');

/*
 * Written for this app, as ingredients only. Amounts are ordinary home
 * quantities to start from, and the user can change them after saving.
 * Salt and pepper are left out unless the dish is about them, so they do not
 * turn up as something to check every week.
 */
export const COOKBOOK: Dish[] = [
  // Pasta
  pasta('ragu', 'Pasta with ragù', 'Pasta al ragù', '400 g beef and pork mince, 320 g tagliatelle, 700 g passata, 1 onion, 1 carrot, 1 stick celery, 100 ml red wine, 3 tbsp olive oil, 60 g parmesan'),
  pasta('carbonara', 'Spaghetti carbonara', 'Spaghetti alla carbonara', '360 g spaghetti, 150 g guanciale, 4 eggs, 80 g pecorino, black pepper'),
  pasta('amatriciana', 'Bucatini amatriciana', 'Bucatini all’amatriciana', '360 g bucatini, 150 g guanciale, 400 g plum tomatoes, 80 g pecorino, 1 red chilli, 50 ml white wine'),
  pasta('cacio-e-pepe', 'Spaghetti cacio e pepe', 'Spaghetti cacio e pepe', '360 g spaghetti, 160 g pecorino, black pepper'),
  pasta('gricia', 'Rigatoni alla gricia', 'Rigatoni alla gricia', '360 g rigatoni, 160 g guanciale, 100 g pecorino, black pepper'),
  pasta('arrabbiata', 'Penne arrabbiata', 'Penne all’arrabbiata', '360 g penne, 500 g plum tomatoes, 2 red chillies, 2 cloves garlic, 10 g parsley, 4 tbsp olive oil'),
  pasta('pomodoro', 'Spaghetti with tomato and basil', 'Spaghetti al pomodoro', '360 g spaghetti, 700 g passata, 2 cloves garlic, 10 g basil, 3 tbsp olive oil, 50 g parmesan'),
  pasta('norma', 'Pasta alla Norma', 'Pasta alla Norma', '360 g rigatoni, 2 aubergines, 500 g passata, 100 g ricotta, 1 clove garlic, 10 g basil, 5 tbsp olive oil'),
  pasta('pesto', 'Trofie with pesto, potatoes and green beans', 'Trofie al pesto', '320 g trofie, 160 g pesto, 200 g potatoes, 120 g green beans, 30 g parmesan'),
  pasta('vongole', 'Spaghetti with clams', 'Spaghetti alle vongole', '360 g spaghetti, 1 kg clams, 2 cloves garlic, 1 red chilli, 15 g parsley, 100 ml white wine, 5 tbsp olive oil'),
  pasta('aglio-olio', 'Spaghetti with garlic, oil and chilli', 'Spaghetti aglio, olio e peperoncino', '360 g spaghetti, 4 cloves garlic, 2 red chillies, 15 g parsley, 6 tbsp olive oil'),
  pasta('puttanesca', 'Spaghetti puttanesca', 'Spaghetti alla puttanesca', '360 g spaghetti, 400 g plum tomatoes, 100 g black olives, 30 g capers, 6 anchovies, 2 cloves garlic, 1 red chilli, 4 tbsp olive oil'),
  pasta('scoglio', 'Seafood spaghetti', 'Spaghetti allo scoglio', '360 g spaghetti, 600 g seafood mix, 500 g mussels, 250 g cherry tomatoes, 2 cloves garlic, 15 g parsley, 100 ml white wine, 4 tbsp olive oil'),
  pasta('pasta-tuna', 'Pasta with tuna and tomato', 'Pasta al tonno', '360 g penne, 240 g tinned tuna, 400 g chopped tomatoes, 1 onion, 20 g capers, 3 tbsp olive oil'),
  pasta('boscaiola', 'Pasta with mushrooms, sausage and cream', 'Pasta alla boscaiola', '360 g penne, 300 g sausages, 300 g mushrooms, 200 ml cooking cream, 1 clove garlic, 10 g parsley, 2 tbsp olive oil'),
  pasta('norcina', 'Pasta with sausage and ricotta', 'Pasta alla norcina', '360 g penne, 350 g sausages, 200 g ricotta, 1 onion, 50 ml white wine, 50 g pecorino, 2 tbsp olive oil'),
  pasta('orecchiette', 'Orecchiette with turnip tops', 'Orecchiette alle cime di rapa', '360 g orecchiette, 800 g turnip tops, 6 anchovies, 2 cloves garlic, 1 red chilli, 5 tbsp olive oil'),
  pasta('nerano', 'Spaghetti with courgettes and provolone', 'Spaghetti alla Nerano', '360 g spaghetti, 4 courgettes, 150 g provolone, 10 g basil, 1 clove garlic, 6 tbsp olive oil'),
  pasta('salmon-pasta', 'Farfalle with smoked salmon', 'Farfalle al salmone', '360 g farfalle, 200 g smoked salmon, 200 ml cooking cream, 1 shallot, 10 g dill, 30 g butter'),
  pasta('prawn-linguine', 'Linguine with prawns and courgettes', 'Linguine gamberi e zucchine', '360 g linguine, 400 g prawns, 2 courgettes, 2 cloves garlic, 10 g parsley, 80 ml white wine, 4 tbsp olive oil'),
  pasta('mushroom-tagliatelle', 'Mushroom tagliatelle', 'Tagliatelle ai funghi', '320 g tagliatelle, 500 g mushrooms, 2 cloves garlic, 15 g parsley, 40 g butter, 50 g parmesan'),
  pasta('quattro-formaggi', 'Penne with four cheeses', 'Penne ai quattro formaggi', '360 g penne, 100 g gorgonzola, 100 g fontina, 100 g emmental, 60 g parmesan, 200 ml milk'),
  pasta('sausage-ragu', 'Paccheri with sausage ragù', 'Paccheri al ragù di salsiccia', '360 g paccheri, 400 g sausages, 700 g passata, 1 onion, 100 ml red wine, 50 g pecorino, 3 tbsp olive oil'),
  pasta('lasagne', 'Lasagne', 'Lasagne alla bolognese', '250 g lasagne, 500 g beef and pork mince, 700 g passata, 500 g bechamel, 1 onion, 1 carrot, 1 stick celery, 100 ml red wine, 100 g parmesan, 3 tbsp olive oil', 6),
  pasta('veg-lasagne', 'Vegetable lasagne', 'Lasagne alle verdure', '250 g lasagne, 2 courgettes, 1 aubergine, 1 red pepper, 500 g passata, 500 g bechamel, 200 g mozzarella, 80 g parmesan, 4 tbsp olive oil', 6),
  pasta('pasta-al-forno', 'Baked pasta', 'Pasta al forno', '400 g rigatoni, 300 g beef mince, 700 g passata, 250 g mozzarella, 80 g parmesan, 1 onion, 3 tbsp olive oil', 5),
  pasta('pasta-e-patate', 'Pasta with potatoes and smoked cheese', 'Pasta e patate con provola', '300 g ditalini, 600 g potatoes, 200 g smoked scamorza, 80 g pancetta, 1 onion, 1 stick celery, 40 g parmesan, 3 tbsp olive oil'),
  pasta('gnocchi-sorrentina', 'Baked gnocchi with tomato and mozzarella', 'Gnocchi alla sorrentina', '800 g gnocchi, 700 g passata, 250 g mozzarella, 60 g parmesan, 10 g basil, 1 clove garlic, 3 tbsp olive oil'),
  pasta('gnocchi-gorgonzola', 'Gnocchi with gorgonzola and walnuts', 'Gnocchi gorgonzola e noci', '800 g gnocchi, 200 g gorgonzola, 100 ml cooking cream, 60 g walnuts, 40 g parmesan'),
  pasta('tortellini-panna', 'Tortellini with ham and cream', 'Tortellini panna e prosciutto', '500 g tortellini, 150 g cooked ham, 200 ml cooking cream, 50 g parmesan, 20 g butter'),
  pasta('ravioli-salvia', 'Ravioli with butter and sage', 'Ravioli burro e salvia', '500 g ravioli, 80 g butter, 12 sage leaves, 60 g parmesan'),
  pasta('bolognese', 'Spaghetti bolognese', 'Spaghetti alla bolognese', '400 g spaghetti, 500 g beef mince, 800 g chopped tomatoes, 1 onion, 1 carrot, 2 cloves garlic, 2 tbsp tomato puree, 1 tsp oregano, 2 tbsp olive oil, 50 g parmesan'),
  pasta('macaroni-cheese', 'Macaroni cheese', 'Maccheroni al formaggio', '350 g macaroni, 250 g cheddar, 600 ml milk, 50 g butter, 50 g plain flour, 1 tsp mustard, 40 g breadcrumbs'),
  pasta('tuna-bake', 'Tuna pasta bake', 'Pasta al forno con tonno', '350 g penne, 240 g tinned tuna, 200 g sweetcorn, 150 g cheddar, 500 ml milk, 40 g butter, 40 g plain flour'),
  pasta('chicken-pesto-pasta', 'Chicken and pesto pasta', 'Pasta con pollo e pesto', '360 g fusilli, 400 g chicken breast, 150 g pesto, 250 g cherry tomatoes, 40 g parmesan, 2 tbsp olive oil'),

  // Rice and grains
  rice('risotto-milanese', 'Saffron risotto', 'Risotto alla milanese', '320 g risotto rice, 1 onion, 1 l chicken stock, 100 ml white wine, 60 g butter, 80 g parmesan, saffron'),
  rice('mushroom-risotto', 'Mushroom risotto', 'Risotto ai funghi', '320 g risotto rice, 400 g mushrooms, 1 onion, 1 l vegetable stock, 100 ml white wine, 50 g butter, 60 g parmesan, 10 g parsley'),
  rice('squash-risotto', 'Butternut squash risotto', 'Risotto alla zucca', '320 g risotto rice, 600 g butternut squash, 1 onion, 1 l vegetable stock, 100 ml white wine, 50 g butter, 60 g parmesan'),
  rice('asparagus-risotto', 'Asparagus risotto', 'Risotto agli asparagi', '320 g risotto rice, 500 g asparagus, 1 onion, 1 l vegetable stock, 100 ml white wine, 50 g butter, 60 g parmesan'),
  rice('seafood-risotto', 'Seafood risotto', 'Risotto alla pescatora', '320 g risotto rice, 600 g seafood mix, 200 g chopped tomatoes, 1 shallot, 2 cloves garlic, 100 ml white wine, 15 g parsley, 4 tbsp olive oil'),
  rice('radicchio-risotto', 'Radicchio and red wine risotto', 'Risotto al radicchio', '320 g risotto rice, 400 g radicchio, 1 onion, 150 ml red wine, 1 l vegetable stock, 50 g butter, 60 g parmesan'),
  rice('rice-salad', 'Rice salad', 'Insalata di riso', '320 g rice, 160 g tinned tuna, 200 g cherry tomatoes, 150 g mozzarella, 100 g cooked ham, 80 g green olives, 100 g sweetcorn, 3 tbsp olive oil'),
  rice('paella', 'Paella', 'Paella', '320 g risotto rice, 400 g chicken thighs, 250 g prawns, 500 g mussels, 1 red pepper, 1 onion, 100 g peas, 1 tsp paprika, 1 l chicken stock, 4 tbsp olive oil, saffron'),
  rice('fried-rice', 'Egg fried rice', 'Riso alla cantonese', '300 g basmati rice, 3 eggs, 150 g peas, 120 g cooked ham, 4 spring onions, 3 tbsp soy sauce, 2 tbsp sunflower oil'),
  rice('polenta-funghi', 'Polenta with mushrooms', 'Polenta ai funghi', '300 g polenta, 500 g mushrooms, 2 cloves garlic, 15 g parsley, 60 g parmesan, 30 g butter, 3 tbsp olive oil'),
  rice('polenta-salsiccia', 'Polenta with sausages', 'Polenta e salsiccia', '300 g polenta, 600 g sausages, 500 g passata, 1 onion, 80 ml red wine, 2 tbsp olive oil'),
  rice('farro-salad', 'Farro salad', 'Insalata di farro', '300 g farro, 250 g cherry tomatoes, 200 g mozzarella, 1 courgette, 80 g black olives, 10 g basil, 4 tbsp olive oil'),
  rice('couscous-veg', 'Couscous with vegetables', 'Couscous alle verdure', '300 g couscous, 2 courgettes, 1 red pepper, 1 red onion, 1 tin chickpeas, 1 tsp cumin, 15 g mint, 4 tbsp olive oil'),
  rice('kedgeree', 'Kedgeree', 'Riso con pesce affumicato e uova', '300 g basmati rice, 400 g smoked haddock, 4 eggs, 1 onion, 1 tbsp curry powder, 40 g butter, 15 g parsley'),
  rice('burrito-bowl', 'Burrito bowl', 'Burrito bowl', '300 g rice, 400 g beef mince, 1 tin black beans, 200 g sweetcorn, 2 avocados, 250 g cherry tomatoes, 1 lime, 1 tsp cumin, 1 tsp paprika'),

  // Meat
  meat('chicken-curry', 'Chicken curry', 'Pollo al curry', '600 g chicken breast, 1 onion, 2 cloves garlic, 20 g ginger, 2 tbsp curry powder, 400 ml coconut milk, 300 g basmati rice, 2 tbsp sunflower oil'),
  meat('tikka-masala', 'Chicken tikka masala', 'Pollo tikka masala', '600 g chicken breast, 150 g yogurt, 400 g chopped tomatoes, 150 ml double cream, 1 onion, 3 cloves garlic, 20 g ginger, 1 tbsp garam masala, 300 g basmati rice, 2 tbsp sunflower oil'),
  meat('butter-chicken', 'Butter chicken', 'Pollo al burro', '600 g chicken thighs, 150 g yogurt, 400 g passata, 100 ml double cream, 60 g butter, 1 onion, 3 cloves garlic, 20 g ginger, 1 tbsp garam masala, 300 g basmati rice'),
  meat('thai-green-curry', 'Thai green chicken curry', 'Curry verde thailandese con pollo', '500 g chicken thighs, 80 g green curry paste, 400 ml coconut milk, 200 g green beans, 1 aubergine, 1 tbsp fish sauce, 1 lime, 300 g basmati rice'),
  meat('roast-chicken', 'Roast chicken with potatoes', 'Pollo arrosto con patate', '1 whole chicken, 1 kg potatoes, 3 sprigs rosemary, 4 cloves garlic, 1 lemon, 4 tbsp olive oil'),
  meat('cacciatora', 'Chicken cacciatore', 'Pollo alla cacciatora', '800 g chicken thighs, 400 g plum tomatoes, 1 onion, 1 carrot, 1 stick celery, 80 g black olives, 100 ml red wine, 2 sprigs rosemary, 3 tbsp olive oil'),
  meat('chicken-escalope', 'Breaded chicken escalopes', 'Cotolette di pollo', '600 g chicken breast, 2 eggs, 150 g breadcrumbs, 50 g plain flour, 1 lemon, 100 ml sunflower oil'),
  meat('chicken-lemon', 'Lemon chicken', 'Scaloppine di pollo al limone', '600 g chicken breast, 2 lemons, 50 g plain flour, 50 g butter, 10 g parsley'),
  meat('fajitas', 'Chicken fajitas', 'Fajitas di pollo', '500 g chicken breast, 8 tortillas, 2 red peppers, 1 onion, 150 g soured cream, 2 avocados, 1 lime, 2 tsp paprika, 1 tsp cumin, 2 tbsp olive oil'),
  meat('chicken-stir-fry', 'Chicken stir-fry with noodles', 'Noodles con pollo e verdure', '500 g chicken breast, 250 g noodles, 1 red pepper, 2 carrots, 200 g broccoli, 2 cloves garlic, 15 g ginger, 4 tbsp soy sauce, 2 tbsp sunflower oil'),
  meat('chicken-pie', 'Chicken and leek pie', 'Torta salata con pollo e porri', '600 g chicken thighs, 3 leeks, 1 puff pastry, 40 g butter, 40 g plain flour, 300 ml milk, 1 egg, 1 tsp mustard'),
  meat('chicken-traybake', 'Chicken and vegetable traybake', 'Cosce di pollo al forno con verdure', '800 g chicken thighs, 600 g potatoes, 2 red peppers, 1 red onion, 1 courgette, 4 cloves garlic, 1 tsp oregano, 4 tbsp olive oil'),
  meat('saltimbocca', 'Saltimbocca', 'Saltimbocca alla romana', '500 g veal escalopes, 100 g prosciutto, 12 sage leaves, 50 g butter, 80 ml white wine, 30 g plain flour'),
  meat('scaloppine-funghi', 'Veal escalopes with mushrooms', 'Scaloppine ai funghi', '500 g veal escalopes, 400 g mushrooms, 40 g butter, 40 g plain flour, 80 ml white wine, 10 g parsley'),
  meat('ossobuco', 'Ossobuco', 'Ossobuco alla milanese', '4 veal shins, 1 onion, 1 carrot, 1 stick celery, 150 ml white wine, 40 g butter, 40 g plain flour, 15 g parsley, 1 lemon, 500 ml beef stock'),
  meat('polpette', 'Meatballs in tomato sauce', 'Polpette al sugo', '500 g beef and pork mince, 700 g passata, 100 g bread, 1 egg, 60 g parmesan, 50 ml milk, 1 onion, 10 g parsley, 3 tbsp olive oil'),
  meat('polpettone', 'Italian meatloaf', 'Polpettone', '700 g beef and pork mince, 2 eggs, 100 g bread, 80 g parmesan, 100 g cooked ham, 100 g provolone, 50 ml milk, 3 tbsp olive oil', 5),
  meat('cottage-pie', 'Cottage pie', 'Pasticcio di manzo e purè', '500 g beef mince, 900 g potatoes, 1 onion, 2 carrots, 2 tbsp tomato puree, 1 tbsp worcestershire sauce, 300 ml beef stock, 60 g butter, 100 ml milk'),
  meat('shepherds-pie', 'Shepherd’s pie', 'Pasticcio di agnello e purè', '500 g lamb mince, 900 g potatoes, 1 onion, 2 carrots, 2 tbsp tomato puree, 1 tbsp worcestershire sauce, 300 ml beef stock, 2 sprigs rosemary, 60 g butter, 100 ml milk'),
  meat('burgers', 'Beef burgers', 'Hamburger', '600 g beef mince, 4 burger buns, 80 g cheese slices, 1 lettuce, 2 tomatoes, 1 red onion, 60 g gherkins, ketchup'),
  meat('chilli', 'Chilli con carne', 'Chili con carne', '500 g beef mince, 800 g chopped tomatoes, 1 tin kidney beans, 1 onion, 1 red pepper, 2 cloves garlic, 1 tbsp chilli powder, 2 tsp cumin, 300 g rice, 2 tbsp olive oil'),
  meat('tacos', 'Beef tacos', 'Tacos di manzo', '500 g beef mince, 8 tortillas, 1 lettuce, 2 tomatoes, 100 g cheddar, 150 g soured cream, 1 onion, 2 tsp paprika, 1 tsp cumin, 1 lime'),
  meat('beef-stew', 'Beef stew with potatoes', 'Spezzatino con patate', '800 g stewing beef, 700 g potatoes, 3 carrots, 1 onion, 1 stick celery, 150 ml red wine, 500 ml beef stock, 2 tbsp tomato puree, 40 g plain flour, 3 tbsp olive oil'),
  meat('peposo', 'Tuscan pepper beef', 'Peposo', '1 kg stewing beef, 400 ml red wine, 8 cloves garlic, 2 tbsp tomato puree, 200 g bread, 2 tbsp black pepper', 5),
  meat('stroganoff', 'Beef stroganoff', 'Manzo alla Stroganoff', '500 g beef steak, 300 g mushrooms, 1 onion, 200 g soured cream, 1 tbsp mustard, 1 tsp paprika, 40 g butter, 300 g rice'),
  meat('roast-beef', 'Roast beef with Yorkshire puddings', 'Arrosto di manzo con Yorkshire pudding', '1.2 kg beef roasting joint, 1.2 kg potatoes, 4 carrots, 400 g broccoli, 150 g plain flour, 3 eggs, 200 ml milk, 5 tbsp sunflower oil, gravy granules', 6),
  meat('steak-chips', 'Steak and chips', 'Bistecca con patatine', '800 g beef steak, 800 g frozen chips, 250 g cherry tomatoes, 30 g butter'),
  meat('tagliata', 'Sliced steak with rocket and parmesan', 'Tagliata con rucola e grana', '800 g beef steak, 120 g rocket, 80 g grana padano, 200 g cherry tomatoes, 3 tbsp olive oil, 1 tbsp balsamic vinegar'),
  meat('bangers-mash', 'Sausages and mash', 'Salsicce con purè', '8 sausages, 1 kg potatoes, 2 onions, 60 g butter, 100 ml milk, 200 g peas, gravy granules'),
  meat('toad-in-the-hole', 'Toad in the hole', 'Salsicce in pastella al forno', '8 sausages, 150 g plain flour, 3 eggs, 250 ml milk, 1 onion, 3 tbsp sunflower oil, gravy granules'),
  meat('sausage-beans', 'Sausages with beans', 'Salsicce e fagioli', '600 g sausages, 2 tins cannellini beans, 400 g passata, 2 cloves garlic, 8 sage leaves, 3 tbsp olive oil'),
  meat('arista', 'Roast pork loin', 'Arista al forno', '1 kg pork loin, 800 g potatoes, 4 cloves garlic, 3 sprigs rosemary, 100 ml white wine, 4 tbsp olive oil', 5),
  meat('pork-apple', 'Pork chops with apple', 'Braciole di maiale alle mele', '4 pork chops, 2 apples, 1 onion, 200 ml cider, 1 tbsp mustard, 30 g butter'),
  meat('sweet-sour-pork', 'Sweet and sour pork', 'Maiale in agrodolce', '600 g pork fillet, 1 red pepper, 1 onion, 1 pineapple, 40 g cornflour, 60 g ketchup, 3 tbsp rice vinegar, 2 tbsp soy sauce, 30 g sugar, 300 g basmati rice'),
  meat('bbq-ribs', 'Barbecue ribs', 'Costine al barbecue', '1.4 kg pork ribs, 150 g barbecue sauce, 2 tsp paprika, 30 g brown sugar, 800 g potatoes, 3 tbsp olive oil'),
  meat('pulled-pork', 'Pulled pork buns', 'Panini con maiale sfilacciato', '1.2 kg pork shoulder, 6 bread rolls, 150 g barbecue sauce, 1 onion, 200 ml cider, 2 tbsp brown sugar, 1 tbsp paprika', 6),
  meat('roast-lamb', 'Roast lamb with rosemary', 'Agnello al forno', '1.4 kg leg of lamb, 1 kg potatoes, 4 cloves garlic, 4 sprigs rosemary, 100 ml white wine, 4 tbsp olive oil', 5),
  meat('lamb-tagine', 'Lamb tagine', 'Tajine di agnello', '700 g diced lamb, 1 tin chickpeas, 400 g chopped tomatoes, 100 g dried apricots, 1 onion, 2 cloves garlic, 2 tsp cumin, 1 tsp cinnamon, 300 g couscous, 2 tbsp olive oil'),
  meat('moussaka', 'Moussaka', 'Moussaka', '500 g lamb mince, 3 aubergines, 400 g chopped tomatoes, 500 g bechamel, 1 onion, 60 g parmesan, 1 tsp cinnamon, 5 tbsp olive oil', 5),
  meat('stuffed-peppers', 'Stuffed peppers', 'Peperoni ripieni', '4 red peppers, 400 g beef and pork mince, 100 g rice, 300 g passata, 1 egg, 60 g parmesan, 10 g parsley, 3 tbsp olive oil'),
  meat('turkey-milk', 'Turkey escalopes with ham and cheese', 'Fettine di tacchino con prosciutto e fontina', '500 g turkey breast, 120 g cooked ham, 120 g fontina, 40 g plain flour, 40 g butter, 80 ml white wine'),

  // Fish
  fish('fish-chips', 'Fish and chips', 'Pesce fritto con patatine', '4 cod fillets, 1 kg potatoes, 200 g plain flour, 250 ml beer, 300 g peas, 1 lemon, 150 ml sunflower oil'),
  fish('fish-pie', 'Fish pie', 'Pasticcio di pesce e purè', '300 g cod fillets, 250 g salmon fillets, 150 g prawns, 900 g potatoes, 500 ml milk, 80 g butter, 50 g plain flour, 150 g peas, 15 g parsley'),
  fish('baked-salmon', 'Baked salmon with lemon', 'Salmone al forno', '4 salmon fillets, 1 lemon, 500 g asparagus, 600 g potatoes, 10 g dill, 3 tbsp olive oil'),
  fish('teriyaki-salmon', 'Teriyaki salmon with rice', 'Salmone teriyaki con riso', '4 salmon fillets, 5 tbsp soy sauce, 2 tbsp honey, 15 g ginger, 1 clove garlic, 300 g basmati rice, 400 g broccoli, 1 tbsp sesame seeds'),
  fish('orata', 'Baked sea bream with potatoes', 'Orata al forno con patate', '4 sea bream, 700 g potatoes, 200 g cherry tomatoes, 60 g black olives, 2 sprigs rosemary, 80 ml white wine, 4 tbsp olive oil'),
  fish('acqua-pazza', 'Sea bass in tomato and garlic broth', 'Branzino all’acqua pazza', '600 g sea bass fillets, 300 g cherry tomatoes, 2 cloves garlic, 15 g parsley, 100 ml white wine, 1 red chilli, 4 tbsp olive oil'),
  fish('cod-livornese', 'Livorno-style cod', 'Merluzzo alla livornese', '700 g cod fillets, 400 g plum tomatoes, 80 g black olives, 20 g capers, 2 cloves garlic, 10 g parsley, 3 tbsp olive oil'),
  fish('cacciucco', 'Livorno fish stew', 'Cacciucco', '500 g squid, 500 g mussels, 400 g cod fillets, 200 g prawns, 500 g plum tomatoes, 200 g bread, 150 ml red wine, 4 cloves garlic, 1 red chilli, 5 tbsp olive oil', 5),
  fish('mussels', 'Mussels with garlic and white wine', 'Cozze alla marinara', '1.6 kg mussels, 3 cloves garlic, 150 ml white wine, 20 g parsley, 1 baguette, 4 tbsp olive oil'),
  fish('fried-squid', 'Fried squid', 'Calamari fritti', '800 g squid, 200 g semolina, 2 lemons, 150 ml sunflower oil'),
  fish('prawn-curry', 'Prawn curry', 'Gamberi al curry', '500 g prawns, 400 ml coconut milk, 1 onion, 2 cloves garlic, 15 g ginger, 2 tbsp curry powder, 200 g chopped tomatoes, 300 g basmati rice, 2 tbsp sunflower oil'),
  fish('garlic-prawns', 'Garlic prawns', 'Gamberi all’aglio', '600 g prawns, 5 cloves garlic, 1 red chilli, 15 g parsley, 1 lemon, 1 baguette, 6 tbsp olive oil'),
  fish('prawn-noodles', 'Prawn noodles', 'Noodles con gamberi', '400 g prawns, 250 g rice noodles, 150 g bean sprouts, 2 eggs, 4 spring onions, 50 g peanuts, 2 limes, 3 tbsp fish sauce, 2 tbsp sunflower oil'),
  fish('seared-tuna', 'Seared tuna with sesame', 'Tonno scottato al sesamo', '4 tuna steaks, 60 g sesame seeds, 3 tbsp soy sauce, 120 g rocket, 2 tbsp olive oil'),
  fish('fish-cakes', 'Salmon fish cakes', 'Polpette di salmone', '400 g salmon fillets, 600 g potatoes, 1 egg, 100 g breadcrumbs, 40 g plain flour, 10 g dill, 1 lemon, 4 tbsp sunflower oil'),

  // Vegetables
  veg('parmigiana', 'Aubergine parmigiana', 'Parmigiana di melanzane', '3 aubergines, 700 g passata, 300 g mozzarella, 100 g parmesan, 10 g basil, 1 clove garlic, 100 ml olive oil'),
  veg('stuffed-courgettes', 'Stuffed courgettes', 'Zucchine ripiene', '6 courgettes, 250 g ricotta, 80 g parmesan, 1 egg, 40 g breadcrumbs, 10 g mint, 3 tbsp olive oil'),
  veg('caponata', 'Caponata', 'Caponata', '3 aubergines, 400 g chopped tomatoes, 3 sticks celery, 1 onion, 100 g green olives, 30 g capers, 40 g pine nuts, 4 tbsp white wine vinegar, 20 g sugar, 100 ml olive oil'),
  veg('ratatouille', 'Ratatouille', 'Ratatouille', '2 aubergines, 2 courgettes, 2 red peppers, 1 onion, 400 g chopped tomatoes, 3 cloves garlic, 3 sprigs thyme, 5 tbsp olive oil'),
  veg('veg-curry', 'Vegetable curry', 'Curry di verdure', '1 cauliflower, 2 potatoes, 2 carrots, 150 g peas, 400 ml coconut milk, 1 onion, 2 cloves garlic, 2 tbsp curry powder, 300 g basmati rice, 2 tbsp sunflower oil'),
  veg('chickpea-curry', 'Chickpea and spinach curry', 'Curry di ceci e spinaci', '2 tins chickpeas, 300 g spinach, 400 g chopped tomatoes, 1 onion, 3 cloves garlic, 20 g ginger, 1 tbsp garam masala, 1 tsp turmeric, 300 g basmati rice, 2 tbsp sunflower oil'),
  veg('dal', 'Red lentil dal', 'Dal di lenticchie rosse', '300 g red lentils, 400 ml coconut milk, 1 onion, 3 cloves garlic, 20 g ginger, 2 tsp cumin, 1 tsp turmeric, 4 naan breads, 2 tbsp sunflower oil'),
  veg('bean-chilli', 'Bean chilli', 'Chili vegetariano', '1 tin kidney beans, 1 tin black beans, 800 g chopped tomatoes, 1 onion, 2 red peppers, 200 g sweetcorn, 1 tbsp chilli powder, 2 tsp cumin, 300 g rice, 2 tbsp olive oil'),
  veg('halloumi-traybake', 'Roast vegetables with halloumi', 'Verdure al forno con halloumi', '450 g halloumi, 2 red peppers, 2 courgettes, 1 red onion, 250 g cherry tomatoes, 1 tsp oregano, 4 tbsp olive oil'),
  veg('tofu-stir-fry', 'Tofu stir-fry', 'Tofu saltato con verdure', '400 g tofu, 250 g broccoli, 1 red pepper, 2 carrots, 2 cloves garlic, 15 g ginger, 4 tbsp soy sauce, 1 tbsp sesame oil, 300 g rice'),
  veg('cauliflower-cheese', 'Cauliflower cheese', 'Cavolfiore gratinato', '1 cauliflower, 200 g cheddar, 500 ml milk, 50 g butter, 50 g plain flour, 1 tsp mustard, 30 g breadcrumbs'),
  veg('falafel', 'Falafel in pitta', 'Falafel nella pita', '2 tins chickpeas, 1 onion, 3 cloves garlic, 20 g parsley, 2 tsp cumin, 40 g plain flour, 4 pitta breads, 150 g hummus, 2 tomatoes, 4 tbsp sunflower oil'),
  veg('torta-spinaci', 'Spinach and ricotta pie', 'Torta salata ricotta e spinaci', '1 puff pastry, 500 g spinach, 300 g ricotta, 2 eggs, 80 g parmesan, nutmeg'),
  veg('spanakopita', 'Spinach and feta filo pie', 'Spanakopita', '250 g filo pastry, 600 g spinach, 250 g feta, 2 eggs, 4 spring onions, 10 g dill, 60 g butter'),
  veg('jacket-potatoes', 'Jacket potatoes with beans and cheese', 'Patate al forno con fagioli e formaggio', '1 kg baking potatoes, 2 tins baked beans, 150 g cheddar, 40 g butter'),
  veg('potato-gratin', 'Potato gratin', 'Patate gratinate', '1 kg potatoes, 300 ml double cream, 200 ml milk, 100 g gruyere, 2 cloves garlic, nutmeg'),
  veg('gateau-patate', 'Baked potato cake with ham and cheese', 'Gateau di patate', '1 kg potatoes, 150 g cooked ham, 200 g mozzarella, 2 eggs, 80 g parmesan, 50 g butter, 40 g breadcrumbs, 100 ml milk', 5),

  // Soups and beans
  soup('minestrone', 'Minestrone', 'Minestrone', '2 carrots, 2 sticks celery, 1 onion, 2 courgettes, 2 potatoes, 200 g green beans, 1 tin borlotti beans, 200 g chopped tomatoes, 120 g ditalini, 3 tbsp olive oil, 40 g parmesan'),
  soup('ribollita', 'Tuscan bread and kale soup', 'Ribollita', '300 g cavolo nero, 300 g cabbage, 2 tins cannellini beans, 300 g stale bread, 2 carrots, 1 onion, 2 sticks celery, 2 potatoes, 200 g plum tomatoes, 5 tbsp olive oil', 5),
  soup('pappa-pomodoro', 'Tuscan tomato and bread soup', 'Pappa al pomodoro', '800 g plum tomatoes, 300 g stale bread, 3 cloves garlic, 15 g basil, 500 ml vegetable stock, 5 tbsp olive oil'),
  soup('pasta-e-fagioli', 'Pasta and bean soup', 'Pasta e fagioli', '2 tins borlotti beans, 200 g ditalini, 80 g pancetta, 1 onion, 1 carrot, 1 stick celery, 200 g passata, 2 sprigs rosemary, 3 tbsp olive oil'),
  soup('pasta-e-ceci', 'Pasta and chickpea soup', 'Pasta e ceci', '2 tins chickpeas, 200 g ditalini, 2 cloves garlic, 2 tbsp tomato puree, 2 sprigs rosemary, 4 tbsp olive oil'),
  soup('lentil-soup', 'Lentil soup', 'Zuppa di lenticchie', '300 g lentils, 2 carrots, 1 onion, 2 sticks celery, 200 g chopped tomatoes, 1 l vegetable stock, 1 bay leaf, 3 tbsp olive oil'),
  soup('farro-soup', 'Farro and bean soup', 'Zuppa di farro', '200 g farro, 2 tins borlotti beans, 80 g pancetta, 1 onion, 1 carrot, 1 stick celery, 200 g plum tomatoes, 6 sage leaves, 4 tbsp olive oil'),
  soup('uccelletto', 'Tuscan beans in tomato sauce', 'Fagioli all’uccelletto', '2 tins cannellini beans, 400 g plum tomatoes, 3 cloves garlic, 8 sage leaves, 4 tbsp olive oil'),
  soup('leek-potato', 'Leek and potato soup', 'Zuppa di porri e patate', '3 leeks, 500 g potatoes, 1 onion, 1 l vegetable stock, 40 g butter, 100 ml double cream'),
  soup('tomato-soup', 'Tomato soup', 'Vellutata di pomodoro', '1 kg tomatoes, 1 onion, 2 cloves garlic, 2 tbsp tomato puree, 600 ml vegetable stock, 80 ml double cream, 2 tbsp olive oil'),
  soup('carrot-coriander', 'Carrot and coriander soup', 'Vellutata di carote e coriandolo', '800 g carrots, 1 onion, 1 potato, 1 tsp ground coriander, 20 g fresh coriander, 1 l vegetable stock, 2 tbsp olive oil'),
  soup('squash-soup', 'Butternut squash soup', 'Vellutata di zucca', '1 kg butternut squash, 1 onion, 1 potato, 1 l vegetable stock, 80 ml double cream, 2 tbsp olive oil'),
  soup('pea-ham', 'Pea and ham soup', 'Zuppa di piselli e prosciutto', '600 g peas, 200 g cooked ham, 1 onion, 1 potato, 1 l vegetable stock, 30 g butter'),
  soup('mushroom-soup', 'Mushroom soup', 'Vellutata di funghi', '600 g mushrooms, 1 onion, 2 cloves garlic, 40 g butter, 30 g plain flour, 800 ml vegetable stock, 100 ml double cream'),
  soup('broccoli-cheddar', 'Broccoli and cheddar soup', 'Vellutata di broccoli e formaggio', '600 g broccoli, 150 g cheddar, 1 onion, 1 potato, 1 l vegetable stock, 30 g butter'),
  soup('onion-soup', 'French onion soup', 'Zuppa di cipolle', '1 kg onions, 60 g butter, 1 l beef stock, 150 ml white wine, 1 baguette, 150 g gruyere, 20 g plain flour'),
  soup('chicken-soup', 'Chicken noodle soup', 'Zuppa di pollo e noodles', '400 g chicken thighs, 200 g noodles, 2 carrots, 2 sticks celery, 1 onion, 1.2 l chicken stock, 10 g parsley'),
  soup('tortellini-brodo', 'Tortellini in broth', 'Tortellini in brodo', '500 g tortellini, 1.5 l beef stock, 60 g parmesan'),
  soup('miso-noodles', 'Miso noodle soup', 'Zuppa di noodles e miso', '250 g noodles, 60 g miso paste, 4 eggs, 200 g mushrooms, 200 g pak choi, 4 spring onions, 15 g ginger, 2 tbsp soy sauce'),

  // Eggs and quick
  light('frittata-zucchine', 'Courgette frittata', 'Frittata di zucchine', '8 eggs, 3 courgettes, 1 onion, 60 g parmesan, 3 tbsp olive oil'),
  light('frittata-cipolle', 'Onion frittata', 'Frittata di cipolle', '8 eggs, 3 onions, 60 g pecorino, 3 tbsp olive oil'),
  light('tortilla-espanola', 'Spanish omelette', 'Tortilla di patate', '8 eggs, 700 g potatoes, 1 onion, 100 ml olive oil'),
  light('omelette', 'Ham and cheese omelette', 'Omelette prosciutto e formaggio', '8 eggs, 120 g cooked ham, 120 g cheddar, 30 g butter'),
  light('shakshuka', 'Shakshuka', 'Shakshuka', '8 eggs, 800 g chopped tomatoes, 2 red peppers, 1 onion, 2 cloves garlic, 2 tsp cumin, 1 tsp paprika, 4 pitta breads, 3 tbsp olive oil'),
  light('quiche', 'Quiche Lorraine', 'Quiche Lorraine', '250 g shortcrust pastry, 200 g bacon, 3 eggs, 250 ml double cream, 120 g gruyere', 5),
  light('pizza-margherita', 'Pizza Margherita', 'Pizza Margherita', '800 g pizza dough, 400 g passata, 400 g mozzarella, 10 g basil, 3 tbsp olive oil'),
  light('pizza-dough', 'Pizza from scratch', 'Pizza fatta in casa', '600 g bread flour, 7 g yeast, 400 g passata, 400 g mozzarella, 10 g basil, 4 tbsp olive oil'),
  light('pizza-funghi', 'Ham and mushroom pizza', 'Pizza prosciutto e funghi', '800 g pizza dough, 400 g passata, 400 g mozzarella, 150 g cooked ham, 200 g mushrooms, 2 tbsp olive oil'),
  light('bruschetta', 'Tomato bruschetta', 'Bruschetta al pomodoro', '400 g bread, 600 g tomatoes, 2 cloves garlic, 15 g basil, 5 tbsp olive oil'),
  light('toasties', 'Ham and cheese toasties', 'Toast prosciutto e formaggio', '8 slices bread, 150 g cooked ham, 200 g cheddar, 40 g butter'),
  light('salmon-eggs', 'Scrambled eggs with smoked salmon', 'Uova strapazzate con salmone affumicato', '8 eggs, 150 g smoked salmon, 8 slices bread, 40 g butter, 10 g chives'),
  light('full-english', 'Full English breakfast', 'Colazione all’inglese', '8 sausages, 8 eggs, 200 g bacon, 1 tin baked beans, 250 g mushrooms, 4 tomatoes, 8 slices bread, 40 g butter'),
  light('quesadillas', 'Chicken quesadillas', 'Quesadillas di pollo', '8 tortillas, 400 g chicken breast, 200 g cheddar, 1 red pepper, 1 onion, 1 tsp paprika, 2 tbsp olive oil'),
  light('avocado-toast', 'Avocado toast with eggs', 'Toast con avocado e uova', '4 slices bread, 2 avocados, 4 eggs, 1 lemon, chilli flakes'),
  light('blt', 'Bacon, lettuce and tomato sandwiches', 'Panini con bacon, lattuga e pomodoro', '8 slices bread, 250 g bacon, 1 lettuce, 3 tomatoes, 4 tbsp mayonnaise'),

  // Salads and sides
  salad('caprese', 'Tomato and mozzarella salad', 'Insalata caprese', '600 g tomatoes, 500 g mozzarella, 15 g basil, 3 tbsp olive oil'),
  salad('burrata-tomato', 'Burrata with cherry tomatoes', 'Burrata con pomodorini', '3 burrata, 500 g cherry tomatoes, 10 g basil, 3 tbsp olive oil'),
  salad('greek-salad', 'Greek salad', 'Insalata greca', '500 g tomatoes, 1 cucumber, 200 g feta, 1 red onion, 100 g black olives, 1 tsp oregano, 4 tbsp olive oil'),
  salad('caesar', 'Chicken Caesar salad', 'Caesar salad con pollo', '500 g chicken breast, 2 lettuces, 100 g bread, 60 g parmesan, 4 anchovies, 4 tbsp mayonnaise, 1 lemon, 2 tbsp olive oil'),
  salad('panzanella', 'Tuscan bread salad', 'Panzanella', '350 g stale bread, 500 g tomatoes, 1 cucumber, 1 red onion, 15 g basil, 5 tbsp olive oil, 2 tbsp white wine vinegar'),
  salad('nicoise', 'Tuna Niçoise salad', 'Insalata nizzarda', '240 g tinned tuna, 4 eggs, 400 g new potatoes, 200 g green beans, 250 g cherry tomatoes, 80 g black olives, 1 lettuce, 4 tbsp olive oil'),
  salad('tuna-bean-salad', 'Tuna and bean salad', 'Insalata di tonno e fagioli', '320 g tinned tuna, 2 tins cannellini beans, 1 red onion, 15 g parsley, 4 tbsp olive oil, 1 lemon'),
  salad('fennel-orange', 'Fennel and orange salad', 'Insalata di finocchi e arance', '2 fennel, 3 oranges, 80 g black olives, 3 tbsp olive oil'),
  salad('bresaola-rocket', 'Bresaola with rocket and parmesan', 'Bresaola rucola e grana', '200 g bresaola, 120 g rocket, 80 g grana padano, 1 lemon, 3 tbsp olive oil'),
  salad('potato-salad', 'Potato salad', 'Insalata di patate', '1 kg new potatoes, 100 g mayonnaise, 4 spring onions, 10 g chives, 1 tbsp mustard'),
  salad('coleslaw', 'Coleslaw', 'Insalata di cavolo e carote', '500 g cabbage, 3 carrots, 100 g mayonnaise, 1 tbsp cider vinegar'),
  salad('tabbouleh', 'Tabbouleh', 'Tabulè', '200 g bulgur wheat, 60 g parsley, 30 g mint, 400 g tomatoes, 1 cucumber, 2 lemons, 5 tbsp olive oil'),
  salad('quinoa-salad', 'Quinoa and feta salad', 'Insalata di quinoa e feta', '250 g quinoa, 200 g feta, 1 cucumber, 250 g cherry tomatoes, 15 g mint, 1 lemon, 4 tbsp olive oil'),
  salad('roast-potatoes', 'Roast potatoes', 'Patate arrosto', '1.2 kg potatoes, 3 sprigs rosemary, 4 cloves garlic, 5 tbsp olive oil'),
  salad('peperonata', 'Peperonata', 'Peperonata', '5 red peppers, 2 onions, 400 g chopped tomatoes, 2 cloves garlic, 4 tbsp olive oil'),
  salad('roast-veg', 'Roast vegetables', 'Verdure al forno', '2 courgettes, 2 red peppers, 1 aubergine, 2 red onions, 300 g potatoes, 2 sprigs rosemary, 5 tbsp olive oil'),

  // Breakfast and sweet
  sweet('tiramisu', 'Tiramisu', 'Tiramisù', '500 g mascarpone, 4 eggs, 300 g sponge fingers, 100 g sugar, 40 g ground coffee, 20 g cocoa powder', 6),
  sweet('panna-cotta', 'Panna cotta', 'Panna cotta', '500 ml double cream, 100 ml milk, 80 g sugar, 4 leaves gelatine, 1 tsp vanilla extract, 200 g frozen berries', 5),
  sweet('crostata', 'Jam tart', 'Crostata di marmellata', '300 g plain flour, 150 g butter, 120 g sugar, 2 eggs, 350 g jam', 8),
  sweet('ciambellone', 'Italian ring cake', 'Ciambellone', '350 g plain flour, 200 g sugar, 3 eggs, 150 ml milk, 100 ml sunflower oil, 1 lemon, 16 g baking powder', 8),
  sweet('apple-cake', 'Apple cake', 'Torta di mele', '4 apples, 250 g plain flour, 150 g sugar, 3 eggs, 100 g butter, 100 ml milk, 16 g baking powder, 1 lemon', 8),
  sweet('yogurt-cake', 'Yogurt cake', 'Torta allo yogurt', '250 g yogurt, 300 g plain flour, 200 g sugar, 3 eggs, 100 ml sunflower oil, 16 g baking powder', 8),
  sweet('chocolate-mousse', 'Chocolate mousse', 'Mousse al cioccolato', '200 g dark chocolate, 4 eggs, 200 ml double cream, 40 g sugar', 5),
  sweet('apple-crumble', 'Apple crumble', 'Crumble di mele', '1 kg apples, 180 g plain flour, 110 g butter, 120 g brown sugar, 60 g oats, 1 tsp cinnamon', 6),
  sweet('pancakes', 'Pancakes with lemon and sugar', 'Crêpe con limone e zucchero', '120 g plain flour, 2 eggs, 300 ml milk, 30 g butter, 2 lemons, 40 g sugar'),
  sweet('american-pancakes', 'Fluffy pancakes with maple syrup', 'Pancake con sciroppo d’acero', '250 g self-raising flour, 2 eggs, 300 ml milk, 40 g butter, 150 g blueberries, 80 ml maple syrup'),
  sweet('victoria-sponge', 'Victoria sponge', 'Torta Victoria', '200 g self-raising flour, 200 g butter, 200 g sugar, 4 eggs, 150 g strawberry jam, 200 ml double cream', 8),
  sweet('lemon-drizzle', 'Lemon drizzle cake', 'Torta al limone glassata', '225 g self-raising flour, 225 g butter, 225 g sugar, 4 eggs, 2 lemons, 80 g icing sugar', 8),
  sweet('carrot-cake', 'Carrot cake', 'Torta di carote', '300 g carrots, 250 g self-raising flour, 200 g brown sugar, 3 eggs, 150 ml sunflower oil, 80 g walnuts, 250 g cream cheese, 100 g icing sugar', 8),
  sweet('brownies', 'Chocolate brownies', 'Brownies al cioccolato', '200 g dark chocolate, 175 g butter, 250 g sugar, 3 eggs, 100 g plain flour, 30 g cocoa powder', 9),
  sweet('banana-bread', 'Banana bread', 'Banana bread', '3 bananas, 250 g self-raising flour, 120 g butter, 130 g brown sugar, 2 eggs, 60 g walnuts', 8),
  sweet('cookies', 'Chocolate chip cookies', 'Biscotti con gocce di cioccolato', '220 g plain flour, 120 g butter, 150 g brown sugar, 1 egg, 200 g chocolate chips, 1 tsp vanilla extract', 8),
  sweet('shortbread', 'Shortbread', 'Biscotti al burro scozzesi', '250 g plain flour, 170 g butter, 80 g sugar', 8),
  sweet('scones', 'Scones with jam and cream', 'Scones con marmellata e panna', '350 g self-raising flour, 85 g butter, 50 g sugar, 175 ml milk, 1 egg, 200 g strawberry jam, 200 ml double cream', 8),
  sweet('cheesecake', 'Baked cheesecake', 'Cheesecake al forno', '600 g cream cheese, 250 g digestive biscuits, 100 g butter, 150 g sugar, 3 eggs, 200 g soured cream', 8),
  sweet('rice-pudding', 'Rice pudding', 'Budino di riso', '150 g risotto rice, 1 l whole milk, 80 g sugar, 30 g butter, nutmeg'),
  sweet('flapjacks', 'Flapjacks', 'Barrette di avena', '350 g oats, 175 g butter, 125 g brown sugar, 150 g golden syrup', 9),
  sweet('fruit-salad', 'Fruit salad', 'Macedonia', '2 apples, 2 bananas, 2 oranges, 2 kiwis, 200 g grapes, 1 lemon, 20 g sugar'),
  sweet('french-toast', 'French toast', 'Pane fritto dolce', '8 slices bread, 3 eggs, 200 ml milk, 30 g butter, 1 tsp cinnamon, 200 g strawberries, 60 ml maple syrup'),
  sweet('porridge', 'Porridge with banana and honey', 'Porridge con banana e miele', '200 g oats, 1 l milk, 2 bananas, 40 g honey'),
  sweet('yogurt-granola', 'Yogurt with granola and berries', 'Yogurt con granola e mirtilli', '600 g greek yogurt, 200 g granola, 250 g blueberries, 40 g honey'),
];

/** So "fish" also finds the salmon, and "pasta" the spaghetti. */
const KIND_WORDS: Partial<Record<KindId, string>> = {
  pasta: 'pasta',
  meat: 'meat carne',
  fish: 'fish pesce',
  veg: 'vegetables verdure',
  sweet: 'sweet dessert dolce dolci',
};

export const linesOf = (dish: Dish): string[] => dish.text.split(', ');

const read = new Map<string, ParsedLine[]>();
let matcher: ReturnType<typeof buildMatcher> | undefined;

/** The dish's lines as the app understands them. Read when first needed. */
export function itemsOf(dish: Dish): ParsedLine[] {
  let items = read.get(dish.id);
  if (!items) {
    const known = (matcher ??= buildMatcher(INGREDIENTS));
    items = linesOf(dish).map((line) => parseLine(line, known));
    read.set(dish.id, items);
  }
  return items;
}

/** The words a product can be found by. Names of several words are left out, or
 *  every risotto made with chicken stock would be a chicken dish. */
export function searchNames(i: Ingredient): string[] {
  const plain = ingredientById.get(i.kindOf ?? '');
  return [i.en, i.it, ...i.names.filter((n) => !n.includes(' ')), ...(plain ? searchNames(plain) : [])];
}

/** Finds products by name. "Apple" gives apples, not every kind of apple as well. */
export function searchProducts(query: string, list: Ingredient[]): Ingredient[] {
  const found = search(query, list, (i) => ({ names: searchNames(i), ingredients: [] }));
  const ids = new Set(found.map((i) => i.id));
  return found.filter((i) => !i.kindOf || !ids.has(i.kindOf));
}

export function findIdeas(query: string, kind?: KindId): Dish[] {
  const dishes = kind ? COOKBOOK.filter((d) => d.kind === kind) : COOKBOOK;
  return search(query, dishes, (d) => ({
    names: [d.en, d.it],
    ingredients: [
      KIND_WORDS[d.kind] ?? '',
      ...itemsOf(d).flatMap(({ ingredientId }) => {
        const ingredient = ingredientById.get(ingredientId ?? '');
        return ingredient ? searchNames(ingredient) : [];
      }),
    ],
  }));
}
