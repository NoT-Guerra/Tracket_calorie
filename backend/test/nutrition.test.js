const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateItemNutrients } = require('../services/nutrition');

const pasta = {
  quantita_cruda_g: 80,
  calorie_100g: 350,
  proteine_100g: 12,
  carboidrati_100g: 70,
  grassi_100g: 1.5,
  fibra_100g: 3
};

const oil = { c_cal: 900, c_pro: 0, c_car: 0, c_gra: 100 };

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('scales per-100g values by the raw weight', () => {
  const r = calculateItemNutrients(pasta);
  close(r.cal, 280);
  close(r.pro, 9.6);
  close(r.car, 56);
  close(r.gra, 1.2);
  close(r.fib, 2.4);
  close(r.cond_effettivi, 0);
});

test('adds the condiment macros', () => {
  const r = calculateItemNutrients({ ...pasta, ...oil, condimento_id: 1, quantita_condimento_g: 10 });
  close(r.c_cal, 90);
  close(r.cal, 280 + 90);
  close(r.gra, 1.2 + 10);
  close(r.cond_effettivi, 10);
});

test('a drained condiment counts 40% less', () => {
  const r = calculateItemNutrients({ ...pasta, ...oil, condimento_id: 1, quantita_condimento_g: 10, condimento_scolato: 1 });
  close(r.cond_effettivi, 6);
  close(r.c_cal, 54);
  close(r.cal, 280 + 54);
});

test('ignores condiment grams when no condiment is selected', () => {
  const r = calculateItemNutrients({ ...pasta, ...oil, condimento_id: null, quantita_condimento_g: 10 });
  close(r.cal, 280);
  close(r.c_cal, 0);
});

test('handles missing and string values from the database', () => {
  const r = calculateItemNutrients({ quantita_cruda_g: '50', calorie_100g: '200', fibra_100g: null });
  close(r.cal, 100);
  close(r.pro, 0);
  close(r.fib, 0);
});
