export interface EddeAuthUser {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  role: 'admin' | 'user';
  aiEnabled: boolean;
}

export interface EddeAuthMeResult {
  authenticated: boolean;
  user: EddeAuthUser | null;
  offline: boolean;
}

export interface EddeCloudPullResult<T> {
  ok: boolean;
  exists: boolean;
  version: number;
  updatedAt: number | null;
  data: T | null;
}

export interface EddeCloudPushResult<T> {
  ok: boolean;
  version: number;
  updatedAt: number | null;
  conflict?: boolean;
  serverVersion?: number;
  serverUpdatedAt?: number;
  serverData?: T | null;
  error?: string;
}

export function resolveAuthOrigin(): string {
  if (typeof window === 'undefined') return 'https://auth.edde.top';
  const host = window.location.hostname.toLowerCase();
  if (host === 'edde.top' || host.endsWith('.edde.top')) {
    return 'https://auth.edde.top';
  }
  if (host === '127.0.0.1' || host === 'localhost') {
    return 'http://127.0.0.1:4180';
  }
  return '';
}

export function getAuthLoginUrl(returnTo?: string): string {
  const origin = resolveAuthOrigin();
  if (!origin) return '';
  const target = returnTo ?? (typeof window !== 'undefined' ? window.location.href : '');
  return `${origin}/?returnTo=${encodeURIComponent(target)}`;
}

export function getAuthAccountUrl(): string {
  const origin = resolveAuthOrigin();
  if (!origin) return '';
  const target = typeof window !== 'undefined' ? window.location.href : '';
  return `${origin}/?returnTo=${encodeURIComponent(target)}`;
}

export async function fetchEddeAuthMe(): Promise<EddeAuthMeResult> {
  const origin = resolveAuthOrigin();
  if (!origin) return { authenticated: false, user: null, offline: true };
  try {
    const res = await fetch(`${origin}/api/auth/me`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { authenticated: false, user: null, offline: false };
    const data = (await res.json()) as {
      ok?: boolean;
      authenticated?: boolean;
      user?: EddeAuthUser | null;
    };
    return {
      authenticated: Boolean(data.authenticated && data.user),
      user: data.authenticated ? (data.user ?? null) : null,
      offline: false,
    };
  } catch {
    return { authenticated: false, user: null, offline: true };
  }
}

export async function logoutEddeAuth(): Promise<boolean> {
  const origin = resolveAuthOrigin();
  if (!origin) return false;
  try {
    const res = await fetch(`${origin}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'edde-auth' },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pullEddeCloudSave<T>(appId: string): Promise<EddeCloudPullResult<T>> {
  const origin = resolveAuthOrigin();
  if (!origin) return { ok: false, exists: false, version: 0, updatedAt: null, data: null };
  try {
    const res = await fetch(`${origin}/api/sync/${encodeURIComponent(appId)}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, exists: false, version: 0, updatedAt: null, data: null };
    const body = (await res.json()) as {
      ok?: boolean;
      exists?: boolean;
      version?: number;
      updatedAt?: number | null;
      data?: T | null;
    };
    return {
      ok: Boolean(body.ok),
      exists: Boolean(body.exists),
      version: Number(body.version || 0),
      updatedAt: body.updatedAt ?? null,
      data: body.data ?? null,
    };
  } catch {
    return { ok: false, exists: false, version: 0, updatedAt: null, data: null };
  }
}

export async function pushEddeCloudSave<T>(
  appId: string,
  data: T,
  expectedVersion?: number,
  force = false,
): Promise<EddeCloudPushResult<T>> {
  const origin = resolveAuthOrigin();
  if (!origin) return { ok: false, version: 0, updatedAt: null, error: 'offline' };
  try {
    const res = await fetch(`${origin}/api/sync/${encodeURIComponent(appId)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'edde-auth',
      },
      body: JSON.stringify({ data, expectedVersion, force }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      version?: number;
      updatedAt?: number;
      conflict?: boolean;
      serverVersion?: number;
      serverUpdatedAt?: number;
      serverData?: T | null;
      error?: string;
    };
    if (res.status === 409 && body.conflict) {
      return {
        ok: false,
        version: Number(body.serverVersion || 0),
        updatedAt: body.serverUpdatedAt ?? null,
        conflict: true,
        serverVersion: Number(body.serverVersion || 0),
        serverUpdatedAt: body.serverUpdatedAt,
        serverData: body.serverData ?? null,
        error: body.error,
      };
    }
    if (!res.ok || !body.ok) {
      return { ok: false, version: 0, updatedAt: null, error: body.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      version: Number(body.version || 1),
      updatedAt: body.updatedAt ?? Date.now(),
    };
  } catch {
    return { ok: false, version: 0, updatedAt: null, error: 'network_error' };
  }
}

export function promptSyncConflictChoice(options: {
  appName: string;
  localSummary: string;
  cloudSummary: string;
}): Promise<'cloud' | 'local'> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(18,28,30,0.62);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;';

    const card = document.createElement('div');
    card.style.cssText =
      'max-width:440px;width:100%;background:#fffdf8;color:#1e2a2c;border-radius:16px;padding:20px;border:1px solid #dcd3c2;box-shadow:0 16px 40px rgba(0,0,0,0.22);';

    const title = document.createElement('h3');
    title.style.cssText = 'margin:0 0 8px;font-size:1.1rem;color:#134441;';
    title.textContent = `☁️ ${options.appName} · 发现本地与云端两份进度`;

    const desc = document.createElement('p');
    desc.style.cssText = 'margin:0 0 14px;font-size:0.9rem;color:#445354;line-height:1.5;';
    desc.textContent = '为避免误覆盖已有学习记录，请选择要保留哪一份进度：';

    const box = document.createElement('div');
    box.style.cssText =
      'display:flex;flex-direction:column;gap:8px;margin-bottom:16px;font-size:0.86rem;';

    const cloudRow = document.createElement('div');
    cloudRow.style.cssText =
      'padding:10px 12px;border-radius:10px;background:#e4f0ed;border:1px solid #b5d3cc;';
    cloudRow.textContent = `☁️ 云端存档：${options.cloudSummary}`;

    const localRow = document.createElement('div');
    localRow.style.cssText =
      'padding:10px 12px;border-radius:10px;background:#fef6e2;border:1px solid #e6cf98;';
    localRow.textContent = `💻 本机存档：${options.localSummary}`;

    box.appendChild(cloudRow);
    box.appendChild(localRow);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;';

    const btnLocal = document.createElement('button');
    btnLocal.type = 'button';
    btnLocal.textContent = '以本机覆盖云端';
    btnLocal.style.cssText =
      'padding:9px 14px;border-radius:10px;border:1px solid #c8bca4;background:#efe9da;color:#1f2a2c;font-weight:600;cursor:pointer;';

    const btnCloud = document.createElement('button');
    btnCloud.type = 'button';
    btnCloud.textContent = '保留云端进度（推荐）';
    btnCloud.style.cssText =
      'padding:9px 14px;border-radius:10px;border:none;background:#1b5e5a;color:#fff;font-weight:600;cursor:pointer;';

    const finish = (choice: 'cloud' | 'local') => {
      overlay.remove();
      resolve(choice);
    };
    btnCloud.addEventListener('click', () => finish('cloud'));
    btnLocal.addEventListener('click', () => finish('local'));

    actions.appendChild(btnLocal);
    actions.appendChild(btnCloud);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(box);
    card.appendChild(actions);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  });
}
