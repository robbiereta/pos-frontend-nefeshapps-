// Team management service — talks to /api/auth/team.
//
// Owner-only CRUD for sub-users that share the caller's tenant.
// Sub-users can read the list (so the Settings page can show the
// current team) but the role gates on the backend already restrict
// the destructive actions.
import { readPagination } from './pagination.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

const authHeader = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function parseJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || data.error || `HTTP ${response.status}`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const teamService = {
  async list({ page, limit } = {}) {
    const params = {};
    if (page) params.page = page;
    if (limit) params.limit = limit;
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_URL}/api/auth/team${query ? `?${query}` : ''}`, { headers: authHeader() });
    const json = await parseJson(res);
    return {
      items: Array.isArray(json.data) ? json.data : [],
      pagination: readPagination(json),
    };
  },

  // El API de equipo habla `tenantRole` (controllers/teamController.js lee
  // req.body.tenantRole en create y en patch). Por aquí pasaba `role` y el
  // backend lo ignoraba: invitar caía al rol por defecto y cambiar rol no
  // hacía nada. Se mantiene `role` en la firma pública y se traduce aquí.
  async create({ username, email, password, fullName, role }) {
    const res = await fetch(`${API_URL}/api/auth/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ username, email, password, fullName, tenantRole: role }),
    });
    const json = await parseJson(res);
    return json.data;
  },

  async update(id, { role, isActive, fullName }) {
    const res = await fetch(`${API_URL}/api/auth/team/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ tenantRole: role, isActive, fullName }),
    });
    const json = await parseJson(res);
    return json.data;
  },

  async deactivate(id) {
    const res = await fetch(`${API_URL}/api/auth/team/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    const json = await parseJson(res);
    return json.data;
  },
};

export default teamService;
