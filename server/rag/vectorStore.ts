import fs from 'fs';
import os from 'os';
import path from 'path';
import { getFirebaseAdminFirestore } from '../firebaseAdmin';
import { embedTextsWithGemini, GEMINI_EMBEDDING_MODEL } from '../geminiClient';
import {
  chunkKnowledgeDocument,
  computeDocumentHash,
  FITNESS_KNOWLEDGE_DOCUMENTS,
  FitnessKnowledgeDocument,
  KnowledgeChunk,
} from './fitnessKnowledgeBase';

export interface EmbeddedKnowledgeChunk extends KnowledgeChunk {
  embeddingModel: string;
  embedding: number[];
  indexedAt: string;
}

export interface VectorIndexMetadata {
  embeddingModel: string;
  documentHashes: Record<string, string>;
  chunkCount: number;
  updatedAt: string;
}

export interface RetrievedChunkResult {
  chunk: EmbeddedKnowledgeChunk;
  semanticScore: number;
  lexicalScore: number;
  hybridScore: number;
}

export interface HybridRetrievalOptions {
  topK?: number;
  minHybridScore?: number;
  minSemanticScore?: number;
  categoryFilter?: string;
}

/**
 * Replaceable storage interface for FitMind AI's vector index.
 * Implementations:
 * - FirestoreVectorStoreAdapter: Cloud Firestore server-side collection `_ragKnowledgeChunks`
 *   (active automatically whenever Admin Firestore credentials / ADC exist).
 * - BoundedDiskVectorStoreAdapter: Strictly bounded atomic disk cache for dev/single-node
 *   deployments without Admin Firestore credentials.
 * Can be swapped directly for Firestore Vector Search (`findNearest`), pgvector (Cloud SQL),
 * or Vertex AI Vector Search without changing retrieval or pipeline logic.
 */
export interface VectorStoreAdapter {
  getBackendName(): string;
  loadAll(): Promise<{
    metadata: VectorIndexMetadata | null;
    chunks: EmbeddedKnowledgeChunk[];
  }>;
  upsertDocumentChunks(
    docId: string,
    contentHash: string,
    embeddingModel: string,
    chunks: EmbeddedKnowledgeChunk[]
  ): Promise<void>;
  deleteDocumentChunks(docId: string): Promise<void>;
  saveMetadata(metadata: VectorIndexMetadata): Promise<void>;
}

const MAX_STORED_CHUNKS = 500;

// ============================================================================
// Adapter 1: Cloud Firestore Vector Store (Production Admin SDK Persistence)
// ============================================================================

export class FirestoreVectorStoreAdapter implements VectorStoreAdapter {
  private readonly collectionName = '_ragKnowledgeChunks';
  private readonly metaCollectionName = '_ragKnowledgeMeta';
  private readonly metaDocId = 'fitness-kb-v1';

  getBackendName(): string {
    return 'firestore-admin-vector-store';
  }

  private getDb() {
    const db = getFirebaseAdminFirestore();
    if (!db) {
      throw new Error('Firebase Admin Firestore is not configured.');
    }
    return db;
  }

  async loadAll(): Promise<{
    metadata: VectorIndexMetadata | null;
    chunks: EmbeddedKnowledgeChunk[];
  }> {
    const db = this.getDb();
    const [metaSnap, chunksSnap] = await Promise.all([
      db.collection(this.metaCollectionName).doc(this.metaDocId).get(),
      db.collection(this.collectionName).limit(MAX_STORED_CHUNKS).get(),
    ]);

    const metadata = metaSnap.exists ? (metaSnap.data() as VectorIndexMetadata) : null;
    const chunks: EmbeddedKnowledgeChunk[] = chunksSnap.docs
      .map((d) => d.data() as EmbeddedKnowledgeChunk)
      .filter((c) => Boolean(c && c.chunkId && Array.isArray(c.embedding)));

    return { metadata, chunks };
  }

  async upsertDocumentChunks(
    docId: string,
    _contentHash: string,
    _embeddingModel: string,
    chunks: EmbeddedKnowledgeChunk[]
  ): Promise<void> {
    const db = this.getDb();
    const existingSnap = await db
      .collection(this.collectionName)
      .where('docId', '==', docId)
      .get();

    const batch = db.batch();
    const incomingIds = new Set(chunks.map((c) => c.chunkId));
    for (const docSnap of existingSnap.docs) {
      if (!incomingIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
      }
    }
    for (const chunk of chunks) {
      batch.set(db.collection(this.collectionName).doc(chunk.chunkId), chunk);
    }
    await batch.commit();
  }

  async deleteDocumentChunks(docId: string): Promise<void> {
    const db = this.getDb();
    const existingSnap = await db
      .collection(this.collectionName)
      .where('docId', '==', docId)
      .get();
    if (existingSnap.empty) return;
    const batch = db.batch();
    for (const docSnap of existingSnap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  }

  async saveMetadata(metadata: VectorIndexMetadata): Promise<void> {
    const db = this.getDb();
    await db.collection(this.metaCollectionName).doc(this.metaDocId).set(metadata);
  }
}

// ============================================================================
// Adapter 2: Strictly Bounded Atomic Disk Vector Cache (Dev / Fallback)
// ============================================================================

interface DiskVectorCacheSchema {
  metadata: VectorIndexMetadata | null;
  chunks: EmbeddedKnowledgeChunk[];
}

export class BoundedDiskVectorStoreAdapter implements VectorStoreAdapter {
  private readonly filePath: string;

  constructor(filePath?: string) {
    this.filePath =
      filePath ||
      process.env.RAG_VECTOR_STORE_PATH?.trim() ||
      path.join(os.tmpdir(), 'fitmind-ai-fitness-rag-vectors.json');
  }

  getBackendName(): string {
    return 'bounded-disk-vector-cache';
  }

  private readState(): DiskVectorCacheSchema {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { metadata: null, chunks: [] };
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DiskVectorCacheSchema>;
      return {
        metadata: parsed.metadata ?? null,
        chunks: Array.isArray(parsed.chunks) ? parsed.chunks.slice(0, MAX_STORED_CHUNKS) : [],
      };
    } catch {
      return { metadata: null, chunks: [] };
    }
  }

  private writeState(state: DiskVectorCacheSchema): void {
    const bounded: DiskVectorCacheSchema = {
      metadata: state.metadata,
      chunks: state.chunks.slice(0, MAX_STORED_CHUNKS),
    };
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(bounded), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Keep running with in-process hydrated state if filesystem is read-only
    }
  }

  async loadAll(): Promise<{
    metadata: VectorIndexMetadata | null;
    chunks: EmbeddedKnowledgeChunk[];
  }> {
    return this.readState();
  }

  async upsertDocumentChunks(
    docId: string,
    _contentHash: string,
    _embeddingModel: string,
    chunks: EmbeddedKnowledgeChunk[]
  ): Promise<void> {
    const state = this.readState();
    const filtered = state.chunks.filter((c) => c.docId !== docId);
    const nextChunks = [...filtered, ...chunks].slice(0, MAX_STORED_CHUNKS);
    this.writeState({ ...state, chunks: nextChunks });
  }

  async deleteDocumentChunks(docId: string): Promise<void> {
    const state = this.readState();
    const filtered = state.chunks.filter((c) => c.docId !== docId);
    this.writeState({ ...state, chunks: filtered });
  }

  async saveMetadata(metadata: VectorIndexMetadata): Promise<void> {
    const state = this.readState();
    this.writeState({ ...state, metadata });
  }
}

// ============================================================================
// Hybrid Semantic + Lexical Retrieval Engine
// ============================================================================

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'what',
  'how',
  'should',
  'can',
  'does',
  'are',
  'about',
  'into',
  'your',
  'you',
  'have',
  'has',
  'was',
  'were',
  'will',
  'would',
  'could',
  'there',
  'their',
  'they',
  'them',
  'then',
  'than',
  'when',
  'where',
  'which',
  'while',
  'also',
  'more',
  'most',
  'very',
  'much',
  'many',
  'some',
  'need',
  'want',
  'please',
  'tell',
  'give',
  'help',
  'best',
  'good',
]);

const DOMAIN_SYNONYMS: Record<string, string[]> = {
  bulk: ['bulking', 'surplus', 'hypertrophy', 'muscle'],
  bulking: ['bulk', 'surplus', 'hypertrophy', 'muscle'],
  cut: ['cutting', 'deficit', 'fat'],
  cutting: ['cut', 'deficit', 'fat'],
  recomp: ['recomposition', 'maintenance'],
  recomposition: ['recomp', 'maintenance'],
  preworkout: ['pre-workout', 'before', 'workout', 'nutrition', 'timing'],
  postworkout: ['post-workout', 'after', 'workout', 'recovery', 'protein'],
  overload: ['progressive', 'progression', 'load', 'reps'],
  newbie: ['beginner', 'novice'],
  novice: ['beginner'],
  beginner: ['novice'],
  cardio: ['endurance', 'aerobic', 'concurrent'],
  water: ['hydration', 'fluid', 'electrolytes'],
  macros: ['macronutrients', 'protein', 'carbohydrates', 'fats'],
  macro: ['macronutrients', 'protein', 'carbohydrates', 'fats'],
  pain: ['safety', 'injury', 'medical', 'warning'],
  teen: ['adolescent', 'youth', 'under-18'],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function expandQueryTokens(tokens: string[]): string[] {
  const out = new Set<string>(tokens);
  for (const t of tokens) {
    const syns = DOMAIN_SYNONYMS[t];
    if (syns) {
      for (const s of syns) out.add(s);
    }
  }
  return Array.from(out);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (!Number.isFinite(denom) || denom === 0) return 0;
  return dot / denom;
}

function computeLexicalScore(
  rawQuery: string,
  expandedQueryTokens: string[],
  chunk: EmbeddedKnowledgeChunk
): number {
  if (expandedQueryTokens.length === 0) return 0;

  const titleLower = `${chunk.title} ${chunk.section} ${chunk.category}`.toLowerCase();
  const tagsLower = chunk.tags.join(' ').toLowerCase();
  const bodyLower = chunk.text.toLowerCase();

  let weightedHits = 0;
  const maxPossible = expandedQueryTokens.length * 1.6;

  for (const token of expandedQueryTokens) {
    if (titleLower.includes(token)) {
      weightedHits += 1.6;
    } else if (tagsLower.includes(token)) {
      weightedHits += 1.35;
    } else if (bodyLower.includes(token)) {
      weightedHits += 0.85;
    }
  }

  // Exact multi-word phrase boost
  const cleanPhrase = rawQuery.toLowerCase().trim();
  let phraseBonus = 0;
  if (cleanPhrase.length >= 6) {
    if (titleLower.includes(cleanPhrase) || tagsLower.includes(cleanPhrase)) {
      phraseBonus = 0.25;
    } else if (bodyLower.includes(cleanPhrase)) {
      phraseBonus = 0.15;
    }
  }

  const normalized = Math.min(1, weightedHits / Math.max(1, maxPossible) + phraseBonus);
  return Math.round(normalized * 1000) / 1000;
}

export interface FitnessVectorIndexOptions {
  adapter?: VectorStoreAdapter;
  embeddingModel?: string;
  embedFn?: (texts: string[]) => Promise<number[][]>;
}

/**
 * Manages document ingestion, incremental embedding sync (with caching & deduplication),
 * and hybrid semantic + lexical retrieval over the FitMind Fitness Knowledge Base.
 */
export class FitnessVectorIndex {
  private readonly adapter: VectorStoreAdapter;
  private readonly embeddingModel: string;
  private readonly embedFn: (texts: string[]) => Promise<number[][]>;
  private chunks: EmbeddedKnowledgeChunk[] = [];
  private synced = false;
  private syncPromise: Promise<void> | null = null;
  private activeDocuments: FitnessKnowledgeDocument[] = FITNESS_KNOWLEDGE_DOCUMENTS;

  constructor(options: FitnessVectorIndexOptions = {}) {
    this.adapter = options.adapter ?? createDefaultVectorStoreAdapter();
    this.embeddingModel = options.embeddingModel ?? GEMINI_EMBEDDING_MODEL;
    this.embedFn = options.embedFn ?? embedTextsWithGemini;
  }

  getBackendName(): string {
    return this.adapter.getBackendName();
  }

  getEmbeddingModel(): string {
    return this.embeddingModel;
  }

  getLoadedChunkCount(): number {
    return this.chunks.length;
  }

  /**
   * Ensures all active knowledge documents are chunked, embedded, cached, and
   * synchronized without duplicate chunks. Changed documents re-embed cleanly;
   * removed documents have their old chunks purged.
   */
  async syncDocuments(
    docs: FitnessKnowledgeDocument[] = this.activeDocuments
  ): Promise<{
    totalChunks: number;
    reembeddedDocs: number;
    removedDocs: number;
    cachedDocs: number;
    backend: string;
  }> {
    this.activeDocuments = docs;

    const { metadata, chunks: existingChunks } = await this.adapter.loadAll();
    const existingHashes = metadata?.documentHashes ?? {};
    const existingModel = metadata?.embeddingModel ?? '';

    const incomingDocIds = new Set(docs.map((d) => d.docId));
    const chunksByDoc = new Map<string, EmbeddedKnowledgeChunk[]>();

    for (const chunk of existingChunks) {
      const arr = chunksByDoc.get(chunk.docId) ?? [];
      arr.push(chunk);
      chunksByDoc.set(chunk.docId, arr);
    }

    // 1. Delete removed documents
    let removedDocs = 0;
    for (const oldDocId of Object.keys(existingHashes)) {
      if (!incomingDocIds.has(oldDocId)) {
        await this.adapter.deleteDocumentChunks(oldDocId);
        chunksByDoc.delete(oldDocId);
        removedDocs += 1;
      }
    }

    // 2. Identify new or modified documents (or model change)
    const docsToEmbed: Array<{
      doc: FitnessKnowledgeDocument;
      hash: string;
      rawChunks: KnowledgeChunk[];
    }> = [];
    const nextHashes: Record<string, string> = {};
    let cachedDocs = 0;

    for (const doc of docs) {
      const hash = computeDocumentHash(doc);
      nextHashes[doc.docId] = hash;
      const storedForDoc = chunksByDoc.get(doc.docId) ?? [];
      const isUpToDate =
        existingModel === this.embeddingModel &&
        existingHashes[doc.docId] === hash &&
        storedForDoc.length > 0 &&
        storedForDoc.every(
          (c) =>
            c.contentHash === hash &&
            c.embeddingModel === this.embeddingModel &&
            Array.isArray(c.embedding) &&
            c.embedding.length > 0
        );

      if (isUpToDate) {
        cachedDocs += 1;
      } else {
        docsToEmbed.push({
          doc,
          hash,
          rawChunks: chunkKnowledgeDocument(doc),
        });
      }
    }

    // 3. Batch-embed only changed/new chunks
    let reembeddedDocs = 0;
    if (docsToEmbed.length > 0) {
      const allPendingChunks = docsToEmbed.flatMap((d) => d.rawChunks);
      const vectors = await this.embedFn(allPendingChunks.map((c) => c.text));
      const nowIso = new Date().toISOString();

      let offset = 0;
      for (const entry of docsToEmbed) {
        const embeddedForDoc: EmbeddedKnowledgeChunk[] = entry.rawChunks.map((chunk) => {
          const vec = vectors[offset];
          offset += 1;
          return {
            ...chunk,
            embeddingModel: this.embeddingModel,
            embedding: vec,
            indexedAt: nowIso,
          };
        });

        await this.adapter.upsertDocumentChunks(
          entry.doc.docId,
          entry.hash,
          this.embeddingModel,
          embeddedForDoc
        );
        chunksByDoc.set(entry.doc.docId, embeddedForDoc);
        reembeddedDocs += 1;
      }
    }

    // Flatten deduplicated chunks
    const dedupMap = new Map<string, EmbeddedKnowledgeChunk>();
    for (const doc of docs) {
      const docChunks = chunksByDoc.get(doc.docId) ?? [];
      for (const c of docChunks) {
        dedupMap.set(c.chunkId, c);
      }
    }
    this.chunks = Array.from(dedupMap.values());

    if (reembeddedDocs > 0 || removedDocs > 0 || !metadata) {
      await this.adapter.saveMetadata({
        embeddingModel: this.embeddingModel,
        documentHashes: nextHashes,
        chunkCount: this.chunks.length,
        updatedAt: new Date().toISOString(),
      });
    }

    this.synced = true;
    return {
      totalChunks: this.chunks.length,
      reembeddedDocs,
      removedDocs,
      cachedDocs,
      backend: this.adapter.getBackendName(),
    };
  }

  async ensureSynced(): Promise<void> {
    if (this.synced && this.chunks.length > 0) return;
    if (!this.syncPromise) {
      this.syncPromise = this.syncDocuments(this.activeDocuments)
        .then(() => undefined)
        .finally(() => {
          this.syncPromise = null;
        });
    }
    await this.syncPromise;
  }

  /**
   * Performs genuine hybrid retrieval:
   * - Semantic cosine similarity via Gemini embeddings
   * - Lexical exact/synonym/tag relevance scoring
   * - Configurable minimum relevance threshold (never pads irrelevant chunks)
   */
  async hybridSearch(
    query: string,
    options: HybridRetrievalOptions = {}
  ): Promise<{
    results: RetrievedChunkResult[];
    semanticUsed: boolean;
  }> {
    await this.ensureSynced();

    const cleanQuery = query.trim();
    if (!cleanQuery || this.chunks.length === 0) {
      return { results: [], semanticUsed: false };
    }

    const topK = options.topK ?? 4;
    const minHybridScore = options.minHybridScore ?? 0.45;
    const minSemanticScore = options.minSemanticScore ?? 0.56;

    const queryTokens = tokenize(cleanQuery);
    const expandedTokens = expandQueryTokens(queryTokens);

    const [queryVector] = await this.embedFn([cleanQuery]);
    const semanticUsed = Array.isArray(queryVector) && queryVector.length > 0;

    const scored: RetrievedChunkResult[] = [];
    for (const chunk of this.chunks) {
      if (options.categoryFilter && chunk.category !== options.categoryFilter) {
        continue;
      }

      const rawSemantic = semanticUsed ? cosineSimilarity(queryVector, chunk.embedding) : 0;
      const semanticScore = Math.max(0, Math.round(rawSemantic * 1000) / 1000);
      const lexicalScore = computeLexicalScore(cleanQuery, expandedTokens, chunk);

      // Weighted hybrid ranking
      const hybridScore = semanticUsed
        ? Math.round((semanticScore * 0.68 + lexicalScore * 0.32) * 1000) / 1000
        : lexicalScore;

      // Strict relevance gate: prevents returning off-topic chunks just to fill topK.
      // Requires either strong semantic + lexical agreement OR very high semantic similarity.
      const passesRelevanceGate = semanticUsed
        ? (hybridScore >= minHybridScore && (semanticScore >= minSemanticScore || lexicalScore >= 0.25)) ||
          (semanticScore >= 0.72 && lexicalScore >= 0.05)
        : lexicalScore >= 0.4;

      if (passesRelevanceGate) {
        scored.push({
          chunk,
          semanticScore,
          lexicalScore,
          hybridScore,
        });
      }
    }

    scored.sort((a, b) => b.hybridScore - a.hybridScore);
    return {
      results: scored.slice(0, topK),
      semanticUsed,
    };
  }
}

export function createDefaultVectorStoreAdapter(): VectorStoreAdapter {
  const preferDisk = process.env.RAG_VECTOR_STORE === 'disk';
  if (!preferDisk && getFirebaseAdminFirestore()) {
    return new FirestoreVectorStoreAdapter();
  }
  return new BoundedDiskVectorStoreAdapter();
}

let sharedVectorIndex: FitnessVectorIndex | null = null;

export function getSharedFitnessVectorIndex(): FitnessVectorIndex {
  if (!sharedVectorIndex) {
    sharedVectorIndex = new FitnessVectorIndex();
  }
  return sharedVectorIndex;
}
