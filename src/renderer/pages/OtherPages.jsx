import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Edit2, Trash2, Bell, BellOff, FileText, Download, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import api from '../utils/api'

// ─── SuppliersPage ────────────────────────────────────────────────────────────
function SupplierModal({ supplier, onClose }) {
  const qc = useQueryClient()
  const [form, setForm] = useState(supplier || { name: '', contact_person: '', phone: '', email: '', address: '', gst_no: '', drug_license_no: '' })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name) return toast.error('Supplier name required')
    setSaving(true)
    try {
      if (supplier) { await api.put(`/suppliers/${supplier.id}`, form); toast.success('Supplier updated') }
      else { await api.post('/suppliers', form); toast.success('Supplier added') }
      qc.invalidateQueries(['suppliers']); onClose()
    } catch (err) { toast.error(err.response?.data?.error || 'Failed') }
    finally { setSaving(false) }
  }
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header"><span className="modal-title">{supplier ? 'Edit Supplier' : 'Add Supplier'}</span><button className="btn-icon" onClick={onClose}>✕</button></div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group"><label>Supplier Name *</label><input value={form.name} onChange={e => set('name', e.target.value)} autoFocus /></div>
            <div className="form-row">
              <div className="form-group"><label>Contact Person</label><input value={form.contact_person} onChange={e => set('contact_person', e.target.value)} /></div>
              <div className="form-group"><label>Phone</label><input value={form.phone} onChange={e => set('phone', e.target.value)} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Email</label><input type="email" value={form.email} onChange={e => set('email', e.target.value)} /></div>
              <div className="form-group"><label>GST No</label><input value={form.gst_no} onChange={e => set('gst_no', e.target.value)} /></div>
            </div>
            <div className="form-group"><label>Drug License No</label><input value={form.drug_license_no} onChange={e => set('drug_license_no', e.target.value)} /></div>
            <div className="form-group"><label>Address</label><textarea rows={2} value={form.address} onChange={e => set('address', e.target.value)} style={{ resize: 'vertical' }} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Supplier'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function SuppliersPage() {
  const qc = useQueryClient()
  const [showAdd, setShowAdd] = useState(false); const [editSup, setEditSup] = useState(null)
  const { data, isLoading } = useQuery({ queryKey: ['suppliers'], queryFn: () => api.get('/suppliers').then(r => r.data) })
  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/suppliers/${id}`),
    onSuccess: () => { qc.invalidateQueries(['suppliers']); toast.success('Supplier deleted') },
    onError: (err) => toast.error(err.response?.data?.error || 'Delete failed'),
  })
  const suppliers = data?.data || []
  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Suppliers</h1><p className="page-subtitle">{suppliers.length} suppliers</p></div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> Add Supplier</button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {isLoading ? <div className="loading">Loading...</div> : suppliers.length === 0 ? <div className="empty-state"><Users size={40} /><p>No suppliers yet</p></div> : (
            <table>
              <thead><tr><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>GST No</th><th>Drug License</th><th>Actions</th></tr></thead>
              <tbody>
                {suppliers.map(s => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 500 }}>{s.name}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{s.contact_person || '—'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 13 }}>{s.phone || '—'}</td>
                    <td style={{ fontSize: 13 }}>{s.email || '—'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.gst_no || '—'}</td>
                    <td style={{ fontSize: 12 }}>{s.drug_license_no || '—'}</td>
                    <td><div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn-icon" onClick={() => setEditSup(s)}><Edit2 size={13} /></button>
                      <button className="btn-icon" style={{ color: 'var(--danger)' }} onClick={() => window.confirm(`Delete ${s.name}?`) && deleteMutation.mutate(s.id)}><Trash2 size={13} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {showAdd && <SupplierModal onClose={() => setShowAdd(false)} />}
      {editSup && <SupplierModal supplier={editSup} onClose={() => setEditSup(null)} />}
    </div>
  )
}

// ─── NotificationsPage ────────────────────────────────────────────────────────
const SEVERITY_COLORS = { critical: 'badge-danger', warning: 'badge-warning', info: 'badge-info' }
const TYPE_LABELS = { low_stock: 'Low Stock', expiry_warning: 'Expiring', expired: 'Expired', reorder: 'Reorder', discontinued: 'Discontinued' }

export function NotificationsPage() {
  const qc = useQueryClient()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { data, isLoading } = useQuery({
    queryKey: ['notifications', unreadOnly],
    queryFn: () => api.get(`/notifications?unread_only=${unreadOnly}`).then(r => r.data),
    refetchInterval: 30000,
  })
  const markRead = (id) => api.put(`/notifications/${id}/read`).then(() => qc.invalidateQueries(['notifications']))
  const markAllRead = () => api.put('/notifications/mark-all-read').then(() => { qc.invalidateQueries(['notifications']); toast.success('All marked as read') })
  const notifications = data?.data || []
  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Notifications</h1><p className="page-subtitle">{notifications.filter(n => !n.is_read).length} unread</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn ${unreadOnly ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setUnreadOnly(p => !p)}><Bell size={15} /> {unreadOnly ? 'Show All' : 'Unread Only'}</button>
          {notifications.some(n => !n.is_read) && <button className="btn btn-secondary" onClick={markAllRead}><BellOff size={15} /> Mark All Read</button>}
        </div>
      </div>
      {isLoading ? <div className="loading">Loading...</div> : notifications.length === 0 ? (
        <div className="empty-state"><Bell size={40} /><p>{unreadOnly ? 'No unread notifications' : 'All clear!'}</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map(n => (
            <div key={n.id} onClick={() => !n.is_read && markRead(n.id)} style={{
              background: n.is_read ? 'var(--bg-card)' : 'rgba(59,130,246,0.06)',
              border: `1px solid ${n.is_read ? 'var(--border)' : 'rgba(59,130,246,0.25)'}`,
              borderRadius: 'var(--radius-lg)', padding: '14px 18px',
              cursor: n.is_read ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 12,
            }}>
              {!n.is_read && <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0 }} />}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span className={`badge ${SEVERITY_COLORS[n.severity] || 'badge-gray'}`}>{n.severity?.toUpperCase()}</span>
                  <span className="badge badge-gray">{TYPE_LABELS[n.type] || n.type}</span>
                  {n.medicine && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{n.medicine.name}</span>}
                </div>
                <div style={{ fontSize: 14 }}>{n.message}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{format(new Date(n.created_at), 'dd MMM yyyy, hh:mm a')}</div>
              </div>
              {!n.is_read && <span style={{ fontSize: 12, color: 'var(--accent)' }}>Click to dismiss</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── ReportsPage ──────────────────────────────────────────────────────────────
export function ReportsPage() {
  const [dateRange, setDateRange] = useState({ from: format(new Date(new Date().setDate(1)), 'yyyy-MM-dd'), to: format(new Date(), 'yyyy-MM-dd') })
  const [downloading, setDownloading] = useState(false)

  const { data: salesData } = useQuery({
    queryKey: ['report-sales', dateRange],
    queryFn: () => api.get(`/reports/sales?from=${dateRange.from}&to=${dateRange.to}`).then(r => r.data),
  })

  const downloadPDF = async () => {
    setDownloading(true)
    try {
      const res = await api.get(`/reports/sales?from=${dateRange.from}&to=${dateRange.to}&format=pdf`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url; a.download = `sales-report-${dateRange.from}-to-${dateRange.to}.pdf`; a.click()
      URL.revokeObjectURL(url)
      toast.success('PDF downloaded')
    } catch { toast.error('Download failed') }
    finally { setDownloading(false) }
  }

  const downloadExcel = async () => {
    try {
      const { utils, writeFile } = await import('xlsx')
      const rows = (salesData?.data || []).map(s => ({
        Date: format(new Date(s.sold_at), 'dd/MM/yyyy HH:mm'),
        Medicine: s.medicine?.name, Quantity: s.quantity_sold,
        'Price/Unit': s.price_per_unit, 'Discount%': s.discount_percent,
        Total: s.total_amount, Payment: s.payment_mode,
        Customer: s.customer_name || '', 'Sold By': s.sold_by || '',
      }))
      const ws = utils.json_to_sheet(rows)
      const wb = utils.book_new(); utils.book_append_sheet(wb, ws, 'Sales')
      writeFile(wb, `sales-report-${dateRange.from}-to-${dateRange.to}.xlsx`)
      toast.success('Excel downloaded')
    } catch { toast.error('Export failed') }
  }

  const total = salesData?.total || 0
  const count = salesData?.data?.length || 0

  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Reports</h1><p className="page-subtitle">Generate and export sales reports</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={downloadExcel}><Download size={15} /> Excel</button>
          <button className="btn btn-primary" onClick={downloadPDF} disabled={downloading}><FileText size={15} /> {downloading ? 'Generating...' : 'PDF'}</button>
        </div>
      </div>

      {/* Date filter */}
      <div className="card" style={{ marginBottom: 20, display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ margin: 0 }}>From</label>
          <input type="date" style={{ width: 160 }} value={dateRange.from} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
          <label style={{ margin: 0 }}>To</label>
          <input type="date" style={{ width: 160 }} value={dateRange.to} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 24 }}>
          <div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total Transactions</div><div style={{ fontSize: 24, fontWeight: 700 }}>{count}</div></div>
          <div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total Revenue</div><div style={{ fontSize: 24, fontWeight: 700, color: 'var(--success)' }}>₹{parseFloat(total).toFixed(2)}</div></div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          {count === 0 ? <div className="empty-state"><FileText size={40} /><p>No sales in this period</p></div> : (
            <table>
              <thead><tr><th>Date</th><th>Medicine</th><th>Qty</th><th>Price/Unit</th><th>Discount</th><th>Total</th><th>Payment</th><th>Customer</th></tr></thead>
              <tbody>
                {(salesData?.data || []).map(s => (
                  <tr key={s.id}>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{format(new Date(s.sold_at), 'dd MMM yy')}</td>
                    <td style={{ fontWeight: 500 }}>{s.medicine?.name}</td>
                    <td>{s.quantity_sold}</td>
                    <td>₹{parseFloat(s.price_per_unit).toFixed(2)}</td>
                    <td>{s.discount_percent > 0 ? `${s.discount_percent}%` : '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--success)' }}>₹{parseFloat(s.total_amount).toFixed(2)}</td>
                    <td><span className="badge badge-info">{s.payment_mode}</span></td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.customer_name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

export default SuppliersPage
