/**
 * Calcola i macronutrienti (inclusi quelli del condimento con eventuale scolo al 40%)
 * per un singolo record pasto_alimenti unito ad alimenti e condimenti.
 */
function calculateItemNutrients(item) {
  const quantitaCruda = Number(item.quantita_cruda_g) || 0;
  const factorAli = quantitaCruda / 100;

  let cal = Number(item.calorie_100g || 0) * factorAli;
  let pro = Number(item.proteine_100g || 0) * factorAli;
  let car = Number(item.carboidrati_100g || 0) * factorAli;
  let gra = Number(item.grassi_100g || 0) * factorAli;
  let fib = Number(item.fibra_100g || 0) * factorAli;

  let c_cal = 0, c_pro = 0, c_car = 0, c_gra = 0;
  let cond_effettivi = Number(item.quantita_condimento_g) || 0;

  if (item.condimento_id && cond_effettivi > 0) {
    if (item.condimento_scolato) {
      cond_effettivi = cond_effettivi * 0.6; // 40% in meno
    }
    const factorCond = cond_effettivi / 100;
    c_cal = Number(item.c_cal || 0) * factorCond;
    c_pro = Number(item.c_pro || 0) * factorCond;
    c_car = Number(item.c_car || 0) * factorCond;
    c_gra = Number(item.c_gra || 0) * factorCond;

    cal += c_cal;
    pro += c_pro;
    car += c_car;
    gra += c_gra;
  }

  return {
    cal,
    pro,
    car,
    gra,
    fib,
    cond_effettivi,
    c_cal,
    c_pro,
    c_car,
    c_gra
  };
}

module.exports = { calculateItemNutrients };
