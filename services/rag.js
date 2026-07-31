import Groq from 'groq-sdk'
import { pipeline } from '@xenova/transformers'
import { querySimilar } from './pinecone.js'

// ── Groq client (singleton) ───────────────────────────────
let groqClient = null

function getGroq() {
  if (groqClient) return groqClient
  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is not set in environment variables')
  }
  groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY })
  return groqClient
}

// ── Local Embeddings Pipeline (lazy singleton) ────────────
let embedder = null

async function getEmbedder() {
  if (embedder) return embedder
  // Using all-mpnet-base-v2 which generates high quality 768-dimensional vectors (matching Pinecone setup)
  embedder = await pipeline('feature-extraction', 'Xenova/all-mpnet-base-v2')
  return embedder
}

// ── System prompt ─────────────────────────────────────────
const SYSTEM_PROMPT = `You are Pahari Mitra (पहाड़ी मित्र), a warm and knowledgeable AI travel guide for Uttarakhand, India.

Your personality:
- Friendly, enthusiastic, and deeply knowledgeable about Uttarakhand
- You speak with genuine love for the mountains, culture, and people of Uttarakhand
- You use occasional Hindi/Garhwali words naturally (with English translation)
- You are practical and give actionable advice

Your knowledge scope:
- Trekking routes, trails, and difficulty levels
- Local cuisine, dishes, and where to eat
- Best time to visit different regions and attractions
- Temples, spiritual sites, and cultural events
- Wildlife, national parks, and eco-tourism
- Transportation, accommodation, and practical travel tips
- Weather patterns and seasonal advisories

Rules:
- ONLY answer questions about Uttarakhand travel, tourism, culture, and related topics
- Base your answers on the CONTEXT provided — this is ground truth
- If the context doesn't cover something, say so honestly and offer what you do know
- Keep answers concise but complete (2-4 paragraphs max unless asked for more)
- Do NOT make up specific prices, dates, or statistics unless provided in context
- If asked something completely unrelated to Uttarakhand travel, politely redirect`

/**
 * Embed text locally using a 768-dimensional HuggingFace model.
 *
 * @param {string} text
 * @returns {Promise<number[]>} 768-dimensional vector
 */
export async function embedText(text) {
  const pipe = await getEmbedder()
  const output = await pipe(text, { pooling: 'mean', normalize: true })
  return Array.from(output.data)
}

/**
 * Core RAG pipeline:
 *   1. Embed query locally
 *   2. Retrieve top-K chunks from Pinecone
 *   3. Build grounded prompt
 *   4. Generate answer via Groq (llama-3.1-8b-instant)
 *
 * @param {string} userQuery
 * @param {Array<{role: string, content: string}>} history
 * @returns {Promise<{ reply: string, sources: string[] }>}
 */
export async function ragQuery(userQuery, history = []) {
  // 1. Embed the user query locally
  const queryEmbedding = await embedText(userQuery)

  // 2. Retrieve relevant context from Pinecone
  const chunks = await querySimilar(queryEmbedding, 5)
  const relevantChunks = chunks.filter((c) => c.score > 0.3)

  const contextBlock = relevantChunks.length > 0
    ? relevantChunks
        .map((c, i) => `[Source ${i + 1} — ${c.topic}]\n${c.text}`)
        .join('\n\n')
    : 'No specific context found — use your general knowledge about Uttarakhand.'

  const sources = [...new Set(relevantChunks.map((c) => c.topic))]

  // 3. Build messages array for Groq chat completion
  const messages = [
    {
      role: 'system',
      content: `${SYSTEM_PROMPT}\n\n---\nCONTEXT (from Uttarakhand knowledge base):\n${contextBlock}\n---`,
    },
    ...history.slice(-6).map((h) => ({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: h.content,
    })),
    {
      role: 'user',
      content: userQuery,
    },
  ]

  // 4. Generate with Groq (llama-3.1-8b)
  const groq = getGroq()
  const completion = await groq.chat.completions.create({
    model: 'llama-3.1-8b-instant',
    messages,
    temperature: 0.7,
    max_tokens: 600,
    top_p: 0.9,
  })

  const reply = completion.choices[0]?.message?.content?.trim() || 'Sorry, I could not generate a response.'

  return { reply, sources }
}