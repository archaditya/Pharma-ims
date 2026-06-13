// ─── PurchasesPage.jsx ────────────────────────────────────────────────────────
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Truck, ChevronLeft, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import api from '../utils/api'

function PurchaseModal({ onClose }) {
  const qc = useQueryClient()
  const [searchQ, setSearchQ] = useState('')
  const [selectedMed, setSelectedMed] = useState(null)
  const [form, setForm] = useState({
    supplier_id: '', quantity_bought: '', cost_per_unit: '',
    invoice_no: '', batch_no: '', expiry_date: '', notes: '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const { data: searchResults } = useQuery({
    queryKey: ['med-search-buy', searchQ],
    queryFn: () => api.get(`/medicines/search?q=${searchQ}&limit=10`).then(r => r.data),
    enabled: searchQ.length > 1,
  })
  const { data: suppliersData } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => api.get('/suppliers').then(r => r.data),
  })

  const total = (parseFloat(form.quantity_bought) || 0) * (parseFloat(form.cost_per_unit) || 0)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!selectedMed) return toast.error('Select a medicine')
    setSaving(true)
    try {
      const res = await api.post('/purchases', { medicine_id: selectedMed.id, ...form, quantity_bought: parseInt(form.quantity_bought), cost_per_unit: parseFloat(form.cost_per_unit) })
      toast.success(`Purchase recorded! New stock: ${res.data.new_stock}`)
      qc.invalidateQueries(['purchases']); qc.invalidateQueries(['stock']); qc.invalidateQueries(['dashboard'])
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed')
    } finally { setSaving(false) }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-header"><span className="modal-title">Record Purchase</span><button className="btn-icon" onClick={onClose}>✕</button></div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Search Medicine *</label>
              <div className="search-input"><Search size={15} />
                <input value={searchQ} onChange={e => { setSearchQ(e.target.value); setSelectedMed(null) }} placeholder="Type medicine name..." autoFocus />
              </div>
              {searchResults?.data?.length > 0 && !selectedMed && (
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, background: 'var(--bg-primary)', maxHeight: 180, overflowY: 'auto' }}>
                  {searchResults.data.map(m => (
                    <div key={m.id} onClick={() => { setSelectedMed(m); setSearchQ(m.name); set('cost_per_unit', m.price) }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <div style={{ fontWeight: 500 }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.manufacturer_name} · MRP ₹{m.price}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="form-group">
              <label>Supplier</label>
              <select value={form.supplier_id} onChange={e => set('supplier_id', e.target.value)}>
                <option value="">— Select Supplier (optional) —</option>
                {(suppliersData?.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Quantity *</label><input type="number" min="1" value={form.quantity_bought} onChange={e => set('quantity_bought', e.target.value)} /></div>
              <div className="form-group"><label>Cost / Unit (₹) *</label><input type="number" step="0.01" min="0" value={form.cost_per_unit} onChange={e => set('cost_per_unit', e.target.value)} /></div>
            </div>
            {total > 0 && <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Total Cost</span>
              <strong style={{ fontSize: 18, color: 'var(--success)' }}>₹{total.toFixed(2)}</strong>
            </div>}
            <div className="form-row">
              <div className="form-group"><label>Invoice No</label><input value={form.invoice_no} onChange={e => set('invoice_no', e.target.value)} /></div>
              <div className="form-group"><label>Batch No</label><input value={form.batch_no} onChange={e => set('batch_no', e.target.value)} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Expiry Date</label><input type="date" value={form.expiry_date} onChange={e => set('expiry_date', e.target.value)} /></div>
              <div className="form-group"><label>Notes</label><input value={form.notes} onChange={e => set('notes', e.target.value)} /></div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}><Truck size={15} /> {saving ? 'Saving...' : 'Record Purchase'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function PurchasesPage() {
  const [showAdd, setShowAdd] = useState(false)
  const [page, setPage] = useState(1)
  const LIMIT = 25
  const { data, isLoading } = useQuery({
    queryKey: ['purchases', page],
    queryFn: () => api.get(`/purchases?page=${page}&limit=${LIMIT}`).then(r => r.data),
    keepPreviousData: true,
  })
  const purchases = data?.data || []
  const meta = data?.meta || {}
  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Purchases</h1><p className="page-subtitle">Medicine purchase history</p></div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> New Purchase</button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {isLoading ? <div className="loading">Loading...</div> : purchases.length === 0 ? <div className="empty-state"><Truck size={40} /><p>No purchases yet</p></div> : (
            <table>
              <thead><tr><th>#</th><th>Medicine</th><th>Supplier</th><th>Qty</th><th>Cost/Unit</th><th>Total</th><th>Invoice</th><th>Batch</th><th>Expiry</th><th>Date</th></tr></thead>
              <tbody>
                {purchases.map(p => (
                  <tr key={p.id}>
                    <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>#{p.id}</td>
                    <td><div style={{ fontWeight: 500 }}>{p.medicine?.name}</div></td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.supplier?.name || '—'}</td>
                    <td>{p.quantity_bought}</td>
                    <td>₹{parseFloat(p.cost_per_unit).toFixed(2)}</td>
                    <td style={{ fontWeight: 700, color: 'var(--danger)' }}>₹{parseFloat(p.total_cost).toFixed(2)}</td>
                    <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{p.invoice_no || '—'}</td>
                    <td style={{ fontSize: 12 }}>{p.batch_no || '—'}</td>
                    <td style={{ fontSize: 12 }}>{p.expiry_date || '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{format(new Date(p.purchased_at), 'dd MMM yy')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {meta.pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Total: {meta.total}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}><ChevronLeft size={14} /></button>
              <span style={{ padding: '4px 12px', fontSize: 13 }}>{page} / {meta.pages}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p + 1)} disabled={page === meta.pages}><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>
      {showAdd && <PurchaseModal onClose={() => setShowAdd(false)} />}
    </div>
  )
}

export default PurchasesPage
