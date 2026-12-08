import { db } from '../db/database';
import { ACTIVE_TENANT_ID } from '../utils/tenantManager';
import { APP_VERSION } from '../utils/securityLicense';

const SYNC_TABLES = [
  'invoices',
  'products',
  'customers',
  'suppliers',
  'expenses',
  'vouchers',
  'branches',
  'stockTransfers',
  'users',
  'kvStore',
];

export async function exportFullSnapshot() {
  const snapshot = {
    app: 'Fatora Pro Enterprise',
    appVersion: APP_VERSION,
    tenantId: ACTIVE_TENANT_ID,
    version: 2,
    exportedAt: new Date().toISOString(),
    tables: {},
  };
  for (const name of SYNC_TABLES) {
    snapshot.tables[name] = await db.table(name).toArray();
  }
  snapshot.tables.auditLogs = await db.auditLogs.orderBy('id').reverse().limit(300).toArray();
  return snapshot;
}

export async function mergeSnapshotIntoDB(snapshot, { replaceAll = false } = {}) {
  if (!snapshot?.tables) throw new Error('Invalid backup/sync snapshot');
  await db.transaction('rw', db.tables, async () => {
    for (const name of SYNC_TABLES) {
      const incoming = snapshot.tables[name];
      if (!Array.isArray(incoming)) continue;
      if (replaceAll) {
        // Preserve current installation's security config unless incoming explicitly has one
        if (name === 'kvStore') {
          const existingSec = await db.kvStore.get('security');
          await db.kvStore.clear();
          for (const row of incoming) {
            await db.kvStore.put(row);
          }
          if (existingSec && !incoming.some((r) => r.key === 'security')) {
            await db.kvStore.put(existingSec);
          }
        } else {
          await db.table(name).clear();
          if (incoming.length > 0) {
            await db.table(name).bulkPut(incoming);
          }
        }
      } else {
        for (const row of incoming) {
          const keyField = name === 'kvStore' ? 'key' : 'id';
          const existing = await db.table(name).get(row[keyField]);
          if (!existing || !existing.updatedAt || !row.updatedAt || row.updatedAt >= existing.updatedAt) {
            await db.table(name).put(row);
          }
        }
      }
    }
    if (replaceAll && Array.isArray(snapshot.tables.auditLogs)) {
      await db.auditLogs.clear();
      for (const log of snapshot.tables.auditLogs) {
        const { id: _ignore, ...rest } = log;
        await db.auditLogs.add(rest);
      }
    }
  });
}

// ---------- Offline-First Sync Queue ----------
export async function enqueueSyncOperation(operation, entityId = '', summary = '') {
  try {
    await db.syncQueue.add({
      operation,
      entityId: String(entityId || ''),
      summary: String(summary || ''),
      status: 'pending',
      retries: 0,
      createdAt: new Date().toISOString(),
    });
  } catch {}
}

export async function getPendingSyncCount() {
  try {
    return await db.syncQueue.where('status').equals('pending').count();
  } catch {
    return 0;
  }
}

export async function markSyncQueueCompleted() {
  try {
    const pending = await db.syncQueue.where('status').equals('pending').toArray();
    const nowIso = new Date().toISOString();
    for (const item of pending) {
      await db.syncQueue.update(item.id, { status: 'synced', syncedAt: nowIso });
    }
    // Keep only last 100 synced queue entries to keep IndexedDB fast
    const allSynced = await db.syncQueue.where('status').equals('synced').toArray();
    if (allSynced.length > 100) {
      const toDelete = allSynced.slice(0, allSynced.length - 100).map((r) => r.id);
      await db.syncQueue.bulkDelete(toDelete);
    }
  } catch {}
}

// ---------- AES-256-GCM Encrypted Backup using native Web Crypto API ----------
async function deriveAesKey(password, salt) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function uint8ToBase64(arr) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < arr.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, arr.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function createEncryptedBackupString(password, snapshotOverride = null) {
  const snapshot = snapshotOverride || (await exportFullSnapshot());
  const plainBytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  const cipherBytes = new Uint8Array(cipherBuf);

  return JSON.stringify({
    format: 'FATORA_PRO_AES256_GCM_V1',
    tenantId: ACTIVE_TENANT_ID,
    exportedAt: new Date().toISOString(),
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    ciphertext: uint8ToBase64(cipherBytes),
  });
}

export async function decryptBackupPayload(rawText, password) {
  const parsed = JSON.parse(rawText);
  if (parsed.format === 'FATORA_PRO_AES256_GCM_V1') {
    if (!password) throw new Error('PASSWORD_REQUIRED');
    const salt = base64ToUint8(parsed.salt);
    const iv = base64ToUint8(parsed.iv);
    const ciphertext = base64ToUint8(parsed.ciphertext);
    const key = await deriveAesKey(password, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }
  return parsed;
}

export async function decryptAndRestoreBackup(rawText, password, { replaceAll = false } = {}) {
  const snapshot = await decryptBackupPayload(rawText, password);
  await mergeSnapshotIntoDB(snapshot, { replaceAll });
  return snapshot;
}

/**
 * Cloud Sync Engine (strictly scoped by client's unique syncCode & tenantId):
 * - Firebase Realtime Database REST
 * - Supabase REST table `fatora_sync`
 * - Local BroadcastChannel fallback for instant offline multi-tab sync
 */
export async function pushAndPullCloudSync(syncSettings) {
  const snapshot = await exportFullSnapshot();
  const code = (syncSettings?.syncCode || `FP-${ACTIVE_TENANT_ID}`).replace(/[^A-Za-z0-9_-]/g, '');

  if (syncSettings?.provider === 'firebase' && syncSettings.cloudUrl?.trim()) {
    const base = syncSettings.cloudUrl.trim().replace(/\/+$/, '');
    const authSuffix = syncSettings.cloudKey?.trim() ? `?auth=${encodeURIComponent(syncSettings.cloudKey.trim())}` : '';
    const endpoint = `${base}/fatora_sync/${code}.json${authSuffix}`;

    const getRes = await fetch(endpoint);
    if (getRes.ok) {
      const remoteData = await getRes.json();
      if (remoteData?.tables) {
        await mergeSnapshotIntoDB(remoteData);
      }
    }
    const mergedSnapshot = await exportFullSnapshot();
    const putRes = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mergedSnapshot),
    });
    if (!putRes.ok) throw new Error(`Firebase sync failed (${putRes.status})`);
    await markSyncQueueCompleted();
    return { ok: true, mode: 'firebase', syncedAt: new Date().toISOString() };
  }

  if (syncSettings?.provider === 'supabase' && syncSettings.cloudUrl?.trim() && syncSettings.cloudKey?.trim()) {
    const base = syncSettings.cloudUrl.trim().replace(/\/+$/, '');
    const headers = {
      apikey: syncSettings.cloudKey.trim(),
      Authorization: `Bearer ${syncSettings.cloudKey.trim()}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    };
    const getRes = await fetch(`${base}/rest/v1/fatora_sync?sync_code=eq.${encodeURIComponent(code)}&select=payload`, { headers });
    if (getRes.ok) {
      const rows = await getRes.json();
      if (rows?.[0]?.payload?.tables) {
        await mergeSnapshotIntoDB(rows[0].payload);
      }
    }
    const mergedSnapshot = await exportFullSnapshot();
    const postRes = await fetch(`${base}/rest/v1/fatora_sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ sync_code: code, payload: mergedSnapshot, updated_at: new Date().toISOString() }),
    });
    if (!postRes.ok) throw new Error(`Supabase sync failed (${postRes.status})`);
    await markSyncQueueCompleted();
    return { ok: true, mode: 'supabase', syncedAt: new Date().toISOString() };
  }

  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(`fatora-sync-${code}`);
    ch.postMessage({ type: 'SYNC_SNAPSHOT', snapshot });
    ch.close();
  }
  await markSyncQueueCompleted();
  return { ok: true, mode: 'local_channel', syncedAt: new Date().toISOString() };
}

export function buildSyncPairingUrl(syncSettings) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('syncCode', syncSettings.syncCode || '');
  if (syncSettings.provider !== 'local_channel' && syncSettings.cloudUrl) {
    params.set('provider', syncSettings.provider);
    params.set('cloudUrl', syncSettings.cloudUrl);
  }
  return `${base}?${params.toString()}#settings`;
}
