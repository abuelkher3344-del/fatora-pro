import { db } from '../db/database';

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
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: {},
  };
  for (const name of SYNC_TABLES) {
    snapshot.tables[name] = await db.table(name).toArray();
  }
  snapshot.tables.auditLogs = await db.auditLogs.orderBy('id').reverse().limit(100).toArray();
  return snapshot;
}

export async function mergeSnapshotIntoDB(snapshot) {
  if (!snapshot?.tables) throw new Error('Invalid backup/sync snapshot');
  await db.transaction('rw', db.tables, async () => {
    for (const name of SYNC_TABLES) {
      const incoming = snapshot.tables[name];
      if (!Array.isArray(incoming)) continue;
      for (const row of incoming) {
        const keyField = name === 'kvStore' ? 'key' : 'id';
        const existing = await db.table(name).get(row[keyField]);
        if (!existing || !existing.updatedAt || !row.updatedAt || row.updatedAt >= existing.updatedAt) {
          await db.table(name).put(row);
        }
      }
    }
  });
}

// AES-256-GCM Encrypted Backup using native Web Crypto API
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

export async function createEncryptedBackupString(password) {
  const snapshot = await exportFullSnapshot();
  const plainBytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  const cipherBytes = new Uint8Array(cipherBuf);

  const toB64 = (arr) => btoa(String.fromCharCode(...arr));
  return JSON.stringify({
    format: 'FATORA_PRO_AES256_GCM_V1',
    salt: toB64(salt),
    iv: toB64(iv),
    ciphertext: toB64(cipherBytes),
  });
}

export async function decryptAndRestoreBackup(rawText, password) {
  const parsed = JSON.parse(rawText);
  if (parsed.format === 'FATORA_PRO_AES256_GCM_V1') {
    const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const salt = fromB64(parsed.salt);
    const iv = fromB64(parsed.iv);
    const ciphertext = fromB64(parsed.ciphertext);
    const key = await deriveAesKey(password, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const snapshot = JSON.parse(new TextDecoder().decode(plainBuf));
    await mergeSnapshotIntoDB(snapshot);
    return snapshot;
  }
  await mergeSnapshotIntoDB(parsed);
  return parsed;
}

/**
 * Cloud Sync Engine:
 * - Supports Firebase Realtime Database REST (`https://<db>.firebaseio.com`)
 * - Supports Supabase REST table `fatora_sync` (`https://<ref>.supabase.co`)
 * - Supports Local BroadcastChannel & Sync Code pairing fallback for instant multi-tab / demo sync
 */
export async function pushAndPullCloudSync(syncSettings) {
  const snapshot = await exportFullSnapshot();
  const code = (syncSettings?.syncCode || 'FATORA-LOCAL').replace(/[^A-Za-z0-9_-]/g, '');

  if (syncSettings?.provider === 'firebase' && syncSettings.cloudUrl?.trim()) {
    const base = syncSettings.cloudUrl.trim().replace(/\/+$/, '');
    const authSuffix = syncSettings.cloudKey?.trim() ? `?auth=${encodeURIComponent(syncSettings.cloudKey.trim())}` : '';
    const endpoint = `${base}/fatora_sync/${code}.json${authSuffix}`;

    // Pull first to merge remote changes, then push combined snapshot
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
    return { ok: true, mode: 'supabase', syncedAt: new Date().toISOString() };
  }

  // Local BroadcastChannel + localStorage mirror for instant multi-window sync & pairing demo
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(`fatora-sync-${code}`);
    ch.postMessage({ type: 'SYNC_SNAPSHOT', snapshot });
    ch.close();
  }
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
