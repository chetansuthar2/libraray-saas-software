async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export async function loginWithServer(identifier, password, roleOverride = '') {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, roleOverride }),
    });
    const data = await safeJson(res);
    return { status: res.status, ...data };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Server unreachable' };
  }
}

export async function changeOwnPasswordOnServer(currentPassword, newPassword) {
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not change password.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, offline: true, error: 'Server unreachable.' };
  }
}

export async function logoutOnServer() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // ignore network errors on logout
  }
}

export async function fetchPublicStats() {
  try {
    const res = await fetch('/api/db/public', { credentials: 'same-origin' });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) return { ok: false, freeSeatsCount: 0 };
    return data;
  } catch {
    return { ok: false, freeSeatsCount: 0 };
  }
}

export async function fetchDbBootstrap() {
  try {
    const res = await fetch('/api/db/bootstrap', { credentials: 'same-origin' });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: res.status,
        unauthorized: res.status === 401 || res.status === 403,
        error: data.error || 'DB unavailable',
      };
    }
    return { status: res.status, ...data };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'DB unreachable' };
  }
}

export async function seedDbBootstrap(registry, tenantsData) {
  try {
    const res = await fetch('/api/db/bootstrap', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registry, tenantsData }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Seed failed' };
    return data;
  } catch (err) {
    return { ok: false, error: err?.message || 'DB unreachable' };
  }
}

export async function syncRegistryToDb(registry) {
  try {
    const res = await fetch('/api/db/registry', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registry }),
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false };
  }
}

export async function syncAdminProfileToDb(tenantId, updates) {
  try {
    const res = await fetch('/api/admin/profile', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId, updates }),
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return { ok: false };
  }
}

export async function sendStudentAction(payload) {
  try {
    const res = await fetch('/api/student/action', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Action failed' };
    }
    return { ok: true, tenantData: data.tenantData || null };
  } catch {
    return { ok: false };
  }
}

export async function fetchTenantFromDb(tenantId) {
  if (!tenantId) return { ok: false, data: null };
  try {
    const res = await fetch(`/api/db/tenant/${encodeURIComponent(tenantId)}`, {
      credentials: 'same-origin',
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) return { ok: false, data: null };
    return { ok: true, data: data.data || null };
  } catch {
    return { ok: false, data: null };
  }
}

export async function syncTenantToDb(tenantId, tenantState) {
  if (!tenantId || !tenantState) return { ok: false };
  try {
    const safeCopy = { ...tenantState, sess: null };
    const res = await fetch(`/api/db/tenant/${encodeURIComponent(tenantId)}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: safeCopy }),
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false };
  }
}

export async function deleteTenantInDb(tenantId) {
  if (!tenantId) return { ok: false };
  try {
    const res = await fetch(`/api/db/tenant/${encodeURIComponent(tenantId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false };
  }
}
