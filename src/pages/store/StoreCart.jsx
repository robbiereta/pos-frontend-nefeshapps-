import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCart } from '../../hooks/useStore';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { getProductImageUrl } from '../../services/productImageService';

export default function StoreCart() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { items, setQty, remove, subtotal, count, resync, priceNotices, dismissNotices } = useCart();
  const [syncing, setSyncing] = useState(true);

  // El carrito puede llevar días en localStorage: se re-lee precio y
  // disponibilidad antes de dejar pasar al checkout.
  useEffect(() => {
    let cancelled = false;
    setSyncing(true);
    resync()
      .catch(() => {})
      .finally(() => !cancelled && setSyncing(false));
    return () => {
      cancelled = true;
      dismissNotices();
    };
  }, [resync, dismissNotices]);

  if (count === 0) {
    return (
      <EmptyState
        icon="🛒"
        title="Tu carrito está vacío"
        description="Agrega productos del catálogo para armar un pedido."
        action={<Button onClick={() => navigate(`/tienda/${slug}`)}>Ver productos</Button>}
      />
    );
  }

  return (
    <>
      <div className="store-hero">
        <h1>Carrito</h1>
        <p>{count} artículo{count === 1 ? '' : 's'} · los precios los confirma la tienda al enviar el pedido.</p>
      </div>

      {priceNotices.map((notice, i) => (
        <div key={i} className="store-alert store-alert--warn">
          {notice.type === 'price'
            ? `Actualizamos el precio de ${notice.count} producto(s) del carrito.`
            : `${notice.count} producto(s) ya no tienen inventario.`}
        </div>
      ))}

      <div className="store-checkout">
        <div className="store-lines">
          {syncing
            ? Array.from({ length: Math.min(count, 4) }).map((_, i) => <Skeleton key={i} height={100} radius={12} />)
            : items.map((item) => (
              <div key={item.productId} className="store-line">
                <div className="store-line__thumb">
                  {item.imagen ? <img className="store-line__thumb" src={getProductImageUrl(item.imagen)} alt="" /> : '📦'}
                </div>
                <div>
                  <div className="store-line__name">{item.nombre}</div>
                  {item.sku && <div className="store-line__unit">SKU {item.sku}</div>}
                  {!item.disponible && (
                    <div className="store-stock">Sin inventario — quítalo para continuar</div>
                  )}
                </div>
                <div className="store-qty">
                  <button type="button" onClick={() => setQty(item.productId, item.cantidad - 1)} aria-label="Quitar uno">−</button>
                  <span>{item.cantidad}</span>
                  <button type="button" onClick={() => setQty(item.productId, item.cantidad + 1)} aria-label="Agregar uno">+</button>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="store-price">{formatMoney(item.precio * item.cantidad)}</div>
                  <button
                    type="button"
                    className="store-line__unit"
                    style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--danger-600)', padding: 0, marginTop: 4 }}
                    onClick={() => remove(item.productId)}
                  >
                    Quitar
                  </button>
                </div>
              </div>
            ))}
        </div>

        <aside className="store-summary">
          <h2>Resumen</h2>
          <div className="store-summary__row">
            <span>Productos</span>
            <span>{formatMoney(subtotal)}</span>
          </div>
          <div className="store-summary__row">
            <span>Envío</span>
            <span>Se acordará con la tienda</span>
          </div>
          <div className="store-summary__row store-summary__row--total">
            <span>Subtotal estimado</span>
            <span>{formatMoney(subtotal)}</span>
          </div>
          <p className="store-field__hint" style={{ margin: '12px 0 16px' }}>
            El total final (impuestos incluidos) lo calcula la tienda al confirmar.
          </p>
          <Button
            fullWidth
            size="lg"
            disabled={syncing || items.some((i) => !i.disponible)}
            onClick={() => navigate(`/tienda/${slug}/checkout`)}
            rightIcon="→"
          >
            Finalizar pedido
          </Button>
          <Link to={`/tienda/${slug}`} style={{ display: 'block', marginTop: 12, textAlign: 'center', fontSize: 'var(--text-sm)' }}>
            Seguir comprando
          </Link>
        </aside>
      </div>
    </>
  );
}
