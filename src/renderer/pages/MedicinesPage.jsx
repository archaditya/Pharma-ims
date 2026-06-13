import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Edit2, Trash2, ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../utils/api'

const TYPES = ['allopathy', 'ayurvedic', 'homeopathy', 'unani', 'siddha']

function MedicineModal({ medicine, onClose, onSave }) {
  const [form, setForm] = useState(medicine || {
    name: '', price: '', manufacturer_name: '', type: 'allopathy',
    pack_size_label: '', short_composition1: '', short_composition2: '',
    therapeutic_class: '', chemical_class: '', habit_forming: 'No',
    is_discontinued: false, consolidated_side_effects: '', use0: '',
  })
  const [saving, setSaving] = useState(false)

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name) return toast.error('Medicine name is required')
    setSaving(true)
    try {
      await onSave(form)
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <span className="modal-title">{medicine ? 'Edit Medicine' : 'Add New Medicine'}</span>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-row">
              <div className="form-group">
                <label>Medicine Name *</label>
                <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Augmentin 625 Duo Tablet" />
              </div>
              <div className="form-group">
                <label>Price (₹)</label>
                <input type="number" step="0.01" min="0" value={form.price} onChange={e => set('price', e.target.value)} placeholder="0.00" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Manufacturer</label>
                <input value={form.manufacturer_name} onChange={e => set('manufacturer_name', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Type</label>
                <select value={form.type} onChange={e => set('type', e.target.value)}>
                  {TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Pack Size</label>
                <input value={form.pack_size_label} onChange={e => set('pack_size_label', e.target.value)} placeholder="e.g. strip of 10 tablets" />
              </div>
              <div className="form-group">
                <label>Therapeutic Class</label>
                <input value={form.therapeutic_class} onChange={e => set('therapeutic_class', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Composition 1</label>
                <input value={form.short_composition1} onChange={e => set('short_composition1', e.target.value)} placeholder="e.g. Amoxycillin (500mg)" />
              </div>
              <div className="form-group">
                <label>Composition 2</label>
                <input value={form.short_composition2} onChange={e => set('short_composition2', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Chemical Class</label>
                <input value={form.chemical_class} onChange={e => set('chemical_class', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Habit Forming</label>
                <select value={form.habit_forming} onChange={e => set('habit_forming', e.target.value)}>
                  <option>No</option><option>Yes</option><option>Not Established</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>Primary Use</label>
              <input value={form.use0} onChange={e => set('use0', e.target.value)} placeholder="e.g. Treatment of Bacterial infections" />
            </div>
            <div className="form-group">
              <label>Side Effects</label>
              <input value={form.consolidated_side_effects} onChange={e => set('consolidated_side_effects', e.target.value)} placeholder="e.g. Vomiting, Nausea, Diarrhea" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.is_discontinued} onChange={e => set('is_discontinued', e.target.checked)} style={{ width: 'auto' }} />
              Mark as Discontinued
            </label>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Medicine'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function MedicineDetailModal({ medicine, onClose }) {
  const fields = [
    ['Pack Size', medicine.pack_size_label], ['Manufacturer', medicine.manufacturer_name],
    ['Type', medicine.type], ['Therapeutic Class', medicine.therapeutic_class],
    ['Chemical Class', medicine.chemical_class], ['Habit Forming', medicine.habit_forming],
    ['Composition 1', medicine.short_composition1], ['Composition 2', medicine.short_composition2],
    ['Side Effects', medicine.consolidated_side_effects],
    ['Uses', [medicine.use0, medicine.use1, medicine.use2, medicine.use3, medicine.use4].filter(Boolean).join(', ')],
    ['Substitutes', [medicine.substitute0, medicine.substitute1, medicine.substitute2].filter(Boolean).join(', ')],
  ]
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 600 }}>
        <div className="modal-header">
          <span className="modal-title">{medicine.name}</span>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
            <span className="badge badge-info">{medicine.type}</span>
            {medicine.is_discontinued && <span className="badge badge-danger">Discontinued</span>}
            <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 18, color: 'var(--success)' }}>₹{medicine.price}</span>
          </div>
          {fields.filter(([, v]) => v).map(([label, val]) => (
            <div key={label} style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
              <span style={{ width: 160, color: 'var(--text-muted)', fontSize: 13, flexShrink: 0 }}>{label}</span>
              <span style={{ color: 'var(--text-primary)', fontSize: 13 }}>{val}</span>
            </div>
          ))}
          {medicine.stock && (
            <div style={{ marginTop: 16, padding: 14, background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Stock Info</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                <div>Quantity: <strong style={{ color: medicine.stock.quantity < 10 ? 'var(--danger)' : 'var(--success)' }}>{medicine.stock.quantity}</strong></div>
                <div>Min Threshold: <strong>{medicine.stock.min_threshold}</strong></div>
                <div>Batch: <strong>{medicine.stock.batch_no || '—'}</strong></div>
                <div>Expiry: <strong>{medicine.stock.expiry_date || '—'}</strong></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function MedicinesPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ type: '', is_discontinued: '' })
  const [showAdd, setShowAdd] = useState(false)
  const [editMed, setEditMed] = useState(null)
  const [viewMed, setViewMed] = useState(null)
  const LIMIT = 25

  // Debounce search
  const handleSearch = (val) => {
    setSearch(val)
    clearTimeout(window._searchTimer)
    window._searchTimer = setTimeout(() => { setDebouncedSearch(val); setPage(1) }, 350)
  }

  const { data, isLoading } = useQuery({
    queryKey: ['medicines', page, debouncedSearch, filters],
    queryFn: () => {
      const params = new URLSearchParams({ page, limit: LIMIT })
      if (debouncedSearch) params.set('q', debouncedSearch)
      if (filters.type) params.set('type', filters.type)
      if (filters.is_discontinued !== '') params.set('is_discontinued', filters.is_discontinued)
      const endpoint = debouncedSearch ? `/medicines/search?${params}` : `/medicines?${params}`
      return api.get(endpoint).then(r => r.data)
    },
    keepPreviousData: true,
  })

  const createMutation = useMutation({
    mutationFn: (data) => api.post('/medicines', data),
    onSuccess: () => { qc.invalidateQueries(['medicines']); toast.success('Medicine added') },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.put(`/medicines/${id}`, data),
    onSuccess: () => { qc.invalidateQueries(['medicines']); toast.success('Medicine updated') },
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/medicines/${id}`),
    onSuccess: () => { qc.invalidateQueries(['medicines']); toast.success('Medicine deleted') },
    onError: (err) => toast.error(err.response?.data?.error || 'Delete failed'),
  })

  const handleDelete = (med) => {
    if (window.confirm(`Delete "${med.name}"? This cannot be undone.`)) {
      deleteMutation.mutate(med.id)
    }
  }

  const medicines = data?.data || []
  const meta = data?.meta || { total: 0, pages: 1 }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Medicines</h1>
          <p className="page-subtitle">{meta.total.toLocaleString()} medicines in catalogue</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Medicine
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div className="search-input" style={{ flex: 1, minWidth: 260 }}>
          <Search size={15} />
          <input value={search} onChange={e => handleSearch(e.target.value)} placeholder="Search by name, composition, manufacturer..." />
        </div>
        <select style={{ width: 160 }} value={filters.type} onChange={e => { setFilters(p => ({ ...p, type: e.target.value })); setPage(1) }}>
          <option value="">All Types</option>
          {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select style={{ width: 180 }} value={filters.is_discontinued} onChange={e => { setFilters(p => ({ ...p, is_discontinued: e.target.value })); setPage(1) }}>
          <option value="">All Status</option>
          <option value="false">Active</option>
          <option value="true">Discontinued</option>
        </select>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {isLoading ? (
            <div className="loading">Loading medicines...</div>
          ) : medicines.length === 0 ? (
            <div className="empty-state">
              <Search size={40} />
              <p>No medicines found</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Manufacturer</th>
                  <th>Type</th>
                  <th>Pack</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th style={{ width: 100 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {medicines.map(m => (
                  <tr key={m.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.short_composition1}</div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{m.manufacturer_name || '—'}</td>
                    <td><span className="badge badge-info">{m.type}</span></td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{m.pack_size_label}</td>
                    <td style={{ fontWeight: 600 }}>₹{parseFloat(m.price || 0).toFixed(2)}</td>
                    <td>
                      {m.stock ? (
                        <span style={{ color: m.stock.quantity === 0 ? 'var(--danger)' : m.stock.quantity <= m.stock.min_threshold ? 'var(--warning)' : 'var(--success)', fontWeight: 600 }}>
                          {m.stock.quantity}
                        </span>
                      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td>
                      <span className={`badge ${m.is_discontinued ? 'badge-danger' : 'badge-success'}`}>
                        {m.is_discontinued ? 'Discontinued' : 'Active'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn-icon" title="View" onClick={() => setViewMed(m)}><Eye size={13} /></button>
                        <button className="btn-icon" title="Edit" onClick={() => setEditMed(m)}><Edit2 size={13} /></button>
                        <button className="btn-icon" title="Delete" onClick={() => handleDelete(m)} style={{ color: 'var(--danger)' }}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {meta.pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              Showing {((page - 1) * LIMIT) + 1}–{Math.min(page * LIMIT, meta.total)} of {meta.total.toLocaleString()}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}><ChevronLeft size={14} /></button>
              <span style={{ padding: '4px 12px', fontSize: 13 }}>Page {page} / {meta.pages}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p + 1)} disabled={page === meta.pages}><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>

      {showAdd && <MedicineModal onClose={() => setShowAdd(false)} onSave={(data) => createMutation.mutateAsync(data)} />}
      {editMed && <MedicineModal medicine={editMed} onClose={() => setEditMed(null)} onSave={(data) => updateMutation.mutateAsync({ id: editMed.id, data })} />}
      {viewMed && <MedicineDetailModal medicine={viewMed} onClose={() => setViewMed(null)} />}
    </div>
  )
}
