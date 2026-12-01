import React, { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { storeService } from '../../services/storeService';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';

const STATUS_TONE = {
  'pendiente de facturar': 'warning',
  pagado: 'success',
  facturado: 'info',
  cancelado: 'danger',
};

export default function StoreOrders() {
  const { slug } = useParams();
  const prefill = useLocation().state || {};

  const [folio, setFolio] = useState(prefill.folio || '');
  const [email, setEmail] = useState(prefill.email || '');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const search = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const data = await storeService.getOrder(slug, folio.trim(), email.trim());
      setOrder(data);
      if (!data) setError({ message: 'No encontramos ese pedido.' });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="store-hero">
        <h1>Estado de mi pedido</h1>
        <p>Escribe el folio que te dimos al confirmar junto con el correo de la compra.</p>
      </div>

      <form onSubmit={search} className="store-form" style={{ maxWidth: 460, marginBottom: 24 }}>
        <div className="store-field">
          <label htmlFor="lookup-folio">Folio</label>
          <input id="lookup-folio" value={folio} onChange={(e) => setFolio(e.target.value)} required />
        </div>
        <div className="store-field">
          <label htmlFor="lookup-email">Correo electrónico</label>
          <input id="lookup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <Button type="submit" loading={loading} disabled={!folio.trim() || !email.trim()}>
          Consultar
        </Button>
      </form>

      {error && (
        <div className="store-alert store-alert--error">
          {error.message || 'No se pudo consultar el pedido.'}
        </div>
      )}

      {order && (
        <div className="store-summary" style={{ position: 'static', maxWidth: 560 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <h2 style={{ margin: 0 }}>Pedido {order.folio}</h2>
            <Badge tone={STATUS_TONE[order.status] || 'neutral'}>{order.status}</Badge>
          </div>
          <div className="store-summary__row">
            <span>Nombre</span><span>{order.nombre}</span>
          </div>
          <div className="store-summary__row">
            <span>Entrega</span><span>{order.entrega === 'envio' ? 'Envío' : 'Recogida en tienda'}</span>
          </div>
          <div className="store-summary__row">
            <span>Fecha</span>
            <span>{order.fecha ? new Date(order.fecha).toLocaleString('es-MX') : '—'}</span>
          </div>
          {(order.items || []).map((item, i) => (
            <div key={i} className="store-summary__row">
              <span>{item.cantidad} × {item.descripcion}</span>
              <span>{formatMoney(item.importe)}</span>
            </div>
          ))}
          <div className="store-summary__row store-summary__row--total">
            <span>Total</span><span>{formatMoney(order.total)}</span>
          </div>
          <Link to={`/tienda/${slug}`} style={{ display: 'block', marginTop: 16, fontSize: 'var(--text-sm)' }}>
            Volver a la tienda
          </Link>
        </div>
      )}
    </>
  );
}
