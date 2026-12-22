import { FOOD_RECORD_BY_ID, INDIAN_FOOD_KNOWLEDGE_BASE } from '../data/indianFoodKnowledgeBase';
import { FoodLogItem, MealSlot } from '../types/fitness';
import {
  ConfidenceLevel,
  CookedState,
  DeterministicMacros,
  ExtractedFoodEntity,
  FoodCategory,
  FoodNutritionRecord,
  NutritionProvenanceMeta,
  PortionSize,
  PreparationStyle,
  ResolvedFoodItem,
  ServingUnit,
} from '../types/nutritionRag';

export const ALL_SERVING_UNITS: ServingUnit[] = [
  'g',
  'kg',
  'ml',
  'piece',
  'cup',
  'tbsp',
  'tsp',
  'bowl',
  'plate',
  'glass',
  'scoop',
];

export const PORTION_SIZE_MULTIPLIERS: Record<PortionSize, number> = {
  half: 0.5,
  small: 0.75,
  medium: 1.0,
  large: 1.3,
};

// ============================================================================
// 1. Tamil Script, Regional & Transliteration Alias Normalizer
// ============================================================================

const PHRASE_ALIAS_MAP: Array<[RegExp, string]> = [
  // Tamil script multi-word phrases first (longest match priority)
  [/மசாலா\s*தோசை/g, 'masala dosa'],
  [/ரவா\s*தோசை/g, 'rava dosa'],
  [/செட்\s*தோசை/g, 'set dosa'],
  [/கல்\s*தோசை/g, 'set dosa'],
  [/சாதா\s*தோசை/g, 'plain dosa'],
  [/அடை\s*தோசை/g, 'adai dosa'],
  [/ரவா\s*இட்லி/g, 'rava idli'],
  [/மல்லிப்பூ\s*இட்லி/g, 'steamed idli'],
  [/வெண்\s*பொங்கல்/g, 'ven pongal'],
  [/தேங்காய்\s*சட்னி/g, 'coconut chutney'],
  [/தக்காளி\s*சட்னி/g, 'tomato kara chutney'],
  [/கார\s*சட்னி/g, 'tomato kara chutney'],
  [/தயிர்\s*சாதம்/g, 'curd rice'],
  [/எலுமிச்சை\s*சாதம்/g, 'lemon rice'],
  [/புளி\s*சாதம்/g, 'tamarind rice'],
  [/புளியோதரை/g, 'tamarind rice'],
  [/கோழி\s*பிரியாணி/g, 'chicken biryani'],
  [/சிக்கன்\s*பிரியாணி/g, 'chicken biryani'],
  [/காய்கறி\s*பிரியாணி/g, 'vegetable biryani'],
  [/கோழி\s*குழம்பு/g, 'chicken curry'],
  [/சிக்கன்\s*கறி/g, 'chicken curry'],
  [/மீன்\s*குழம்பு/g, 'fish curry'],
  [/பனீர்\s*மசாலா/g, 'paneer gravy'],
  [/குழி\s*பணியாரம்/g, 'kuzhi paniyaram'],
  [/உளுந்து\s*வடை/g, 'medu vada'],
  [/மெது\s*வடை/g, 'medu vada'],
  [/மோர்/g, 'spiced buttermilk'],
  [/நீர்\s*மோர்/g, 'spiced buttermilk'],
  [/பில்டர்\s*காபி/g, 'south indian filter coffee'],
  [/வேகவைத்த\s*முட்டை/g, 'boiled egg'],

  // Tamil script single-word aliases
  [/தோசை/g, 'plain dosa'],
  [/இட்லி/g, 'steamed idli'],
  [/பொங்கல்/g, 'ven pongal'],
  [/உப்புமா/g, 'rava upma'],
  [/புட்டு/g, 'rice puttu'],
  [/ஆப்பம்/g, 'appam'],
  [/இடியாப்பம்/g, 'idiyappam'],
  [/பணியாரம்/g, 'kuzhi paniyaram'],
  [/அடை/g, 'adai dosa'],
  [/சாம்பார்/g, 'south indian sambar'],
  [/ரசம்/g, 'south indian rasam'],
  [/சாதம்/g, 'cooked white rice'],
  [/சோறு/g, 'cooked white rice'],
  [/சப்பாத்தி/g, 'whole wheat chapati'],
  [/பூரி/g, 'poori'],
  [/பரோட்டா/g, 'parotta'],
  [/பிரியாணி/g, 'chicken biryani'],
  [/முட்டை/g, 'boiled egg'],
  [/ஆம்லெட்/g, 'egg omelette'],
  [/பால்/g, 'whole milk'],
  [/தயிர்/g, 'plain curd'],
  [/பனீர்/g, 'paneer'],
  [/சுண்டல்/g, 'chickpea sundal'],
  [/வடை/g, 'medu vada'],
  [/பஜ்ஜி/g, 'vegetable bajji'],
  [/போண்டா/g, 'potato bonda'],
  [/சமோசா/g, 'vegetable samosa'],
  [/வாழைப்பழம்/g, 'banana'],
  [/ஆப்பிள்/g, 'apple'],
  [/பாதாம்/g, 'almonds nuts'],
  [/வேர்க்கடலை/g, 'roasted peanuts'],
  [/தேநீர்/g, 'indian milk tea'],
  [/டீ/g, 'indian milk tea'],
  [/காபி/g, 'south indian filter coffee'],
  [/பருப்பு/g, 'cooked dal'],
  [/சோயா/g, 'cooked soya chunks'],
  [/ஓட்ஸ்/g, 'cooked rolled oats'],

  // English / Tamil transliteration / misspelling normalizations
  [/\b(?:thengai|tengai)\s*chutney\b/g, 'coconut chutney'],
  [/\b(?:thakkali|kara|red)\s*chutney\b/g, 'tomato kara chutney'],
  [/\b(?:masal|masala)\s*(?:dosai|thosai|dosa)\b/g, 'masala dosa'],
  [/\b(?:rava|ravai|sooji)\s*(?:dosai|thosai|dosa)\b/g, 'rava dosa'],
  [/\b(?:set|kal|sponge)\s*(?:dosai|thosai|dosa)\b/g, 'set dosa'],
  [/\b(?:sada|plain)\s*(?:dosai|thosai|dosa)\b/g, 'plain dosa'],
  [/\b(?:adai)\s*(?:dosai|thosai|dosa)?\b/g, 'adai dosa'],
  [/\b(?:dosai|thosai|dosas)\b/g, 'dosa'],
  [/\b(?:rava|sooji)\s*(?:idly|idli|iddli|idlis)\b/g, 'rava idli'],
  [/\b(?:idly|iddli|idili|idlis|idlies)\b/g, 'idli'],
  [/\b(?:sambhar|sambaar|sambar)\b/g, 'sambar'],
  [/\b(?:thayir|dahi)\s*(?:saatham|saadam|soru|rice)\b/g, 'curd rice'],
  [/\b(?:puliyodharai|puliyogare|puli\s*saadam|puli\s*soru)\b/g, 'tamarind rice'],
  [/\b(?:elumichai|chitranna)\s*(?:saadam|rice)?\b/g, 'lemon rice'],
  [/\b(?:white\s*rice|steamed\s*rice|plain\s*rice|saatham|saadam|soru|chawal)\b/g, 'cooked white rice'],
  [/\b(?:chapathi|chappathi|chappati|chapatis|chapathis|phulka|roti|rotis)\b/g, 'chapati'],
  [/\b(?:puri|puris|pooris)\b/g, 'poori'],
  [/\b(?:barotta|porotta|parota|parottas|parotta|malabar\s*parotta|madurai\s*parotta)\b/g, 'parotta'],
  [/\b(?:chicken\s*biriyani|chicken\s*briyani|kozhi\s*biryani|kozhi\s*biriyani)\b/g, 'chicken biryani'],
  [/\b(?:veg\s*biriyani|veg\s*briyani|vegetable\s*biriyani)\b/g, 'vegetable biryani'],
  [/\b(?:biriyani|briyani)\b/g, 'biryani'],
  [/\b(?:kozhi\s*kuzhambu|kozhi\s*curry|chicken\s*kuzhambu|chicken\s*gravy)\b/g, 'chicken curry'],
  [/\b(?:paneer\s*butter\s*masala|paneer\s*curry|paneer\s*masala|kadai\s*paneer|matar\s*paneer|shahi\s*paneer|paneer\s*tikka\s*masala)\b/g, 'paneer gravy'],
  [/\b(?:meen\s*kuzhambu|meen\s*curry|fish\s*kuzhambu)\b/g, 'fish curry'],
  [/\b(?:thayir|dahi)\b/g, 'curd'],
  [/\b(?:neer\s*mor|moru|mor|chaas|chaach)\b/g, 'buttermilk'],
  [/\b(?:kaapi|kapi|degree\s*coffee)\b/g, 'filter coffee'],
  [/\b(?:chai|masala\s*chai|milk\s*tea)\b/g, 'indian milk tea'],
  [/\b(?:ulundu\s*vadai|medu\s*vadai|uzhunnu\s*vada|vadai)\b/g, 'medu vada'],
  [/\b(?:vazhakkai\s*bajji|onion\s*bajji|bhajiya|bhajji)\b/g, 'bajji'],
  [/\b(?:aloo\s*bonda|mysore\s*bonda|urulaikizhangu\s*bonda)\b/g, 'bonda'],
  [/\b(?:samosas)\b/g, 'samosa'],
  [/\b(?:muttai|mutta|eggs)\b/g, 'egg'],
  [/\b(?:omlette|omlet|omelet|omelettes)\b/g, 'omelette'],
  [/\b(?:paal)\b/g, 'milk'],
  [/\b(?:meal\s*maker|soya\s*bari|soy\s*chunks|nutrela)\b/g, 'soya chunks'],
  [/\b(?:chana|channa|kabuli\s*chana|kadalai)\b/g, 'chickpeas'],
  [/\b(?:daal|dhal|paruppu|lentil\s*curry)\b/g, 'cooked dal'],
  [/\b(?:bananas|vazhaipazham|kela)\b/g, 'banana'],
  [/\b(?:apples)\b/g, 'apple'],
  [/\b(?:biscuit|marie\s*gold)\b/g, 'biscuits'],
  [/\b(?:whey|whey\s*protein|protein\s*powder)\b/g, 'protein shake'],
  [/\b(?:string\s*hoppers|nool\s*puttu|sevai)\b/g, 'idiyappam'],
  [/\b(?:paddu|appe|paniyarams)\b/g, 'paniyaram'],
];

export function normalizeFoodAlias(input: string): string {
  let cleaned = input
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()'"?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of PHRASE_ALIAS_MAP) {
    cleaned = cleaned.replace(pattern, replacement);
  }

  return cleaned.replace(/\s+/g, ' ').trim();
}

function tokenize(text: string): string[] {
  return normalizeFoodAlias(text)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function charTrigrams(text: string): Set<string> {
  const s = ` ${normalizeFoodAlias(text)} `;
  const set = new Set<string>();
  for (let i = 0; i <= s.length - 3; i++) {
    set.add(s.slice(i, i + 3));
  }
  return set;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// ============================================================================
// 2. Structured Hybrid RAG Retriever (Alias + Token + Trigram + Metadata)
// ============================================================================

interface IndexedFoodDoc {
  record: FoodNutritionRecord;
  normalizedName: string;
  normalizedAliases: string[];
  tokenSet: Set<string>;
  trigramSet: Set<string>;
}

const KB_INDEX: IndexedFoodDoc[] = INDIAN_FOOD_KNOWLEDGE_BASE.map((record) => {
  const normalizedName = normalizeFoodAlias(record.foodName);
  const aliasStrings = [
    record.foodName,
    ...record.alternativeNames,
    ...record.languageAliases,
  ].map(normalizeFoodAlias);
  const fullText = [
    record.foodName,
    ...record.alternativeNames,
    ...record.languageAliases,
    record.preparationMethod,
    record.region,
  ].join(' ');
  return {
    record,
    normalizedName,
    normalizedAliases: Array.from(new Set(aliasStrings)),
    tokenSet: new Set(tokenize(fullText)),
    trigramSet: charTrigrams(
      [record.foodName, ...record.alternativeNames.slice(0, 3), ...record.languageAliases.slice(0, 4)].join(' ')
    ),
  };
});

export interface RagSearchFilters {
  category?: FoodCategory;
  cookedState?: CookedState;
  preparationMethodHint?: string | null;
}

export interface RagSearchCandidate {
  record: FoodNutritionRecord;
  score: number;
  matchReason: string;
}

export function searchFoodKnowledgeBase(
  query: string,
  filters?: RagSearchFilters,
  topK = 5
): RagSearchCandidate[] {
  const rawLower = query.toLowerCase().trim();
  const normalizedQuery = normalizeFoodAlias(query);
  if (!normalizedQuery) return [];

  const queryTokens = tokenize(normalizedQuery);
  const queryTokenSet = new Set(queryTokens);
  const queryTrigrams = charTrigrams(normalizedQuery);

  const scored: RagSearchCandidate[] = [];

  for (const doc of KB_INDEX) {
    const rec = doc.record;

    // Optional strict category filter
    if (filters?.category && rec.foodCategory !== filters.category) {
      continue;
    }

    let score = 0;
    let matchReason = 'semantic_overlap';

    // 1. Exact canonical or alias match
    if (
      doc.normalizedName === normalizedQuery ||
      doc.normalizedAliases.includes(normalizedQuery) ||
      rec.languageAliases.some((a) => a.toLowerCase() === rawLower)
    ) {
      score = 0.98;
      matchReason = 'exact_alias_match';
    } else {
      // 2. Substring / phrase containment on foodName or aliases
      const nameContainsQuery =
        doc.normalizedName.includes(normalizedQuery) && normalizedQuery.length >= 3;
      const queryContainsName =
        normalizedQuery.includes(doc.normalizedName) && doc.normalizedName.length >= 3;

      let tokenOverlap = 0;
      let matchedTokens = 0;
      for (const qt of queryTokenSet) {
        if (doc.tokenSet.has(qt)) {
          matchedTokens++;
        } else {
          // Prefix/stem soft match (e.g., "chickpea" vs "chickpeas")
          for (const dt of doc.tokenSet) {
            if ((dt.startsWith(qt) || qt.startsWith(dt)) && Math.min(dt.length, qt.length) >= 4) {
              matchedTokens += 0.85;
              break;
            }
          }
        }
      }
      const queryCoverage = queryTokenSet.size > 0 ? matchedTokens / queryTokenSet.size : 0;
      const nameTokens = tokenize(rec.foodName);
      const nameMatched = nameTokens.filter((t) => queryTokenSet.has(t)).length;
      const nameCoverage = nameTokens.length > 0 ? nameMatched / nameTokens.length : 0;

      tokenOverlap = queryCoverage * 0.65 + nameCoverage * 0.35;

      // Best alias trigram similarity
      let bestTrigram = jaccardSimilarity(queryTrigrams, charTrigrams(rec.foodName));
      for (const alias of doc.normalizedAliases) {
        const sim = jaccardSimilarity(queryTrigrams, charTrigrams(alias));
        if (sim > bestTrigram) bestTrigram = sim;
      }

      score = tokenOverlap * 0.68 + bestTrigram * 0.32;

      if (nameContainsQuery) {
        score = Math.max(score, 0.86);
        matchReason = 'name_substring_match';
      } else if (queryContainsName) {
        score = Math.max(score, 0.84);
        matchReason = 'phrase_contains_food';
      }

      // Guard: if zero query tokens overlapped and trigram similarity is low, reject false matches
      if (matchedTokens === 0 && bestTrigram < 0.36) {
        score *= 0.45;
      }
    }

    // 3. Metadata & preparation-variant disambiguation boosts
    // Prevent generic "dosa" from accidentally matching masala/rava/set dosa over plain dosa
    if (normalizedQuery === 'dosa' && rec.foodId === 'si-plain-dosa') {
      score = Math.max(score, 0.97);
      matchReason = 'default_plain_variant';
    }
    if (normalizedQuery === 'rice' && rec.foodId === 'in-cooked-white-rice') {
      score = Math.max(score, 0.94);
      matchReason = 'default_cooked_staple';
    }
    if (normalizedQuery === 'egg' && rec.foodId === 'pr-boiled-egg') {
      score = Math.max(score, 0.93);
      matchReason = 'default_boiled_egg';
    }
    if (normalizedQuery === 'chutney' && rec.foodId === 'si-coconut-chutney') {
      score = Math.max(score, 0.86);
      matchReason = 'default_coconut_chutney';
    }
    if (normalizedQuery === 'milk' && rec.foodId === 'pr-milk') {
      score = Math.max(score, 0.98);
      matchReason = 'exact_alias_match';
    }
    if (normalizedQuery === 'biryani' && rec.foodId === 'in-chicken-biryani') {
      score = Math.max(score, 0.82);
      matchReason = 'ambiguous_biryani_default';
    }

    // Cooked state metadata bonus/penalty (never treat raw equivalent to cooked!)
    if (filters?.cookedState) {
      if (rec.cookedState === filters.cookedState) {
        score += 0.05;
      } else if (
        (filters.cookedState === 'raw' && rec.cookedState === 'cooked') ||
        (filters.cookedState === 'cooked' && rec.cookedState === 'raw')
      ) {
        score -= 0.12;
      }
    }

    // Explicit preparation method hint boost (e.g., "omelette", "gravy", "masala", "fried", "steamed")
    if (filters?.preparationMethodHint) {
      const hintTokens = tokenize(filters.preparationMethodHint);
      const prepText = `${rec.foodName} ${rec.preparationMethod}`.toLowerCase();
      const hits = hintTokens.filter((ht) => prepText.includes(ht)).length;
      if (hits > 0) {
        score += Math.min(0.1, hits * 0.05);
      }
    }

    // Penalize cross-dish collisions (e.g., "paneer gravy" should not prefer raw "paneer")
    if (normalizedQuery.includes('gravy') || normalizedQuery.includes('curry') || normalizedQuery.includes('masala')) {
      if (rec.foodId === 'pr-paneer' && normalizedQuery.includes('paneer')) {
        score -= 0.25;
      }
      if (rec.foodId === 'pr-chicken-breast' && normalizedQuery.includes('chicken')) {
        score -= 0.25;
      }
    }
    // Conversely, "boiled egg" should not match "omelette", "chicken breast" should not match "chicken curry"
    if (normalizedQuery.includes('boiled') && rec.foodId === 'pr-egg-omelette') {
      score -= 0.3;
    }
    if (normalizedQuery.includes('omelette') && rec.foodId === 'pr-boiled-egg') {
      score -= 0.3;
    }
    if (normalizedQuery.includes('breast') && rec.foodId === 'in-chicken-curry') {
      score -= 0.3;
    }

    const clamped = Math.max(0, Math.min(1, Number(score.toFixed(3))));
    if (clamped >= 0.25) {
      scored.push({ record: rec, score: clamped, matchReason });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

// ============================================================================
// 3. Portion Weight Resolver (All 11 Units + Liquid Density + Portion Sizes)
// ============================================================================

export interface PortionWeightResult {
  consumedWeightGrams: number;
  weightResolutionNote: string;
  portionAssumed: boolean;
  extraAssumptions: string[];
}

export function resolvePortionWeightGrams(params: {
  record: FoodNutritionRecord;
  quantity: number;
  unit: ServingUnit;
  portionSize: PortionSize;
  customWeightOverrideGrams?: number | null;
}): PortionWeightResult {
  const { record, unit, portionSize, customWeightOverrideGrams } = params;
  const qty = Math.max(0.1, Number(params.quantity) || 1);
  const extraAssumptions: string[] = [];

  if (customWeightOverrideGrams && customWeightOverrideGrams > 0) {
    const exact = Math.round(customWeightOverrideGrams * 10) / 10;
    return {
      consumedWeightGrams: exact,
      weightResolutionNote: `Custom weight override: ${exact}g`,
      portionAssumed: false,
      extraAssumptions: [`Using user-specified exact weight of ${exact}g.`],
    };
  }

  // Exact mass units
  if (unit === 'g') {
    const grams = Math.round(qty * 10) / 10;
    return {
      consumedWeightGrams: grams,
      weightResolutionNote: `${grams}g exact weight`,
      portionAssumed: false,
      extraAssumptions,
    };
  }

  if (unit === 'kg') {
    const grams = Math.round(qty * 1000 * 10) / 10;
    return {
      consumedWeightGrams: grams,
      weightResolutionNote: `${qty} kg = ${grams}g exact weight`,
      portionAssumed: false,
      extraAssumptions,
    };
  }

  // Liquid volume unit (ml) using food-specific density (NEVER blindly 1g = 1ml when density is known)
  if (unit === 'ml') {
    if (record.densityGPerMl) {
      const grams = Math.round(qty * record.densityGPerMl * 10) / 10;
      return {
        consumedWeightGrams: grams,
        weightResolutionNote: `${qty} ml × ${record.densityGPerMl} g/ml density = ${grams}g`,
        portionAssumed: false,
        extraAssumptions: [
          `Converted ${qty} ml using food-specific density (${record.densityGPerMl} g/ml) → ${grams}g.`,
        ],
      };
    }
    const grams = Math.round(qty * 10) / 10;
    return {
      consumedWeightGrams: grams,
      weightResolutionNote: `${qty} ml ≈ ${grams}g (approx. 1.0 g/ml)`,
      portionAssumed: true,
      extraAssumptions: [
        `No food-specific liquid density stored for ${record.foodName}; approximated 1 ml ≈ 1g.`,
      ],
    };
  }

  const sizeMultiplier = PORTION_SIZE_MULTIPLIERS[portionSize] ?? 1.0;
  const sizeLabel = portionSize === 'medium' ? '' : `${portionSize} `;

  // Check food-specific unit weight mapping first
  const mappedUnitWeight = record.unitWeightsGrams[unit];
  if (mappedUnitWeight && mappedUnitWeight > 0) {
    const perUnit = mappedUnitWeight * sizeMultiplier;
    const totalGrams = Math.round(qty * perUnit * 10) / 10;
    if (portionSize !== 'medium') {
      extraAssumptions.push(
        `Applied ${portionSize} portion multiplier (${sizeMultiplier}×) to standard ${unit} weight (${mappedUnitWeight}g).`
      );
    }
    return {
      consumedWeightGrams: totalGrams,
      weightResolutionNote: `${qty} × ${sizeLabel}${unit} (${Math.round(perUnit)}g each) = ${totalGrams}g`,
      portionAssumed: false,
      extraAssumptions,
    };
  }

  // Secondary standard culinary volume conversions for liquids/semi-liquids with known density
  const STANDARD_VOLUME_ML: Partial<Record<ServingUnit, number>> = {
    tsp: 5,
    tbsp: 15,
    cup: 240,
    bowl: 200,
    glass: 250,
    plate: 300,
    scoop: 32,
  };

  const mlEquiv = STANDARD_VOLUME_ML[unit];
  if (mlEquiv && record.densityGPerMl) {
    const perUnit = mlEquiv * record.densityGPerMl * sizeMultiplier;
    const totalGrams = Math.round(qty * perUnit * 10) / 10;
    extraAssumptions.push(
      `Estimated 1 ${unit} ≈ ${mlEquiv} ml × ${record.densityGPerMl} g/ml = ${Math.round(
        mlEquiv * record.densityGPerMl
      )}g.`
    );
    return {
      consumedWeightGrams: totalGrams,
      weightResolutionNote: `${qty} × ${sizeLabel}${unit} (~${Math.round(perUnit)}g each) = ${totalGrams}g`,
      portionAssumed: true,
      extraAssumptions,
    };
  }

  // Fallback to record's standard serving weight with transparent assumption flag
  const perUnit = record.servingWeightGrams * sizeMultiplier;
  const totalGrams = Math.round(qty * perUnit * 10) / 10;
  extraAssumptions.push(
    `Unit "${unit}" is not specifically defined for ${record.foodName}; used standard serving weight (${record.servingWeightGrams}g). Adjust grams directly if needed.`
  );
  return {
    consumedWeightGrams: totalGrams,
    weightResolutionNote: `${qty} × standard serving (~${Math.round(perUnit)}g) = ${totalGrams}g`,
    portionAssumed: true,
    extraAssumptions,
  };
}

// ============================================================================
// 4. Deterministic Nutrition Calculator (Pure Math — Zero LLM Calculations)
// ============================================================================

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function calculateDeterministicMacros(
  record: FoodNutritionRecord,
  consumedWeightGrams: number,
  preparationStyle: PreparationStyle = 'standard'
): { macros: DeterministicMacros; styleAssumption: string | null } {
  const safeGrams = Math.max(0, Number(consumedWeightGrams) || 0);
  const factor = safeGrams / 100;

  let calories = record.caloriesPer100g * factor;
  let proteinG = record.proteinPer100g * factor;
  let carbsG = record.carbohydratesPer100g * factor;
  let fatG = record.fatPer100g * factor;
  let fiberG = record.fiberPer100g * factor;
  let styleAssumption: string | null = null;

  // Transparent cooking-oil adjustment ONLY on oil-sensitive Indian dishes when user specifies style
  if (record.oilSensitive && preparationStyle === 'restaurant') {
    const extraFatG = 3.5 * factor; // ~1 tsp extra oil/ghee per ~130g restaurant dish
    const extraKcal = extraFatG * 9;
    fatG += extraFatG;
    calories += extraKcal;
    styleAssumption = `Restaurant style applied: +${round1(extraFatG)}g cooking fat (+${Math.round(
      extraKcal
    )} kcal) over standard recipe baseline.`;
  } else if (record.oilSensitive && preparationStyle === 'homemade' && record.fatPer100g >= 3) {
    const reducedFatG = Math.min(fatG * 0.25, 1.0 * factor);
    const reducedKcal = reducedFatG * 9;
    fatG = Math.max(0, fatG - reducedFatG);
    calories = Math.max(0, calories - reducedKcal);
    styleAssumption = `Homemade light-oil style applied: -${round1(reducedFatG)}g cooking fat (-${Math.round(
      reducedKcal
    )} kcal) vs standard recipe baseline.`;
  }

  return {
    macros: {
      consumedWeightGrams: round1(safeGrams),
      calories: Math.round(calories),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
      fiberG: round1(fiberG),
    },
    styleAssumption,
  };
}

export function sumDeterministicMacros(items: ResolvedFoodItem[]): DeterministicMacros {
  // Deduplicate by tempId so repeated recalculations never double-count
  const seen = new Set<string>();
  let consumedWeightGrams = 0;
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;

  for (const item of items) {
    if (seen.has(item.tempId)) continue;
    seen.add(item.tempId);
    consumedWeightGrams += item.macros.consumedWeightGrams;
    calories += item.macros.calories;
    proteinG += item.macros.proteinG;
    carbsG += item.macros.carbsG;
    fatG += item.macros.fatG;
    fiberG += item.macros.fiberG;
  }

  return {
    consumedWeightGrams: round1(consumedWeightGrams),
    calories: Math.round(calories),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
    fiberG: round1(fiberG),
  };
}

// ============================================================================
// 5. Full RAG Resolution Pipeline (Entity -> KB -> Portion -> Math -> Confidence)
// ============================================================================

const MATCH_THRESHOLD = 0.48;

export function resolveExtractedEntity(
  entity: ExtractedFoodEntity,
  index = 0
): ResolvedFoodItem {
  const tempId = `rag-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
  const searchQuery = entity.normalizedQuery || entity.foodName || entity.rawPhrase;

  const candidates = searchFoodKnowledgeBase(
    searchQuery,
    {
      cookedState: entity.cookedStateHint ?? undefined,
      preparationMethodHint: entity.preparationMethod,
    },
    5
  );

  const top = candidates[0];

  // Unmatched / unknown food handling — NEVER invent nutrition values!
  if (!top || top.score < MATCH_THRESHOLD) {
    return {
      tempId,
      rawPhrase: entity.rawPhrase,
      status: 'unmatched',
      matchedRecord: null,
      alternativeMatches: candidates.map((c) => c.record).slice(0, 3),
      foodName: entity.foodName || entity.rawPhrase,
      normalizedFoodName: normalizeFoodAlias(searchQuery),
      quantity: entity.quantity && entity.quantity > 0 ? entity.quantity : 1,
      servingUnit: entity.servingUnit || 'piece',
      portionSize: entity.portionSize || 'medium',
      preparationStyle: entity.preparationStyle || 'standard',
      consumedWeightGrams: 0,
      customWeightOverrideGrams: null,
      weightResolutionNote: 'Unknown food — nutrition values not verified in knowledge base',
      portionAssumed: true,
      macros: {
        consumedWeightGrams: 0,
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
      },
      sourceName: 'Not found in FitMind verified nutrition knowledge base',
      sourceReference: 'Select a closest match or enter verified nutrition label values manually',
      sourceVersion: 'FitMind KB v1.0',
      dataType: 'approximate_estimate',
      confidence: 'LOW',
      assumptions: [
        `"${entity.foodName || entity.rawPhrase}" was not found in the verified nutrition database. Zero values are shown instead of guessing.`,
      ],
      clarificationQuestions: [
        entity.clarificationQuestion ||
          `We couldn't find a verified match for "${entity.foodName || entity.rawPhrase}". Please pick a closest food from the database or enter its label calories/macros manually.`,
      ],
      matchScore: top ? top.score : 0,
      manualOverride: {
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
      },
    };
  }

  const record = top.record;
  const quantityMissing = entity.quantity === null || entity.quantity === undefined || entity.quantity <= 0;
  const unitMissing = !entity.servingUnit;

  // Smart default quantity for condiments/accompaniments like coconut chutney (2 tbsp) vs 1 bowl sambar
  const resolvedQuantity = quantityMissing
    ? record.foodId === 'si-coconut-chutney' || record.foodId === 'si-tomato-chutney'
      ? 2
      : 1
    : entity.quantity!;

  const resolvedUnit: ServingUnit = entity.servingUnit || record.defaultUnit;
  const resolvedPortionSize: PortionSize = entity.portionSize || 'medium';
  const resolvedStyle: PreparationStyle = entity.preparationStyle || 'standard';

  const portionResult = resolvePortionWeightGrams({
    record,
    quantity: resolvedQuantity,
    unit: resolvedUnit,
    portionSize: resolvedPortionSize,
  });

  const { macros, styleAssumption } = calculateDeterministicMacros(
    record,
    portionResult.consumedWeightGrams,
    resolvedStyle
  );

  // Gather related preparation variants (never merged) + runner-up KB candidates
  const alternativeMap = new Map<string, FoodNutritionRecord>();
  for (const relId of record.relatedFoodIds ?? []) {
    const rel = FOOD_RECORD_BY_ID[relId];
    if (rel && rel.foodId !== record.foodId) {
      alternativeMap.set(rel.foodId, rel);
    }
  }
  for (const cand of candidates.slice(1)) {
    if (cand.score >= 0.45 && cand.record.foodId !== record.foodId) {
      alternativeMap.set(cand.record.foodId, cand.record);
    }
  }
  const alternativeMatches = Array.from(alternativeMap.values()).slice(0, 4);

  // Build transparent assumptions & clarification prompts
  const assumptions: string[] = [...record.assumptions];
  if (quantityMissing) {
    assumptions.unshift(
      `Quantity was not specified; assumed ${resolvedQuantity} ${resolvedUnit} (${portionResult.consumedWeightGrams}g).`
    );
  }
  if (unitMissing && !quantityMissing) {
    assumptions.unshift(
      `Serving unit defaulted to "${resolvedUnit}" (${record.servingDescription}).`
    );
  }
  assumptions.push(...portionResult.extraAssumptions);
  if (styleAssumption) {
    assumptions.push(styleAssumption);
  }

  const clarificationQuestions: string[] = [];
  if (entity.clarificationQuestion) {
    clarificationQuestions.push(entity.clarificationQuestion);
  }
  if (quantityMissing || entity.isAmbiguous) {
    clarificationQuestions.push(
      `Confirm the portion size for ${record.foodName} (currently ${resolvedQuantity} ${resolvedUnit} ≈ ${portionResult.consumedWeightGrams}g).`
    );
  }
  if (
    record.foodId === 'si-plain-dosa' &&
    normalizeFoodAlias(entity.foodName) === 'dosa' &&
    !entity.rawPhrase.toLowerCase().includes('plain')
  ) {
    clarificationQuestions.push(
      'Was this Plain Dosa, Masala Dosa, Rava Dosa, or Set Dosa? Switch variant below if needed.'
    );
  }
  if (record.oilSensitive && resolvedStyle === 'standard') {
    clarificationQuestions.push(
      `Homemade or restaurant style? Switch preparation style if extra oil/ghee was used.`
    );
  }

  // Confidence rating rules (strict & honest)
  let confidence: ConfidenceLevel = record.confidence;
  const portionAssumed = quantityMissing || portionResult.portionAssumed;

  if (top.score < 0.65 || (entity.isAmbiguous && quantityMissing)) {
    confidence = 'LOW';
  } else if (
    record.dataType === 'verified_composition' &&
    top.score >= 0.85 &&
    !portionAssumed &&
    !entity.isAmbiguous
  ) {
    confidence = 'HIGH';
  } else if (
    record.confidence === 'HIGH' &&
    top.score >= 0.85 &&
    !portionAssumed &&
    !entity.isAmbiguous
  ) {
    confidence = 'HIGH';
  } else {
    confidence = 'MEDIUM';
  }

  const status: ResolvedFoodItem['status'] =
    confidence === 'LOW' || entity.isAmbiguous ? 'ambiguous' : 'matched';

  return {
    tempId,
    rawPhrase: entity.rawPhrase,
    status,
    matchedRecord: record,
    alternativeMatches,
    foodName: record.foodName,
    normalizedFoodName: normalizeFoodAlias(record.foodName),
    quantity: resolvedQuantity,
    servingUnit: resolvedUnit,
    portionSize: resolvedPortionSize,
    preparationStyle: resolvedStyle,
    consumedWeightGrams: portionResult.consumedWeightGrams,
    customWeightOverrideGrams: null,
    weightResolutionNote: portionResult.weightResolutionNote,
    portionAssumed,
    macros,
    sourceName: record.sourceName,
    sourceReference: record.sourceReference,
    sourceVersion: record.sourceVersion,
    dataType: record.dataType,
    confidence,
    assumptions: Array.from(new Set(assumptions)),
    clarificationQuestions: Array.from(new Set(clarificationQuestions)),
    matchScore: top.score,
  };
}

/**
 * Deterministically recalculates a ResolvedFoodItem whenever the user edits
 * quantity, unit, portionSize, preparationStyle, foodId variant, gram override,
 * or manual fallback nutrition values.
 */
export function recalculateResolvedItem(
  item: ResolvedFoodItem,
  updates: {
    foodId?: string;
    quantity?: number;
    servingUnit?: ServingUnit;
    portionSize?: PortionSize;
    preparationStyle?: PreparationStyle;
    customWeightOverrideGrams?: number | null;
    manualOverride?: ResolvedFoodItem['manualOverride'];
  }
): ResolvedFoodItem {
  const nextRecord = updates.foodId
    ? FOOD_RECORD_BY_ID[updates.foodId] ?? item.matchedRecord
    : item.matchedRecord;

  const nextQuantity =
    updates.quantity !== undefined ? Math.max(0.1, Number(updates.quantity) || 0.1) : item.quantity;

  // If user switched to a different food variant, adopt its default unit unless unit also specified
  const switchedVariant = Boolean(updates.foodId && updates.foodId !== item.matchedRecord?.foodId);
  const nextUnit =
    updates.servingUnit ?? (switchedVariant && nextRecord ? nextRecord.defaultUnit : item.servingUnit);
  const nextPortionSize = updates.portionSize ?? item.portionSize;
  const nextStyle = updates.preparationStyle ?? item.preparationStyle;
  const nextCustomWeight =
    updates.customWeightOverrideGrams !== undefined
      ? updates.customWeightOverrideGrams
      : switchedVariant
      ? null
      : item.customWeightOverrideGrams ?? null;

  // Manual nutrition fallback for unmatched items
  if (!nextRecord) {
    const manual = updates.manualOverride ?? item.manualOverride ?? {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
    };
    const grams = nextCustomWeight ?? (nextUnit === 'g' ? nextQuantity : nextUnit === 'kg' ? nextQuantity * 1000 : 100);
    return {
      ...item,
      quantity: nextQuantity,
      servingUnit: nextUnit,
      portionSize: nextPortionSize,
      preparationStyle: nextStyle,
      consumedWeightGrams: grams,
      customWeightOverrideGrams: nextCustomWeight,
      manualOverride: manual,
      macros: {
        consumedWeightGrams: round1(grams),
        calories: Math.round(Math.max(0, manual.calories)),
        proteinG: round1(Math.max(0, manual.proteinG)),
        carbsG: round1(Math.max(0, manual.carbsG)),
        fatG: round1(Math.max(0, manual.fatG)),
        fiberG: round1(Math.max(0, manual.fiberG)),
      },
      dataType: 'user_recipe',
      sourceName: 'User-entered manual nutrition values',
      sourceReference: 'Custom user entry (unverified)',
      confidence: manual.calories > 0 ? 'MEDIUM' : 'LOW',
    };
  }

  const portionResult = resolvePortionWeightGrams({
    record: nextRecord,
    quantity: nextQuantity,
    unit: nextUnit,
    portionSize: nextPortionSize,
    customWeightOverrideGrams: nextCustomWeight,
  });

  const { macros, styleAssumption } = calculateDeterministicMacros(
    nextRecord,
    portionResult.consumedWeightGrams,
    nextStyle
  );

  const alternativeMap = new Map<string, FoodNutritionRecord>();
  for (const relId of nextRecord.relatedFoodIds ?? []) {
    const rel = FOOD_RECORD_BY_ID[relId];
    if (rel && rel.foodId !== nextRecord.foodId) {
      alternativeMap.set(rel.foodId, rel);
    }
  }
  for (const alt of item.alternativeMatches) {
    if (alt.foodId !== nextRecord.foodId) {
      alternativeMap.set(alt.foodId, alt);
    }
  }

  const assumptions = [...nextRecord.assumptions, ...portionResult.extraAssumptions];
  if (styleAssumption) assumptions.push(styleAssumption);

  const nextConfidence: ConfidenceLevel =
    nextRecord.dataType === 'verified_composition' && !portionResult.portionAssumed
      ? 'HIGH'
      : nextRecord.confidence === 'HIGH' && !portionResult.portionAssumed
      ? 'HIGH'
      : 'MEDIUM';

  return {
    ...item,
    status: 'matched',
    matchedRecord: nextRecord,
    alternativeMatches: Array.from(alternativeMap.values()).slice(0, 4),
    foodName: nextRecord.foodName,
    normalizedFoodName: normalizeFoodAlias(nextRecord.foodName),
    quantity: nextQuantity,
    servingUnit: nextUnit,
    portionSize: nextPortionSize,
    preparationStyle: nextStyle,
    consumedWeightGrams: portionResult.consumedWeightGrams,
    customWeightOverrideGrams: nextCustomWeight,
    weightResolutionNote: portionResult.weightResolutionNote,
    portionAssumed: portionResult.portionAssumed,
    macros,
    sourceName: nextRecord.sourceName,
    sourceReference: nextRecord.sourceReference,
    sourceVersion: nextRecord.sourceVersion,
    dataType: nextRecord.dataType,
    confidence: nextConfidence,
    assumptions: Array.from(new Set(assumptions)),
    clarificationQuestions: [],
    matchScore: switchedVariant ? 1.0 : item.matchScore,
  };
}

/**
 * Helper to create a ResolvedFoodItem directly from a manual KB pick.
 */
export function buildResolvedItemFromRecord(
  record: FoodNutritionRecord,
  quantity = 1,
  unit?: ServingUnit,
  portionSize: PortionSize = 'medium',
  preparationStyle: PreparationStyle = 'standard'
): ResolvedFoodItem {
  const entity: ExtractedFoodEntity = {
    rawPhrase: `${quantity} ${unit || record.defaultUnit} ${record.foodName}`,
    foodName: record.foodName,
    normalizedQuery: record.foodName,
    quantity,
    servingUnit: unit || record.defaultUnit,
    portionSize,
    preparationMethod: record.preparationMethod,
    preparationStyle,
    cookedStateHint: record.cookedState,
    isAmbiguous: false,
    clarificationQuestion: null,
  };
  const resolved = resolveExtractedEntity(entity, 0);
  if (resolved.matchedRecord?.foodId !== record.foodId) {
    return recalculateResolvedItem(resolved, {
      foodId: record.foodId,
      quantity,
      servingUnit: unit || record.defaultUnit,
      portionSize,
      preparationStyle,
    });
  }
  return resolved;
}

// ============================================================================
// 6. Direct Natural-Language Heuristic Parser (Used for Offline Unit Testing & Manual Search)
// ============================================================================

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  half: 0.5,
  quarter: 0.25,
};

const UNIT_SYNONYMS: Record<string, ServingUnit> = {
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  piece: 'piece',
  pieces: 'piece',
  pc: 'piece',
  pcs: 'piece',
  slice: 'piece',
  slices: 'piece',
  cup: 'cup',
  cups: 'cup',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  bowl: 'bowl',
  bowls: 'bowl',
  katori: 'bowl',
  plate: 'plate',
  plates: 'plate',
  glass: 'glass',
  glasses: 'glass',
  tumbler: 'glass',
  scoop: 'scoop',
  scoops: 'scoop',
};

/**
 * Lightweight deterministic rule parser used ONLY for manual quick-search or unit tests
 * (the primary natural-language path in the app calls server-side Gemini via `/api/nutrition/parse`).
 */
export function parseNaturalFoodInputDeterministically(input: string): ExtractedFoodEntity[] {
  const stripped = input
    .replace(/^(?:i\s+)?(?:ate|had|drank|consumed|took|just\s+ate|just\s+had|for\s+(?:breakfast|lunch|dinner|snacks?)\s+i\s+(?:ate|had))\s+/i, '')
    .trim();

  const segments = stripped
    .split(/\s*(?:,|\+|&|\band\b|\bwith\b|\bplus\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  return segments.map((rawPhrase) => {
    let working = rawPhrase.trim();
    let quantity: number | null = null;
    let servingUnit: ServingUnit | null = null;
    let portionSize: PortionSize | null = null;
    let preparationStyle: PreparationStyle | null = null;
    let cookedStateHint: CookedState | null = null;
    let isAmbiguous = false;

    // Detect portion size modifiers
    const sizeMatch = working.match(/\b(small|medium|large|half)\b/i);
    if (sizeMatch) {
      portionSize = sizeMatch[1].toLowerCase() as PortionSize;
      if (portionSize === 'half' && quantity === null) {
        quantity = 0.5;
        portionSize = 'medium';
      }
      working = working.replace(sizeMatch[0], ' ').trim();
    }

    // Detect ambiguous quantifiers
    if (/\b(some|little|few|handful|bit of)\b/i.test(working)) {
      isAmbiguous = true;
      working = working.replace(/\b(some|a little|little|a few|few|handful of|bit of)\b/gi, ' ').trim();
    }

    // Detect style
    if (/\b(restaurant|hotel|outside|dhaba|takeout)\b/i.test(working)) {
      preparationStyle = 'restaurant';
      working = working.replace(/\b(restaurant|hotel|outside|dhaba|takeout)\s*(style)?\b/gi, ' ').trim();
    } else if (/\b(homemade|home\s*made|home\s*style)\b/i.test(working)) {
      preparationStyle = 'homemade';
      working = working.replace(/\b(homemade|home\s*made|home\s*style)\b/gi, ' ').trim();
    }

    // Detect cooked/raw hint
    if (/\braw\b/i.test(working)) {
      cookedStateHint = 'raw';
    } else if (/\b(cooked|boiled|steamed|grilled|fried)\b/i.test(working)) {
      cookedStateHint = 'cooked';
    }

    // Detect numeric + attached unit (e.g., "150g", "250ml", "0.5kg")
    const attachedNumUnit = working.match(/^(\d+(?:\.\d+)?)\s*(kg|gms|gm|g|ml|cups?|tbsp|tsp|bowls?|plates?|glasses?|scoops?|pieces?|pcs?|slices?)\b/i);
    if (attachedNumUnit) {
      quantity = parseFloat(attachedNumUnit[1]);
      servingUnit = UNIT_SYNONYMS[attachedNumUnit[2].toLowerCase()] ?? null;
      working = working.slice(attachedNumUnit[0].length).replace(/^of\s+/i, '').trim();
    } else {
      // Detect leading number or word number
      const leadingNum = working.match(/^(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
      if (leadingNum) {
        const rawNum = leadingNum[1].toLowerCase();
        quantity = rawNum in WORD_NUMBERS ? WORD_NUMBERS[rawNum] : parseFloat(rawNum);
        working = working.slice(leadingNum[0].length).trim();

        // Check if next token is a serving unit
        const nextUnit = working.match(/^(kg|gms|gm|g|ml|cups?|tbsp|tablespoons?|tsp|teaspoons?|bowls?|katori|plates?|glasses?|tumbler|scoops?|pieces?|pcs?|slices?)\b/i);
        if (nextUnit) {
          servingUnit = UNIT_SYNONYMS[nextUnit[1].toLowerCase()] ?? null;
          working = working.slice(nextUnit[0].length).replace(/^of\s+/i, '').trim();
        }
      }
    }

    const foodName = working.replace(/\s+/g, ' ').trim() || rawPhrase;
    const normalizedQuery = normalizeFoodAlias(foodName);

    return {
      rawPhrase,
      foodName,
      normalizedQuery,
      quantity,
      servingUnit,
      portionSize,
      preparationMethod: null,
      preparationStyle,
      cookedStateHint,
      isAmbiguous: isAmbiguous || quantity === null,
      clarificationQuestion: isAmbiguous
        ? `Please specify the exact portion size for "${foodName}".`
        : null,
    };
  });
}

// ============================================================================
// 7. Firestore-Bounds-Compliant Log Converter
// ============================================================================

/**
 * Converts a user-confirmed ResolvedFoodItem into a FoodLogItem that strictly obeys
 * existing `firestore.rules` constraints (`quantity <= 50`, `servingSize <= 80`,
 * `name <= 140`, `calories <= 10000`) while attaching full RAG provenance metadata.
 */
export function convertResolvedItemToFoodLog(
  item: ResolvedFoodItem,
  slot: MealSlot,
  dateIso: string,
  timeLabel?: string
): Omit<FoodLogItem, 'id'> {
  const time =
    timeLabel ||
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const isWeightOrVolumeUnit =
    item.servingUnit === 'g' ||
    item.servingUnit === 'ml' ||
    Boolean(item.customWeightOverrideGrams) ||
    item.quantity > 50 ||
    item.quantity <= 0;

  let storedQuantity: number;
  let servingSizeLabel: string;
  let unitCalories: number;
  let unitProteinG: number;
  let unitCarbsG: number;
  let unitFatG: number;
  let unitFiberG: number;

  if (isWeightOrVolumeUnit) {
    storedQuantity = 1;
    servingSizeLabel =
      item.servingUnit === 'ml'
        ? `${item.quantity} ml (${Math.round(item.consumedWeightGrams)}g)`
        : `${Math.round(item.consumedWeightGrams)}g (${item.preparationStyle})`;
    unitCalories = Math.min(10000, Math.max(0, Math.round(item.macros.calories)));
    unitProteinG = Math.min(500, Math.max(0, round1(item.macros.proteinG)));
    unitCarbsG = Math.min(1000, Math.max(0, round1(item.macros.carbsG)));
    unitFatG = Math.min(500, Math.max(0, round1(item.macros.fatG)));
    unitFiberG = round1(item.macros.fiberG);
  } else {
    storedQuantity = Math.min(50, Math.max(0.1, round1(item.quantity)));
    const gramsPerUnit = Math.round(item.consumedWeightGrams / storedQuantity);
    const sizeText = item.portionSize !== 'medium' ? `${item.portionSize} ` : '';
    servingSizeLabel = `${sizeText}${item.servingUnit} (${gramsPerUnit}g)`;
    // Store per-1-unit values rounded to 2 decimals so Math.round(val * quantity) stays exact
    unitCalories = Math.min(
      10000,
      Math.max(0, Number((item.macros.calories / storedQuantity).toFixed(2)))
    );
    unitProteinG = Math.min(
      500,
      Math.max(0, Number((item.macros.proteinG / storedQuantity).toFixed(2)))
    );
    unitCarbsG = Math.min(
      1000,
      Math.max(0, Number((item.macros.carbsG / storedQuantity).toFixed(2)))
    );
    unitFatG = Math.min(
      500,
      Math.max(0, Number((item.macros.fatG / storedQuantity).toFixed(2)))
    );
    unitFiberG = Number((item.macros.fiberG / storedQuantity).toFixed(2));
  }

  const provenance: NutritionProvenanceMeta = {
    foodId: item.matchedRecord?.foodId,
    normalizedFoodName: item.normalizedFoodName,
    servingUnit: item.servingUnit,
    servingWeightGrams: item.consumedWeightGrams,
    fiberG: item.macros.fiberG,
    sourceName: item.sourceName,
    sourceReference: item.sourceReference,
    dataType: item.dataType,
    confidence: item.confidence,
    assumptions: item.assumptions.slice(0, 4),
    loggedAt: new Date().toISOString(),
  };

  return {
    date: dateIso,
    slot,
    name: item.foodName.slice(0, 140),
    category: (item.matchedRecord?.foodCategory || 'Complete Meal').slice(0, 40),
    servingSize: servingSizeLabel.slice(0, 80),
    quantity: storedQuantity,
    calories: unitCalories,
    proteinG: unitProteinG,
    carbsG: unitCarbsG,
    fatG: unitFatG,
    fiberG: unitFiberG,
    time,
    provenance,
  };
}
