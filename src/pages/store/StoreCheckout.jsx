import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { storeService } from '../../services/storeService';
import { useCart, useStore } from '../../hooks/useStore';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StoreCheckout() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { items, subtotal, clear, count, resync } = useCart();
  const { store } = useStore();

  const [form, setForm] = useState({
    nombre: '', email: '', telefono: '', rfc: '', direccion: '', notes: '',
  });
  const [entrega, setEntrega] = useState(store?.entrega?.pickup !== false ? 'pickup' : 'envio');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (count === 0) {
    return (
      <EmptyState
        icon="🛒"
        title="No hay nada que pedir"
        description="Agrega productos antes de finalizar el pedido."
        action={<Button onClick={() => navigate(`/tienda/${slug}`)}>Volver al catálogo</Button>}
      />
    );
  }

  const rfc = form.rfc.trim().toUpperCase();
  const problems = [];
  if (form.nombre.trim().length < 3) problems.push('El nombre debe tener al menos 3 caracteres');
  if (!EMAIL_RE.test(form.email.trim())) problems.push('Revisa el correo electrónico');
  if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) problems.push('Revisa el RFC (13 caracteres)');
  if (entrega === 'envio' && form.direccion.trim().length < 5) problems.push('Escribe la dirección de envío');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (problems.length || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      // Se envían SOLO ids y cantidades: precio, impuestos y total los
      // recalcula la tienda desde su catálogo.
      const order = await storeService.createOrder(slug, {
        items: items.map((i) => ({ productId: i.productId, cantidad: i.cantidad })),
        customer: {
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          telefono: form.telefono.trim(),
          rfc,
          ...(entrega === 'envio' ? { direccion: form.direccion.trim() } : {}),
        },
        entrega,
        notes: form.notes.trim(),
      });

      clear();
      navigate(`/tienda/${slug}/gracias/${encodeURIComponent(order.folio)}`, {
        state: { order, email: form.email.trim() },
      });
    } catch (err) {
      setError(err);
      // Si la tienda respondió que falta inventario, el carrito quedó
      // desactualizado: se re-sincroniza antes de dejar reintentar.
      if (err.code === 'OUT_OF_STOCK') {
        resync().catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const unavailable = items.filter((i) => !i.disponible);

  return (
    <>
      <Link to={`/tienda/${slug}/carrito`} className="store-crumb">← Volver al carrito</Link>

      <div className="store-hero">
        <h1>Datos del pedido</h1>
        <p>La tienda confirma tu pedido por correo. No se realiza ningún cobro en línea.</p>
      </div>

      {error && (
        <div className="store-alert store-alert--error">
          {error.message}
          {error.code === 'OUT_OF_STOCK' && ' Actualiza el carrito y vuelve a intentar.'}
        </div>
      )}
      {problems.length > 0 && !error && (
        <div className="store-alert store-alert--warn">{problems.join(' · ')}</div>
      )}

      <form className="store-checkout" onSubmit={handleSubmit}>
        <div className="store-form">
          <div className="store-field">
            <label htmlFor="store-nombre">Nombre o razón social *</label>
            <input id="store-nombre" value={form.nombre} onChange={set('nombre')} autoComplete="name" required />
          </div>

          <div className="store-field">
            <label htmlFor="store-email">Correo electrónico *</label>
            <input id="store-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
            <div className="store-field__hint">Con el folio y este correo puedes consultar el estado del pedido.</div>
          </div>

          <div className="store-field">
            <label htmlFor="store-telefono">Teléfono</label>
            <input id="store-telefono" value={form.telefono} onChange={set('telefono')} autoComplete="tel" />
          </div>

          <div className="store-field">
            <label htmlFor="store-rfc">RFC (opcional)</label>
            <input id="store-rfc" value={form.rfc} onChange={set('rfc')} placeholder="XAXX010101000" maxLength={13} />
            <div className="store-field__hint">
              Si lo omites, el pedido queda como público en general y podrás pedir factura después.
            </div>
          </div>

          <div className="store-field">
            <label>Entrega</label>
            <div className="store-radio">
              {store?.entrega?.pickup !== false && (
                <label>
                  <input type="radio" name="entrega" value="pickup" checked={entrega === 'pickup'} onChange={() => setEntrega('pickup')} />
                  <span>Recoger en tienda</span>
                </label>
              )}
              {store?.entrega?.envio === true && (
                <label>
                  <input type="radio" name="entrega" value="envio" checked={entrega === 'envio'} onChange={() => setEntrega('envio')} />
                  <span>Envío</span>
                </label>
              )}
            </div>
          </div>

          {entrega === 'envio' && (
            <div className="store-field">
              <label htmlFor="store-dir">Dirección de envío *</label>
              <textarea id="store-dir" rows={3} value={form.direccion} onChange={set('direccion')} required />
            </div>
          )}

          <div className="store-field">
            <label htmlFor="store-notes">Notas para la tienda</label>
            <textarea id="store-notes" rows={3} value={form.notes} onChange={set('notes')} maxLength={500} />
          </div>

          {unavailable.length > 0 && (
            <div className="store-alert store-alert--warn">
              Sin inventario: {unavailable.map((i) => i.nombre).join(', ')}
            </div>
          )}
        </div>

        <aside className="store-summary">
          <h2>Tu pedido</h2>
          {items.map((item) => (
            <div key={item.productId} className="store-summary__row">
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.cantidad} × {item.nombre}
              </span>
              <span>{formatMoney(item.precio * item.cantidad)}</span>
            </div>
          ))}
          <div className="store-summary__row store-summary__row--total">
            <span>Estimado</span>
            <span>{formatMoney(subtotal)}</span>
          </div>
          <p className="store-field__hint" style={{ margin: '12px 0 16px' }}>
            Total definitivo calculado por la tienda al confirmar.
          </p>
          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={problems.length > 0}>
            Confirmar pedido
          </Button>
        </aside>
      </form>
    </>
  );
}
