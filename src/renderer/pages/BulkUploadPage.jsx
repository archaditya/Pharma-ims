import { useState, useRef } from 'react'
import { Upload, FileSpreadsheet, FileText, Download, CheckCircle, XCircle, AlertCircle, X } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../utils/api'

const UploadZone = ({ onFile, accept, uploading }) => {
  const inputRef = useRef()
  const [dragging, setDragging] = useState(false)

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => !uploading && inputRef.current?.click()}
      style={{
        border: `2px dashed ${dragging ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 'var(--radius-lg)',
        padding: '48px 24px',
        textAlign: 'center',
        cursor: uploading ? 'not-allowed' : 'pointer',
        transition: 'all 0.2s',
        background: dragging ? 'rgba(59,130,246,0.05)' : 'transparent',
        opacity: uploading ? 0.6 : 1,
      }}
    >
      <input ref={inputRef} type="file" accept={accept} style={{ display: 'none' }} onChange={e => e.target.files[0] && onFile(e.target.files[0])} />
      <Upload size={36} color="var(--text-muted)" style={{ marginBottom: 12 }} />
      <p style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
        {uploading ? 'Uploading...' : 'Drop file here or click to browse'}
      </p>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>
        Supports: .csv, .xlsx, .xls (Max 20MB)
      </p>
    </div>
  )
}

const ResultCard = ({ result, onClose }) => {
  if (!result) return null
  const success = result.success
  return (
    <div style={{
      border: `1px solid ${success ? 'rgba(34,197,94,0.3)' : 'rgba(245,158,11,0.3)'}`,
      background: success ? 'rgba(34,197,94,0.05)' : 'rgba(245,158,11,0.05)',
      borderRadius: 'var(--radius-lg)',
      padding: 20,
      marginTop: 20,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {success ? <CheckCircle size={18} color="var(--success)" /> : <AlertCircle size={18} color="var(--warning)" />}
          <span style={{ fontWeight: 600 }}>{result.message}</span>
        </div>
        <button className="btn-icon" onClick={onClose}><X size={14} /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: result.result?.errors?.length > 0 ? 12 : 0 }}>
        {[
          { label: 'Total Rows', val: result.result?.total },
          { label: 'Inserted', val: result.result?.inserted, color: 'var(--success)' },
          { label: 'Updated', val: result.result?.updated, color: 'var(--info)' },
          { label: 'Skipped / Errors', val: (result.result?.skipped || 0) + (result.result?.errors?.length || 0), color: 'var(--danger)' },
        ].map(({ label, val, color }) => (
          <div key={label} style={{ background: 'var(--bg-card)', borderRadius: 8, padding: '10px 14px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: color || 'var(--text-primary)' }}>{val ?? 0}</div>
          </div>
        ))}
      </div>
      {result.result?.errors?.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', color: 'var(--danger)', fontSize: 13 }}>
            Show {result.result.errors.length} error(s)
          </summary>
          <div style={{ marginTop: 8, maxHeight: 200, overflowY: 'auto' }}>
            {result.result.errors.slice(0, 50).map((e, i) => (
              <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                <XCircle size={12} style={{ marginRight: 6, color: 'var(--danger)', display: 'inline' }} />
                Row {e.row}: {e.error}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export default function BulkUploadPage() {
  const [uploadResult, setUploadResult] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMode, setUploadMode] = useState('upsert')
  const [activeTab, setActiveTab] = useState('medicines') // 'medicines' | 'stock'

  const handleUpload = async (file) => {
    setUploading(true)
    setUploadResult(null)
    const formData = new FormData()
    formData.append('file', file)
    formData.append('mode', uploadMode)

    try {
      const endpoint = activeTab === 'medicines' ? '/upload/medicines' : '/upload/stock'
      const res = await api.post(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setUploadResult(res.data)
      if (res.data.success) toast.success(res.data.message)
      else toast.error(`Upload completed with errors`)
    } catch (err) {
      const msg = err.response?.data?.error || 'Upload failed'
      toast.error(msg)
      setUploadResult({ success: false, message: msg, result: { total: 0, inserted: 0, updated: 0, skipped: 0, errors: [] } })
    } finally {
      setUploading(false)
    }
  }

  const downloadTemplate = async () => {
    try {
      const res = await api.get(`/upload/template?type=${activeTab}`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `${activeTab}_template.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download template')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Bulk Upload</h1>
          <p className="page-subtitle">Import medicines and stock data from CSV or Excel files</p>
        </div>
        <button className="btn btn-secondary" onClick={downloadTemplate}>
          <Download size={16} /> Download Template
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: 'var(--bg-secondary)', padding: 4, borderRadius: 'var(--radius)', width: 'fit-content' }}>
        {[{ key: 'medicines', label: 'Medicine Data', icon: FileSpreadsheet }, { key: 'stock', label: 'Stock / Quantities', icon: FileText }].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => { setActiveTab(key); setUploadResult(null) }}
            className="btn"
            style={{
              background: activeTab === key ? 'var(--bg-card)' : 'transparent',
              color: activeTab === key ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: activeTab === key ? '1px solid var(--border)' : '1px solid transparent',
              gap: 8,
            }}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 24 }}>
        {/* Upload zone */}
        <div>
          <div className="card" style={{ marginBottom: 20 }}>
            <UploadZone onFile={handleUpload} accept=".csv,.xlsx,.xls" uploading={uploading} />
          </div>
          <ResultCard result={uploadResult} onClose={() => setUploadResult(null)} />
        </div>

        {/* Settings + Instructions */}
        <div>
          {/* Upload mode */}
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ marginBottom: 14, fontWeight: 600, fontSize: 14 }}>Upload Mode</h3>
            {[
              { val: 'upsert', label: 'Upsert (recommended)', desc: 'Insert new + update existing records' },
              { val: 'insert', label: 'Insert only', desc: 'Skip rows with duplicate names' },
              { val: 'replace', label: 'Replace', desc: 'Overwrite all matching records' },
            ].map(({ val, label, desc }) => (
              <label key={val} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer',
                padding: '8px 0', borderBottom: '1px solid var(--border)', lastChild: 'no-border'
              }}>
                <input
                  type="radio" name="mode" value={val}
                  checked={uploadMode === val}
                  onChange={() => setUploadMode(val)}
                  style={{ width: 'auto', marginTop: 2 }}
                />
                <div>
                  <div style={{ fontWeight: 500 }}>{label}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{desc}</div>
                </div>
              </label>
            ))}
          </div>

          {/* Instructions */}
          <div className="card">
            <h3 style={{ marginBottom: 12, fontWeight: 600, fontSize: 14 }}>
              {activeTab === 'medicines' ? 'Medicine File Format' : 'Stock File Format'}
            </h3>
            {activeTab === 'medicines' ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                <p>Required columns:</p>
                <ul style={{ paddingLeft: 16, marginTop: 4 }}>
                  <li><code style={{ color: 'var(--accent)' }}>name</code> — medicine name (required)</li>
                  <li><code style={{ color: 'var(--accent)' }}>price</code> — MRP in ₹</li>
                  <li><code style={{ color: 'var(--accent)' }}>manufacturer_name</code></li>
                  <li><code style={{ color: 'var(--accent)' }}>type</code> — e.g. allopathy</li>
                  <li><code style={{ color: 'var(--accent)' }}>is_discontinued</code> — TRUE/FALSE</li>
                </ul>
                <p style={{ marginTop: 12 }}>Max rows: 50,000 per file</p>
                <p>Download the template for all supported columns.</p>
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                <p>Required columns:</p>
                <ul style={{ paddingLeft: 16, marginTop: 4 }}>
                  <li><code style={{ color: 'var(--accent)' }}>medicine_id</code> — ID from medicines table</li>
                  <li><code style={{ color: 'var(--accent)' }}>quantity</code> — current stock</li>
                  <li><code style={{ color: 'var(--accent)' }}>batch_no</code> — batch number</li>
                  <li><code style={{ color: 'var(--accent)' }}>expiry_date</code> — YYYY-MM-DD</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
