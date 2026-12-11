import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import ProgressBar from '../components/ProgressBar';
import { measure, playFlip, collapse, expand, prefersReducedMotion } from '../lib/motion';

const TIPI_PASTO = ['colazione', 'pranzo', 'spuntino', 'cena'];
const UNDO_TIMEOUT_MS = 5000;

// Moves one food to another meal in the local diary state, creating the meal section if needed.
function moveItemLocally(diario, itemId, tipo) {
  let moved = null;
  const sections = diario.map((p) => {
    const found = p.alimenti.find((a) => a.id === itemId);
    if (found) moved = found;
    return { ...p, alimenti: p.alimenti.filter((a) => a.id !== itemId) };
  });
  if (!moved) return diario;
  let target = sections.find((p) => p.pasto.tipo === tipo);
  if (!target) {
    target = { pasto: { id: `nuovo-${tipo}`, tipo }, alimenti: [] };
    sections.push(target);
  }
  target.alimenti = [...target.alimenti, moved];
  return sections.sort((a, b) => TIPI_PASTO.indexOf(a.pasto.tipo) - TIPI_PASTO.indexOf(b.pasto.tipo));
}

function getTodayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftDateString(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  dateObj.setDate(dateObj.getDate() + deltaDays);
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

function DiaryPage({ userId, selectedDate, setSelectedDate }) {
  const [diario, setDiario] = useState([]);
  const [totali, setTotali] = useState({ calorie: 0, proteine: 0, carboidrati: 0, grassi: 0, fibre: 0 });
  const [obiettivi, setObiettivi] = useState({ calorie: 2000, proteine: 50, carboidrati: 250, grassi: 65, fibre: 25 });

  // Stato per la modifica in linea della quantità di un alimento già inserito
  const [editingItemId, setEditingItemId] = useState(null);
  const [editQuantitaCruda, setEditQuantitaCruda] = useState('');
  const [editQuantitaCondimento, setEditQuantitaCondimento] = useState('');

  const dataCorrente = selectedDate || getTodayString();

  // Date whose data is on screen, and the direction to slide in from when it changes
  const [loadedDate, setLoadedDate] = useState(null);
  const [slideDir, setSlideDir] = useState(null);
  const requestRef = useRef(0);

  // Delete with undo: the food disappears at once, the DELETE is sent only when the toast expires
  const [pendingDelete, setPendingDelete] = useState(null);
  const pendingRef = useRef(null);
  const restoredIdRef = useRef(null);

  // Drag and drop between meals
  const mealsRef = useRef(null);
  const dragRef = useRef(null);
  const flipRef = useRef(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [draggingId, setDraggingId] = useState(null);

  const fetchData = useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      const [userRes, diaryRes] = await Promise.all([
        axios.get(`/api/utenti/${userId}`),
        axios.get(`/api/diario?data=${dataCorrente}&utente_id=${userId}`)
      ]);

      setObiettivi({
        calorie: userRes.data.obiettivo_calorie,
        proteine: userRes.data.obiettivo_proteine,
        carboidrati: userRes.data.obiettivo_carboidrati,
        grassi: userRes.data.obiettivo_grassi,
        fibre: userRes.data.obiettivo_fibre ?? 25
      });

      // a slower answer for a day the user already left must not overwrite the current one
      if (requestId !== requestRef.current) return;
      setDiario(diaryRes.data.diario);
      setTotali(diaryRes.data.totali);
      setLoadedDate((prev) => {
        if (prev && prev !== dataCorrente) setSlideDir(dataCorrente > prev ? 'next' : 'prev');
        return dataCorrente;
      });
    } catch (err) {
      console.error(err);
    }
  }, [userId, dataCorrente]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportPDF = () => {
    window.open(`/api/diario/pdf?data=${dataCorrente}&utente_id=${userId}`, '_blank');
  };

  const commitDelete = useCallback(async (pending) => {
    if (!pending) return;
    clearTimeout(pending.timer);
    if (pendingRef.current === pending) pendingRef.current = null;
    try {
      await axios.delete(`/api/pasto_alimenti/${pending.item.id}`);
    } catch (err) {
      console.error(err);
      alert('Errore durante la rimozione dell\'alimento');
    }
  }, []);

  // leaving the page or the day confirms a pending removal
  useEffect(() => () => {
    if (pendingRef.current) {
      commitDelete(pendingRef.current);
      setPendingDelete(null);
    }
  }, [dataCorrente, commitDelete]);

  // drops a confirmed removal from the local state, so it does not flash back before the reload
  const removeLocally = (item) => {
    setDiario((d) => d.map((p) => ({ ...p, alimenti: p.alimenti.filter((a) => a.id !== item.id) })));
    setTotali((t) => ({
      calorie: t.calorie - item.calcolati.cal,
      proteine: t.proteine - item.calcolati.pro,
      carboidrati: t.carboidrati - item.calcolati.car,
      grassi: t.grassi - item.calcolati.gra,
      fibre: t.fibre - item.calcolati.fib
    }));
  };

  const confirmPending = (pending) => {
    removeLocally(pending.item);
    setPendingDelete((cur) => (cur === pending ? null : cur));
    commitDelete(pending).then(fetchData);
  };

  const handleDeleteFood = async (item) => {
    if (pendingRef.current) confirmPending(pendingRef.current);
    await collapse(mealsRef.current?.querySelector(`[data-flip-id="${item.id}"]`));
    const pending = { item };
    pending.timer = setTimeout(() => confirmPending(pending), UNDO_TIMEOUT_MS);
    pendingRef.current = pending;
    setPendingDelete(pending);
  };

  const handleUndoDelete = () => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    restoredIdRef.current = pending.item.id;
    setPendingDelete(null);
  };

  useLayoutEffect(() => {
    if (restoredIdRef.current == null) return;
    const el = mealsRef.current?.querySelector(`[data-flip-id="${restoredIdRef.current}"]`);
    restoredIdRef.current = null;
    if (el) {
      el.getAnimations().forEach((a) => a.cancel());
      el.style.overflow = '';
      expand(el);
    }
  }, [pendingDelete]);

  // --- drag and drop ---

  const moveFood = async (item, tipo, ghostRect) => {
    const fromSection = diario.find((p) => p.alimenti.some((a) => a.id === item.id));
    if (!fromSection || fromSection.pasto.tipo === tipo) return;
    flipRef.current = { before: measure(mealsRef.current, '[data-flip-id]'), id: item.id, ghostRect };
    setDiario((d) => moveItemLocally(d, item.id, tipo));
    try {
      await axios.put(`/api/pasto_alimenti/${item.id}/pasto`, { tipo });
      fetchData();
    } catch (err) {
      console.error(err);
      alert('Errore durante lo spostamento dell\'alimento');
      fetchData();
    }
  };

  useLayoutEffect(() => {
    const flip = flipRef.current;
    if (!flip) return;
    flipRef.current = null;
    if (flip.ghostRect) flip.before.set(String(flip.id), flip.ghostRect);
    playFlip(mealsRef.current, '[data-flip-id]', flip.before);
  }, [diario]);

  const mealUnderPointer = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el?.closest('[data-meal]')?.dataset.meal || null;
  };

  const endDrag = (drop) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const ghostRect = drag.ghost.getBoundingClientRect();
    drag.ghost.remove();
    setDraggingId(null);
    setDropTarget(null);
    if (drop && drag.target) moveFood(drag.item, drag.target, ghostRect);
  };

  const handleGripPointerDown = (e, item) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const row = e.currentTarget.closest('[data-flip-id]');
    const rect = row.getBoundingClientRect();
    const ghost = row.cloneNode(true);
    ghost.classList.add('drag-ghost');
    Object.assign(ghost.style, { width: `${rect.width}px`, left: `${rect.left}px`, top: `${rect.top}px` });
    document.body.appendChild(ghost);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { item, ghost, startX: e.clientX, startY: e.clientY, target: null };
    setDraggingId(item.id);
  };

  const handleGripPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    drag.ghost.style.transform = `translate(${e.clientX - drag.startX}px, ${e.clientY - drag.startY}px) rotate(-1deg) scale(1.02)`;
    const tipo = mealUnderPointer(e.clientX, e.clientY);
    drag.target = tipo;
    setDropTarget(tipo);
  };

  // keyboard alternative: arrow up / down moves the food to the previous / next meal
  const handleGripKeyDown = (e, item, tipo) => {
    if (e.key === 'Escape') return endDrag(false);
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const next = TIPI_PASTO[TIPI_PASTO.indexOf(tipo) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (next) moveFood(item, next).then(() => {
      mealsRef.current?.querySelector(`[data-flip-id="${item.id}"] .drag-handle`)?.focus();
    });
  };

  const startEditing = (item) => {
    setEditingItemId(item.id);
    setEditQuantitaCruda(String(item.quantita_cruda_g));
    setEditQuantitaCondimento(item.quantita_condimento_g ? String(item.quantita_condimento_g) : '');
  };

  const cancelEditing = () => {
    setEditingItemId(null);
    setEditQuantitaCruda('');
    setEditQuantitaCondimento('');
  };

  const handleSaveEdit = async (item) => {
    const newQta = parseFloat(editQuantitaCruda);
    if (!newQta || newQta <= 0) {
      alert('Inserisci una quantità valida maggiore di 0');
      return;
    }

    const payload = {
      quantita_cruda_g: Math.round(newQta)
    };

    if (item.condimento_id) {
      const condQta = parseFloat(editQuantitaCondimento);
      payload.quantita_condimento_g = !isNaN(condQta) && condQta >= 0 ? Math.round(condQta) : 0;
    }

    try {
      await axios.put(`/api/pasto_alimenti/${item.id}`, payload);
      cancelEditing();
      await fetchData();
    } catch (err) {
      console.error(err);
      alert('Errore durante l\'aggiornamento della quantità');
    }
  };

  const isToday = dataCorrente === getTodayString();

  const hiddenId = pendingDelete?.item.id;
  const visibleSections = TIPI_PASTO.map(
    (tipo) => diario.find((p) => p.pasto.tipo === tipo) || { pasto: { id: `vuoto-${tipo}`, tipo }, alimenti: [] }
  ).map((p) => ({ ...p, alimenti: p.alimenti.filter((a) => a.id !== hiddenId) }));
  const hasFood = visibleSections.some((p) => p.alimenti.length > 0) || pendingDelete;

  const totaliVisibili = pendingDelete
    ? {
        calorie: totali.calorie - pendingDelete.item.calcolati.cal,
        proteine: totali.proteine - pendingDelete.item.calcolati.pro,
        carboidrati: totali.carboidrati - pendingDelete.item.calcolati.car,
        grassi: totali.grassi - pendingDelete.item.calcolati.gra,
        fibre: totali.fibre - pendingDelete.item.calcolati.fib
      }
    : totali;

  return (
    <div className="animate-fade-in">
      <div className="diary-header">
        <div>
          <h1 className="page-title" style={{ marginBottom: '0.5rem' }}>Il tuo Diario</h1>
          <div className="date-navigator">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedDate(shiftDateString(dataCorrente, -1))}
              title="Giorno precedente"
            >
              &larr; Prec
            </button>
            <input
              type="date"
              className="form-control date-picker-input"
              value={dataCorrente}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedDate(shiftDateString(dataCorrente, 1))}
              title="Giorno successivo"
            >
              Succ &rarr;
            </button>
            {!isToday && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedDate(getTodayString())}
              >
                Oggi
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/obiettivi" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
            Modifica Obiettivi
          </Link>
          <button onClick={handleExportPDF} className="btn btn-secondary">
            Esporta PDF
          </button>
        </div>
      </div>

      <div key={loadedDate || 'loading'} className={slideDir && !prefersReducedMotion() ? `day-slide day-slide-${slideDir}` : ''}>
      <ProgressBar totali={totaliVisibili} obiettivi={obiettivi} />

      <div className="meals-container" ref={mealsRef}>
        {!hasFood ? (
          <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Nessun pasto registrato per il {dataCorrente}.
            </p>
            <Link to="/search" className="btn" style={{ textDecoration: 'none', display: 'inline-block' }}>
              + Aggiungi Alimento
            </Link>
          </div>
        ) : (
          visibleSections.map((p) => (
            <div
              key={p.pasto.tipo}
              data-meal={p.pasto.tipo}
              className={`glass-panel meal-section${dropTarget === p.pasto.tipo ? ' drop-target' : ''}${draggingId ? ' drop-zone' : ''}`}
            >
              <div className="meal-header">
                <h3>{p.pasto.tipo.toUpperCase()}</h3>
              </div>
              <div className="meal-items">
                {p.alimenti.length === 0 ? (
                  <p className="meal-empty">Nessun alimento. Trascina qui un alimento da un altro pasto.</p>
                ) : (
                  p.alimenti.map((a) => {
                    const isEditing = editingItemId === a.id;
                    return (
                      <div key={a.id} data-flip-id={a.id} className={`meal-item${draggingId === a.id ? ' is-dragging' : ''}`}>
                        <button
                          type="button"
                          className="drag-handle"
                          aria-label={`Sposta ${a.nome} in un altro pasto (frecce su e giù)`}
                          title="Trascina in un altro pasto"
                          onPointerDown={(e) => handleGripPointerDown(e, a)}
                          onPointerMove={handleGripPointerMove}
                          onPointerUp={() => endDrag(true)}
                          onPointerCancel={() => endDrag(false)}
                          onKeyDown={(e) => handleGripKeyDown(e, a, p.pasto.tipo)}
                        >
                          <span aria-hidden="true">⠿</span>
                        </button>
                        <div className="meal-item-info">
                          <h4>
                            {a.nome}{' '}
                            {a.condimento_id
                              ? `(con ${a.quantita_condimento_g || 0}g ${a.condimento_nome}${a.condimento_scolato ? ' scolato' : ''})`
                              : ''}
                          </h4>
                          {isEditing ? (
                            <div className="inline-edit-row">
                              <label>
                                Crudo (g):
                                <input
                                  type="number"
                                  min="1"
                                  className="form-control inline-edit-input"
                                  value={editQuantitaCruda}
                                  onChange={(e) => setEditQuantitaCruda(e.target.value)}
                                />
                              </label>
                              {a.condimento_id && (
                                <label>
                                  Condimento (g):
                                  <input
                                    type="number"
                                    min="0"
                                    className="form-control inline-edit-input"
                                    value={editQuantitaCondimento}
                                    onChange={(e) => setEditQuantitaCondimento(e.target.value)}
                                  />
                                </label>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => handleSaveEdit(a)}
                              >
                                Salva
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={cancelEditing}
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <div className="meal-item-meta">
                              {a.quantita_cruda_g}g crudo - Cottura: {a.cottura}
                            </div>
                          )}
                        </div>
                        <div className="meal-item-stats flex-between" style={{ gap: '1rem' }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ color: 'var(--primary)', fontWeight: 'bold' }}>
                              {Math.round(a.calcolati.cal)} kcal
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              P:{Math.round(a.calcolati.pro)}g C:{Math.round(a.calcolati.car)}g G:{Math.round(a.calcolati.gra)}g F:{Math.round(a.calcolati.fib)}g
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {!isEditing && (
                              <button
                                onClick={() => startEditing(a)}
                                className="btn btn-secondary"
                                style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem' }}
                                title="Modifica quantità"
                              >
                                Modifica
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteFood(a)}
                              className="btn btn-secondary"
                              style={{
                                padding: '0.4rem 0.8rem',
                                fontSize: '0.8rem',
                                backgroundColor: 'rgba(239, 68, 68, 0.2)',
                                color: '#ef4444'
                              }}
                              title="Rimuovi alimento"
                            >
                              X
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))
        )}
      </div>
      </div>

      {pendingDelete && (
        <div className="undo-toast" role="status" key={pendingDelete.item.id}>
          <span>{pendingDelete.item.nome} rimosso</span>
          <button type="button" onClick={handleUndoDelete}>Annulla</button>
          <span className="undo-toast-timer" style={{ animationDuration: `${UNDO_TIMEOUT_MS}ms` }} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export default DiaryPage;
