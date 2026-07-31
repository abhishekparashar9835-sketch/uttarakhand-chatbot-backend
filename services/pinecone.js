import { Pinecone } from '@pinecone-database/pinecone'

// Singleton — re-use across requests
let pineconeIndex = null

/**
 * Returns a ready-to-query Pinecone index handle.
 * Lazily initialises on first call.
 */
export async function getPineconeIndex() {
  if (pineconeIndex) return pineconeIndex

  if (!process.env.PINECONE_API_KEY) {
    throw new Error('PINECONE_API_KEY is not set in environment variables')
  }
  if (!process.env.PINECONE_INDEX_NAME) {
    throw new Error('PINECONE_INDEX_NAME is not set in environment variables')
  }

  const client = new Pinecone({ apiKey: process.env.PINECONE_API_KEY })
  pineconeIndex = client.index(process.env.PINECONE_INDEX_NAME)

  console.log(`📌 Pinecone connected → index: "${process.env.PINECONE_INDEX_NAME}"`)
  return pineconeIndex
}

/**
 * Query Pinecone for the top-K most similar vectors.
 *
 * @param {number[]} embedding  - 768-dim query vector from Gemini
 * @param {number}   topK       - how many results to retrieve (default 5)
 * @returns {Array<{ text: string, topic: string, score: number }>}
 */
export async function querySimilar(embedding, topK = 5) {
  const index = await getPineconeIndex()

  const result = await index.query({
    vector: embedding,
    topK,
    includeMetadata: true,
  })

  return (result.matches || []).map((match) => ({
    text: match.metadata?.text || '',
    topic: match.metadata?.topic || 'General',
    score: match.score || 0,
  }))
}

/**
 * Upsert a batch of vectors into Pinecone.
 * Used exclusively by the ingest script.
 *
 * @param {Array<{ id, values, metadata }>} vectors
 */
export async function upsertVectors(vectors) {
  const index = await getPineconeIndex()
  // Pinecone recommends batches of 100
  const batchSize = 100
  for (let i = 0; i < vectors.length; i += batchSize) {
    const batch = vectors.slice(i, i + batchSize)
    await index.upsert(batch)
    console.log(`  📤 Upserted ${i + batch.length}/${vectors.length} vectors`)
  }
}