import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StoreProvider, useStore, useCart } from '../../hooks/useStore.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import Button from '../ui/Button.jsx';
import { Skeleton } from '../ui/Skeleton.jsx';
import './StoreLayout.css';

/**
 * Layout del storefront público.
 *
 * No reutiliza NavbarModern: esa barra es del POS (rutas de admin, cortes de
 * caja, logout) y obligaría al comprador a autenticarse. Aquí solo hay catálogo,
 * carrito y seguimiento de pedidos.
 */

function StoreHeader({ slug }) {
  const { store } = useStore();
  const { count } = useCart();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  const onSubmit = (e) => {
    e.preventDefault();
    navigate(`/tienda/${slug}?q=${encodeURIComponent(term.trim())}`);
  };

  return (
    <header className="store-header">
      <div className="store-header__inner">
        <Link to={`/tienda/${slug}`} className="store-brand">
          {store?.logoUrl ? (
            <img className="store-brand__logo" src={store.logoUrl} alt="" />
          ) : (
            <span className="store-brand__mark" aria-hidden>🛍️</span>
          )}
          <span className="store-brand__name">{store?.nombre || 'Tienda'}</span>
        </Link>

        <form className="store-search" onSubmit={onSubmit} role="search">
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Buscar productos…"
            aria-label="Buscar productos"
          />
          <Button type="submit" size="sm" variant="secondary">Buscar</Button>
        </form>

        <nav className="store-nav">
          <Link to={`/tienda/${slug}/pedidos`} className="store-nav__link">Mis pedidos</Link>
          <Link to={`/tienda/${slug}/carrito`} className="store-nav__cart">
            <span aria-hidden>🛒</span>
            <span>Carrito</span>
            {count > 0 && <span className="store-cart-badge">{count}</span>}
          </Link>
        </nav>
      </div>
    </header>
  );
}

function StoreBody({ slug, children }) {
  const { store, storeLoading, storeError } = useStore();

  if (storeLoading) {
    return (
      <main className="store-main">
        <Skeleton height={28} width="220px" />
        <div className="store-grid" style={{ marginTop: 24 }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} height={240} radius={14} />
          ))}
        </div>
      </main>
    );
  }

  // 404 del backend == tienda inexistente o cerrada. Se muestra un estado
  // legible en lugar de rebotar al login del POS.
  if (!store) {
    return (
      <main className="store-main">
        <EmptyState
          icon="🚪"
          title="Esta tienda no está disponible"
          description={
            storeError?.message ||
            'El enlace no existe o la tienda todavía no se ha abierto al público.'
          }
        />
      </main>
    );
  }

  return <main className="store-main">{children}</main>;
}

export default function StoreLayout({ slug, children }) {
  return (
    <StoreProvider slug={slug}>
      <div className="store-shell">
        <StoreHeader slug={slug} />
        <StoreBody slug={slug}>{children}</StoreBody>
        <footer className="store-footer">
          <span> Pedidos en línea</span>
        </footer>
      </div>
    </StoreProvider>
  );
}
