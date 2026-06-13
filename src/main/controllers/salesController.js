const { sequelize, Sale, Medicine, Stock } = require('../config/models')
const { Op } = require('sequelize')
const { asyncHandler } = require('../middleware/errorHandler')

// GET /api/sales
exports.list = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, from, to, medicine_id, payment_mode } = req.query
  const where = {}

  if (from && to) where.sold_at = { [Op.between]: [new Date(from), new Date(to)] }
  else if (from) where.sold_at = { [Op.gte]: new Date(from) }
  if (medicine_id) where.medicine_id = medicine_id
  if (payment_mode) where.payment_mode = payment_mode

  const { count, rows } = await Sale.findAndCountAll({
    where,
    include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name', 'pack_size_label'] }],
    order: [['sold_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit),
  })

  res.json({
    data: rows,
    meta: { total: count, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(count / parseInt(limit)) },
  })
})

// POST /api/sales — sell medicine (reduces stock atomically)
exports.create = asyncHandler(async (req, res) => {
  const {
    medicine_id,
    quantity_sold,
    price_per_unit,
    discount_percent = 0,
    customer_name,
    customer_phone,
    prescription_no,
    payment_mode = 'cash',
    sold_by,
    notes,
  } = req.body

  // Use a transaction to ensure stock deduction and sale creation are atomic
  // Note: SQLite uses file-level locking (not row-level like MySQL), which is
  // perfectly safe for a single-user desktop app. The transaction ensures atomicity.
  const result = await sequelize.transaction(async (t) => {
    const stock = await Stock.findOne({
      where: { medicine_id },
      transaction: t,
    })

    if (!stock) throw Object.assign(new Error('Stock record not found for this medicine'), { statusCode: 404 })
    if (stock.quantity < quantity_sold)
      throw Object.assign(
        new Error(`Insufficient stock. Available: ${stock.quantity}, Requested: ${quantity_sold}`),
        { statusCode: 400 }
      )

    // Reduce stock
    await stock.update({ quantity: stock.quantity - quantity_sold }, { transaction: t })

    // Calculate total
    const discountAmount = (price_per_unit * quantity_sold * discount_percent) / 100
    const total_amount = price_per_unit * quantity_sold - discountAmount

    const sale = await Sale.create({
      medicine_id, quantity_sold, price_per_unit, discount_percent,
      total_amount, customer_name, customer_phone, prescription_no,
      payment_mode, sold_by, notes,
    }, { transaction: t })

    return { sale, remaining_stock: stock.quantity - quantity_sold }
  })

  res.status(201).json({
    data: result.sale,
    remaining_stock: result.remaining_stock,
    message: 'Sale recorded successfully',
  })
})

// GET /api/sales/summary — daily/monthly totals
exports.summary = asyncHandler(async (req, res) => {
  const { period = 'today' } = req.query
  let startDate

  const now = new Date()
  if (period === 'today') startDate = new Date(now.setHours(0, 0, 0, 0))
  else if (period === 'week') startDate = new Date(now.setDate(now.getDate() - 7))
  else if (period === 'month') startDate = new Date(now.setMonth(now.getMonth() - 1))
  else if (period === 'year') startDate = new Date(now.setFullYear(now.getFullYear() - 1))

  const [summary] = await sequelize.query(`
    SELECT
      COUNT(*) as total_transactions,
      SUM(quantity_sold) as total_units_sold,
      SUM(total_amount) as total_revenue,
      AVG(total_amount) as avg_sale_value
    FROM sales
    WHERE sold_at >= :startDate AND deleted_at IS NULL
  `, { replacements: { startDate: startDate.toISOString() }, type: sequelize.QueryTypes.SELECT })

  const topMedicines = await sequelize.query(`
    SELECT m.name, SUM(s.quantity_sold) as total_sold, SUM(s.total_amount) as revenue
    FROM sales s
    JOIN medicines m ON s.medicine_id = m.id
    WHERE s.sold_at >= :startDate AND s.deleted_at IS NULL
    GROUP BY s.medicine_id, m.name
    ORDER BY total_sold DESC
    LIMIT 10
  `, { replacements: { startDate: startDate.toISOString() }, type: sequelize.QueryTypes.SELECT })

  res.json({ data: { summary, top_medicines: topMedicines } })
})

// DELETE /api/sales/:id — void a sale (restores stock)
exports.remove = asyncHandler(async (req, res) => {
  await sequelize.transaction(async (t) => {
    const sale = await Sale.findByPk(req.params.id, { transaction: t })
    if (!sale) throw Object.assign(new Error('Sale not found'), { statusCode: 404 })

    const stock = await Stock.findOne({ where: { medicine_id: sale.medicine_id }, transaction: t })
    if (stock) await stock.update({ quantity: stock.quantity + sale.quantity_sold }, { transaction: t })

    await sale.destroy({ transaction: t })
  })

  res.json({ message: 'Sale voided and stock restored' })
})
