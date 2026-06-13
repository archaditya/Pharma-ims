// ─── purchases.js ─────────────────────────────────────────────────────────────
const { Router } = require('express')
const { authenticate, authorize } = require('../middleware/auth')

// Purchases
const purchasesRouter = Router()
const pc = require('../controllers/purchaseController')
purchasesRouter.use(authenticate)
purchasesRouter.get('/', pc.list)
purchasesRouter.get('/:id', pc.getById)
purchasesRouter.post('/', authorize('admin', 'manager'), pc.create)
module.exports.purchasesRouter = purchasesRouter

// Suppliers
const suppliersRouter = Router()
const { Supplier } = require('../config/models')
const { asyncHandler } = require('../middleware/errorHandler')
suppliersRouter.use(authenticate)
suppliersRouter.get('/', asyncHandler(async (req, res) => {
  const suppliers = await Supplier.findAll({ order: [['name', 'ASC']] })
  res.json({ data: suppliers })
}))
suppliersRouter.post('/', authorize('admin', 'manager'), asyncHandler(async (req, res) => {
  const supplier = await Supplier.create(req.body)
  res.status(201).json({ data: supplier })
}))
suppliersRouter.put('/:id', authorize('admin', 'manager'), asyncHandler(async (req, res) => {
  const supplier = await Supplier.findByPk(req.params.id)
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' })
  await supplier.update(req.body)
  res.json({ data: supplier })
}))
suppliersRouter.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const supplier = await Supplier.findByPk(req.params.id)
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' })
  await supplier.destroy()
  res.json({ message: 'Supplier deleted' })
}))
module.exports.suppliersRouter = suppliersRouter

// Stock
const stockRouter = Router()
const { Stock, Medicine, sequelize } = require('../config/models')
const { Op } = require('sequelize')
stockRouter.use(authenticate)
stockRouter.get('/', asyncHandler(async (req, res) => {
  const { low_stock, expiring } = req.query
  let where = {}
  if (low_stock === 'true') where = sequelize.literal('quantity <= min_threshold')
  if (expiring === 'true') where = { expiry_date: { [Op.lte]: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }, quantity: { [Op.gt]: 0 } }
  const stock = await Stock.findAll({
    where,
    include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name', 'manufacturer_name', 'pack_size_label'] }],
    order: [['quantity', 'ASC']],
  })
  res.json({ data: stock })
}))
stockRouter.put('/:id', authorize('admin', 'manager'), asyncHandler(async (req, res) => {
  const stock = await Stock.findByPk(req.params.id)
  if (!stock) return res.status(404).json({ error: 'Stock not found' })
  await stock.update(req.body)
  res.json({ data: stock, message: 'Stock updated' })
}))
module.exports.stockRouter = stockRouter

// Notifications
const notifRouter = Router()
const { Notification } = require('../config/models')
notifRouter.use(authenticate)
notifRouter.get('/', asyncHandler(async (req, res) => {
  const { unread_only } = req.query
  const where = unread_only === 'true' ? { is_read: false } : {}
  const notifications = await Notification.findAll({
    where,
    include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name'] }],
    order: [['created_at', 'DESC']],
    limit: 100,
  })
  res.json({ data: notifications })
}))
notifRouter.put('/:id/read', asyncHandler(async (req, res) => {
  await Notification.update({ is_read: true }, { where: { id: req.params.id } })
  res.json({ message: 'Marked as read' })
}))
notifRouter.put('/mark-all-read', asyncHandler(async (req, res) => {
  await Notification.update({ is_read: true }, { where: { is_read: false } })
  res.json({ message: 'All notifications marked as read' })
}))
module.exports.notifRouter = notifRouter

// Dashboard
const dashboardRouter = Router()
const dc = require('../controllers/dashboardController')
dashboardRouter.use(authenticate)
dashboardRouter.get('/', dc.getStats)
module.exports.dashboardRouter = dashboardRouter

// Upload
const uploadRouter = Router()
const { upload } = require('../utils/fileUpload')
const uc = require('../controllers/uploadController')
uploadRouter.use(authenticate, authorize('admin', 'manager'))
uploadRouter.post('/medicines', upload.single('file'), uc.uploadMedicines)
uploadRouter.post('/stock', upload.single('file'), uc.uploadStock)
uploadRouter.get('/template', uc.downloadTemplate)
module.exports.uploadRouter = uploadRouter

// Auth
const authRouter = Router()
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { User } = require('../config/models')
const { authLimiter } = require('../middleware/rateLimiter')
const { asyncHandler: ah } = require('../middleware/errorHandler')
authRouter.post('/login', authLimiter, ah(async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' })
  const user = await User.findOne({ where: { email: email.toLowerCase() } })
  if (!user || !await bcrypt.compare(password, user.password_hash))
    return res.status(401).json({ error: 'Invalid credentials' })
  if (!user.is_active) return res.status(403).json({ error: 'Account disabled' })
  await user.update({ last_login: new Date() })
  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET || 'dev-secret-change-in-production',
    { expiresIn: '12h' }
  )
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } })
}))
authRouter.post('/register', ah(async (req, res) => {
  const { name, email, password, role = 'staff' } = req.body
  const hash = await bcrypt.hash(password, 12)
  const user = await User.create({ name, email: email.toLowerCase(), password_hash: hash, role })
  res.status(201).json({ message: 'User created', data: { id: user.id, name: user.name, email: user.email, role: user.role } })
}))
authRouter.get('/me', require('../middleware/auth').authenticate, (req, res) => res.json({ data: req.user }))
module.exports.authRouter = authRouter

// Reports
const reportsRouter = Router()
const PDFDocument = require('pdfkit')
reportsRouter.use(authenticate)
reportsRouter.get('/sales', asyncHandler(async (req, res) => {
  const { from, to, format = 'json' } = req.query
  const where = {}
  const { Sale } = require('../config/models')
  if (from) where.sold_at = { [Op.gte]: new Date(from) }
  if (to) where.sold_at = { ...where.sold_at, [Op.lte]: new Date(to) }
  const sales = await Sale.findAll({
    where,
    include: [{ model: Medicine, as: 'medicine', attributes: ['name', 'manufacturer_name'] }],
    order: [['sold_at', 'DESC']],
  })
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', 'attachment; filename="sales-report.pdf"')
    const doc = new PDFDocument({ margin: 40 })
    doc.pipe(res)
    doc.fontSize(18).text('Sales Report', { align: 'center' })
    doc.moveDown()
    doc.fontSize(10).text(`Period: ${from || 'All time'} to ${to || 'Now'}`)
    doc.moveDown()
    const total = sales.reduce((acc, s) => acc + parseFloat(s.total_amount), 0)
    doc.text(`Total Revenue: ₹${total.toFixed(2)}   |   Total Transactions: ${sales.length}`)
    doc.moveDown()
    sales.slice(0, 200).forEach((s) => {
      doc.text(`${new Date(s.sold_at).toLocaleDateString('en-IN')} | ${s.medicine?.name} | Qty: ${s.quantity_sold} | ₹${s.total_amount}`)
    })
    doc.end()
  } else {
    res.json({ data: sales, total: sales.reduce((a, s) => a + parseFloat(s.total_amount), 0) })
  }
}))
module.exports.reportsRouter = reportsRouter
