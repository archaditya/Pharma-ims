const { sequelize, Medicine, Stock, Sale, Purchase, Notification } = require('../config/models')
const { Op } = require('sequelize')
const { asyncHandler } = require('../middleware/errorHandler')

exports.getStats = asyncHandler(async (req, res) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const [
    totalMedicines,
    totalStock,
    lowStockCount,
    expiringCount,
    todaySales,
    monthSales,
    unreadNotifications,
    recentSales,
    salesTrend,
    topSelling,
  ] = await Promise.all([
    // Total active medicines
    Medicine.count({ where: { is_discontinued: false } }),

    // Total stock value
    sequelize.query(`
      SELECT COALESCE(SUM(s.quantity * m.price), 0) as total_value, COALESCE(SUM(s.quantity), 0) as total_units
      FROM stock s JOIN medicines m ON s.medicine_id = m.id
      WHERE s.deleted_at IS NULL
    `, { type: sequelize.QueryTypes.SELECT }),

    // Low stock count
    Stock.count({
      where: sequelize.literal('quantity <= min_threshold AND quantity > 0'),
    }),

    // Expiring within 30 days
    Stock.count({
      where: {
        expiry_date: { [Op.between]: [new Date(), new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)] },
        quantity: { [Op.gt]: 0 },
      },
    }),

    // Today's sales
    sequelize.query(`
      SELECT COALESCE(SUM(total_amount), 0) as revenue, COUNT(*) as count
      FROM sales WHERE sold_at >= :today AND deleted_at IS NULL
    `, { replacements: { today: today.toISOString() }, type: sequelize.QueryTypes.SELECT }),

    // Month sales
    sequelize.query(`
      SELECT COALESCE(SUM(total_amount), 0) as revenue, COUNT(*) as count
      FROM sales WHERE sold_at >= :from AND deleted_at IS NULL
    `, { replacements: { from: thirtyDaysAgo.toISOString() }, type: sequelize.QueryTypes.SELECT }),

    // Unread notifications
    Notification.count({ where: { is_read: false } }),

    // Recent 5 sales
    Sale.findAll({
      include: [{ model: Medicine, as: 'medicine', attributes: ['name'] }],
      order: [['sold_at', 'DESC']],
      limit: 5,
    }),

    // 7-day sales trend (SQLite-compatible: date('now', '-7 days') instead of DATE_SUB)
    sequelize.query(`
      SELECT DATE(sold_at) as date, SUM(total_amount) as revenue, COUNT(*) as count
      FROM sales
      WHERE sold_at >= date('now', '-7 days') AND deleted_at IS NULL
      GROUP BY DATE(sold_at)
      ORDER BY date ASC
    `, { type: sequelize.QueryTypes.SELECT }),

    // Top 5 selling medicines this month
    sequelize.query(`
      SELECT m.name, SUM(s.quantity_sold) as total_sold, SUM(s.total_amount) as revenue
      FROM sales s JOIN medicines m ON s.medicine_id = m.id
      WHERE s.sold_at >= :from AND s.deleted_at IS NULL
      GROUP BY s.medicine_id, m.name
      ORDER BY total_sold DESC LIMIT 5
    `, { replacements: { from: thirtyDaysAgo.toISOString() }, type: sequelize.QueryTypes.SELECT }),
  ])

  res.json({
    data: {
      overview: {
        total_medicines: totalMedicines,
        total_stock_value: totalStock[0]?.total_value || 0,
        total_stock_units: totalStock[0]?.total_units || 0,
        low_stock_count: lowStockCount,
        expiring_count: expiringCount,
        unread_notifications: unreadNotifications,
      },
      sales: {
        today: { revenue: todaySales[0]?.revenue || 0, count: todaySales[0]?.count || 0 },
        month: { revenue: monthSales[0]?.revenue || 0, count: monthSales[0]?.count || 0 },
      },
      recent_sales: recentSales,
      sales_trend: salesTrend,
      top_selling: topSelling,
    },
  })
})
