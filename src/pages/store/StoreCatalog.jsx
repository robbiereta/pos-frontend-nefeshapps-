import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { storeService } from '../../services/storeService';
import { useCart, useStore } from '../../hooks/useStore';
import { formatMoney } from './format';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { getProductImageUrl } from '../../services/productImageService';

const PAGE_SIZE = 24;

export default function StoreCatalog() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { add } = useCart();
  const { store } = useStore();
  const toast = useToast();

  const searchQuery = searchParams.get('q') || '';
  const categoria = searchParams.get('cat') || '';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: PAGE_SIZE });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    storeService
      .getCategories(slug)
      .then((cats) => !cancelled && setCategories(cats))
      .catch(() => !cancelled && setCategories([]));
    return () => { cancelled = true; };
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    storeService
      .getProducts(slug, { page, limit: PAGE_SIZE, searchQuery, categoria, sortBy: 'nombre' })
      .then(({ products: list, pagination: meta }) => {
        if (cancelled) return;
        setProducts(list);
        setPagination(meta);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));

    return () => { cancelled = true; };
  }, [slug, page, searchQuery, categoria]);

  const patchParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, String(value));
      else next.delete(key);
    });
    if (!('page' in patch)) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const handleAdd = (product) => {
    add(product, 1);
    toast.success(`${product.nombre} agregado al carrito`);
  };

  const heading = useMemo(() => {
    if (searchQuery) return `Resultados para "${searchQuery}"`;
    if (categoria) return categoria;
    return store?.nombre || 'Catálogo';
  }, [searchQuery, categoria, store?.nombre]);

  return (
    <>
      <div className="store-hero">
        <h1>{heading}</h1>
        {!searchQuery && !categoria && store?.descripcion && <p>{store.descripcion}</p>}
      </div>

      {categories.length > 0 && (
        <div className="store-toolbar">
          <button
            type="button"
            className={`store-chip ${!categoria ? 'is-active' : ''}`}
            onClick={() => patchParams({ categoria: '' })}
          >
            Todo
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              className={`store-chip ${categoria === cat.nombre ? 'is-active' : ''}`}
              onClick={() => patchParams({ categoria: cat.nombre })}
            >
              {cat.nombre}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="store-alert store-alert--error">
          No se pudo cargar el catálogo: {error.message}
        </div>
      )}

      {loading ? (
        <div className="store-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} height={280} radius={16} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon="🔍"
          title="Sin productos"
          description={
            searchQuery || categoria
              ? 'Ningún producto coincide con la búsqueda. Prueba con otros términos.'
              : 'Esta tienda todavía no publica productos.'
          }
          action={
            (searchQuery || categoria) && (
              <Button variant="secondary" onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>
                Limpiar filtros
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="store-grid">
            {products.map((product) => (
              <article key={product._id} className="store-card">
                <Link to={`/tienda/${slug}/producto/${product._id}`} className="store-card__media">
                  {product.imagenPrincipal ? (
                    <img src={getProductImageUrl(product.imagenPrincipal)} alt={product.nombre} loading="lazy" />
                  ) : (
                    <span className="store-card__placeholder" aria-hidden>📦</span>
                  )}
                </Link>
                <div className="store-card__body">
                  <Link
                    to={`/tienda/${slug}/producto/${product._id}`}
                    className="store-card__name"
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    {product.nombre}
                  </Link>
                  {product.sku && <span className="store-card__sku">{product.sku}</span>}
                  <div className="store-card__footer">
                    <span className="store-price">{formatMoney(product.precioVenta)}</span>
                    {product.disponible ? (
                      <Button size="sm" onClick={() => handleAdd(product)} leftIcon="＋">
                        Agregar
                      </Button>
                    ) : (
                      <Badge tone="neutral">Agotado</Badge>
                    )}
                  </div>
                  {product.disponible && product.stock !== null && product.stock <= 5 && (
                    <span className="store-stock">¡Solo quedan {product.stock}!</span>
                  )}
                </div>
              </article>
            ))}
          </div>

          <Pagination
            page={pagination.page}
            pages={pagination.pages}
            total={pagination.total}
            limit={pagination.limit}
            label="productos"
            onChange={(next) => patchParams({ page: next })}
          />
        </>
      )}
    </>
  );
}
