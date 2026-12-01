// Lightweight hook for the current user's tenant role.
//
// Reads from localStorage.user (set on login / refreshed by the team
// list endpoint). Avoids a context provider because the user object
// is small and the page that needs it usually re-renders once on
// mount, not on every interaction.
//
// Returns:
//   { user, role, isOwner, isAdmin, can(allowedRoles) }
//
//     user         — the parsed localStorage object, or null
//     role         — 'owner' | 'admin' | 'user' | 'viewer' | undefined
//     isOwner      — true when role === 'owner'
//     isAdmin      — true when role === 'admin' or 'owner'
//     can(roles)   — true when the caller's role is in `roles`
import { useCallback, useState } from 'react';

const readUser = () => {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

// El backend renombró `role` → `tenantRole`: models/userModel.js ya no declara
// `role` y controllers/teamController.js serializa a los miembros con
// `tenantRole`. Toda la app debe leer el rol por esta función; si cada página
// vuelve a escribir `user.role`, el gateo se apaga en silencio (undefined →
// isAdmin false) y los botones desaparecen sin ningún error visible.
//
// El fallback 'owner' es para sesiones guardadas antes de la migración: RoleGuard
// ya lo aplicaba, y el backend refuerza el rol real en cada request.
export const ROLE_FALLBACK = 'owner';

export function resolveRole(subject) {
  return subject?.tenantRole || subject?.role || ROLE_FALLBACK;
}

export function useCurrentUser() {
  // Re-read on every render so a team-role change picked up by
  // the team list refresh immediately reflects in admin gating.
  const [user] = useState(() => readUser());
  const role = resolveRole(user);
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin' || isOwner;
  const can = useCallback(
    (allowed) => !allowed || allowed.length === 0 || allowed.includes(role),
    [role]
  );
  return { user, role, isOwner, isAdmin, can };
}

export default useCurrentUser;
