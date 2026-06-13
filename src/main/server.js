const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '../../.env') })

const { testConnection, sequelize, getDbPath } = require('./config/database')
const logger = require('./utils/logger')

// Route imports
const authRoutes = require('./routes/auth')
const medicineRoutes = require('./routes/medicines')
const stockRoutes = require('./routes/stock')
const saleRoutes = require('./routes/sales')
const purchaseRoutes = require('./routes/purchases')
const supplierRoutes = require('./routes/suppliers')
const notificationRoutes = require('./routes/notifications')
const reportRoutes = require('./routes/reports')
const uploadRoutes = require('./routes/upload')
const dashboardRoutes = require('./routes/dashboard')
const syncRoutes = require('./routes/sync')

const { errorHandler } = require('./middleware/errorHandler')
const { rateLimiter } = require('./middleware/rateLimiter')

const app = express()
const PORT = process.env.PORT || process.env.API_PORT || 5000

// ─── Security Middleware ───────────────────────────────────────────────────────
app.use(helmet())
app.use(cors({
  origin: process.env.NODE_ENV === 'development'
    ? ['http://localhost:5173', 'http://localhost:5000']
    : 'file://',
  credentials: true,
}))
app.use(rateLimiter)

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ extended: true, limit: '50mb' }))

// ─── Logging ──────────────────────────────────────────────────────────────────
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }))

// ─── Static: uploads ──────────────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, '../../uploads')))

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/medicines', medicineRoutes)
app.use('/api/stock', stockRoutes)
app.use('/api/sales', saleRoutes)
app.use('/api/purchases', purchaseRoutes)
app.use('/api/suppliers', supplierRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api/sync', syncRoutes)

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }))

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use('*', (req, res) => res.status(404).json({ error: 'Route not found' }))

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use(errorHandler)

// ─── Start ────────────────────────────────────────────────────────────────────
const start = async () => {
  await testConnection()
  // Sync models — creates tables if they don't exist
  // For schema changes, use: npm run db:migrate
  await sequelize.sync()
  logger.info('[DB] Models synced')

  const host = process.env.PORT ? '0.0.0.0' : '127.0.0.1'
  app.listen(PORT, host, () => {
    logger.info(`[API] Server running at http://${host}:${PORT}`)
    if (process.send) process.send('ready') // notify Electron
  })

  // Start cloud sync scheduler (runs in background)
  const syncEngine = require('./utils/syncEngine')
  syncEngine.startSyncScheduler().catch(err => {
    logger.warn('[Sync] Scheduler init failed (non-critical):', err.message)
  })
}

start().catch((err) => {
  logger.error('[API] Failed to start:', err)
  process.exit(1)
})

module.exports = app
