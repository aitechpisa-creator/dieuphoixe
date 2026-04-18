export type AppRole = 'teacher' | 'coordinator' | 'admin';

const ROLE_KEY = 'carpoolRole';

function migrateRoleFromLocalStorage() {
  try {
    const legacy = localStorage.getItem(ROLE_KEY);
    if (!legacy) return;
    if (!sessionStorage.getItem(ROLE_KEY)) {
      sessionStorage.setItem(ROLE_KEY, legacy);
    }
    localStorage.removeItem(ROLE_KEY);
  } catch {
    /* ignore */
  }
}

export function getCurrentRole(): AppRole {
  migrateRoleFromLocalStorage();
  const value = sessionStorage.getItem(ROLE_KEY);
  if (value === 'teacher' || value === 'coordinator' || value === 'admin') {
    return value;
  }
  sessionStorage.setItem(ROLE_KEY, 'teacher');
  return 'teacher';
}

export function setCurrentRole(role: AppRole) {
  migrateRoleFromLocalStorage();
  sessionStorage.setItem(ROLE_KEY, role);
}

