const { Sequelize } = require('sequelize')
const path = require('path')
const fs = require('fs')
require('dotenv').config({ path: path.join(__dirname, '../../../.env') })

// ─── Determine database file path ─────────────────────────────────────────────
// In production (Electron), use the app's userData directory so the DB persists
// across updates. In development, use a local file in the project root.
const getDbPath = () => {
  if (process.env.DB_PATH) return process.env.DB_PATH

  // Default: store in project root during development
  const dbDir = path.join(__dirname, '../../../data')
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })
  return path.join(dbDir, 'pharma_ims.sqlite')
}

const dbPath = getDbPath()

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  define: {
    underscored: true,        // snake_case columns
    timestamps: true,         // created_at / updated_at
    paranoid: true,           // soft deletes (deleted_at)
  },
  // Enable WAL mode for better concurrent read performance (great for 300K+ rows)
  dialectOptions: {
    // WAL mode is set via pragma after connection
  },
})

// ─── Enable WAL mode & optimizations for large datasets ───────────────────────
const configureDb = async () => {
  // WAL = Write-Ahead Logging: allows reads while writing (much faster for 300K rows)
  await sequelize.query('PRAGMA journal_mode = WAL;')
  // Increase cache size (default is 2MB, bump to ~64MB for 300K rows)
  await sequelize.query('PRAGMA cache_size = -64000;')
  // Synchronous NORMAL: good balance of safety + speed
  await sequelize.query('PRAGMA synchronous = NORMAL;')
  // Allow memory-mapped I/O for faster reads
  await sequelize.query('PRAGMA mmap_size = 268435456;')
  // Foreign keys support (off by default in SQLite)
  await sequelize.query('PRAGMA foreign_keys = ON;')
}

const testConnection = async () => {
  try {
    await sequelize.authenticate()
    await configureDb()
    console.log(`[DB] SQLite connection established: ${dbPath}`)
  } catch (err) {
    console.error('[DB] Unable to connect to SQLite:', err.message)
    process.exit(1)
  }
}

module.exports = { sequelize, testConnection, getDbPath }
