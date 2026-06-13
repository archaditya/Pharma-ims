/**
 * Sync API Routes
 *
 * These routes let the frontend:
 * 1. Check sync status (pending changes, online/offline, last sync time)
 * 2. Manually trigger a sync
 * 3. Configure the cloud server URL
 * 4. View/resolve sync conflicts
 * 5. Receive sync data FROM other devices (cloud server push-to-device)
 */

const { Router } = require('express')
const { authenticate, authorize } = require('../middleware/auth')
const { asyncHandler } = require('../middleware/errorHandler')
const { SyncLog, SyncConfig, sequelize, SYNCABLE_MODELS, disableSyncLogging, enableSyncLogging } = require('../config/models')
const { Op } = require('sequelize')
const syncEngine = require('../utils/syncEngine')

const router = Router()
router.use(authenticate)

// ─── GET /api/sync/status — Current sync status ────────────────────────────
router.get('/status', asyncHandler(async (req, res) => {
  const status = await syncEngine.getSyncStatus()
  res.json({ data: status })
}))

// ─── POST /api/sync/trigger — Manually trigger sync ────────────────────────
router.post('/trigger', authorize('admin', 'manager'), asyncHandler(async (req, res) => {
  const result = await syncEngine.syncNow()
  res.json({ data: result, message: `Sync ${result.status}` })
}))

// ─── GET /api/sync/pending — List pending changes ──────────────────────────
router.get('/pending', asyncHandler(async (req, res) => {
  const { limit = 50, status = 'pending' } = req.query
  const logs = await SyncLog.findAll({
    where: { sync_status: status },
    order: [['created_at', 'DESC']],
    limit: parseInt(limit),
  })
  const count = await SyncLog.count({ where: { sync_status: status } })
  res.json({ data: logs, total: count })
}))

// ─── PUT /api/sync/config — Update cloud server config ─────────────────────
router.put('/config', authorize('admin'), asyncHandler(async (req, res) => {
  const { cloud_server_url, sync_interval_ms } = req.body

  if (cloud_server_url !== undefined) {
    const result = await syncEngine.updateCloudServer(cloud_server_url)
    return res.json({ data: result, message: cloud_server_url ? 'Cloud server configured' : 'Cloud sync disabled' })
  }

  if (sync_interval_ms) {
    await syncEngine.setConfig('sync_interval_ms', sync_interval_ms.toString())
    return res.json({ message: `Sync interval updated to ${sync_interval_ms}ms` })
  }

  res.status(400).json({ error: 'No config provided' })
}))

// ─── GET /api/sync/config — Get current sync config ────────────────────────
router.get('/config', authorize('admin'), asyncHandler(async (req, res) => {
  const configs = await SyncConfig.findAll()
  const configMap = {}
  for (const c of configs) configMap[c.key] = c.value
  res.json({ data: configMap })
}))

// ─── POST /api/sync/resolve — Resolve a conflict ───────────────────────────
router.post('/resolve/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const { resolution } = req.body // 'keep_local' | 'keep_remote' | 'dismiss'
  const log = await SyncLog.findByPk(req.params.id)
  if (!log) return res.status(404).json({ error: 'Sync log not found' })

  if (resolution === 'keep_local') {
    // Re-queue for push
    await log.update({ sync_status: 'pending', sync_error: null, retry_count: 0 })
  } else if (resolution === 'keep_remote' || resolution === 'dismiss') {
    // Mark as resolved
    await log.update({ sync_status: 'synced', synced_at: new Date() })
  }

  res.json({ message: 'Conflict resolved' })
}))

// ─── DELETE /api/sync/log — Clear synced logs (cleanup) ─────────────────────
router.delete('/log', authorize('admin'), asyncHandler(async (req, res) => {
  const deleted = await SyncLog.destroy({
    where: { sync_status: 'synced' },
    force: true,
  })
  res.json({ message: `Cleared ${deleted} synced log entries` })
}))

// ─── POST /api/sync/push — Receive data FROM other devices ─────────────────
// This endpoint is used when THIS device acts as the cloud server
// and another device pushes its changes here
router.post('/push', asyncHandler(async (req, res) => {
  const { device_id, changes } = req.body
  if (!changes || !Array.isArray(changes)) {
    return res.status(400).json({ error: 'Missing changes array' })
  }

  const results = []
  disableSyncLogging() // Don't re-log incoming data

  try {
    for (const change of changes) {
      try {
        const { table_name, record_id, action, data, sync_log_id } = change
        const Model = Object.values(SYNCABLE_MODELS).find(
          m => m.getTableName() === table_name
        )
        if (!Model) {
          results.push({ sync_log_id, status: 'error', message: `Unknown table: ${table_name}` })
          continue
        }

        await applyIncomingChange(Model, record_id, action, data)
        results.push({ sync_log_id, status: 'ok' })
      } catch (err) {
        results.push({ sync_log_id: change.sync_log_id, status: 'error', message: err.message })
      }
    }
  } finally {
    enableSyncLogging()
  }

  res.json({ results })
}))

// ─── GET /api/sync/pull — Send changes TO other devices ─────────────────────
// This endpoint is used when THIS device acts as the cloud server
// and another device pulls changes from here
router.get('/pull', asyncHandler(async (req, res) => {
  const { device_id, since } = req.query
  if (!since) return res.status(400).json({ error: 'Missing since parameter' })

  const changes = await SyncLog.findAll({
    where: {
      created_at: { [Op.gt]: new Date(since) },
      sync_status: 'synced', // Only send already-synced data to other devices
    },
    order: [['created_at', 'ASC']],
    limit: 1000,
  })

  res.json({
    changes: changes.map(c => ({
      table_name: c.table_name,
      record_id: c.record_id,
      action: c.action,
      data: c.data ? JSON.parse(c.data) : null,
      timestamp: c.createdAt.toISOString(),
    })),
    count: changes.length,
  })
}))

// ─── GET /api/sync/connectivity — Check internet connectivity ───────────────
router.get('/connectivity', asyncHandler(async (req, res) => {
  const online = await syncEngine.checkConnectivity()
  res.json({ online })
}))

// ─── Helper: Apply incoming change ──────────────────────────────────────────
async function applyIncomingChange(Model, recordId, action, data) {
  switch (action) {
    case 'create': {
      const existing = await Model.findByPk(recordId, { paranoid: false })
      if (existing) {
        await existing.update(data, { _fromSync: true })
      } else {
        await Model.create({ ...data, id: recordId }, { _fromSync: true })
      }
      break
    }
    case 'update': {
      const record = await Model.findByPk(recordId, { paranoid: false })
      if (record) {
        await record.update(data, { _fromSync: true })
      } else {
        await Model.create({ ...data, id: recordId }, { _fromSync: true })
      }
      break
    }
    case 'delete': {
      const record = await Model.findByPk(recordId)
      if (record) await record.destroy({ _fromSync: true })
      break
    }
  }
}

module.exports = router
