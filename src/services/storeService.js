import { readPagination, readList } from './pagination';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

/**
 * Cliente HTTP del storefront PÚBLICO.
 *
 * Existe aparte de `request()` en services/api.js a propósito: ese helper adjunta
 * `Authorization` y, ante 401, borra la sesión y hace `window.location.href = '/login'`.
 * Aplicar eso a un comprador anónimo lo expulsaría de la tienda al login en cuanto el
 * backend responda 404/401, y le escribiría tokens que no debe tener. Aquí no se manda
 * encabezado de autenticación y ningún status corta la navegación.
 */
async function publicRequest(endpoint, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    throw new Error('No hay conexión con la tienda. Revisa tu internet e inténtalo de nuevo.');
  }

  let data = null;
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const base = data?.message || `Request failed with status ${response.status}`;
    // El detalle útil vive en places distintos según el endpoint; sin esto el
    // comprador solo vería "No se pudo registrar el pedido".
    const detail = Array.isArray(data?.details)
      ? data.details.join('; ')
      : typeof data?.details === 'string'
        ? data.details
        : data?.error || data?.errorCode;
    const message = detail && detail !== base ? `${base}: ${detail}` : base;
    const error = new Error(message);
    error.status = response.status;
    error.code = data?.errorCode || data?.error;
    error.details = data?.details;
    throw error;
  }

  return data;
}

const qs = (params) => {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const str = query.toString();
  return str ? `?${str}` : '';
};

export const storeService = {
  getStore: async (slug) => {
    const res = await publicRequest(`/api/store/${encodeURIComponent(slug)}`);
    return res?.data?.store || null;
  },

  getCategories: async (slug) => {
    const res = await publicRequest(`/api/store/${encodeURIComponent(slug)}/categories`);
    return readList(res, 'categories');
  },

  // Devuelve { products, pagination } normalizado para que la página no
  // tenga que conocer los dos niveles de anidado del backend.
  getProducts: async (slug, params = {}) => {
    const res = await publicRequest(`/api/store/${encodeURIComponent(slug)}/products${qs(params)}`);
    return { products: readList(res, 'products'), pagination: readPagination(res) };
  },

  getProduct: async (slug, id) => {
    const res = await publicRequest(`/api/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(id)}`);
    return res?.data?.product || null;
  },

  // El body lleva SOLO productId + cantidad + datos del comprador: precio,
  // impuestos y total los recalcula el servidor desde el catálogo.
  createOrder: async (slug, payload) => {
    const res = await publicRequest(`/api/store/${encodeURIComponent(slug)}/orders`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res?.data || null;
  },

  getOrder: async (slug, folio, email) => {
    const res = await publicRequest(
      `/api/store/${encodeURIComponent(slug)}/orders/${encodeURIComponent(folio)}${qs({ email })}`
    );
    return res?.data?.order || null;
  },
};
