import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { storeService } from '../../services/storeService';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const STATUS_TONE = {
  'pendiente de facturar': 'warning',
  pagado: 'success',
  facturado: 'info',
  cancelado: 'danger',
};

export default function StoreConfirmation() {
  const { slug, folio } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const passed = location.state?.order;
  const email = location.state?.email || '';

  const [order, setOrder] = useState(passed || null);
  const [loading, setLoading] = useState(!passed && !!email);

  // Si el usuario refresca la página se pierde el state del router; se
  // re-consulta con folio + correo sólo cuando ambos se conocen.
  useEffect(() => {
    if (passed || !email || !folio) return;
    let cancelled = false;
    storeService
      .getOrder(slug, folio, email)
      .then((data) => !cancelled && setOrder(data))
      .catch(() => !cancelled && setOrder(null))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [slug, folio, email, passed]);

  if (loading) return <Skeleton height={220} radius={20} />;

  return (
    <div className="store-receipt">
      <div className="store-receipt__icon" aria-hidden>✅</div>
      <h1 style={{ marginTop: 8 }}>Pedido registrado</h1>
      <div className="store-receipt__folio">Folio {folio}</div>

      {order ? (
        <>
          <p style={{ color: 'var(--neutral-500)' }}>
            Total confirmado por la tienda:{' '}
            <strong style={{ color: 'var(--neutral-900)' }}>{formatMoney(order.total)}</strong>
          </p>
          <Badge tone={STATUS_TONE[order.status] || 'neutral'}>{order.status}</Badge>

          <div className="store-order-list">
            {(order.items || []).map((item, i) => (
              <div key={i} className="store-order">
                <span>{item.cantidad} × {item.descripcion}</span>
                <span>{formatMoney(item.importe)}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p style={{ color: 'var(--neutral-500)' }}>
          Guarda tu folio. La tienda te contactará para confirmar el pago y la entrega.
        </p>
      )}

      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 24, flexWrap: 'wrap' }}>
        <Button variant="secondary" onClick={() => navigate(`/tienda/${slug}`)}>
          Seguir comprando
        </Button>
        <Button onClick={() => navigate(`/tienda/${slug}/pedidos`, { state: { folio, email } })}>
          Consultar estado
        </Button>
      </div>
    </div>
  );
}
