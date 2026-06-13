// src/main/routes/sales.js
const router = require('express').Router()
const ctrl = require('../controllers/salesController')
const { authenticate, authorize } = require('../middleware/auth')

router.use(authenticate)
router.get('/', ctrl.list)
router.get('/summary', ctrl.summary)
router.post('/', ctrl.create)
router.delete('/:id', authorize('admin', 'manager'), ctrl.remove)

module.exports = router
