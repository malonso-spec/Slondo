const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '../data/expenses.json');

// Categorias predefinidas
const CATEGORIES = [
  'Alimentacion',
  'Transporte',
  'Hogar',
  'Entretenimiento',
  'Salud',
  'Ropa',
  'Servicios',
  'Suscripciones',
  'Restaurantes',
  'Otros'
];

function loadExpenses() {
  if (!fs.existsSync(DATA_FILE)) {
    return [];
  }
  const data = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(data || '[]');
}

function saveExpenses(expenses) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(expenses, null, 2));
}

// Genera un hash unico para detectar duplicados
// Basado en: fecha + importe + descripcion (normalizada)
function generateExpenseHash(expense) {
  const normalized = `${expense.fecha}_${expense.importe}_${expense.descripcion.toLowerCase().trim()}`;
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}

function isDuplicate(newExpense, existingExpenses) {
  const newHash = generateExpenseHash(newExpense);
  return existingExpenses.some(exp => exp.hash === newHash);
}

function addExpenses(newExpenses) {
  const existing = loadExpenses();
  const added = [];
  const duplicates = [];

  for (const expense of newExpenses) {
    expense.hash = generateExpenseHash(expense);

    if (isDuplicate(expense, existing)) {
      duplicates.push(expense);
    } else {
      expense.id = Date.now() + Math.random().toString(36).substr(2, 9);
      expense.categoria = expense.categoria || 'Sin categorizar';
      expense.fechaRegistro = new Date().toISOString();
      existing.push(expense);
      added.push(expense);
    }
  }

  saveExpenses(existing);

  return { added, duplicates, total: existing.length };
}

function updateCategory(expenseId, category) {
  const expenses = loadExpenses();
  const expense = expenses.find(e => e.id === expenseId);
  if (expense) {
    expense.categoria = category;
    saveExpenses(expenses);
    return expense;
  }
  return null;
}

function getAllExpenses() {
  return loadExpenses();
}

function getCategories() {
  return CATEGORIES;
}

module.exports = {
  addExpenses,
  updateCategory,
  getAllExpenses,
  getCategories,
  generateExpenseHash
};
