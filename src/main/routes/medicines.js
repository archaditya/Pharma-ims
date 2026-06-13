const router = require('express').Router()
const { body, query, param } = require('express-validator')
const ctrl = require('../controllers/medicineController')
const { authenticate, authorize } = require('../middleware/auth')
const { validate } = require('../middleware/validate')

// All medicine routes require authentication
router.use(authenticate)

// GET /api/medicines — list with pagination, search, filters
router.get('/', ctrl.list)

// GET /api/medicines/search — full-text search
router.get('/search', ctrl.search)

// GET /api/medicines/:id — single medicine with stock info
router.get('/:id', param('id').isInt(), validate, ctrl.getById)

// POST /api/medicines — create
router.post('/',
  authorize('admin', 'manager'),
  [
    body('name').notEmpty().trim(),
    body('price').isFloat({ min: 0 }),
    body('manufacturer_name').optional().trim(),
  ],
  validate,
  ctrl.create
)

// PUT /api/medicines/:id — update
router.put('/:id',
  authorize('admin', 'manager'),
  param('id').isInt(),
  validate,
  ctrl.update
)

// DELETE /api/medicines/:id — soft delete
router.delete('/:id',
  authorize('admin'),
  param('id').isInt(),
  validate,
  ctrl.remove
)

module.exports = router
