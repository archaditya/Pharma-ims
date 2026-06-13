import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Edit2, AlertTriangle, Clock, Package } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../utils/api'

function EditStockModal({ stock, onClose }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    quantity: stock.quantity,
    min_threshold: stock.min_threshold,
    batch_no: stock.batch_no || '',
    expiry_date: stock.expiry_date || '',
    location: stock.location || '',
    mrp: stock.mrp || stock.medicine?.price || '',
  })
  const [saving, setSaving] = useState(false)

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.put(`/stock/${stock.id}`, form)
      qc.invalidateQueries(['stock'])
      toast.success('Stock updated')
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Edit Stock: {stock.medicine?.name}</span>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSave}>
          <div className="modal-body">
            <div className="form-row">
              <div className="form-group">
                <label>Current Quantity</label>
                <input type="number" min="0" value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Min Threshold (alert below)</label>
                <input type="number" min="0" value={form.min_threshold} onChange={e => setForm(p => ({ ...p, min_threshold: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Batch No</label>
                <input value={form.batch_no} onChange={e => setForm(p => ({ ...p, batch_no: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Expiry Date</label>
                <input type="date" value={form.expiry_date} onChange={e => setForm(p => ({ ...p, expiry_date: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Location / Shelf</label>
                <input value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))} placeholder="e.g. Shelf A3" />
              </div>
              <div className="form-group">
                <label>MRP (₹)</label>
                <input type="number" step="0.01" value={form.mrp} onChange={e => setForm(p => ({ ...p, mrp: e.target.value }))} />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Update Stock'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function StockPage() {
  const [filter, setFilter] = useState('all') // all | low | expiring | out
  const [search, setSearch] = useState('')
  const [editStock, setEditStock] = useState(null)

  const { data, isLoading } = useQuery({
    queryKey: ['stock', filter],
    queryFn: () => {
      const params = new URLSearchParams()
      if (filter === 'low') params.set('low_stock', 'true')
      if (filter === 'expiring') params.set('expiring', 'true')
      return api.get(`/stock?${params}`).then(r => r.data)
    },
  })

  const stockItems = (data?.data || []).filter(s =>
    !search || s.medicine?.name?.toLowerCase().includes(search.toLowerCase())
  )

  const getStockStatus = (s) => {
    if (s.quantity === 0) return { label: 'Out of Stock', cls: 'badge-danger' }
    if (s.quantity <= s.min_threshold) return { label: 'Low Stock', cls: 'badge-warning' }
    if (s.expiry_date && new Date(s.expiry_date) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)) return { label: 'Expiring', cls: 'badge-warning' }
    return { label: 'OK', cls: 'badge-success' }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Stock Management</h1>
          <p className="page-subtitle">Monitor quantities, expiry dates and thresholds</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { key: 'all', label: 'All Stock', icon: Package },
          { key: 'low', label: 'Low Stock', icon: AlertTriangle },
          { key: 'expiring', label: 'Expiring Soon', icon: Clock },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            className={`btn ${filter === key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilter(key)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
        <div className="search-input" style={{ marginLeft: 'auto', width: 260 }}>
          <Search size={15} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter by name..." />
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {isLoading ? (
            <div className="loading">Loading stock...</div>
          ) : stockItems.length === 0 ? (
            <div className="empty-state"><Package size={40} /><p>No stock records found</p></div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Manufacturer</th>
                  <th>Quantity</th>
                  <th>Min Threshold</th>
                  <th>Batch</th>
                  <th>Expiry Date</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {stockItems.map(s => {
                  const status = getStockStatus(s)
                  const isExpired = s.expiry_date && new Date(s.expiry_date) < new Date()
                  return (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{s.medicine?.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.medicine?.pack_size_label}</div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{s.medicine?.manufacturer_name || '—'}</td>
                      <td>
                        <span style={{
                          fontWeight: 700, fontSize: 16,
                          color: s.quantity === 0 ? 'var(--danger)' : s.quantity <= s.min_threshold ? 'var(--warning)' : 'var(--success)'
                        }}>
                          {s.quantity}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{s.min_threshold}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: 13 }}>{s.batch_no || '—'}</td>
                      <td style={{ color: isExpired ? 'var(--danger)' : 'var(--text-primary)' }}>
                        {s.expiry_date || '—'}
                        {isExpired && <span style={{ fontSize: 10, marginLeft: 4, color: 'var(--danger)' }}>EXPIRED</span>}
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{s.location || '—'}</td>
                      <td><span className={`badge ${status.cls}`}>{status.label}</span></td>
                      <td>
                        <button className="btn-icon" onClick={() => setEditStock(s)}><Edit2 size={13} /></button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {editStock && <EditStockModal stock={editStock} onClose={() => setEditStock(null)} />}
    </div>
  )
}
