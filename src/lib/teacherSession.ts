const TEACHER_SESSION_KEY = 'carpoolTeacherSession';

export type TeacherSession = {
  teacherId: string;
  name: string;
  phone: string;
};

function migrateSessionFromLocalStorage() {
  try {
    const legacy = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!legacy) return;
    if (!sessionStorage.getItem(TEACHER_SESSION_KEY)) {
      sessionStorage.setItem(TEACHER_SESSION_KEY, legacy);
    }
    localStorage.removeItem(TEACHER_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function getTeacherSession(): TeacherSession | null {
  migrateSessionFromLocalStorage();
  try {
    const raw = sessionStorage.getItem(TEACHER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TeacherSession>;
    if (!parsed.teacherId || !parsed.name || !parsed.phone) return null;
    return {
      teacherId: parsed.teacherId,
      name: parsed.name,
      phone: parsed.phone,
    };
  } catch {
    return null;
  }
}

export function saveTeacherSession(session: TeacherSession): void {
  migrateSessionFromLocalStorage();
  sessionStorage.setItem(TEACHER_SESSION_KEY, JSON.stringify(session));
}

export function clearTeacherSession(): void {
  try {
    sessionStorage.removeItem(TEACHER_SESSION_KEY);
    localStorage.removeItem(TEACHER_SESSION_KEY);
  } catch {
    /* ignore */
  }
}
