import express from 'express'
import { ragQuery } from '../services/rag.js'

const router = express.Router()

/**
 * POST /api/chat
 * Body: { message: string, history?: Array<{role, content}> }
 * Returns: { reply: string, sources: string[] }
 */
router.post('/chat', async (req, res) => {
  try {
    const { message, history = [] } = req.body

    // Validate input
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'message field is required and must be a string' })
    }

    const trimmed = message.trim()
    if (trimmed.length === 0) {
      return res.status(400).json({ error: 'message cannot be empty' })
    }
    if (trimmed.length > 1000) {
      return res.status(400).json({ error: 'message too long (max 1000 chars)' })
    }

    console.log(`💬 [Chat] User: "${trimmed.slice(0, 80)}${trimmed.length > 80 ? '…' : ''}"`)

    // Run RAG pipeline
    const { reply, sources } = await ragQuery(trimmed, history)

    console.log(`🤖 [Chat] Bot replied (${reply.length} chars, ${sources.length} sources)`)

    return res.json({ reply, sources })
  } catch (error) {
    console.error('❌ [Chat route error]', error)
    return res.status(500).json({
      error: 'Failed to generate response. Please try again.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    })
  }
})

export default router