export interface CulinaryKBEntry {
  id: string;
  category: "technique" | "measurement" | "region" | "troubleshooting";
  title: string;
  synonyms: string[];
  region: string;
  summary: string;
  guidance: string;
  source: string;
}

export const INDIAN_CULINARY_KB: CulinaryKBEntry[] = [
  // Traditional Techniques
  {
    id: "tech-tadka",
    category: "technique",
    title: "Tadka / Chhaunk / Baghar / Tempering",
    synonyms: ["tadka", "chhaunk", "baghar", "phodni", "thalippu", "tempering", "tadka pan"],
    region: "Pan-Indian (regional oil/spice variations)",
    summary: "Blooming whole spices and aromatics briefly in warm ghee or oil to release fat-soluble volatile oils.",
    guidance:
      "Add spices in order of heat tolerance: harder whole seeds (mustard, cumin) first, then curry leaves, green/red chillies, garlic, and delicate powders (hing, turmeric) last or off-heat. Cover immediately when pouring over dal to trap aroma.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-bhunna",
    category: "technique",
    title: "Bhunna / Achhe se bhun lo",
    synonyms: ["bhunna", "bhuno", "bhunai", "sauté", "roasting masala", "oil separation"],
    region: "North, Central & West India",
    summary: "Slow, patient sautéing of onions, ginger-garlic, tomatoes, and ground spices until moisture evaporates and fat separates.",
    guidance:
      "Cook over controlled heat while stirring so sugars caramelize without scorching. Key visual cues: raw smell disappears, colour deepens unevenly to rich matte-glossy, and oil/ghee begins glistening along the pan edges.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-dum",
    category: "technique",
    title: "Dum Pukht / Slow Sealed Steaming",
    synonyms: ["dum", "dum pukht", "parda", "sealed steam", "dhak ke pakana"],
    region: "Awadhi, Hyderabadi & North Indian traditions",
    summary: "Finishing partially cooked rice, meats, or vegetables in a tightly sealed pot over gentle residual heat so flavors marry in trapped steam.",
    guidance:
      "A heavy-bottomed handi or tawa underneath prevents bottom scorching. Resist opening the lid mid-dum so steam and aroma stay inside.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-dhungar",
    category: "technique",
    title: "Dhungar / Live Charcoal Smoke Infusion",
    synonyms: ["dhungar", "smoky flavor", "charcoal smoke", "koyla"],
    region: "North & West India",
    summary: "Infusing cooked dal, raita, or gravies with a gentle aroma of ghee-drizzled glowing charcoal inside a covered pot.",
    guidance:
      "Place a glowing piece of natural wood charcoal inside a small steel katori on top of the food, drip ghee (optionally with cloves), and cover immediately for a brief smoke infusion. Do not let ash fall into the dish.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-sekna",
    category: "technique",
    title: "Sekna / Dry Griddle Roasting",
    synonyms: ["sekna", "seko", "roti", "phulka", "dry roast", "tawa"],
    region: "Pan-Indian",
    summary: "Cooking flatbreads or spices on a dry heated surface (tawa/kadhai) with careful timing and direct flame or cloth pressing.",
    guidance:
      "For flatbreads, flip once small pale bubbles appear before brown spots develop; over-cooking on the first side prevents puffing and dries out the roti.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-talna",
    category: "technique",
    title: "Talna / Shallow & Deep Frying",
    synonyms: ["talna", "fry", "deep fry", "kadhai frying"],
    region: "Pan-Indian",
    summary: "Cooking food submerged in heated oil or ghee for crisp outer texture and cooked interior.",
    guidance:
      "Do not overcrowd the kadhai or oil temperature drops and food absorbs excess oil. Let foam subside or golden colour set before removing onto a draining rack.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "tech-kadhai",
    category: "technique",
    title: "Kadhai Mein Pakana / Open-Pan Reduction",
    synonyms: ["kadhai", "karahi", "iron kadhai", "lohe ki kadhai", "reduction"],
    region: "Pan-Indian",
    summary: "Cooking uncovered in a wide sloping wok so moisture evaporates evenly while solids stay tossed and coated.",
    guidance:
      "Seasoned iron kadhais retain steady heat and develop light browning, though acidic ingredients (tomato, tamarind, lemon) are traditionally transferred out soon after cooking to avoid metallic taste.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },

  // Informal Measurements
  {
    id: "meas-informal",
    category: "measurement",
    title: "Informal Indian Home Measurements",
    synonyms: [
      "ek mutthi",
      "mutthi",
      "ek chutki",
      "chutki",
      "thoda sa",
      "zarurat ke hisaab se",
      "andaaz se",
      "ek katori",
      "katori",
      "ek glass",
      "ek chamach",
      "chamach",
      "measurement",
      "grams",
      "convert",
    ],
    region: "Pan-Indian household standard",
    summary: "Traditional relative measures based on hand size, household katori/glass vessels, and taste judgment.",
    guidance:
      "Never treat informal cues as exact grams or mL unless confirmed by the cook. As rough orientation only (clearly labeled as estimates): 'ek chutki' ≈ a pinch between thumb and index finger; 'ek katori' varies widely across Indian households (often ~120–180 mL); 'ek chamach' depends on whether a spice-box spoon or table/teaspoon is used; 'andaaz se' and 'zarurat ke hisaab se' mean adjust by sight, aroma, and taste.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },

  // Regional Traditions
  {
    id: "reg-north",
    category: "region",
    title: "North & Central Indian Home Cooking Patterns",
    synonyms: ["north india", "punjabi", "uttar pradesh", "rajasthani", "madhya pradesh", "indori", "awadhi", "malwa"],
    region: "North & Central India",
    summary: "Commonly uses ghee or mustard oil, cumin/hing tadka, patient onion-ginger-garlic bhunna, wheat flatbreads, and slow-simmered dals.",
    guidance:
      "Sub-regions vary dramatically (e.g., Rajasthani dry-roasted spices and minimal water vs. Awadhi slow dum vs. Malwa sweet-tangy-savory balances like poha). Never collapse these into one generic style.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "reg-south",
    category: "region",
    title: "South Indian Cooking Patterns",
    synonyms: ["south india", "tamil", "kerala", "karnataka", "andhra", "telangana", "fermentation", "idli", "dosa", "sambar", "rasam"],
    region: "South India",
    summary: "Often centers on coconut, sesame, or groundnut oil, mustard-urad-curry leaf tempering (thalippu/oggarane), tamarind acidity, and fermented rice-lentil batters.",
    guidance:
      "Fermentation timing depends on ambient warmth and humidity rather than a single fixed clock duration.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "reg-east",
    category: "region",
    title: "East Indian Cooking Patterns",
    synonyms: ["east india", "bengali", "odia", "assamese", "bihari", "panch phoron", "mustard oil", "sarson"],
    region: "East India",
    summary: "Highlights cold-pressed mustard oil (often heated to light smoke point before cooling slightly), panch phoron five-spice tempering, poppy seed pastes, and gentle steaming.",
    guidance:
      "Heating raw mustard oil until wisps of smoke appear mellows sharpness before spices are added.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "reg-west",
    category: "region",
    title: "West Indian Cooking Patterns",
    synonyms: ["west india", "gujarati", "maharashtrian", "konkani", "goan", "kokum", "jaggery", "godha masala"],
    region: "West India",
    summary: "Spans balanced sweet-sour-spicy Gujarati dals/snacks, Maharashtrian roasted-coconut godha/kala masala, and coastal Konkani/Goan kokum and vinegar profiles.",
    guidance:
      "Notice when jaggery, lemon, or kokum is added — late addition preserves bright sourness and prevents over-thickening or curdling.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },

  // Troubleshooting
  {
    id: "trbl-poha",
    category: "troubleshooting",
    title: "Why is my poha soggy or mushy?",
    synonyms: ["poha", "soggy", "mushy", "sticky", "chipak", "khila khila"],
    region: "Pan-Indian",
    summary: "Usually caused by soaking poha instead of rinsing briefly, using thin-variety poha for stir-frying, or stirring aggressively while wet.",
    guidance:
      "Use medium/thick flattened rice (not paper-thin), rinse quickly in a colander (chhalni) twice and drain immediately until grains stay separate ('khila-khila'). Fold gently from the bottom with a flat spatula and finish with brief covered steam (not extra water).",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "trbl-roti",
    category: "troubleshooting",
    title: "Why is my roti hard or chewy?",
    synonyms: ["roti", "chapati", "phulka", "hard", "dry", "chewy", "stiff", "kneading"],
    region: "Pan-Indian",
    summary: "Commonly caused by dry dough, skipping dough rest, low tawa heat (drying out instead of puffing), or over-rolling with excess dry flour.",
    guidance:
      "Knead until soft and pliable, cover and rest briefly so gluten relaxes and flour hydrates fully. Cook on a properly hot tawa, avoid flipping repeatedly, and store wrapped in a clean cloth to retain soft steam.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "trbl-dal",
    category: "troubleshooting",
    title: "Why has my dal become too thick?",
    synonyms: ["dal", "thick", "gaadhi", "water", "consistency"],
    region: "Pan-Indian",
    summary: "Cooked lentils continue absorbing water and thickening as they rest and cool.",
    guidance:
      "Whisk in hot/boiling water gradually (not cold water, which separates flavor temporarily), bring back to a gentle simmer for a moment, and re-check salt balance. Remember the final tadka goes over simmering dal.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "trbl-gravy",
    category: "troubleshooting",
    title: "Why is my gravy separating or curdling?",
    synonyms: ["gravy", "curry", "separating", "curdling", "dahi", "curd", "yogurt", "fat"],
    region: "Pan-Indian",
    summary: "Often happens when cold curd/cream hits high heat directly, or tomato/acidic masala splits before emulsion stabilizes.",
    guidance:
      "Whisk curd smooth at room temperature first, lower heat sharply (or turn flame off briefly) before stirring it in continuously, and only raise heat slowly once combined. If oil floats on top after slow bhunna, that separation is normal and indicates fully cooked masala.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
  {
    id: "trbl-paratha",
    category: "troubleshooting",
    title: "Why are my parathas not cooking evenly or staying raw inside?",
    synonyms: ["paratha", "raw", "uneven", "burnt", "stuffed paratha"],
    region: "North & Central India",
    summary: "Often caused by rolling too thick, flame set too high (browning outside before inside cooks), or wet stuffing.",
    guidance:
      "Squeeze excess moisture from grated vegetable fillings, keep heat steady on medium-low to medium while pressing edges lightly with a flat spatula, and apply ghee/oil only after both sides show light dry cook spots.",
    source: "Andaaz Se Indian Culinary Reference KB",
  },
];

export function searchCulinaryKnowledgeBase(query: string, limit = 4): CulinaryKBEntry[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) return INDIAN_CULINARY_KB.slice(0, limit);

  const scored = INDIAN_CULINARY_KB.map((entry) => {
    const haystack = [
      entry.title,
      entry.category,
      entry.region,
      entry.summary,
      entry.guidance,
      ...entry.synonyms,
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    for (const token of tokens) {
      if (entry.synonyms.some((s) => s.toLowerCase() === token)) score += 6;
      else if (entry.synonyms.some((s) => s.toLowerCase().includes(token))) score += 4;
      if (entry.title.toLowerCase().includes(token)) score += 4;
      else if (haystack.includes(token)) score += 1;
    }
    return { entry, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}
