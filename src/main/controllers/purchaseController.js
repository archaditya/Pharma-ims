const { sequelize, Purchase, Medicine, Stock, Supplier } = require('../config/models')
const { Op } = require('sequelize')
const { asyncHandler } = require('../middleware/errorHandler')

exports.list = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, from, to, supplier_id, medicine_id } = req.query
  const where = {}

  if (from && to) where.purchased_at = { [Op.between]: [new Date(from), new Date(to)] }
  if (supplier_id) where.supplier_id = supplier_id
  if (medicine_id) where.medicine_id = medicine_id

  const { count, rows } = await Purchase.findAndCountAll({
    where,
    include: [
      { model: Medicine, as: 'medicine', attributes: ['id', 'name', 'pack_size_label'] },
      { model: Supplier, as: 'supplier', attributes: ['id', 'name', 'phone'] },
    ],
    order: [['purchased_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit),
  })

  res.json({
    data: rows,
    meta: { total: count, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(count / parseInt(limit)) },
  })
})

exports.create = asyncHandler(async (req, res) => {
  const {
    medicine_id, supplier_id, quantity_bought, cost_per_unit,
    invoice_no, batch_no, expiry_date, notes,
  } = req.body

  // SQLite uses file-level locking via transactions — safe for single-user desktop apps
  const result = await sequelize.transaction(async (t) => {
    const total_cost = cost_per_unit * quantity_bought

    const purchase = await Purchase.create({
      medicine_id, supplier_id, quantity_bought, cost_per_unit,
      total_cost, invoice_no, batch_no, expiry_date, notes,
    }, { transaction: t })

    // Increase stock (or create if not exists)
    let stock = await Stock.findOne({ where: { medicine_id }, transaction: t })

    if (stock) {
      await stock.update({
        quantity: stock.quantity + quantity_bought,
        batch_no: batch_no || stock.batch_no,
        expiry_date: expiry_date || stock.expiry_date,
        purchase_price: cost_per_unit,
      }, { transaction: t })
    } else {
      stock = await Stock.create({
        medicine_id,
        quantity: quantity_bought,
        batch_no,
        expiry_date,
        purchase_price: cost_per_unit,
      }, { transaction: t })
    }

    return { purchase, new_stock: stock.quantity }
  })

  res.status(201).json({
    data: result.purchase,
    new_stock: result.new_stock,
    message: 'Purchase recorded and stock updated',
  })
})

exports.getById = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findByPk(req.params.id, {
    include: [
      { model: Medicine, as: 'medicine' },
      { model: Supplier, as: 'supplier' },
    ],
  })
  if (!purchase) return res.status(404).json({ error: 'Purchase not found' })
  res.json({ data: purchase })
})
