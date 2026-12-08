/**
 * Authentication, Password Hashing (SHA-256), and Master Owner Control & Licensing Engine.
 * - Zero plaintext passwords stored in IndexedDB.
 * - Master Owner Control allows ONLY the owner to activate/suspend/lock a client installation,
 *   set expiry dates, manage update channels, and reset client/staff passwords.
 * - Completely White-Label: zero developer brand strings shown to end customers.
 */
import { ACTIVE_TENANT_ID } from './tenantManager.js';

const LICENSE_SIGNING_SALT = 'FP_OWNER_CTRL_V2_948271';
const DEFAULT_OWNER_MASTER_CODE = 'OWNER-2026-FP';
const DEFAULT_ADMIN_PASSWORD = '1234';

export const APP_VERSION = '2.0.1';

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash if subtle crypto is unavailable in non-secure context
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function hashPassword(password, salt = ACTIVE_TENANT_ID) {
  return sha256Hex(`${salt}::${String(password || '').trim()}`);
}

export async function verifyPassword(inputPassword, storedHash, fallbackPlainPin = '', salt = ACTIVE_TENANT_ID) {
  const clean = String(inputPassword || '').trim();
  if (!clean) return false;
  if (storedHash) {
    const candidate = await hashPassword(clean, salt);
    return candidate === storedHash;
  }
  if (fallbackPlainPin) {
    return clean === String(fallbackPlainPin).trim();
  }
  return clean === DEFAULT_ADMIN_PASSWORD;
}

export async function getDefaultOwnerHash() {
  return sha256Hex(`${LICENSE_SIGNING_SALT}::${DEFAULT_OWNER_MASTER_CODE}`);
}

export async function verifyOwnerMasterPassword(inputPassword, storedOwnerHash) {
  const clean = String(inputPassword || '').trim();
  if (!clean) return false;
  const candidate = await sha256Hex(`${LICENSE_SIGNING_SALT}::${clean}`);
  const expected = storedOwnerHash || (await getDefaultOwnerHash());
  return candidate === expected;
}

export async function hashOwnerMasterPassword(newPassword) {
  return sha256Hex(`${LICENSE_SIGNING_SALT}::${String(newPassword || '').trim()}`);
}

/**
 * Generates a signed offline activation/control code for a specific client Tenant ID.
 * Format: FP-<STATUS>-<EXPIRY_YYYYMMDD_OR_PERM>-<8_CHAR_SIG>
 */
export async function generateSignedLicenseCode({ tenantId = ACTIVE_TENANT_ID, status = 'ACTIVE', expiresAt = 'PERM' }) {
  const cleanStatus = status === 'SUSPENDED' ? 'SUSP' : 'ACTV';
  const cleanExp = expiresAt && expiresAt !== 'PERM' ? String(expiresAt).replace(/[^0-9]/g, '').slice(0, 8) : 'PERM';
  const sig = (await sha256Hex(`${LICENSE_SIGNING_SALT}|${tenantId}|${cleanStatus}|${cleanExp}`)).slice(0, 8).toUpperCase();
  return `FP-${cleanStatus}-${cleanExp}-${sig}`;
}

export async function verifySignedLicenseCode(code, tenantId = ACTIVE_TENANT_ID) {
  const clean = String(code || '').trim().toUpperCase();
  const parts = clean.split('-');
  if (parts.length !== 4 || parts[0] !== 'FP') return { ok: false };
  const [, statusCode, expCode, sig] = parts;
  const expectedSig = (await sha256Hex(`${LICENSE_SIGNING_SALT}|${tenantId}|${statusCode}|${expCode}`)).slice(0, 8).toUpperCase();
  if (sig !== expectedSig) return { ok: false };
  return {
    ok: true,
    status: statusCode === 'SUSP' ? 'suspended' : 'active',
    expiresAt: expCode === 'PERM' ? '' : `${expCode.slice(0, 4)}-${expCode.slice(4, 6)}-${expCode.slice(6, 8)}`,
  };
}

export const DEFAULT_SECURITY_CONFIG = {
  tenantId: ACTIVE_TENANT_ID,
  licenseStatus: 'active', // active | suspended
  licenseMessage: 'تم إيقاف هذه النسخة مؤقتاً من قِبل الإدارة. يرجى التواصل لتجديد أو تفعيل الترخيص.',
  licenseExpiresAt: '', // optional YYYY-MM-DD
  ownerPasswordHash: '', // empty => uses default owner master hash until changed by owner
  clientMasterPasswordHash: '', // optional client-level master password
  requireLoginOnStart: false,
  setupCompleted: false,
  updateManifestUrl: '', // optional remote JSON URL for update/license control
  latestAvailableVersion: APP_VERSION,
  updateNotes: '',
  updateDownloadUrl: '',
  lastControlCheckAt: null,
};

export function isLicenseBlocked(securityConfig) {
  if (!securityConfig) return { blocked: false, reason: '' };
  if (securityConfig.licenseStatus === 'suspended') {
    return {
      blocked: true,
      reason:
        securityConfig.licenseMessage ||
        'تم إيقاف هذه النسخة مؤقتاً. يرجى التواصل مع مزود النظام لتفعيل الترخيص.',
    };
  }
  if (securityConfig.licenseExpiresAt) {
    const today = new Date().toISOString().slice(0, 10);
    if (today > securityConfig.licenseExpiresAt) {
      return {
        blocked: true,
        reason: `انتهت صلاحية الترخيص بتاريخ ${securityConfig.licenseExpiresAt}. يرجى إدخال كود التجديد للمتابعة.`,
      };
    }
  }
  return { blocked: false, reason: '' };
}
