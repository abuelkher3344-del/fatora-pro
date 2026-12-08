/**
 * Bulletproof Backup & Restore Service for Fatora Pro.
 * - Automatic local backups (periodic, before unload, before sensitive delete/restore/clear)
 * - Optional automatic disk backup via local portable server (/__fatora_backup)
 * - Timestamped one-click manual backup (JSON or AES-256-GCM encrypted)
 * - Pre-restore integrity & SHA-256 checksum verification + automatic pre-restore safety snapshot
 */
import { db, saveCompanyToLocalStorage, savePrinterToLocalStorage, DEFAULT_COMPANY, DEFAULT_PRINTER } from '../db/database';
import {
  exportFullSnapshot,
  mergeSnapshotIntoDB,
  createEncryptedBackupString,
  decryptBackupPayload,
} from './syncEngine';
import { sha256Hex } from '../utils/securityLicense';

function formatBackupTimestamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

export async function buildVerifiedBackupPayload() {
  const snapshot = await exportFullSnapshot();
  const tablesJson = JSON.stringify(snapshot.tables);
  const checksum = await sha256Hex(tablesJson);
  const counts = {
    invoices: snapshot.tables.invoices?.length || 0,
    products: snapshot.tables.products?.length || 0,
    customers: snapshot.tables.customers?.length || 0,
    suppliers: snapshot.tables.suppliers?.length || 0,
    expenses: snapshot.tables.expenses?.length || 0,
    vouchers: snapshot.tables.vouchers?.length || 0,
  };
  return {
    ...snapshot,
    checksum,
    counts,
  };
}

/**
 * Attempts to write a physical backup file into data\backups\ when running on the portable local server.
 * Silently ignored on web/cloud origins.
 */
async function tryPushToPortableDisk(payload, trigger = 'auto') {
  try {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') return false;
    const res = await fetch('/__fatora_backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: `auto-${trigger}-${formatBackupTimestamp()}.json`,
        payload,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Saves an automatic recovery snapshot inside IndexedDB (retains last 12 snapshots)
 * and mirrors to portable disk folder if available.
 */
export async function createLocalAutoBackup(trigger = 'periodic') {
  try {
    const payload = await buildVerifiedBackupPayload();
    await db.autoBackups.add({
      createdAt: payload.exportedAt,
      trigger,
      counts: payload.counts,
      checksum: payload.checksum,
      payload,
    });

    // Keep latest 12 snapshots
    const all = await db.autoBackups.orderBy('id').toArray();
    if (all.length > 12) {
      const toRemove = all.slice(0, all.length - 12).map((b) => b.id);
      await db.autoBackups.bulkDelete(toRemove);
    }

    await tryPushToPortableDisk(payload, trigger);
    return { ok: true, createdAt: payload.exportedAt, counts: payload.counts };
  } catch (err) {
    return { ok: false, error: err?.message || 'Auto-backup failed' };
  }
}

export async function listLocalAutoBackups() {
  try {
    return await db.autoBackups.orderBy('id').reverse().toArray();
  } catch {
    return [];
  }
}

export async function downloadBackupNow({ encrypted = false, password = '' } = {}) {
  const payload = await buildVerifiedBackupPayload();
  const stamp = formatBackupTimestamp();

  let content;
  let filename;
  if (encrypted) {
    if (!password || password.length < 4) {
      throw new Error('PASSWORD_TOO_SHORT');
    }
    content = await createEncryptedBackupString(password, payload);
    filename = `FatoraPro-Backup-${stamp}.fatora.enc`;
  } else {
    content = JSON.stringify(payload, null, 2);
    filename = `FatoraPro-Backup-${stamp}.json`;
  }

  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  await createLocalAutoBackup('manual_export');
  return { ok: true, filename, counts: payload.counts, exportedAt: payload.exportedAt };
}

export async function verifyBackupFileText(rawText, password = '') {
  try {
    const snapshot = await decryptBackupPayload(rawText, password);
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.tables || typeof snapshot.tables !== 'object') {
      return { ok: false, error: 'INVALID_STRUCTURE' };
    }

    // Verify SHA-256 checksum if present
    if (snapshot.checksum) {
      const recomputed = await sha256Hex(JSON.stringify(snapshot.tables));
      if (recomputed !== snapshot.checksum) {
        return { ok: false, error: 'CHECKSUM_MISMATCH' };
      }
    }

    const summary = {
      app: snapshot.app || 'Fatora Pro',
      exportedAt: snapshot.exportedAt || '',
      tenantId: snapshot.tenantId || '',
      invoices: snapshot.tables.invoices?.length || 0,
      products: snapshot.tables.products?.length || 0,
      customers: snapshot.tables.customers?.length || 0,
      suppliers: snapshot.tables.suppliers?.length || 0,
      expenses: snapshot.tables.expenses?.length || 0,
    };

    return { ok: true, snapshot, summary };
  } catch (err) {
    if (err?.message === 'PASSWORD_REQUIRED') {
      return { ok: false, error: 'PASSWORD_REQUIRED' };
    }
    return { ok: false, error: 'DECRYPT_OR_PARSE_ERROR' };
  }
}

export async function restoreVerifiedSnapshot(snapshot, { replaceAll = true } = {}) {
  // 1. Always take an automatic pre-restore safety backup first!
  await createLocalAutoBackup('pre_restore_safety');

  // 2. Restore cleanly into IndexedDB
  await mergeSnapshotIntoDB(snapshot, { replaceAll });

  // 3. Synchronize localStorage mirrors (company & printer) with restored DB
  const compRow = await db.kvStore.get('company');
  if (compRow?.value) {
    saveCompanyToLocalStorage({ ...DEFAULT_COMPANY, ...compRow.value });
  }
  const printRow = await db.kvStore.get('printer');
  if (printRow?.value) {
    savePrinterToLocalStorage({ ...DEFAULT_PRINTER, ...printRow.value });
  }

  return { ok: true };
}
