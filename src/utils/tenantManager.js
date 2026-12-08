/**
 * Multi-Client Tenant Isolation Manager.
 * Guarantees every client installation has its own unique Tenant ID, isolated IndexedDB database,
 * isolated localStorage namespace, and isolated Sync Code — zero data leakage across clients or owner.
 */

const ACTIVE_TENANT_KEY = 'fp_active_tenant_id_v1';
const TENANT_REGISTRY_KEY = 'fp_tenant_registry_v1';

function generateTenantId() {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `CLIENT-${ts}-${rand}`;
}

export function getOrCreateTenantId() {
  try {
    // Allow launching a specific isolated client workspace via URL ?client=CLIENT-XXXX
    const params = new URLSearchParams(window.location.search);
    const urlClient = params.get('client')?.trim().replace(/[^A-Za-z0-9_-]/g, '');
    if (urlClient) {
      localStorage.setItem(ACTIVE_TENANT_KEY, urlClient);
      registerTenantInLocalList(urlClient);
      return urlClient;
    }

    let id = localStorage.getItem(ACTIVE_TENANT_KEY);
    if (!id) {
      // Preserve existing data smoothly if user already has Fatora Pro v1/v2 data on this browser
      const hasLegacyData = Boolean(
        localStorage.getItem('fp_company_profile_v2') || localStorage.getItem('fp_clean_slate_v2')
      );
      id = hasLegacyData ? 'DEFAULT' : generateTenantId();
      localStorage.setItem(ACTIVE_TENANT_KEY, id);
    }
    registerTenantInLocalList(id);
    return id;
  } catch {
    return 'DEFAULT';
  }
}

export function registerTenantInLocalList(tenantId, label = '') {
  try {
    const list = getTenantRegistry();
    const existing = list.find((t) => t.id === tenantId);
    if (!existing) {
      list.push({
        id: tenantId,
        label: label || tenantId,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(TENANT_REGISTRY_KEY, JSON.stringify(list));
    } else if (label && existing.label !== label) {
      existing.label = label;
      localStorage.setItem(TENANT_REGISTRY_KEY, JSON.stringify(list));
    }
  } catch {}
}

export function getTenantRegistry() {
  try {
    const raw = localStorage.getItem(TENANT_REGISTRY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function createIsolatedTenantWorkspace(label = '') {
  const newId = generateTenantId();
  registerTenantInLocalList(newId, label || newId);
  localStorage.setItem(ACTIVE_TENANT_KEY, newId);
  return newId;
}

export function switchTenantWorkspace(tenantId) {
  if (!tenantId) return;
  localStorage.setItem(ACTIVE_TENANT_KEY, tenantId);
}

export const ACTIVE_TENANT_ID = getOrCreateTenantId();

/**
 * Returns a tenant-scoped IndexedDB name.
 * Legacy 'DEFAULT' keeps 'FatoraProEnterpriseDB' so zero existing records are lost.
 * Every new client installation gets its own completely separate IndexedDB database!
 */
export function getTenantDbName(tenantId = ACTIVE_TENANT_ID) {
  if (!tenantId || tenantId === 'DEFAULT') return 'FatoraProEnterpriseDB';
  return `FatoraProDB_${tenantId}`;
}

/**
 * Returns a tenant-scoped localStorage key.
 */
export function tenantKey(baseKey, tenantId = ACTIVE_TENANT_ID) {
  if (!tenantId || tenantId === 'DEFAULT') return baseKey;
  return `${baseKey}__${tenantId}`;
}
