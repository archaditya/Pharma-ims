const XLSX = require('xlsx')
const fs = require('fs')
const path = require('path')
const { Medicine, Stock, sequelize } = require('../config/models')
const { asyncHandler } = require('../middleware/errorHandler')
const logger = require('../utils/logger')

// ─── Column name normalization map ───────────────────────────────────────────
const COLUMN_MAP = {
  'id': 'id',
  'name': 'name',
  'price(₹)': 'price',
  'price': 'price',
  'is_discontinued': 'is_discontinued',
  'manufacturer_name': 'manufacturer_name',
  'type': 'type',
  'pack_size_label': 'pack_size_label',
  'short_composition1': 'short_composition1',
  'short_composition2': 'short_composition2',
  'substitute0': 'substitute0',
  'substitute1': 'substitute1',
  'substitute2': 'substitute2',
  'substitute3': 'substitute3',
  'substitute4': 'substitute4',
  'consolidated_side_effects': 'consolidated_side_effects',
  'use0': 'use0',
  'use1': 'use1',
  'use2': 'use2',
  'use3': 'use3',
  'use4': 'use4',
  'chemical class': 'chemical_class',
  'chemical_class': 'chemical_class',
  'habit forming': 'habit_forming',
  'habit_forming': 'habit_forming',
  'therapeutic class': 'therapeutic_class',
  'therapeutic_class': 'therapeutic_class',
  'action class': 'action_class',
  'action_class': 'action_class',
}

const normalizeRow = (row) => {
  const normalized = {}
  for (const [key, val] of Object.entries(row)) {
    const mappedKey = COLUMN_MAP[key.toLowerCase().trim()]
    if (mappedKey) {
      // Sanitize values
      if (mappedKey === 'is_discontinued') {
        normalized[mappedKey] = val === true || val === 'TRUE' || val === '1' || val === 1
      } else if (mappedKey === 'price') {
        normalized[mappedKey] = parseFloat(val) || 0
      } else {
        normalized[mappedKey] = val?.toString().trim() || null
      }
    }
  }
  return normalized
}

const parseFile = (filePath, ext) => {
  const workbook = XLSX.readFile(filePath, {
    cellDates: true,
    raw: false,
  })
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: null })
  return rows
}

// ─── Upsert helper for SQLite compatibility ──────────────────────────────────
// SQLite's ON CONFLICT syntax differs from MySQL's ON DUPLICATE KEY UPDATE.
// We use individual findOrCreate + update for reliable cross-DB upserts.
const upsertMedicine = async (data, transaction) => {
  if (data.id) {
    // If ID is provided, try to find and update
    const existing = await Medicine.findByPk(data.id, { transaction })
    if (existing) {
      await existing.update(data, { transaction })
      return { record: existing, created: false }
    }
  }

  // Try find by name (natural unique key for medicines)
  if (data.name) {
    const existing = await Medicine.findOne({
      where: { name: data.name },
      transaction,
    })
    if (existing) {
      await existing.update(data, { transaction })
      return { record: existing, created: false }
    }
  }

  // Create new
  const record = await Medicine.create(data, { transaction })
  return { record, created: true }
}

// POST /api/upload/medicines
exports.uploadMedicines = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

  const filePath = req.file.path
  const ext = path.extname(req.file.originalname).toLowerCase()
  const { mode = 'upsert' } = req.body // 'insert' | 'upsert' | 'replace'

  const result = {
    total: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    errors: [],
  }

  try {
    let rawRows = []

    if (ext === '.csv' || ext === '.xlsx' || ext === '.xls') {
      rawRows = parseFile(filePath, ext)
    } else if (ext === '.pdf') {
      // PDF parsing - extract table data
      return res.status(400).json({
        error: 'PDF bulk upload requires manual field mapping. Use CSV or Excel instead.',
        hint: 'Export your PDF data to Excel first for reliable import.',
      })
    }

    result.total = rawRows.length
    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'No data rows found in file' })
    }
    if (rawRows.length > 50000) {
      return res.status(400).json({ error: 'File too large. Max 50,000 rows per upload.' })
    }

    // Process in batches of 500 to avoid memory issues
    const BATCH_SIZE = 500
    const batches = []
    for (let i = 0; i < rawRows.length; i += BATCH_SIZE) {
      batches.push(rawRows.slice(i, i + BATCH_SIZE))
    }

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex]
      const validRows = []

      for (let i = 0; i < batch.length; i++) {
        const globalIndex = batchIndex * BATCH_SIZE + i + 2 // +2 for header row
        const normalized = normalizeRow(batch[i])

        if (!normalized.name) {
          result.errors.push({ row: globalIndex, error: 'Missing required field: name' })
          result.skipped++
          continue
        }

        validRows.push(normalized)
      }

      if (validRows.length === 0) continue

      // Process in a transaction
      await sequelize.transaction(async (t) => {
        if (mode === 'upsert') {
          for (const row of validRows) {
            const { record, created } = await upsertMedicine(row, t)
            if (created) {
              // Create stock entry for new medicine
              await Stock.create({ medicine_id: record.id, quantity: 0 }, { transaction: t })
              result.inserted++
            } else {
              result.updated++
            }
          }
        } else if (mode === 'insert') {
          for (const row of validRows) {
            try {
              const medicine = await Medicine.create(row, { transaction: t })
              await Stock.create({ medicine_id: medicine.id, quantity: 0 }, { transaction: t })
              result.inserted++
            } catch (err) {
              if (err.name === 'SequelizeUniqueConstraintError') {
                result.skipped++
              } else {
                throw err
              }
            }
          }
        }
      })
    }
  } catch (err) {
    logger.error('[Upload] Error processing file:', err)
    result.errors.push({ row: 'N/A', error: err.message })
  } finally {
    // Clean up uploaded file
    fs.unlink(filePath, () => {})
  }

  const success = result.errors.length === 0
  res.status(success ? 200 : 207).json({
    success,
    message: success
      ? `Upload complete: ${result.inserted} inserted, ${result.updated} updated`
      : `Upload completed with ${result.errors.length} errors`,
    result,
  })
})

// POST /api/upload/stock — bulk update quantities
exports.uploadStock = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

  const filePath = req.file.path
  const result = { total: 0, updated: 0, errors: [] }

  try {
    const rows = parseFile(filePath)
    result.total = rows.length

    for (const row of rows) {
      try {
        const medicineId = row.medicine_id || row.id
        const quantity = parseInt(row.quantity)
        const batchNo = row.batch_no || row.batch
        const expiryDate = row.expiry_date || row.expiry

        if (!medicineId || isNaN(quantity)) {
          result.errors.push({ row: JSON.stringify(row), error: 'Missing medicine_id or quantity' })
          continue
        }

        const [updated] = await Stock.update(
          { quantity, batch_no: batchNo, expiry_date: expiryDate },
          { where: { medicine_id: medicineId } }
        )

        if (updated === 0) {
          // Create if not exists
          await Stock.create({ medicine_id: medicineId, quantity, batch_no: batchNo, expiry_date: expiryDate })
        }
        result.updated++
      } catch (err) {
        result.errors.push({ row: JSON.stringify(row), error: err.message })
      }
    }
  } finally {
    fs.unlink(filePath, () => {})
  }

  res.json({ success: result.errors.length === 0, result })
})

// GET /api/upload/template — download blank CSV template
exports.downloadTemplate = asyncHandler(async (req, res) => {
  const { type = 'medicines' } = req.query

  const templates = {
    medicines: {
      headers: ['name', 'price', 'is_discontinued', 'manufacturer_name', 'type', 'pack_size_label',
        'short_composition1', 'short_composition2', 'therapeutic_class', 'chemical_class',
        'habit_forming', 'consolidated_side_effects', 'use0', 'use1'],
      sample: ['Augmentin 625 Duo Tablet', '223.42', 'FALSE', 'Glaxo SmithKline Pharmaceuticals Ltd',
        'allopathy', 'strip of 10 tablets', 'Amoxycillin (500mg)', 'Clavulanic Acid (125mg)',
        'ANTI INFECTIVES', 'Penicillin-like', 'No', 'Vomiting, Nausea', 'Treatment of Bacterial infections', ''],
    },
    stock: {
      headers: ['medicine_id', 'quantity', 'batch_no', 'expiry_date', 'min_threshold'],
      sample: ['1', '100', 'BATCH001', '2026-12-31', '10'],
    },
  }

  const template = templates[type]
  if (!template) return res.status(400).json({ error: 'Invalid template type' })

  const workbook = XLSX.utils.book_new()
  const data = [template.headers, template.sample]
  const worksheet = XLSX.utils.aoa_to_sheet(data)

  // Style header row (column widths)
  worksheet['!cols'] = template.headers.map(() => ({ wch: 25 }))
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template')

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

  res.setHeader('Content-Disposition', `attachment; filename="${type}_template.xlsx"`)
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.send(buffer)
})
