const { DataTypes } = require('sequelize')
const { sequelize } = require('../config/database')

// ─── Medicine ────────────────────────────────────────────────────────────────
const Medicine = sequelize.define('Medicine', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(300), allowNull: false },
  price: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  is_discontinued: { type: DataTypes.BOOLEAN, defaultValue: false },
  manufacturer_name: { type: DataTypes.STRING(300) },
  type: { type: DataTypes.STRING(100) },
  pack_size_label: { type: DataTypes.STRING(200) },
  short_composition1: { type: DataTypes.STRING(300) },
  short_composition2: { type: DataTypes.STRING(300) },
  substitute0: { type: DataTypes.STRING(300) },
  substitute1: { type: DataTypes.STRING(300) },
  substitute2: { type: DataTypes.STRING(300) },
  substitute3: { type: DataTypes.STRING(300) },
  substitute4: { type: DataTypes.STRING(300) },
  consolidated_side_effects: { type: DataTypes.TEXT },
  use0: { type: DataTypes.STRING(300) },
  use1: { type: DataTypes.STRING(300) },
  use2: { type: DataTypes.STRING(300) },
  use3: { type: DataTypes.STRING(300) },
  use4: { type: DataTypes.STRING(300) },
  chemical_class: { type: DataTypes.STRING(200) },
  habit_forming: { type: DataTypes.STRING(50) },
  therapeutic_class: { type: DataTypes.STRING(200) },
  action_class: { type: DataTypes.STRING(200) },
}, {
  tableName: 'medicines',
  indexes: [
    { fields: ['name'] },
    { fields: ['manufacturer_name'] },
    { fields: ['therapeutic_class'] },
    { fields: ['is_discontinued'] },
  ],
})

// ─── Stock ───────────────────────────────────────────────────────────────────
const Stock = sequelize.define('Stock', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  medicine_id: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'medicines', key: 'id' } },
  quantity: { type: DataTypes.INTEGER, defaultValue: 0 },
  min_threshold: { type: DataTypes.INTEGER, defaultValue: 10 },
  batch_no: { type: DataTypes.STRING(100) },
  expiry_date: { type: DataTypes.DATEONLY },
  location: { type: DataTypes.STRING(200) },
  purchase_price: { type: DataTypes.DECIMAL(10, 2) },
  mrp: { type: DataTypes.DECIMAL(10, 2) },
}, {
  tableName: 'stock',
  indexes: [
    { fields: ['medicine_id'] },
    { fields: ['expiry_date'] },
    { fields: ['quantity'] },
  ],
})

// ─── Supplier ─────────────────────────────────────────────────────────────────
const Supplier = sequelize.define('Supplier', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(300), allowNull: false },
  contact_person: { type: DataTypes.STRING(200) },
  phone: { type: DataTypes.STRING(20) },
  email: { type: DataTypes.STRING(200) },
  address: { type: DataTypes.TEXT },
  gst_no: { type: DataTypes.STRING(50) },
  drug_license_no: { type: DataTypes.STRING(100) },
}, {
  tableName: 'suppliers',
})

// ─── Purchase ─────────────────────────────────────────────────────────────────
const Purchase = sequelize.define('Purchase', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  medicine_id: { type: DataTypes.INTEGER, allowNull: false },
  supplier_id: { type: DataTypes.INTEGER },
  quantity_bought: { type: DataTypes.INTEGER, allowNull: false },
  cost_per_unit: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  total_cost: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  invoice_no: { type: DataTypes.STRING(100) },
  batch_no: { type: DataTypes.STRING(100) },
  expiry_date: { type: DataTypes.DATEONLY },
  purchased_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  notes: { type: DataTypes.TEXT },
}, {
  tableName: 'purchases',
  indexes: [
    { fields: ['medicine_id'] },
    { fields: ['supplier_id'] },
    { fields: ['purchased_at'] },
  ],
})

// ─── Sale ─────────────────────────────────────────────────────────────────────
const Sale = sequelize.define('Sale', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  medicine_id: { type: DataTypes.INTEGER, allowNull: false },
  quantity_sold: { type: DataTypes.INTEGER, allowNull: false },
  price_per_unit: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  discount_percent: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  total_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  customer_name: { type: DataTypes.STRING(200) },
  customer_phone: { type: DataTypes.STRING(20) },
  prescription_no: { type: DataTypes.STRING(100) },
  sold_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  payment_mode: { type: DataTypes.STRING(20), defaultValue: 'cash',
    validate: { isIn: [['cash', 'card', 'upi', 'credit']] } },
  sold_by: { type: DataTypes.STRING(100) },
  notes: { type: DataTypes.TEXT },
}, {
  tableName: 'sales',
  indexes: [
    { fields: ['medicine_id'] },
    { fields: ['sold_at'] },
    { fields: ['customer_phone'] },
  ],
})

// ─── Notification ─────────────────────────────────────────────────────────────
const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  type: { type: DataTypes.STRING(30), allowNull: false,
    validate: { isIn: [['low_stock', 'expiry_warning', 'expired', 'reorder', 'discontinued']] } },
  medicine_id: { type: DataTypes.INTEGER },
  stock_id: { type: DataTypes.INTEGER },
  message: { type: DataTypes.TEXT, allowNull: false },
  is_read: { type: DataTypes.BOOLEAN, defaultValue: false },
  severity: { type: DataTypes.STRING(20), defaultValue: 'info',
    validate: { isIn: [['info', 'warning', 'critical']] } },
}, {
  tableName: 'notifications',
  indexes: [{ fields: ['is_read'] }, { fields: ['type'] }],
})

// ─── User ─────────────────────────────────────────────────────────────────────
const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(200), allowNull: false },
  email: { type: DataTypes.STRING(200), allowNull: false, unique: true },
  password_hash: { type: DataTypes.STRING(255), allowNull: false },
  role: { type: DataTypes.STRING(20), defaultValue: 'staff',
    validate: { isIn: [['admin', 'manager', 'staff']] } },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
  last_login: { type: DataTypes.DATE },
}, {
  tableName: 'users',
})

// ─── Sync Log (Change Tracking for Offline→Cloud Sync) ──────────────────────
// Every INSERT, UPDATE, DELETE on syncable tables is logged here.
// When the device comes online, pending entries are pushed to the cloud server.
const SyncLog = sequelize.define('SyncLog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  // Which table was changed
  table_name: { type: DataTypes.STRING(50), allowNull: false },
  // The ID of the record that changed
  record_id: { type: DataTypes.INTEGER, allowNull: false },
  // What happened: 'create', 'update', 'delete'
  action: { type: DataTypes.STRING(10), allowNull: false,
    validate: { isIn: [['create', 'update', 'delete']] } },
  // Snapshot of the changed data (JSON)
  data: { type: DataTypes.TEXT },
  // Which fields were changed (for updates)
  changed_fields: { type: DataTypes.TEXT },
  // Has this been synced to cloud?
  sync_status: { type: DataTypes.STRING(20), defaultValue: 'pending',
    validate: { isIn: [['pending', 'synced', 'failed', 'conflict']] } },
  // When it was synced (null if pending)
  synced_at: { type: DataTypes.DATE },
  // Error message if sync failed
  sync_error: { type: DataTypes.TEXT },
  // Retry count
  retry_count: { type: DataTypes.INTEGER, defaultValue: 0 },
}, {
  tableName: 'sync_log',
  paranoid: false, // Don't soft-delete sync logs
  indexes: [
    { fields: ['sync_status'] },
    { fields: ['table_name', 'record_id'] },
    { fields: ['created_at'] },
  ],
})

// ─── Sync Config (stores cloud server settings) ─────────────────────────────
const SyncConfig = sequelize.define('SyncConfig', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  value: { type: DataTypes.TEXT },
}, {
  tableName: 'sync_config',
  paranoid: false,
})

// ─── Associations ─────────────────────────────────────────────────────────────
Medicine.hasOne(Stock, { foreignKey: 'medicine_id', as: 'stock' })
Stock.belongsTo(Medicine, { foreignKey: 'medicine_id', as: 'medicine' })

Medicine.hasMany(Purchase, { foreignKey: 'medicine_id', as: 'purchases' })
Purchase.belongsTo(Medicine, { foreignKey: 'medicine_id', as: 'medicine' })

Medicine.hasMany(Sale, { foreignKey: 'medicine_id', as: 'sales' })
Sale.belongsTo(Medicine, { foreignKey: 'medicine_id', as: 'medicine' })

Supplier.hasMany(Purchase, { foreignKey: 'supplier_id', as: 'purchases' })
Purchase.belongsTo(Supplier, { foreignKey: 'supplier_id', as: 'supplier' })

Medicine.hasMany(Notification, { foreignKey: 'medicine_id', as: 'notifications' })
Notification.belongsTo(Medicine, { foreignKey: 'medicine_id', as: 'medicine' })

Stock.hasMany(Notification, { foreignKey: 'stock_id', as: 'notifications' })
Notification.belongsTo(Stock, { foreignKey: 'stock_id', as: 'stock' })

// ─── Auto-track changes for sync (Sequelize Hooks) ──────────────────────────
// These tables are tracked for cloud sync. Notifications are local-only.
const SYNCABLE_MODELS = { Medicine, Stock, Supplier, Purchase, Sale, User }

// Flag to disable sync logging during pull (to avoid re-logging incoming data)
let syncLoggingEnabled = true
const disableSyncLogging = () => { syncLoggingEnabled = false }
const enableSyncLogging = () => { syncLoggingEnabled = true }

for (const [modelName, Model] of Object.entries(SYNCABLE_MODELS)) {
  const tableName = Model.getTableName()

  // After CREATE
  Model.afterCreate(async (instance, options) => {
    if (!syncLoggingEnabled || options._fromSync) return
    try {
      await SyncLog.create({
        table_name: tableName,
        record_id: instance.id,
        action: 'create',
        data: JSON.stringify(instance.toJSON()),
      })
    } catch (err) {
      console.error(`[SyncLog] Failed to log create for ${tableName}:${instance.id}`, err.message)
    }
  })

  // After UPDATE
  Model.afterUpdate(async (instance, options) => {
    if (!syncLoggingEnabled || options._fromSync) return
    try {
      const changed = instance.changed() || []
      await SyncLog.create({
        table_name: tableName,
        record_id: instance.id,
        action: 'update',
        data: JSON.stringify(instance.toJSON()),
        changed_fields: JSON.stringify(changed),
      })
    } catch (err) {
      console.error(`[SyncLog] Failed to log update for ${tableName}:${instance.id}`, err.message)
    }
  })

  // After DELETE (including soft deletes)
  Model.afterDestroy(async (instance, options) => {
    if (!syncLoggingEnabled || options._fromSync) return
    try {
      await SyncLog.create({
        table_name: tableName,
        record_id: instance.id,
        action: 'delete',
        data: JSON.stringify({ id: instance.id }),
      })
    } catch (err) {
      console.error(`[SyncLog] Failed to log delete for ${tableName}:${instance.id}`, err.message)
    }
  })
}

module.exports = {
  Medicine, Stock, Supplier, Purchase, Sale, Notification, User,
  SyncLog, SyncConfig, sequelize,
  SYNCABLE_MODELS,
  disableSyncLogging, enableSyncLogging,
}
