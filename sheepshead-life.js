// A sheepshead deck themed as one class of life. Each of the 32 cards
// carries a species from that class. Randomize picks a different class.

export const LIFE = [
  {
    name: 'Mammalia',
    color: '#5b4fd6',
    species: [
      'Panthera leo', 'Panthera tigris', 'Panthera pardus', 'Acinonyx jubatus',
      'Felis catus', 'Lynx rufus', 'Canis lupus', 'Vulpes vulpes',
      'Ursus arctos', 'Ursus maritimus', 'Ailuropoda melanoleuca', 'Loxodonta africana',
      'Equus caballus', 'Equus quagga', 'Giraffa camelopardalis', 'Hippopotamus amphibius',
      'Ceratotherium simum', 'Sus scrofa', 'Bos taurus', 'Ovis aries',
      'Odocoileus virginianus', 'Alces alces', 'Homo sapiens', 'Gorilla gorilla',
      'Pan troglodytes', 'Macaca mulatta', 'Balaenoptera musculus', 'Orcinus orca',
      'Tursiops truncatus', 'Castor canadensis', 'Sciurus carolinensis', 'Erethizon dorsatum'
    ]
  },
  {
    name: 'Aves',
    color: '#3aa0e8',
    species: [
      'Haliaeetus leucocephalus', 'Aquila chrysaetos', 'Bubo virginianus', 'Corvus corax',
      'Turdus migratorius', 'Cardinalis cardinalis', 'Sturnus vulgaris', 'Passer domesticus',
      'Columba livia', 'Anas platyrhynchos', 'Branta canadensis', 'Cygnus olor',
      'Ardea herodias', 'Pelecanus occidentalis', 'Spheniscus demersus', 'Aptenodytes forsteri',
      'Struthio camelus', 'Gallus gallus', 'Meleagris gallopavo', 'Pavo cristatus',
      'Falco peregrinus', 'Tyto alba', 'Dryobates pubescens', 'Apus apus',
      'Hirundo rustica', 'Troglodytes aedon', 'Sialia sialis', 'Cyanocitta cristata',
      'Pica hudsonia', 'Grus americana', 'Phoenicopterus ruber', 'Strix varia'
    ]
  },
  {
    name: 'Reptilia',
    color: '#2ec4b6',
    species: [
      'Alligator mississippiensis', 'Crocodylus niloticus', 'Crocodylus porosus', 'Python bivittatus',
      'Boa constrictor', 'Eunectes murinus', 'Pantherophis obsoletus', 'Crotalus atrox',
      'Naja naja', 'Ophiophagus hannah', 'Morelia spilota', 'Agkistrodon contortrix',
      'Thamnophis sirtalis', 'Natrix natrix', 'Varanus komodoensis', 'Iguana iguana',
      'Anolis carolinensis', 'Chamaeleo calyptratus', 'Pogona vitticeps', 'Eublepharis macularius',
      'Heloderma suspectum', 'Basiliscus basiliscus', 'Lacerta agilis', 'Sphenodon punctatus',
      'Chelonia mydas', 'Caretta caretta', 'Terrapene carolina', 'Chelydra serpentina',
      'Gopherus agassizii', 'Malaclemys terrapin', 'Chrysemys picta', 'Trachemys scripta'
    ]
  },
  {
    name: 'Amphibia',
    color: '#7bd36a',
    species: [
      'Lithobates catesbeianus', 'Lithobates pipiens', 'Rana temporaria', 'Dryophytes cinereus',
      'Dryophytes versicolor', 'Pseudacris crucifer', 'Bufo bufo', 'Anaxyrus americanus',
      'Rhinella marina', 'Agalychnis callidryas', 'Dendrobates tinctorius', 'Phyllobates terribilis',
      'Ceratophrys ornata', 'Xenopus laevis', 'Bombina orientalis', 'Alytes obstetricans',
      'Scaphiopus holbrookii', 'Gastrophryne carolinensis', 'Osteopilus septentrionalis', 'Eleutherodactylus coqui',
      'Ranoidea caerulea', 'Ambystoma tigrinum', 'Ambystoma mexicanum', 'Notophthalmus viridescens',
      'Salamandra salamandra', 'Cryptobranchus alleganiensis', 'Andrias japonicus', 'Plethodon cinereus',
      'Siren lacertina', 'Dicamptodon ensatus', 'Taricha granulosa', 'Triturus cristatus'
    ]
  },
  {
    name: 'Insecta',
    color: '#e2c044',
    species: [
      'Apis mellifera', 'Danaus plexippus', 'Papilio glaucus', 'Bombyx mori',
      'Manduca sexta', 'Vanessa cardui', 'Morpho menelaus', 'Attacus atlas',
      'Limenitis archippus', 'Coccinella septempunctata', 'Harmonia axyridis', 'Lucanus cervus',
      'Dynastes hercules', 'Goliathus goliatus', 'Photuris pennsylvanica', 'Periplaneta americana',
      'Blattella germanica', 'Musca domestica', 'Drosophila melanogaster', 'Anopheles gambiae',
      'Aedes aegypti', 'Culex pipiens', 'Formica rufa', 'Solenopsis invicta',
      'Vespula vulgaris', 'Xylocopa virginica', 'Gryllus campestris', 'Schistocerca gregaria',
      'Magicicada septendecim', 'Mantis religiosa', 'Forficula auricularia', 'Pediculus humanus'
    ]
  },
  {
    name: 'Actinopterygii',
    color: '#e09a3e',
    species: [
      'Salmo salar', 'Oncorhynchus mykiss', 'Thunnus thynnus', 'Gadus morhua',
      'Hippocampus kuda', 'Amphiprion ocellaris', 'Pterois volitans', 'Mola mola',
      'Anguilla anguilla', 'Esox lucius', 'Micropterus salmoides', 'Cyprinus carpio',
      'Carassius auratus', 'Danio rerio', 'Betta splendens', 'Xiphias gladius',
      'Istiophorus platypterus', 'Katsuwonus pelamis', 'Clupea harengus', 'Scomber scombrus',
      'Perca flavescens', 'Sander vitreus', 'Lepomis macrochirus', 'Ictalurus punctatus',
      'Silurus glanis', 'Electrophorus electricus', 'Arapaima gigas', 'Oreochromis niloticus',
      'Paracanthurus hepatus', 'Balistoides conspicillum', 'Diodon holocanthus', 'Pleuronectes platessa'
    ]
  }
];

function shuffle(list, rng) {
  const cards = list.slice();
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = cards[i];
    cards[i] = cards[j];
    cards[j] = swap;
  }
  return cards;
}

export function assignDeck(life, codes, rng = Math.random) {
  const species = shuffle(life.species, rng);
  const assign = {};
  codes.forEach((code, index) => {
    assign[code] = species[index % species.length];
  });
  return { className: life.name, color: life.color, assign };
}

async function summaryThumb(title) {
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  if (!res.ok) return '';
  const data = await res.json();
  return (data.thumbnail && data.thumbnail.source) || '';
}

export async function wikiThumb(name) {
  try {
    const direct = await summaryThumb(name.replace(/ /g, '_'));
    if (direct) return direct;
    const search = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&srlimit=1&format=json&origin=*`);
    if (!search.ok) return '';
    const data = await search.json();
    const title = data.query && data.query.search && data.query.search[0] && data.query.search[0].title;
    if (!title) return '';
    return await summaryThumb(title);
  } catch (_) {
    return '';
  }
}
