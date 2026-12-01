// El backend devuelve la metadata de paginación en dos niveles distintos según
// el endpoint: anidada en `data` (products, sales, cotizaciones) o en la raíz,
// hermana de `data` (clients, invoices, notas, cash-drawer, categories, team).
// Normalizarlo aquí evita repetir el mismo `??` defensivo en cada página.

export function readPagination(res) {
  const p = res?.data?.pagination ?? res?.pagination ?? {};
  const page = Number(p.page) || 1;
  const limit = Number(p.limit) || 0;
  const total = Number(p.total) || 0;
  const pages = Number(p.pages) || (limit ? Math.max(1, Math.ceil(total / limit)) : 1);
  return { page, limit, total, pages };
}

// `key` es el nombre del arreglo cuando viene anidado en `data`
// (products / sales / cotizaciones). Se omite cuando `data` ya es el arreglo.
export function readList(res, key) {
  const data = res?.data;
  if (Array.isArray(data)) return data;
  const nested = key ? data?.[key] : null;
  return Array.isArray(nested) ? nested : [];
}
