// Servicio CSD interno (nefapi-cfdis): guarda el certificado cifrado en emisorConfig.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

function authHeaders() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function leerError(res) {
  const data = await res.json().catch(() => null);
  const err = new Error(data?.error || data?.message || `Error ${res.status}`);
  err.code = data?.code;
  throw err;
}

// Devuelve el estado público del CSD guardado, o null si no hay ninguno.
export async function obtenerEstadoCsd() {
  const res = await fetch(`${API_URL}/api/csd/certificado`, { headers: authHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) await leerError(res);
  const data = await res.json();
  return data.data;
}

export async function subirCsd({ cerFile, keyFile, password }) {
  const form = new FormData();
  form.append('cer', cerFile);
  form.append('key', keyFile);
  form.append('password', password);
  const res = await fetch(`${API_URL}/api/csd/certificado`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });
  if (!res.ok) await leerError(res);
  const data = await res.json();
  return data.data;
}
