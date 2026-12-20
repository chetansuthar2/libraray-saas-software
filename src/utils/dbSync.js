async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export async function fetchDbBootstrap() {
  try {
    const res = await fetch('/api/db/bootstrap');
    const data = await safeJson(res);
    if (!res.ok || !data.ok) return { ok: false, error: data.error || 'DB unavailable' };
    return data;
  } catch (err) {
    return { ok: false, error: err?.message || 'DB unreachable' };
  }
}

export async function seedDbBootstrap(registry, tenantsData) {
  try {
    const res = await fetch('/api/db/bootstrap', {
      method: 'POST',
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registry }),
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false };
  }
}

export async function fetchTenantFromDb(tenantId) {
  if (!tenantId) return { ok: false, data: null };
  try {
    const res = await fetch(`/api/db/tenant/${encodeURIComponent(tenantId)}`);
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
    });
    const data = await safeJson(res);
    return { ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false };
  }
}
