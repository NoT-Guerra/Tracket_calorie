const db = require('../database/db');
const { calculateItemNutrients } = require('./nutrition');

/**
 * Recupera i pasti e gli alimenti di un utente per una data specifica,
 * restituendo la struttura completa con i valori calcolati per singolo alimento
 * e i totali giornalieri (inclusi i macro dei condimenti).
 */
async function getDiaryData(utente_id, data) {
  const [pasti] = await db.query(
    'SELECT * FROM pasti WHERE utente_id = ? AND data = ? ORDER BY FIELD(tipo, "colazione", "pranzo", "spuntino", "cena")',
    [utente_id, data]
  );

  const diario = [];
  let totCal = 0, totPro = 0, totCar = 0, totGra = 0, totFib = 0;

  for (const pasto of pasti) {
    const [alimenti] = await db.query(`
      SELECT pa.*, a.nome, a.marca, a.calorie_100g, a.proteine_100g, a.carboidrati_100g, a.grassi_100g, a.fibra_100g,
             c.nome as condimento_nome, c.calorie_100g as c_cal, c.proteine_100g as c_pro, c.carboidrati_100g as c_car, c.grassi_100g as c_gra
      FROM pasto_alimenti pa
      JOIN alimenti a ON pa.alimento_id = a.id
      LEFT JOIN condimenti c ON pa.condimento_id = c.id
      WHERE pa.pasto_id = ?
      ORDER BY pa.id ASC
    `, [pasto.id]);

    const alimentiCalcolati = alimenti.map((item) => {
      const calcolati = calculateItemNutrients(item);
      totCal += calcolati.cal;
      totPro += calcolati.pro;
      totCar += calcolati.car;
      totGra += calcolati.gra;
      totFib += calcolati.fib;

      return {
        ...item,
        calcolati
      };
    });

    diario.push({
      pasto,
      alimenti: alimentiCalcolati
    });
  }

  return {
    diario,
    totali: {
      calorie: totCal,
      proteine: totPro,
      carboidrati: totCar,
      grassi: totGra,
      fibre: totFib
    }
  };
}

module.exports = {
  calculateItemNutrients,
  getDiaryData
};
