import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, ShoppingCart, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import api from '../utils/api'

function SellModal({ onClose }) {
  const qc = useQueryClient()
  const [searchQ, setSearchQ] = useState('')
  const [selectedMed, setSelectedMed] = useState(null)
  const [form, setForm] = useState({
    quantity_sold: 1, discount_percent: 0, customer_name: '',
    customer_phone: '', prescription_no: '', payment_mode: 'cash', sold_by: '', notes: '',
  })
  const [saving, setSaving] = useState(false)

  const { data: searchResults } = useQuery({
    queryKey: ['med-search', searchQ],
    queryFn: () => api.get(`/medicines/search?q=${searchQ}&limit=10`).then(r => r.data),
    enabled: searchQ.length > 1,
  })

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const price = selectedMed ? parseFloat(selectedMed.price || 0) : 0
  const qty = parseInt(form.quantity_sold) || 0
  const discount = parseFloat(form.discount_percent) || 0
  const total = price * qty * (1 - discount / 100)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!selectedMed) return toast.error('Select a medicine first')
    if (qty < 1) return toast.error('Quantity must be at least 1')
    setSaving(true)
    try {
      const res = await api.post('/sales', {
        medicine_id: selectedMed.id,
        price_per_unit: price,
        ...form,
        quantity_sold: qty,
      })
      toast.success(`Sale recorded! Remaining stock: ${res.data.remaining_stock}`)
      qc.invalidateQueries(['sales'])
      qc.invalidateQueries(['dashboard'])
      qc.invalidateQueries(['stock'])
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Sale failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <span className="modal-title">Record Sale</span>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Medicine search */}
            <div className="form-group">
              <label>Search Medicine *</label>
              <div className="search-input">
                <Search size={15} />
                <input value={searchQ} onChange={e => { setSearchQ(e.target.value); setSelectedMed(null) }} placeholder="Type medicine name..." autoFocus />
              </div>
              {searchResults?.data?.length > 0 && !selectedMed && (
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, marginTop: 4, background: 'var(--bg-primary)', maxHeight: 200, overflowY: 'auto' }}>
                  {searchResults.data.map(m => (
                    <div key={m.id} onClick={() => { setSelectedMed(m); setSearchQ(m.name) }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{ fontWeight: 500 }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {m.manufacturer_name} · ₹{m.price} · Stock: {m.stock?.quantity ?? '?'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedMed && (
              <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--accent)', borderRadius: 8, padding: 12, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{selectedMed.name}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{selectedMed.pack_size_label}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--success)' }}>₹{price}</div>
                    <div style={{ fontSize: 12, color: selectedMed.stock?.quantity < 10 ? 'var(--warning)' : 'var(--text-muted)' }}>
                      Stock: {selectedMed.stock?.quantity ?? '?'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label>Quantity *</label>
                <input type="number" min="1" value={form.quantity_sold} onChange={e => set('quantity_sold', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Discount (%)</label>
                <input type="number" min="0" max="100" step="0.1" value={form.discount_percent} onChange={e => set('discount_percent', e.target.value)} />
              </div>
            </div>

            {selectedMed && (
              <div style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{qty} × ₹{price} {discount > 0 ? `- ${discount}% discount` : ''}</span>
                <strong style={{ fontSize: 18, color: 'var(--accent)' }}>₹{total.toFixed(2)}</strong>
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label>Customer Name</label>
                <input value={form.customer_name} onChange={e => set('customer_name', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Customer Phone</label>
                <input value={form.customer_phone} onChange={e => set('customer_phone', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Payment Mode</label>
                <select value={form.payment_mode} onChange={e => set('payment_mode', e.target.value)}>
                  {['cash', 'card', 'upi', 'credit'].map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Prescription No</label>
                <input value={form.prescription_no} onChange={e => set('prescription_no', e.target.value)} />
              </div>
            </div>
            <div className="form-group">
              <label>Sold By</label>
              <input value={form.sold_by} onChange={e => set('sold_by', e.target.value)} placeholder="Staff name" />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-success" disabled={saving || !selectedMed}>
              <ShoppingCart size={15} /> {saving ? 'Processing...' : `Sell · ₹${total.toFixed(2)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function SalesPage() {
  const [showSell, setShowSell] = useState(false)
  const [page, setPage] = useState(1)
  const [dateRange, setDateRange] = useState({ from: '', to: '' })
  const qc = useQueryClient()
  const LIMIT = 25

  const { data, isLoading } = useQuery({
    queryKey: ['sales', page, dateRange],
    queryFn: () => {
      const params = new URLSearchParams({ page, limit: LIMIT })
      if (dateRange.from) params.set('from', dateRange.from)
      if (dateRange.to) params.set('to', dateRange.to)
      return api.get(`/sales?${params}`).then(r => r.data)
    },
    keepPreviousData: true,
  })

  const { data: summary } = useQuery({
    queryKey: ['sales-summary'],
    queryFn: () => api.get('/sales/summary?period=today').then(r => r.data),
    refetchInterval: 60000,
  })

  const voidMutation = useMutation({
    mutationFn: (id) => api.delete(`/sales/${id}`),
    onSuccess: () => { qc.invalidateQueries(['sales']); qc.invalidateQueries(['stock']); toast.success('Sale voided, stock restored') },
    onError: (err) => toast.error(err.response?.data?.error || 'Void failed'),
  })

  const sales = data?.data || []
  const meta = data?.meta || {}
  const todaySummary = summary?.data?.summary

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales</h1>
          <p className="page-subtitle">
            Today: {todaySummary?.count || 0} sales · ₹{parseFloat(todaySummary?.total_revenue || 0).toFixed(2)}
          </p>
        </div>
        <button className="btn btn-success" onClick={() => setShowSell(true)}>
          <Plus size={16} /> New Sale
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
        <label style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>From</label>
        <input type="date" style={{ width: 160 }} value={dateRange.from} onChange={e => { setDateRange(p => ({ ...p, from: e.target.value })); setPage(1) }} />
        <label style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>To</label>
        <input type="date" style={{ width: 160 }} value={dateRange.to} onChange={e => { setDateRange(p => ({ ...p, to: e.target.value })); setPage(1) }} />
        {(dateRange.from || dateRange.to) && (
          <button className="btn btn-secondary btn-sm" onClick={() => setDateRange({ from: '', to: '' })}>Clear</button>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {isLoading ? (
            <div className="loading">Loading sales...</div>
          ) : sales.length === 0 ? (
            <div className="empty-state"><ShoppingCart size={40} /><p>No sales found</p></div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Medicine</th>
                  <th>Qty</th>
                  <th>Price/Unit</th>
                  <th>Discount</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Customer</th>
                  <th>Date & Time</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sales.map(s => (
                  <tr key={s.id}>
                    <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>#{s.id}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{s.medicine?.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.medicine?.pack_size_label}</div>
                    </td>
                    <td>{s.quantity_sold}</td>
                    <td>₹{parseFloat(s.price_per_unit).toFixed(2)}</td>
                    <td>{s.discount_percent > 0 ? `${s.discount_percent}%` : '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--success)' }}>₹{parseFloat(s.total_amount).toFixed(2)}</td>
                    <td><span className="badge badge-info">{s.payment_mode}</span></td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.customer_name || '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{format(new Date(s.sold_at), 'dd MMM yy, hh:mm a')}</td>
                    <td>
                      <button className="btn-icon" title="Void sale" style={{ color: 'var(--danger)' }}
                        onClick={() => window.confirm('Void this sale? Stock will be restored.') && voidMutation.mutate(s.id)}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {meta.pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Total: {meta.total} sales</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}><ChevronLeft size={14} /></button>
              <span style={{ padding: '4px 12px', fontSize: 13 }}>{page} / {meta.pages}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => p + 1)} disabled={page === meta.pages}><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>
      {showSell && <SellModal onClose={() => setShowSell(false)} />}
    </div>
  )
}
