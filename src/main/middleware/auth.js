const jwt = require('jsonwebtoken')
const { User } = require('../config/models')

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer '))
      return res.status(401).json({ error: 'No token provided' })

    const token = authHeader.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-in-production')

    const user = await User.findByPk(decoded.id, {
      attributes: { exclude: ['password_hash'] },
    })

    if (!user || !user.is_active)
      return res.status(401).json({ error: 'User not found or inactive' })

    req.user = user
    next()
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return res.status(401).json({ error: 'Token expired' })
    return res.status(401).json({ error: 'Invalid token' })
  }
}

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role))
    return res.status(403).json({ error: 'Insufficient permissions' })
  next()
}

module.exports = { authenticate, authorize }
