const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const expenseService = require('../services/expenseService');

const router = express.Router();

// Configurar multer para subida de archivos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos CSV'), false);
    }
  }
});

// Pagina principal de gastos
router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/gastos.html'));
});

// API: Obtener todos los gastos
router.get('/api/expenses', (req, res) => {
  const expenses = expenseService.getAllExpenses();
  const categories = expenseService.getCategories();
  res.json({ expenses, categories });
});

// API: Subir CSV
router.post('/api/upload', upload.single('csvFile'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se ha subido ningun archivo' });
  }

  const expenses = [];
  const filePath = req.file.path;

  fs.createReadStream(filePath)
    .pipe(csv({ separator: ';' })) // Muchos bancos usan ; como separador
    .on('data', (row) => {
      // Intentar mapear columnas comunes de CSVs bancarios
      const expense = parseCSVRow(row);
      if (expense) {
        expenses.push(expense);
      }
    })
    .on('end', () => {
      // Eliminar archivo temporal
      fs.unlinkSync(filePath);

      if (expenses.length === 0) {
        return res.status(400).json({
          error: 'No se encontraron gastos validos en el CSV. Verifica el formato.'
        });
      }

      const result = expenseService.addExpenses(expenses);
      res.json({
        message: 'CSV procesado correctamente',
        added: result.added.length,
        duplicates: result.duplicates.length,
        total: result.total
      });
    })
    .on('error', (error) => {
      res.status(500).json({ error: 'Error al procesar el CSV: ' + error.message });
    });
});

// API: Actualizar categoria
router.put('/api/expenses/:id/category', express.json(), (req, res) => {
  const { id } = req.params;
  const { category } = req.body;

  const updated = expenseService.updateCategory(id, category);
  if (updated) {
    res.json({ success: true, expense: updated });
  } else {
    res.status(404).json({ error: 'Gasto no encontrado' });
  }
});

// Funcion para parsear filas del CSV
// Intenta detectar el formato automaticamente
function parseCSVRow(row) {
  // Normalizar keys (quitar espacios, lowercase)
  const normalized = {};
  for (const key in row) {
    normalized[key.toLowerCase().trim()] = row[key];
  }

  // Buscar fecha
  const fechaKeys = ['fecha', 'date', 'fecha operacion', 'fecha valor', 'f. operacion'];
  let fecha = null;
  for (const key of fechaKeys) {
    if (normalized[key]) {
      fecha = normalized[key];
      break;
    }
  }

  // Buscar importe
  const importeKeys = ['importe', 'amount', 'cantidad', 'cargo', 'monto', 'importe (eur)'];
  let importe = null;
  for (const key of importeKeys) {
    if (normalized[key]) {
      importe = normalized[key];
      break;
    }
  }

  // Buscar descripcion
  const descKeys = ['concepto', 'descripcion', 'description', 'detalle', 'movimiento'];
  let descripcion = null;
  for (const key of descKeys) {
    if (normalized[key]) {
      descripcion = normalized[key];
      break;
    }
  }

  // Si no encontramos las columnas, intentar con las primeras columnas
  if (!fecha || !importe || !descripcion) {
    const values = Object.values(row);
    if (values.length >= 3) {
      fecha = fecha || values[0];
      descripcion = descripcion || values[1];
      importe = importe || values[2];
    }
  }

  if (!fecha || !importe || !descripcion) {
    return null;
  }

  // Limpiar importe (quitar simbolos, convertir coma a punto)
  let importeNum = importe.toString()
    .replace(/[^0-9,.-]/g, '')
    .replace(',', '.');
  importeNum = parseFloat(importeNum);

  // Solo gastos (numeros negativos o positivos segun el banco)
  if (isNaN(importeNum)) {
    return null;
  }

  return {
    fecha: fecha.trim(),
    importe: importeNum,
    descripcion: descripcion.trim()
  };
}

module.exports = router;
