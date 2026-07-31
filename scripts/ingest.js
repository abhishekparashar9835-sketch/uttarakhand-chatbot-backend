/**
 * Ingestion Script — run ONCE to populate Pinecone with the knowledge base.
 *
 * Usage:
 *   node scripts/ingest.js
 *
 * Prerequisites:
 *   1. Make sure GROQ_API_KEY and PINECONE_API_KEY are configured in .env
 *   2. Create a Pinecone index with: Dimensions=768, Metric=cosine
 *   3. npm install (from the server/ directory)
 */

import 'dotenv/config'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { pipeline } from '@xenova/transformers'
import { Pinecone } from '@pinecone-database/pinecone'

// Resolve paths
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Init Pinecone
const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
})

// Select index
const index = pc.index('your-index-name')

// Load your knowledge base file
const filePath = join(__dirname, '../data/knowledge.json')
const rawData = readFileSync(filePath, 'utf-8')
const docs = JSON.parse(rawData)

// Create embedding pipeline
const embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')

// Ingest docs
for (const doc of docs) {
  const embedding = await embedder(doc.text, { pooling: 'mean', normalize: true })
  await index.upsert([
    {
      id: doc.id,
      values: embedding.data,
      metadata: { source: doc.source },
    },
  ])
}

console.log('✅ Ingestion complete!')
