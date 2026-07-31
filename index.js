import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import chatRouter from './routes/chat.js'

const app = express()
const PORT = process.env.PORT || 3001

// ── Middleware ────────────────────────────────────────────
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:5174',
    'http://localhost:5173',
    'http://localhost:3000',
  ],
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type'],
}))

app.use(express.json({ limit: '2mb' }))

// ── Routes ────────────────────────────────────────────────
app.use('/api', chatRouter)

// ── Health check ──────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Uttarakhand Unlocked RAG Backend',
    timestamp: new Date().toISOString(),
  })
})

// ── 404 handler ───────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// ── Global error handler ──────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('❌ Unhandled error:', err)
  res.status(500).json({ error: 'Internal server error', details: err.message })
})

// ── Start ─────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🏔️  Uttarakhand Unlocked — RAG Server`)
  console.log(`✅  Running at http://localhost:${PORT}`)
  console.log(`🔗  Health: http://localhost:${PORT}/health`)
  console.log(`💬  Chat:   POST http://localhost:${PORT}/api/chat\n`)
})