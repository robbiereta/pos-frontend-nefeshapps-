import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { storeService } from '../../services/storeService';
import { useCart } from '../../hooks/useStore';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { getProductImageUrl } from '../../services/productImageService';

export default function StoreProduct() {
  const { slug, id } = useParams();
  const navigate = useNavigate();
  const { add } = useCart();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [qty, setQty] = useState(1);
  const [image, setImage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setQty(1);
    storeService
      .getProduct(slug, id)
      .then((data) => {
        if (cancelled) return;
        setProduct(data);
        setImage(data?.imagenPrincipal || null);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [slug, id]);

  if (loading) {
    return (
      <div className="store-detail">
        <Skeleton height={420} radius={20} />
        <div>
          <Skeleton height={30} width="70%" />
          <Skeleton height={18} width="40%" />
          <Skeleton height={90} />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <EmptyState
        icon="📦"
        title="Producto no disponible"
        description={error?.message || 'Puede que se haya agotado o retirado del catálogo.'}
        action={
          <Button variant="secondary" onClick={() => navigate(`/tienda/${slug}`)}>
            Volver al catálogo
          </Button>
        }
      />
    );
  }

  const gallery = product.imagenes || [];

  return (
    <>
      <Link to={`/tienda/${slug}`} className="store-crumb">← Volver al catálogo</Link>

      <div className="store-detail">
        <div>
          <div className="store-detail__media">
            {image ? (
              <img src={getProductImageUrl(image)} alt={product.nombre} />
            ) : (
              <span className="store-card__placeholder" aria-hidden>📦</span>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="store-detail__gallery">
              {gallery.map((img) => (
                <img
                  key={img.url}
                  src={getProductImageUrl(img.url)}
                  alt=""
                  className={`store-thumb ${image === img.url ? 'is-active' : ''}`}
                  onClick={() => setImage(img.url)}
                />
              ))}
            </div>
          )}
        </div>

        <div>
          <h1>{product.nombre}</h1>
          {product.sku && <span className="store-card__sku">SKU {product.sku}</span>}

          <div className="store-price store-price--lg" style={{ marginTop: 16 }}>
            {formatMoney(product.precioVenta)}
          </div>

          {!product.disponible ? (
            <Badge tone="danger" style={{ marginTop: 8 }}>Agotado</Badge>
          ) : product.stock !== null ? (
            <Badge tone="warning" style={{ marginTop: 8 }}>Quedan {product.stock}</Badge>
          ) : (
            <Badge tone="success" style={{ marginTop: 8 }}>Disponible</Badge>
          )}

          {product.descripcion && <p className="store-detail__desc">{product.descripcion}</p>}

          <div className="store-buy">
            <div className="store-qty">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Quitar uno">−</button>
              <span aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(999, q + 1))} aria-label="Agregar uno">+</button>
            </div>
            <Button
              size="lg"
              disabled={!product.disponible}
              onClick={() => {
                add(product, qty);
                toast.success(`${qty} × ${product.nombre} en el carrito`);
              }}
              leftIcon="🛒"
            >
              Agregar al carrito
            </Button>
          </div>

          <div className="store-meta">
            <span>Precios en pesos mexicanos (MXN). IVA incluido según la tasa del producto.</span>
            <span>El total se confirma en el carrito; los precios los toma la tienda al momento del pedido.</span>
          </div>
        </div>
      </div>
    </>
  );
}
