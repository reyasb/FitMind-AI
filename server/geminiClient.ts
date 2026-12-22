import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CookedState,
  ExtractedFoodEntity,
  PortionSize,
  PreparationStyle,
  ServingUnit,
} from '../src/types/nutritionRag';
import { MealSlot } from '../src/types/fitness';
import { ALL_SERVING_UNITS, normalizeFoodAlias } from '../src/lib/nutritionRagEngine';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const VALID_UNITS = new Set<string>(ALL_SERVING_UNITS);
const VALID_PORTIONS = new Set<string>(['small', 'medium', 'large', 'half']);
const VALID_STYLES = new Set<string>(['homemade', 'standard', 'restaurant']);
const VALID_COOKED_STATES = new Set<string>([
  'cooked',
  'raw',
  'prepared_beverage',
  'ready_to_eat',
]);

export interface GeminiFoodExtractionResult {
  items: ExtractedFoodEntity[];
  assistantNote: string;
}

/**
 * Uses Gemini strictly for natural-language understanding, Tamil/Indian alias recognition,
 * structured entity extraction, and clarification prompts.
 * NEVER asks or trusts Gemini to calculate final calories or macronutrients.
 */
export async function extractFoodEntitiesWithGemini(
  userInput: string,
  mealSlot: MealSlot
): Promise<GeminiFoodExtractionResult> {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You are the natural-language food entity parser for FitMind AI (an Indian & global nutrition tracker).',
    'Your ONLY job is to parse the user sentence into separate food items with quantity, serving unit, portion size, preparation method, cooked state, and clarification questions.',
    'CRITICAL RULES:',
    '1. NEVER output or estimate calories, protein, carbs, fat, or fiber.',
    '2. Split multi-food sentences into separate items (e.g. "3 dosa with coconut chutney" -> 2 items: Plain Dosa + Coconut Chutney; "2 idli with sambar" -> 2 items: Steamed Idli + South Indian Sambar).',
    '3. Understand English, Tamil script (e.g. தோசை, இட்லி, சாம்பார், தயிர், சாதம், முட்டை, பால்), and Indian/Tamil transliterations (dosai, thosai, idly, sambhar, chapathi, barotta, biriyani, thayir, soru, muttai, kozhi, kaapi, vadai).',
    '4. Preserve specific dish variants (Plain Dosa vs Masala Dosa vs Rava Dosa vs Set Dosa; Chicken Biryani vs Veg Biryani; Boiled Egg vs Egg Omelette; Paneer Gravy vs Raw Paneer; Chicken Curry vs Chicken Breast).',
    '5. Allowed servingUnit values ONLY: g, kg, ml, piece, cup, tbsp, tsp, bowl, plate, glass, scoop, or null if omitted.',
    '6. If the user says "150g cooked rice", quantity=150, servingUnit="g", cookedStateHint="cooked", normalizedQuery="cooked white rice".',
    '7. If the user says "250ml milk", quantity=250, servingUnit="ml", cookedStateHint="prepared_beverage", normalizedQuery="whole milk".',
    '8. If quantity or portion is missing or vague ("some rice", "a little curry", "with sambar"), set quantity=null (or isAmbiguous=true) and write a short clarificationQuestion.',
    '9. Write a concise, helpful 1-sentence assistantNote summarizing what foods were parsed (without stating calorie/macro numbers).',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Meal category: ${mealSlot}\nUser food description: "${userInput.trim()}"`,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assistantNote: {
            type: Type.STRING,
            description: 'Short 1-sentence note confirming what foods were recognized (no calorie/macro numbers).',
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rawPhrase: {
                  type: Type.STRING,
                  description: 'Exact substring from user input for this food item.',
                },
                foodName: {
                  type: Type.STRING,
                  description: 'Clean English display name of the food (e.g. Plain Dosa, Coconut Chutney, Cooked White Rice).',
                },
                normalizedQuery: {
                  type: Type.STRING,
                  description: 'Canonical searchable English dish name for RAG lookup.',
                },
                quantity: {
                  type: Type.NUMBER,
                  nullable: true,
                  description: 'Numeric quantity (e.g. 3, 150, 250, 0.5) or null if not stated.',
                },
                servingUnit: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'One of: g, kg, ml, piece, cup, tbsp, tsp, bowl, plate, glass, scoop, or null.',
                },
                portionSize: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'One of: small, medium, large, half, or null.',
                },
                preparationMethod: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Short preparation cue such as steamed, boiled, fried, masala, gravy, omelette, or null.',
                },
                preparationStyle: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'One of: homemade, standard, restaurant, or null.',
                },
                cookedStateHint: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'One of: cooked, raw, prepared_beverage, ready_to_eat, or null.',
                },
                isAmbiguous: {
                  type: Type.BOOLEAN,
                  description: 'True if dish type or portion size is ambiguous and should be confirmed by user.',
                },
                clarificationQuestion: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Optional short question asking the user to clarify portion or variant.',
                },
              },
              required: [
                'rawPhrase',
                'foodName',
                'normalizedQuery',
                'isAmbiguous',
              ],
            },
          },
        },
        required: ['assistantNote', 'items'],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty food parsing response.');
  }

  let parsed: {
    assistantNote?: string;
    items?: Array<Record<string, unknown>>;
  };
  try {
    parsed = JSON.parse(text) as {
      assistantNote?: string;
      items?: Array<Record<string, unknown>>;
    };
  } catch {
    throw new Error('Gemini returned malformed JSON while parsing food items.');
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 12) : [];

  const sanitizedItems: ExtractedFoodEntity[] = rawItems
    .map((raw): ExtractedFoodEntity | null => {
      const foodName = String(raw.foodName ?? '').trim().slice(0, 120);
      const rawPhrase = String(raw.rawPhrase ?? foodName).trim().slice(0, 140);
      if (!foodName && !rawPhrase) return null;

      const qtyNum =
        typeof raw.quantity === 'number' && Number.isFinite(raw.quantity) && raw.quantity > 0
          ? Math.min(5000, raw.quantity)
          : null;

      const rawUnit = typeof raw.servingUnit === 'string' ? raw.servingUnit.toLowerCase().trim() : '';
      const servingUnit = VALID_UNITS.has(rawUnit) ? (rawUnit as ServingUnit) : null;

      const rawPortion = typeof raw.portionSize === 'string' ? raw.portionSize.toLowerCase().trim() : '';
      const portionSize = VALID_PORTIONS.has(rawPortion) ? (rawPortion as PortionSize) : null;

      const rawStyle =
        typeof raw.preparationStyle === 'string' ? raw.preparationStyle.toLowerCase().trim() : '';
      const preparationStyle = VALID_STYLES.has(rawStyle)
        ? (rawStyle as PreparationStyle)
        : null;

      const rawState =
        typeof raw.cookedStateHint === 'string' ? raw.cookedStateHint.toLowerCase().trim() : '';
      const cookedStateHint = VALID_COOKED_STATES.has(rawState)
        ? (rawState as CookedState)
        : null;

      const normalizedQuery = normalizeFoodAlias(
        String(raw.normalizedQuery ?? foodName).trim().slice(0, 140)
      );

      return {
        rawPhrase,
        foodName: foodName || rawPhrase,
        normalizedQuery: normalizedQuery || normalizeFoodAlias(foodName || rawPhrase),
        quantity: qtyNum,
        servingUnit,
        portionSize,
        preparationMethod:
          typeof raw.preparationMethod === 'string' && raw.preparationMethod.trim()
            ? raw.preparationMethod.trim().slice(0, 80)
            : null,
        preparationStyle,
        cookedStateHint,
        isAmbiguous: Boolean(raw.isAmbiguous),
        clarificationQuestion:
          typeof raw.clarificationQuestion === 'string' && raw.clarificationQuestion.trim()
            ? raw.clarificationQuestion.trim().slice(0, 200)
            : null,
      };
    })
    .filter((item): item is ExtractedFoodEntity => item !== null);

  return {
    items: sanitizedItems,
    assistantNote:
      typeof parsed.assistantNote === 'string' && parsed.assistantNote.trim()
        ? parsed.assistantNote.trim().slice(0, 280)
        : `Parsed ${sanitizedItems.length} food item(s) and matched them against the verified FitMind nutrition knowledge base.`,
  };
}

// ============================================================================
// Shared Gemini Embedding & Grounded Fitness Assistant RAG Generation
// ============================================================================

export const GEMINI_ASSISTANT_MODEL = 'gemini-4-hydrogen';
export const GEMINI_ASSISTANT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-2';

function normalizeVector(vec: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (!Number.isFinite(norm) || norm === 0) return vec;
  return vec.map((v) => v / norm);
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const retryable = status === 429 || (typeof status === 'number' && status >= 500);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

/**
 * Generates L2-normalized text embeddings server-side using the installed
 * @google/genai SDK (`gemini-embedding-2`). Never runs in the browser.
 *
 * Uses Content[] batching (each text wrapped in its own Content object so the SDK
 * calls batchEmbedContents and returns 1-to-1 3072-dim embeddings in one request),
 * with automatic per-text fallback if a model ever returns a single pooled vector.
 */
export async function embedTextsWithGemini(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();

  const embedSingle = async (text: string): Promise<number[]> => {
    const response = await withRetry(() =>
      ai.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: text.slice(0, 4000),
      })
    );
    const values = response.embeddings?.[0]?.values ?? [];
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error('Gemini returned an empty embedding vector.');
    }
    return normalizeVector(values);
  };

  if (texts.length === 1) {
    return [await embedSingle(texts[0])];
  }

  const results: number[][] = [];
  const BATCH_SIZE = 16;

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE).map((t) => t.slice(0, 4000));
    const response = await withRetry(() =>
      ai.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: batch.map((t) => ({ role: 'user', parts: [{ text: t }] })),
      })
    );

    const embeddings = response.embeddings ?? [];
    if (embeddings.length === batch.length) {
      for (const emb of embeddings) {
        const values = emb.values ?? [];
        if (!Array.isArray(values) || values.length === 0) {
          throw new Error('Gemini returned an empty embedding vector.');
        }
        results.push(normalizeVector(values));
      }
    } else {
      const CONCURRENCY = 4;
      for (let j = 0; j < batch.length; j += CONCURRENCY) {
        const slice = batch.slice(j, j + CONCURRENCY);
        const vectors = await Promise.all(slice.map((item) => embedSingle(item)));
        results.push(...vectors);
      }
    }
  }

  return results;
}

export interface GeminiAssistantStructuredOutput {
  answer: string;
  highlights: string[];
  citedSourceIds: string[];
  insufficientInfo: boolean;
  modelUsed: string;
}

export interface AssistantConversationTurn {
  role: 'user' | 'model';
  text: string;
}

const ASSISTANT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description:
        'Clear, grounded, personalized coaching response using only provided knowledge chunks, deterministic nutrition data, and real user Firestore records. Distinguish sourced guidelines from general explanation.',
    },
    highlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3 to 5 concise, actionable bullet takeaways grounded in the retrieved context and user data.',
    },
    citedSourceIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Exact chunkId strings from the RETRIEVED_KNOWLEDGE_SOURCES list that were actually used to support factual claims. NEVER invent IDs. Return empty array if none apply.',
    },
    insufficientInfo: {
      type: Type.BOOLEAN,
      description:
        'True when retrieved knowledge or user records are insufficient to answer the question reliably.',
    },
  },
  required: ['answer', 'highlights', 'citedSourceIds', 'insufficientInfo'],
};

/**
 * Calls Gemini server-side with retrieved knowledge chunks, authenticated user
 * Firestore context, deterministic Nutrition RAG records, and recent conversation turns.
 * Uses `gemini-4-hydrogen` as primary and falls back to `gemini-3.5-flash-lite`
 * on transient upstream 503/429 capacity spikes.
 */
export async function generateAssistantRagResponseWithGemini(params: {
  systemInstruction: string;
  history: AssistantConversationTurn[];
  userPrompt: string;
}): Promise<GeminiAssistantStructuredOutput> {
  const ai = getGeminiClient();

  const contents = [
    ...params.history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: params.userPrompt }],
    },
  ];

  const invokeModel = async (model: string, includeThinking: boolean) => {
    const config: Record<string, unknown> = {
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: ASSISTANT_RESPONSE_SCHEMA,
    };
    if (includeThinking) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    return ai.models.generateContent({
      model,
      contents,
      config,
    });
  };

  let modelUsed = GEMINI_ASSISTANT_MODEL;
  let response;
  try {
    response = await withRetry(() => invokeModel(GEMINI_ASSISTANT_MODEL, true), 1);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429 || status === 503 || status === 500) {
      modelUsed = GEMINI_ASSISTANT_FALLBACK_MODEL;
      response = await withRetry(() => invokeModel(GEMINI_ASSISTANT_FALLBACK_MODEL, false), 2);
    } else {
      throw err;
    }
  }

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty assistant response.');
  }

  let parsed: {
    answer?: unknown;
    highlights?: unknown;
    citedSourceIds?: unknown;
    insufficientInfo?: unknown;
  };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    throw new Error('Gemini returned malformed JSON for assistant response.');
  }

  const answer =
    typeof parsed.answer === 'string' && parsed.answer.trim()
      ? parsed.answer.trim().slice(0, 6000)
      : 'I could not generate a grounded response for that request. Please try rephrasing your question.';

  const highlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .map((h) => h.trim().slice(0, 320))
        .slice(0, 6)
    : [];

  const citedSourceIds = Array.isArray(parsed.citedSourceIds)
    ? parsed.citedSourceIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim())
        .slice(0, 8)
    : [];

  return {
    answer,
    highlights,
    citedSourceIds,
    insufficientInfo: Boolean(parsed.insufficientInfo),
    modelUsed,
  };
}
