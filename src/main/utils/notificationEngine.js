const { Op } = require('sequelize')
const { Stock, Medicine, Notification, sequelize } = require('../config/models')
const { addDays, isBefore, parseISO } = require('date-fns')
const logger = require('./logger')

const generateNotifications = async () => {
  logger.info('[Notifications] Running notification check...')
  const created = []

  try {
    // ── 1. Low stock ──────────────────────────────────────────────────────────
    const lowStock = await Stock.findAll({
      where: { quantity: { [Op.gt]: 0, [Op.lte]: sequelize.col('min_threshold') } },
      include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name'] }],
    })

    for (const stock of lowStock) {
      const exists = await Notification.findOne({
        where: {
          type: 'low_stock',
          stock_id: stock.id,
          is_read: false,
          created_at: { [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      })
      if (!exists) {
        created.push(await Notification.create({
          type: 'low_stock',
          medicine_id: stock.medicine_id,
          stock_id: stock.id,
          severity: stock.quantity <= 5 ? 'critical' : 'warning',
          message: `Low stock: ${stock.medicine?.name} — only ${stock.quantity} units left (threshold: ${stock.min_threshold})`,
        }))
      }
    }

    // ── 2. Out of stock ───────────────────────────────────────────────────────
    const outOfStock = await Stock.findAll({
      where: { quantity: 0 },
      include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name'] }],
    })

    for (const stock of outOfStock) {
      const exists = await Notification.findOne({
        where: {
          type: 'reorder',
          stock_id: stock.id,
          is_read: false,
          created_at: { [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      })
      if (!exists) {
        created.push(await Notification.create({
          type: 'reorder',
          medicine_id: stock.medicine_id,
          stock_id: stock.id,
          severity: 'critical',
          message: `Out of stock: ${stock.medicine?.name} — please reorder immediately`,
        }))
      }
    }

    // ── 3. Expiring within 30 days ────────────────────────────────────────────
    const thirtyDaysFromNow = addDays(new Date(), 30)
    const expiringSoon = await Stock.findAll({
      where: {
        expiry_date: { [Op.between]: [new Date(), thirtyDaysFromNow] },
        quantity: { [Op.gt]: 0 },
      },
      include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name'] }],
    })

    for (const stock of expiringSoon) {
      const exists = await Notification.findOne({
        where: {
          type: 'expiry_warning',
          stock_id: stock.id,
          is_read: false,
        },
      })
      if (!exists) {
        const daysLeft = Math.ceil((new Date(stock.expiry_date) - new Date()) / (1000 * 60 * 60 * 24))
        created.push(await Notification.create({
          type: 'expiry_warning',
          medicine_id: stock.medicine_id,
          stock_id: stock.id,
          severity: daysLeft <= 7 ? 'critical' : 'warning',
          message: `Expiring soon: ${stock.medicine?.name} (Batch ${stock.batch_no}) — expires in ${daysLeft} days`,
        }))
      }
    }

    // ── 4. Already expired ────────────────────────────────────────────────────
    const expired = await Stock.findAll({
      where: {
        expiry_date: { [Op.lt]: new Date() },
        quantity: { [Op.gt]: 0 },
      },
      include: [{ model: Medicine, as: 'medicine', attributes: ['id', 'name'] }],
    })

    for (const stock of expired) {
      const exists = await Notification.findOne({
        where: { type: 'expired', stock_id: stock.id, is_read: false },
      })
      if (!exists) {
        created.push(await Notification.create({
          type: 'expired',
          medicine_id: stock.medicine_id,
          stock_id: stock.id,
          severity: 'critical',
          message: `EXPIRED: ${stock.medicine?.name} (Batch ${stock.batch_no}) expired on ${stock.expiry_date} — remove from shelf`,
        }))
      }
    }

    logger.info(`[Notifications] Created ${created.length} new notifications`)
    return created.length
  } catch (err) {
    logger.error('[Notifications] Error generating notifications:', err)
    return 0
  }
}

// Export runner — called on server start and periodically
const startNotificationScheduler = () => {
  generateNotifications()
  // Re-run every hour
  setInterval(generateNotifications, 60 * 60 * 1000)
}

module.exports = { generateNotifications, startNotificationScheduler }
