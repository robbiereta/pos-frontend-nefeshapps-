import { useState, useEffect } from 'react';
import { notesService } from '../services/notesService';
import { readPagination } from '../services/pagination.js';
import { useToast } from './ui/Toast.jsx';
import Button from './ui/Button.jsx';
import Pagination from './ui/Pagination.jsx';
import NoteModal from './NoteModal.jsx';
import PaymentModal from './PaymentModal.jsx';
import NoteDetailModal from './NoteDetailModal.jsx';
import AgingReport from './AgingReport.jsx';
import useDebouncedValue from '../hooks/useDebouncedValue.js';

const formatDate = (s) => {
  if (!s) return 'N/A';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString('es-MX');
};

const daysOverdue = (dueDate) => {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  if (isNaN(due.getTime())) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  return Math.floor((today - due) / (1000 * 60 * 60 * 24));
};

const STATUS_OPTIONS = [
  { value: '',          label: 'Todos' },
  { value: 'pending',   label: 'Pendiente' },
  { value: 'partial',   label: 'Parcial' },
  { value: 'paid',      label: 'Pagada' },
  { value: 'cancelled', label: 'Cancelada' },
];

const LIMIT = 20;
const EMPTY_SUMMARY = { count: 0, totalAmount: 0, totalPaid: 0, totalBalance: 0, overdue: 0 };

/**
 * Lista de notas (compartida para CxC y CxP).
 *
 * Props:
 *  - type: 'receivable' | 'payable'
 *  - title: string
 */
export default function NotesList({ type, title }) {
  const toast = useToast();
  const [notes, setNotes] = useState([]);
  const [aging, setAging] = useState(null);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: LIMIT, total: 0, pages: 1 });
  const debouncedSearch = useDebouncedValue(searchQuery);

  // Modales
  const [showForm, setShowForm] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [detailNote, setDetailNote] = useState(null);
  const [paymentNote, setPaymentNote] = useState(null);

  const isReceivable = type === 'receivable';

  // Un solo useEffect para la lista, para que no se cargue dos veces en el mount.
  // El buscador va con debounce porque ahora viaja al servidor en vez de filtrar
  // el arreglo local.
  useEffect(() => {
    loadNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, statusFilter, page, debouncedSearch]);

  // Resumen y antigüedad son totales del tenant, no de la página visible: se
  // piden aparte y no se recargan al cambiar de página.
  useEffect(() => {
    loadTotals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const loadNotes = async () => {
    setLoading(true);
    setError(null);
    try {
      const term = debouncedSearch.trim();
      const res = await notesService.getNotes({
        type,
        status: statusFilter || undefined,
        q: term || undefined,
        page,
        limit: LIMIT,
      });
      setNotes(res.data || []);
      setPagination(readPagination(res));
    } catch (err) {
      setError(err.message || 'Error al cargar notas');
      toast.error('Error al cargar notas');
    } finally {
      setLoading(false);
    }
  };

  const loadTotals = async () => {
    const [summaryRes, agingRes] = await Promise.all([
      notesService.getSummary(type).catch(() => null),
      notesService.getAging(type).catch(() => null),
    ]);
    if (summaryRes) setSummary(summaryRes);
    setAging(agingRes?.buckets?.length ? agingRes : null);
  };

  // Tras crear, editar, cancelar o abonar cambian tanto las filas como los
  // totales; refrescar solo la lista dejaba las tarjetas del resumen viejas.
  const refreshAll = () => Promise.all([loadNotes(), loadTotals()]);

  // El filtro, el orden y los totales viven en el servidor: con la lista paginada
  // ya no se puede ni filtrar ni sumar en el cliente sin perder registros. El
  // orden global es fechaVencimiento ASC (lo fija el backend); el reordenamiento
  // de "vencidas primero" solo tendría sentido dentro de cada página.

  // ─── Handlers CRUD ───
  const handleSave = async (data) => {
    if (editingNote) {
      await notesService.updateNote(editingNote._id, data);
      toast.success('Nota actualizada');
    } else {
      await notesService.createNote(data);
      toast.success('Nota creada');
    }
    setEditingNote(null);
    setShowForm(false);
    await refreshAll();
  };

  const handleCancel = async (note) => {
    if (!confirm(`¿Cancelar la nota "${note.concept}"? Esta acción no se puede deshacer.`)) return;
    try {
      await notesService.cancelNote(note._id, 'Cancelada desde POS', note.type || type);
      toast.success('Nota cancelada');
      await refreshAll();
    } catch (err) {
      toast.error(err.message || 'Error al cancelar');
    }
  };

  const handleAddPayment = async (paymentData) => {
    const noteType = paymentNote.type || type;
    await notesService.addPayment(paymentNote._id, paymentData, noteType);
    toast.success('Abono registrado');
    // Refrescar detalle si está abierto
    if (detailNote && detailNote._id === paymentNote._id) {
      const updated = await notesService.getNoteById(paymentNote._id, noteType);
      setDetailNote(updated);
    }
    await refreshAll();
  };

  // ─── Render ───
  return (
    <div className="notes-page">
      <div className="page-title-hero">
        <div>
          <h1>{title}</h1>
          <p>
            {type === 'receivable'
              ? 'Cuentas por cobrar — controla los saldos pendientes de tus clientes.'
              : 'Cuentas por pagar — supervisa los compromisos con tus proveedores.'}
          </p>
        </div>
        <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => { setEditingNote(null); setShowForm(true); }}
          >
            Nueva Nota
          </Button>
        </div>
      </div>

      {error && (
        <div className="error-banner" style={{ background: 'linear-gradient(to right, #fee2e2, #fecaca)', color: '#991b1b', padding: '1rem', borderRadius: 8, marginBottom: '1.25rem', border: '1px solid #fca5a5', fontWeight: 500 }}>
          ⚠️ {error}
        </div>
      )}

      {/* Resumen */}
      <div className="notes-summary">
        <div className="notes-summary-card">
          <div className="label">Notas</div>
          <div className="value">{summary.count}</div>
        </div>
        <div className="notes-summary-card">
          <div className="label">Monto total</div>
          <div className="value">${summary.totalAmount.toFixed(2)}</div>
        </div>
        <div className="notes-summary-card success">
          <div className="label">Cobrado/Pagado</div>
          <div className="value">${summary.totalPaid.toFixed(2)}</div>
        </div>
        <div className="notes-summary-card danger">
          <div className="label">Saldo pendiente</div>
          <div className="value">${summary.totalBalance.toFixed(2)}</div>
        </div>
        {summary.overdue > 0 && (
          <div className="notes-summary-card warning">
            <div className="label">Vencidas</div>
            <div className="value">{summary.overdue}</div>
          </div>
        )}
      </div>

      {/* Antigüedad de saldos */}
      {aging && <AgingReport aging={aging} title="Antigüedad de Saldos" />}

      {/* Filtros */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 240, marginBottom: 0 }}>
            <label>Buscar</label>
            <input
              type="text"
              placeholder="Buscar por contacto, RFC, referencia o concepto..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 160 }}>
            <label>Estado</label>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              {STATUS_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <button type="button" className="btn" onClick={refreshAll} style={{ background: 'var(--gray-200)', color: 'var(--gray-700)' }}>
            ↻ Refrescar
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="card">
        {loading && notes.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--gray-500)' }}>Cargando...</div>
        ) : notes.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--gray-500)' }}>
            No hay notas {searchQuery || statusFilter ? 'con ese filtro' : 'registradas'}
          </div>
        ) : (
          <>
            <div className="notes-table-wrapper">
              <table className="notes-table">
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>{isReceivable ? 'Cliente' : 'Proveedor'}</th>
                    <th>Concepto</th>
                    <th>Emisión</th>
                    <th>Vence</th>
                    <th style={{ textAlign: 'right' }}>Monto</th>
                    <th style={{ textAlign: 'right' }}>Saldo</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {notes.map((n) => {
                    const balance = Number(n.balance ?? (n.amount - (n.paidAmount || 0)));
                    const overdue = balance > 0 && daysOverdue(n.dueDate) > 0 && n.status !== 'cancelled';
                    return (
                      <tr key={n._id} className={overdue ? 'overdue-row' : ''}>
                        <td style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--gray-700)', whiteSpace: 'nowrap' }}>
                          {n.folio || '—'}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{n.contactName}</div>
                          {n.contactRfc && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>{n.contactRfc}</div>
                          )}
                        </td>
                        <td>
                          <div>{n.concept}</div>
                          {n.reference && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Ref: {n.reference}</div>
                          )}
                        </td>
                        <td>{formatDate(n.issueDate)}</td>
                        <td>
                          {formatDate(n.dueDate)}
                          {overdue && (
                            <div style={{ fontSize: '0.7rem', color: '#dc2626', fontWeight: 600 }}>
                              {daysOverdue(n.dueDate)}d vencido
                            </div>
                          )}
                        </td>
                        <td className="amount-cell">${Number(n.amount || 0).toFixed(2)}</td>
                        <td className="amount-cell" style={{ color: balance > 0 ? '#dc2626' : '#10b981' }}>
                          ${balance.toFixed(2)}
                        </td>
                        <td>
                          <span className={`notes-badge ${n.status || 'pending'}`}>
                            {({ pending: 'Pendiente', partial: 'Parcial', paid: isReceivable ? 'Cobrada' : 'Pagada', cancelled: 'Cancelada' })[n.status] || n.status}
                          </span>
                        </td>
                        <td>
                          <div className="actions-cell">
                            <button
                              className="btn btn-sm"
                              style={{ fontSize: '0.8rem', padding: '0.4rem 0.7rem', background: 'white', border: '1px solid #e5e7eb', borderRadius: '6px', transition: 'all 0.2s' }}
                              onClick={() => setDetailNote(n)}
                              title="Ver detalle"
                              onMouseEnter={(e) => {
                                e.target.style.background = 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)';
                                e.target.style.color = 'white';
                                e.target.style.borderColor = '#3b82f6';
                              }}
                              onMouseLeave={(e) => {
                                e.target.style.background = 'white';
                                e.target.style.color = '#1f2937';
                                e.target.style.borderColor = '#e5e7eb';
                              }}
                            >
                              👁
                            </button>
                            {n.status !== 'paid' && n.status !== 'cancelled' && (
                              <>
                                <button
                                  className="btn btn-sm"
                                  style={{ fontSize: '0.8rem', padding: '0.4rem 0.7rem', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white', borderRadius: '6px', border: 'none', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(16, 185, 129, 0.2)' }}
                                  onClick={() => setPaymentNote(n)}
                                  title="Registrar abono"
                                  onMouseEnter={(e) => {
                                    e.target.style.boxShadow = '0 4px 12px rgba(16, 185, 129, 0.3)';
                                    e.target.style.transform = 'translateY(-2px)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.target.style.boxShadow = '0 2px 8px rgba(16, 185, 129, 0.2)';
                                    e.target.style.transform = 'translateY(0)';
                                  }}
                                >
                                  💵
                                </button>
                                <button
                                  className="btn btn-sm"
                                  style={{ fontSize: '0.8rem', padding: '0.4rem 0.7rem', background: 'white', border: '1px solid #e5e7eb', borderRadius: '6px', transition: 'all 0.2s' }}
                                  onClick={() => { setEditingNote(n); setShowForm(true); }}
                                  title="Editar"
                                  onMouseEnter={(e) => {
                                    e.target.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
                                    e.target.style.color = 'white';
                                    e.target.style.borderColor = '#f59e0b';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.target.style.background = 'white';
                                    e.target.style.color = '#1f2937';
                                    e.target.style.borderColor = '#e5e7eb';
                                  }}
                                >
                                  ✏️
                                </button>
                              </>
                            )}
                            {n.status !== 'cancelled' && (
                              <button
                                className="btn btn-sm"
                                style={{ fontSize: '0.8rem', padding: '0.4rem 0.7rem', background: 'white', border: '1px solid #fca5a5', color: '#dc2626', borderRadius: '6px', transition: 'all 0.2s' }}
                                onClick={() => handleCancel(n)}
                                title="Cancelar nota"
                                onMouseEnter={(e) => {
                                  e.target.style.background = '#fee2e2';
                                  e.target.style.borderColor = '#dc2626';
                                }}
                                onMouseLeave={(e) => {
                                  e.target.style.background = 'white';
                                  e.target.style.borderColor = '#fca5a5';
                                }}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pagination.page}
              pages={pagination.pages}
              total={pagination.total}
              limit={pagination.limit}
              label="notas"
              onChange={setPage}
            />
          </>
        )}
      </div>

      {/* Modales */}
      <NoteModal
        open={showForm}
        onClose={() => { setShowForm(false); setEditingNote(null); }}
        onSave={handleSave}
        initial={editingNote}
        type={type}
      />

      <PaymentModal
        open={!!paymentNote}
        onClose={() => setPaymentNote(null)}
        onSave={handleAddPayment}
        note={paymentNote}
      />

      <NoteDetailModal
        open={!!detailNote}
        onClose={() => setDetailNote(null)}
        note={detailNote}
        onAddPayment={() => { setPaymentNote(detailNote); }}
        onChanged={refreshAll}
      />
    </div>
  );
}
