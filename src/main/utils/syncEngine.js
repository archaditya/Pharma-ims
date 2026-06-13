/**
 * SyncEngine — Offline-first cloud sync for Pharma IMS
 *
 * How it works:
 * 1. All data operations happen on the local SQLite database (always works offline)
 * 2. Every change (INSERT/UPDATE/DELETE) is automatically logged to the sync_log table
 * 3. When the device detects internet connectivity, the SyncEngine:
 *    a) PUSHES all pending local changes to the cloud server
 *    b) PULLS any new changes FROM the cloud server
 *    c) Marks synced entries in the sync_log
 * 4. Conflict resolution: Last-Write-Wins based on timestamps
 *
 * The cloud server URL is configured via:
 *   - Settings page in the UI → saved to sync_config table
 *   - Or SYNC_SERVER_URL environment variable
 */

const axios = require('axios')
const { Op } = require('sequelize')
const {
  SyncLog, SyncConfig, sequelize,
  SYNCABLE_MODELS,
  disableSyncLogging, enableSyncLogging,
} = require('../config/models')
const logger = require('./logger')

// ─── State ───────────────────────────────────────────────────────────────────
let isOnline = false
let isSyncing = false
let syncInterval = null
let cloudServerUrl = null
let deviceId = null

// ─── Internet connectivity check ─────────────────────────────────────────────
const checkConnectivity = async () => {
  try {
    // Try to reach the configured cloud server
    if (cloudServerUrl) {
      await axios.get(`${cloudServerUrl}/health`, { timeout: 5000 })
      isOnline = true
      return true
    }
    // If no cloud server configured, try a generic internet check
    await axios.get('https://dns.google/resolve?name=google.com', { timeout: 5000 })
    isOnline = true
    return true
  } catch {
    isOnline = false
    return false
  }
}

// ─── Get/set sync config from DB ─────────────────────────────────────────────
const getConfig = async (key, defaultValue = null) => {
  const row = await SyncConfig.findOne({ where: { key } })
  return row ? row.value : defaultValue
}

const setConfig = async (key, value) => {
  const [row, created] = await SyncConfig.findOrCreate({
    where: { key },
    defaults: { value },
  })
  if (!created) await row.update({ value })
}

// ─── Generate device ID (unique per installation) ────────────────────────────
const getDeviceId = async () => {
  if (deviceId) return deviceId
  let id = await getConfig('device_id')
  if (!id) {
    id = `device_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    await setConfig('device_id', id)
  }
  deviceId = id
  return id
}

// ─── PUSH: Send local changes to cloud ──────────────────────────────────────
const pushChanges = async () => {
  if (!cloudServerUrl) return { pushed: 0, errors: 0 }

  const pendingLogs = await SyncLog.findAll({
    where: { sync_status: { [Op.in]: ['pending', 'failed'] }, retry_count: { [Op.lt]: 5 } },
    order: [['created_at', 'ASC']],
    limit: 500, // Process in batches
  })

  if (pendingLogs.length === 0) return { pushed: 0, errors: 0 }

  const currentDeviceId = await getDeviceId()
  let pushed = 0
  let errors = 0

  // Group changes by table for batch efficiency
  const batch = pendingLogs.map(log => ({
    id: log.id,
    table_name: log.table_name,
    record_id: log.record_id,
    action: log.action,
    data: log.data ? JSON.parse(log.data) : null,
    changed_fields: log.changed_fields ? JSON.parse(log.changed_fields) : null,
    timestamp: log.createdAt.toISOString(),
    device_id: currentDeviceId,
  }))

  try {
    const response = await axios.post(`${cloudServerUrl}/api/sync/push`, {
      device_id: currentDeviceId,
      changes: batch,
    }, {
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
    })

    // Mark successfully synced entries
    const results = response.data.results || []
    for (const result of results) {
      const log = pendingLogs.find(l => l.id === result.sync_log_id)
      if (!log) continue

      if (result.status === 'ok') {
        await log.update({ sync_status: 'synced', synced_at: new Date() })
        pushed++
      } else if (result.status === 'conflict') {
        await log.update({
          sync_status: 'conflict',
          sync_error: result.message || 'Conflict detected',
        })
        errors++
      } else {
        await log.update({
          sync_status: 'failed',
          sync_error: result.message || 'Unknown error',
          retry_count: log.retry_count + 1,
        })
        errors++
      }
    }
  } catch (err) {
    logger.error('[Sync] Push failed:', err.message)
    // Mark all as failed with retry
    for (const log of pendingLogs) {
      await log.update({
        sync_status: 'failed',
        sync_error: err.message,
        retry_count: log.retry_count + 1,
      })
    }
    errors = pendingLogs.length
  }

  return { pushed, errors }
}

// ─── PULL: Get changes from cloud server ─────────────────────────────────────
const pullChanges = async () => {
  if (!cloudServerUrl) return { pulled: 0, errors: 0 }

  const currentDeviceId = await getDeviceId()
  const lastPullTimestamp = await getConfig('last_pull_timestamp', '1970-01-01T00:00:00.000Z')

  let pulled = 0
  let errors = 0

  try {
    const response = await axios.get(`${cloudServerUrl}/api/sync/pull`, {
      params: {
        device_id: currentDeviceId,
        since: lastPullTimestamp,
      },
      timeout: 30000,
    })

    const changes = response.data.changes || []
    if (changes.length === 0) return { pulled: 0, errors: 0 }

    // Disable sync logging while applying remote changes
    // (we don't want to re-log incoming data as "pending")
    disableSyncLogging()

    try {
      for (const change of changes) {
        try {
          await applyRemoteChange(change)
          pulled++
        } catch (err) {
          logger.error(`[Sync] Failed to apply change: ${change.table_name}:${change.record_id}`, err.message)
          errors++
        }
      }

      // Update last pull timestamp
      const latestTimestamp = changes[changes.length - 1]?.timestamp
      if (latestTimestamp) {
        await setConfig('last_pull_timestamp', latestTimestamp)
      }
    } finally {
      enableSyncLogging()
    }
  } catch (err) {
    logger.error('[Sync] Pull failed:', err.message)
  }

  return { pulled, errors }
}

// ─── Apply a single remote change to local DB ──────────────────────────────
const applyRemoteChange = async (change) => {
  const { table_name, record_id, action, data } = change
  const Model = Object.values(SYNCABLE_MODELS).find(
    m => m.getTableName() === table_name
  )
  if (!Model) throw new Error(`Unknown table: ${table_name}`)

  switch (action) {
    case 'create': {
      const existing = await Model.findByPk(record_id, { paranoid: false })
      if (existing) {
        // Record already exists — update instead
        await existing.update(data, { _fromSync: true })
      } else {
        await Model.create({ ...data, id: record_id }, { _fromSync: true })
      }
      break
    }
    case 'update': {
      const record = await Model.findByPk(record_id, { paranoid: false })
      if (record) {
        await record.update(data, { _fromSync: true })
      } else {
        // Record doesn't exist locally — create it
        await Model.create({ ...data, id: record_id }, { _fromSync: true })
      }
      break
    }
    case 'delete': {
      const record = await Model.findByPk(record_id)
      if (record) {
        await record.destroy({ _fromSync: true })
      }
      break
    }
  }
}

// ─── Full sync cycle ─────────────────────────────────────────────────────────
const syncNow = async () => {
  if (isSyncing) {
    logger.info('[Sync] Sync already in progress, skipping...')
    return { status: 'already_syncing' }
  }

  isSyncing = true
  const startTime = Date.now()

  try {
    // 1. Check connectivity
    const online = await checkConnectivity()
    if (!online) {
      return { status: 'offline', message: 'No internet connection or cloud server unreachable' }
    }

    // 2. Push local changes first
    const pushResult = await pushChanges()

    // 3. Pull remote changes
    const pullResult = await pullChanges()

    const duration = Date.now() - startTime
    const result = {
      status: 'ok',
      pushed: pushResult.pushed,
      push_errors: pushResult.errors,
      pulled: pullResult.pulled,
      pull_errors: pullResult.errors,
      duration_ms: duration,
      timestamp: new Date().toISOString(),
    }

    logger.info(`[Sync] Complete: pushed ${result.pushed}, pulled ${result.pulled} in ${duration}ms`)
    await setConfig('last_sync_timestamp', result.timestamp)
    await setConfig('last_sync_result', JSON.stringify(result))

    return result
  } catch (err) {
    logger.error('[Sync] Sync cycle failed:', err)
    return { status: 'error', message: err.message }
  } finally {
    isSyncing = false
  }
}

// ─── Get sync status ─────────────────────────────────────────────────────────
const getSyncStatus = async () => {
  const pendingCount = await SyncLog.count({ where: { sync_status: 'pending' } })
  const failedCount = await SyncLog.count({ where: { sync_status: 'failed' } })
  const conflictCount = await SyncLog.count({ where: { sync_status: 'conflict' } })
  const lastSync = await getConfig('last_sync_timestamp')
  const lastResult = await getConfig('last_sync_result')
  const serverUrl = await getConfig('cloud_server_url')

  return {
    is_online: isOnline,
    is_syncing: isSyncing,
    cloud_configured: !!serverUrl,
    cloud_server_url: serverUrl,
    pending_changes: pendingCount,
    failed_changes: failedCount,
    conflict_changes: conflictCount,
    last_sync: lastSync,
    last_sync_result: lastResult ? JSON.parse(lastResult) : null,
  }
}

// ─── Start automatic sync scheduler ──────────────────────────────────────────
const startSyncScheduler = async () => {
  // Load cloud server URL from config
  cloudServerUrl = await getConfig('cloud_server_url') || process.env.SYNC_SERVER_URL || null

  if (!cloudServerUrl) {
    logger.info('[Sync] No cloud server configured. Sync disabled. Configure via Settings → Sync.')
    return
  }

  logger.info(`[Sync] Cloud sync enabled → ${cloudServerUrl}`)

  // Initial sync attempt
  await syncNow()

  // Auto-sync every 2 minutes
  syncInterval = setInterval(async () => {
    try {
      await syncNow()
    } catch (err) {
      logger.error('[Sync] Scheduled sync failed:', err.message)
    }
  }, 2 * 60 * 1000)
}

// ─── Stop scheduler ──────────────────────────────────────────────────────────
const stopSyncScheduler = () => {
  if (syncInterval) {
    clearInterval(syncInterval)
    syncInterval = null
  }
}

// ─── Update cloud server URL (from settings page) ───────────────────────────
const updateCloudServer = async (url) => {
  await setConfig('cloud_server_url', url || null)
  cloudServerUrl = url || null
  if (url) {
    logger.info(`[Sync] Cloud server updated → ${url}`)
    // Try immediate sync
    return syncNow()
  } else {
    logger.info('[Sync] Cloud server cleared. Sync disabled.')
    stopSyncScheduler()
    return { status: 'disabled' }
  }
}

module.exports = {
  syncNow,
  getSyncStatus,
  startSyncScheduler,
  stopSyncScheduler,
  updateCloudServer,
  checkConnectivity,
  getConfig,
  setConfig,
}
