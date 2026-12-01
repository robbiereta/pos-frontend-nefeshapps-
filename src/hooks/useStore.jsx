import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { storeService } from '../services/storeService';

/**
 * Contexto del storefront: perfil de la tienda + carrito.
 *
 * Van juntos en un solo provider porque el header (nombre, logo, contador del
 * carrito) vive en StoreLayout y las páginas son sus hijos: si cada página
 * montara su propio useCart, el badge del header quedaría desincronizado al
 * agregar productos.
 *
 * El carrito se persiste POR TIENDA (`store-cart:${slug}`) para que dos tiendas
 * del mismo navegador no compartan líneas.
 */

const CartContext = createContext(null);
const StoreContext = createContext(null);

const storageKey = (slug) => `store-cart:${slug || 'default'}`;

function readStoredCart(slug) {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i) => i && typeof i.productId === 'string' && Number(i.cantidad) > 0)
      .map((i) => ({ ...i, cantidad: Math.min(999, Math.max(1, Number(i.cantidad))) }));
  } catch {
    // Cart corrupto o localStorage bloqueado: mejor empezar vacío que romper la tienda.
    return [];
  }
}

export function StoreProvider({ slug, children }) {
  const [store, setStore] = useState(null);
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeError, setStoreError] = useState(null);
  const [items, setItems] = useState(() => readStoredCart(slug));
  const [priceNotices, setPriceNotices] = useState([]);
  const slugRef = useRef(slug);
  // Referencia viva para que resync() no dependa de `items` y conserve una
  // identidad estable; si no, cualquier useEffect que lo tome como dep
  // se re-dispara cada vez que resync actualiza el carrito.
  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);

  // Un cambio de slug es otra tienda: se descarta el carrito en memoria.
  useEffect(() => {
    if (slugRef.current === slug) return;
    slugRef.current = slug;
    setItems(readStoredCart(slug));
    setPriceNotices([]);
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    setStoreLoading(true);
    setStoreError(null);
    storeService
      .getStore(slug)
      .then((data) => {
        if (!cancelled) setStore(data);
      })
      .catch((error) => {
        if (!cancelled) {
          setStore(null);
          setStoreError(error);
        }
      })
      .finally(() => {
        if (!cancelled) setStoreLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(slug), JSON.stringify(items));
    } catch {
      // Cuota llena o modo privado: el carrito sigue funcionando en memoria.
    }
  }, [items, slug]);

  const add = useCallback((product, cantidad = 1) => {
    if (!product?._id) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product._id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product._id
            ? { ...i, cantidad: Math.min(999, i.cantidad + cantidad) }
            : i
        );
      }
      // Se guarda nombre/imagen/precio solo para pintar el carrito sin esperar
      // al servidor; el total real lo devuelve el backend al confirmar.
      return [
        ...prev,
        {
          productId: product._id,
          nombre: product.nombre,
          sku: product.sku || '',
          imagen: product.imagenPrincipal || null,
          precio: Number(product.precioVenta) || 0,
          disponible: product.disponible !== false,
          cantidad: Math.min(999, Math.max(1, cantidad)),
        },
      ];
    });
  }, []);

  const setQty = useCallback((productId, cantidad) => {
    setItems((prev) =>
      cantidad <= 0
        ? prev.filter((i) => i.productId !== productId)
        : prev.map((i) =>
            i.productId === productId ? { ...i, cantidad: Math.min(999, cantidad) } : i
          )
    );
  }, []);

  const remove = useCallback((productId) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  /**
   * Re-lee los precios del servidor. Lo cached en localStorage puede tener un
   * precio de ayer; avisamos en vez de callar el cambio, y el checkout manda
   * únicamente ids y cantidades de todos modos.
   *
   * Empareja por productId, no por índice: `prev` puede haber cambiado mientras
   * volaban las peticiones (el usuario dio a "quitar" entretanto).
   */
  const resync = useCallback(async () => {
    const current = itemsRef.current;
    if (!current.length) return { changed: [], unavailable: [] };
    const changed = [];
    const unavailable = [];

    const fresh = await Promise.all(
      current.map((i) => storeService.getProduct(slug, i.productId).catch(() => null))
    );
    const byId = new Map(fresh.filter(Boolean).map((p) => [String(p._id), p]));

    setItems((prev) =>
      prev.map((item) => {
        const product = byId.get(item.productId);
        if (!product) return item;
        const nextPrice = Number(product.precioVenta) || 0;
        if (!product.disponible) unavailable.push(item);
        if (nextPrice !== Number(item.precio)) changed.push(item);
        return { ...item, disponible: product.disponible, precio: nextPrice };
      })
    );

    if (changed.length || unavailable.length) {
      setPriceNotices([
        ...(changed.length ? [{ type: 'price', count: changed.length }] : []),
        ...(unavailable.length ? [{ type: 'stock', count: unavailable.length }] : []),
      ]);
    }
    return { changed, unavailable };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const dismissNotices = useCallback(() => setPriceNotices([]), []);

  const count = useMemo(() => items.reduce((sum, i) => sum + i.cantidad, 0), [items]);
  const subtotal = useMemo(
    () => Math.round(items.reduce((sum, i) => sum + i.precio * i.cantidad, 0) * 100) / 100,
    [items]
  );

  const cartValue = useMemo(
    () => ({ items, add, setQty, remove, clear, resync, dismissNotices, count, subtotal, priceNotices }),
    [items, add, setQty, remove, clear, resync, dismissNotices, count, subtotal, priceNotices]
  );

  const storeValue = useMemo(
    () => ({ slug, store, storeLoading, storeError }),
    [slug, store, storeLoading, storeError]
  );

  return (
    <StoreContext.Provider value={storeValue}>
      <CartContext.Provider value={cartValue}>{children}</CartContext.Provider>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de <StoreProvider>');
  return ctx;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de <StoreProvider>');
  return ctx;
}
