#!/usr/bin/env node
/**
 * scripts/seed.js
 * Creates default admin user. Run once after migration.
 */

const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '../.env') })
const bcrypt = require('bcryptjs')

const { sequelize, testConnection } = require('../src/main/config/database')
const { User, Supplier } = require('../src/main/config/models')

;(async () => {
  await testConnection()
  await sequelize.sync()

  // ── Default Admin User ───────────────────────────────────────────────────────
  const existingAdmin = await User.findOne({ where: { email: 'admin@pharmacy.com' } })
  if (!existingAdmin) {
    await User.create({
      name: 'Admin',
      email: 'admin@pharmacy.com',
      password_hash: await bcrypt.hash('admin123', 12),
      role: 'admin',
    })
    console.log('✅ Admin user created: admin@pharmacy.com / admin123')
  } else {
    console.log('ℹ️  Admin user already exists')
  }

  // ── Sample Supplier ───────────────────────────────────────────────────────────
  const existingSupplier = await Supplier.findOne({ where: { name: 'Default Pharma Distributor' } })
  if (!existingSupplier) {
    await Supplier.create({
      name: 'Default Pharma Distributor',
      contact_person: 'Rahul Sharma',
      phone: '9876543210',
      email: 'supplier@pharma.com',
      gst_no: '07AAACM0286L1ZT',
      drug_license_no: 'DL-20B-000000',
      address: '123 Medical Market, Mumbai, Maharashtra - 400001',
    })
    console.log('✅ Sample supplier created')
  }

  console.log('\n🎉 Seed complete! You can now login with:')
  console.log('   Email:    admin@pharmacy.com')
  console.log('   Password: admin123')
  console.log('\n⚠️  Change the password after first login!\n')
  process.exit(0)
})().catch(err => {
  console.error('❌ Seed failed:', err.message)
  process.exit(1)
})
