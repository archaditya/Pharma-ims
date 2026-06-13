#!/usr/bin/env node
/**
 * scripts/migrate.js
 * Run once to create all tables. Safe to re-run (uses alter:true in dev).
 */

const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '../.env') })

const { sequelize, testConnection } = require('../src/main/config/database')
require('../src/main/config/models') // load all models

;(async () => {
  console.log('🔄 Running database migration...')
  await testConnection()

  // force: false = don't drop existing tables
  // alter: true  = add missing columns (safe for existing data)
  await sequelize.sync({ alter: true })

  console.log('✅ Migration complete! All tables are up to date.')
  console.log(`📁 Database file: ${sequelize.options.storage}`)
  process.exit(0)
})().catch(err => {
  console.error('❌ Migration failed:', err.message)
  process.exit(1)
})
