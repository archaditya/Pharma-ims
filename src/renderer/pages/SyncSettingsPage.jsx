import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Cloud, CloudOff, Save, CheckCircle, AlertTriangle, Trash2, Wifi, WifiOff } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../utils/api'

export default function SyncSettingsPage() {
  const qc = useQueryClient()
  const [serverUrl, setServerUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [triggering, setTriggering] = useState(false)

  // Fetch sync status info (pending logs, offline/online status, last sync timestamp)
  const { data: statusData, isLoading: statusLoading } = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => api.get('/sync/status').then(r => r.data.data),
    refetchInterval: 10000, // Refresh status every 10 seconds
    onSuccess: (data) => {
      if (data && serverUrl === '') {
        setServerUrl(data.cloud_server_url || '')
      }
    }
  })

  // Save/Update sync config endpoint
  const saveConfigMutation = useMutation({
    mutationFn: (url) => api.put('/sync/config', { cloud_server_url: url }),
    onSuccess: () => {
      qc.invalidateQueries(['sync-status'])
      toast.success('Sync configuration saved successfully')
    },
    onError: (err) => {
      toast.error(err.response?.data?.error || 'Failed to update sync configuration')
    }
  })

  // Trigger manual sync endpoint
  const triggerSyncMutation = useMutation({
    mutationFn: () => api.post('/sync/trigger'),
    onSuccess: (res) => {
      qc.invalidateQueries(['sync-status'])
      const result = res.data.data
      if (result.status === 'ok') {
        toast.success(`Sync successful! Pushed: ${result.pushed}, Pulled: ${result.pulled}`)
      } else if (result.status === 'offline') {
        toast.error('Sync failed: Cloud server is unreachable')
      } else {
        toast.error(`Sync completed with status: ${result.status}`)
      }
    },
    onError: (err) => {
      toast.error(err.response?.data?.error || 'Sync process failed')
    }
  })

  // Clear sync logs endpoint
  const clearLogsMutation = useMutation({
    mutationFn: () => api.delete('/sync/log'),
    onSuccess: (res) => {
      qc.invalidateQueries(['sync-status'])
      toast.success(res.data.message || 'Synced log history cleared')
    },
    onError: (err) => {
      toast.error(err.response?.data?.error || 'Failed to clear logs')
    }
  })

  const handleSave = (e) => {
    e.preventDefault()
    setSaving(true)
    // Basic URL validation
    if (serverUrl && !serverUrl.startsWith('http://') && !serverUrl.startsWith('https://')) {
      toast.error('Server URL must start with http:// or https://')
      setSaving(false)
      return
    }
    saveConfigMutation.mutate(serverUrl, {
      onSettled: () => setSaving(false)
    })
  }

  const handleSync = () => {
    setTriggering(true)
    triggerSyncMutation.mutate(null, {
      onSettled: () => setTriggering(false)
    })
  }

  const handleClearHistory = () => {
    if (window.confirm('Clear synced local logs? This will delete successfully synced history from your disk.')) {
      clearLogsMutation.mutate()
    }
  }

  const info = statusData || {
    is_online: false,
    is_syncing: false,
    cloud_configured: false,
    cloud_server_url: '',
    pending_changes: 0,
    failed_changes: 0,
    conflict_changes: 0,
    last_sync: null,
    last_sync_result: null
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cloud Sync</h1>
          <p className="page-subtitle">Configure offline data sync & backup server</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24, marginBottom: 24 }}>
        
        {/* Connection Status Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>Connection State</span>
            {info.is_online ? (
              <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Wifi size={12} /> ONLINE
              </span>
            ) : (
              <span className="badge badge-danger" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <WifiOff size={12} /> OFFLINE
              </span>
            )}
          </div>
          <div>
            <h2 style={{ fontSize: 28, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              {info.is_online ? (
                <span style={{ color: 'var(--success)' }}>Connected</span>
              ) : (
                <span style={{ color: 'var(--danger)' }}>Offline Mode</span>
              )}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 6, marginBottom: 0 }}>
              {info.is_online
                ? 'Your local system is connected to the cloud server and synchronizing.'
                : 'Your system is running locally. All changes will be saved to your disk and pushed when you go online.'}
            </p>
          </div>
        </div>

        {/* Pending Sync Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>Pending Synced Changes</span>
            <span className={`badge ${info.pending_changes > 0 ? 'badge-warning' : 'badge-success'}`}>
              {info.pending_changes} queue
            </span>
          </div>
          <div>
            <h2 style={{ fontSize: 32, fontWeight: 800, margin: 0 }}>
              {info.pending_changes}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 6, marginBottom: 0 }}>
              Local database operations waiting to be uploaded to your cloud database.
            </p>
          </div>
        </div>

        {/* Last Sync Result Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>Last Synchronization</span>
            {info.last_sync ? (
              <span className="badge badge-info" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle size={11} /> Success
              </span>
            ) : (
              <span className="badge badge-gray">No sync yet</span>
            )}
          </div>
          <div>
            <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              {info.last_sync ? new Date(info.last_sync).toLocaleString() : 'Never synced'}
            </h2>
            {info.last_sync_result && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                Pushed: {info.last_sync_result.pushed} | Pulled: {info.last_sync_result.pulled} | Duration: {info.last_sync_result.duration_ms}ms
              </div>
            )}
          </div>
        </div>

      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 24 }}>
        
        {/* Cloud Config Server Form */}
        <div className="card">
          <h3 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 600 }}>Sync Server Configuration</h3>
          <form onSubmit={handleSave}>
            <div className="form-group" style={{ marginBottom: 20 }}>
              <label>Cloud URL</label>
              <input
                type="text"
                placeholder="https://your-app.render.com"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
                Set your Render deployment URL. Leave empty to run the app as local-only with no cloud sync features.
              </span>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={14} style={{ marginRight: 6 }} />
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>

        {/* Sync Controls Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: 16, fontWeight: 600 }}>Sync Maintenance</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
              Perform manual operations to test connection, sync right away, or clear the history database logs.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button
              onClick={handleSync}
              className="btn btn-primary"
              disabled={triggering || !info.cloud_configured}
              style={{ flex: 1, minWidth: 150 }}
            >
              <RefreshCw size={14} style={{ marginRight: 6, animation: triggering ? 'spin 1s linear infinite' : 'none' }} />
              {triggering ? 'Synchronizing...' : 'Sync Now'}
            </button>
            
            <button
              onClick={handleClearHistory}
              className="btn btn-secondary"
              style={{ flex: 1, minWidth: 150, color: 'var(--danger)', borderColor: 'var(--border)' }}
            >
              <Trash2 size={14} style={{ marginRight: 6 }} />
              Clear Log History
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
