import { useQuery } from '@tanstack/react-query'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'
import { TrendingUp, Package, AlertTriangle, IndianRupee, ShoppingCart, Clock } from 'lucide-react'
import api from '../utils/api'
import { format } from 'date-fns'

const StatCard = ({ label, value, sub, icon: Icon, color = 'var(--accent)', prefix = '' }) => (
  <div className="stat-card">
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{prefix}{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
      <div className="stat-icon" style={{ background: `${color}22` }}>
        <Icon size={20} color={color} />
      </div>
    </div>
  </div>
)

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard').then(r => r.data.data),
    refetchInterval: 5 * 60 * 1000,
  })

  if (isLoading) return <div className="loading">Loading dashboard...</div>

  const { overview = {}, sales = {}, sales_trend = [], top_selling = [], recent_sales = [] } = data || {}

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Overview for {format(new Date(), 'dd MMMM yyyy')}</p>
        </div>
      </div>

      {/* Stats grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 28 }}>
        <StatCard label="Today's Revenue" value={parseFloat(overview.total_stock_value || 0).toFixed(0)} prefix="₹" icon={IndianRupee} color="var(--success)" sub={`${sales.today?.count || 0} transactions`} />
        <StatCard label="Total Medicines" value={overview.total_medicines || 0} icon={Package} sub="Active items" />
        <StatCard label="Stock Value" value={`₹${parseFloat(overview.total_stock_value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`} icon={TrendingUp} color="var(--info)" sub={`${overview.total_stock_units || 0} units`} />
        <StatCard label="Low Stock" value={overview.low_stock_count || 0} icon={AlertTriangle} color="var(--warning)" sub="Items need reorder" />
        <StatCard label="Expiring Soon" value={overview.expiring_count || 0} icon={Clock} color="var(--danger)" sub="Within 30 days" />
        <StatCard label="Month Revenue" value={`₹${parseFloat(sales.month?.revenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`} icon={ShoppingCart} color="var(--accent)" sub={`${sales.month?.count || 0} sales`} />
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* Sales trend */}
        <div className="card">
          <h3 style={{ marginBottom: 20, fontWeight: 600 }}>7-Day Sales Trend</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={sales_trend}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => format(new Date(v), 'dd MMM')} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `₹${(v/1000).toFixed(0)}k`} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => [`₹${parseFloat(v).toFixed(2)}`, 'Revenue']}
                labelFormatter={(l) => format(new Date(l), 'dd MMM yyyy')}
              />
              <Area type="monotone" dataKey="revenue" stroke="#3b82f6" fill="url(#revGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Top selling */}
        <div className="card">
          <h3 style={{ marginBottom: 20, fontWeight: 600 }}>Top Selling (30 days)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={top_selling} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} width={120} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => [v, 'Units sold']}
              />
              <Bar dataKey="total_sold" fill="#3b82f6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent sales */}
      <div className="card">
        <h3 style={{ marginBottom: 16, fontWeight: 600 }}>Recent Sales</h3>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Qty</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {recent_sales.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No sales today</td></tr>
              ) : recent_sales.map(s => (
                <tr key={s.id}>
                  <td>{s.medicine?.name}</td>
                  <td>{s.quantity_sold}</td>
                  <td className="text-success">₹{parseFloat(s.total_amount).toFixed(2)}</td>
                  <td><span className="badge badge-info">{s.payment_mode}</span></td>
                  <td style={{ color: 'var(--text-muted)' }}>{format(new Date(s.sold_at), 'hh:mm a')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
