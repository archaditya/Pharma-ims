const { Op } = require('sequelize')
const { Medicine, Stock } = require('../config/models')
const { asyncHandler } = require('../middleware/errorHandler')

// GET /api/medicines
exports.list = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    sort = 'name',
    order = 'ASC',
    type,
    therapeutic_class,
    is_discontinued,
    manufacturer,
    low_stock,
  } = req.query

  const where = {}
  if (type) where.type = type
  if (therapeutic_class) where.therapeutic_class = therapeutic_class
  if (is_discontinued !== undefined) where.is_discontinued = is_discontinued === 'true'
  if (manufacturer) where.manufacturer_name = { [Op.like]: `%${manufacturer}%` }

  const offset = (parseInt(page) - 1) * parseInt(limit)

  const { count, rows } = await Medicine.findAndCountAll({
    where,
    include: [{
      model: Stock,
      as: 'stock',
      attributes: ['quantity', 'min_threshold', 'expiry_date', 'batch_no'],
      ...(low_stock === 'true' && {
        where: { quantity: { [Op.lte]: Stock.sequelize.col('stock.min_threshold') } },
        required: true,
      }),
    }],
    order: [[sort, order.toUpperCase()]],
    limit: parseInt(limit),
    offset,
  })

  res.json({
    data: rows,
    meta: {
      total: count,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(count / parseInt(limit)),
    },
  })
})

// GET /api/medicines/search
exports.search = asyncHandler(async (req, res) => {
  const { q, limit = 20 } = req.query
  if (!q || q.trim().length < 2) return res.json({ data: [] })

  const results = await Medicine.findAll({
    where: {
      [Op.or]: [
        { name: { [Op.like]: `%${q}%` } },
        { short_composition1: { [Op.like]: `%${q}%` } },
        { short_composition2: { [Op.like]: `%${q}%` } },
        { manufacturer_name: { [Op.like]: `%${q}%` } },
      ],
    },
    include: [{ model: Stock, as: 'stock', attributes: ['quantity', 'expiry_date'] }],
    limit: parseInt(limit),
    order: [['name', 'ASC']],
  })

  res.json({ data: results })
})

// GET /api/medicines/:id
exports.getById = asyncHandler(async (req, res) => {
  const medicine = await Medicine.findByPk(req.params.id, {
    include: [{ model: Stock, as: 'stock' }],
  })
  if (!medicine) return res.status(404).json({ error: 'Medicine not found' })
  res.json({ data: medicine })
})

// POST /api/medicines
exports.create = asyncHandler(async (req, res) => {
  const medicine = await Medicine.create(req.body)
  // Create initial stock entry
  await Stock.create({ medicine_id: medicine.id, quantity: 0 })
  res.status(201).json({ data: medicine, message: 'Medicine created successfully' })
})

// PUT /api/medicines/:id
exports.update = asyncHandler(async (req, res) => {
  const medicine = await Medicine.findByPk(req.params.id)
  if (!medicine) return res.status(404).json({ error: 'Medicine not found' })

  await medicine.update(req.body)
  res.json({ data: medicine, message: 'Medicine updated successfully' })
})

// DELETE /api/medicines/:id
exports.remove = asyncHandler(async (req, res) => {
  const medicine = await Medicine.findByPk(req.params.id)
  if (!medicine) return res.status(404).json({ error: 'Medicine not found' })

  await medicine.destroy() // soft delete (paranoid: true)
  res.json({ message: 'Medicine deleted successfully' })
})
