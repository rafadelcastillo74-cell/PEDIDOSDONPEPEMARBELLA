import type { OrderCategory, OrderPriority, OrderStatus, UserRole } from '../types';

export const ORDER_CATEGORIES: readonly OrderCategory[] = [
  'General',
  'Oficina',
  'Almacén',
  'Informática',
  'Limpieza',
  'Ferretería',
  'Otros',
];

export const ORDER_PRIORITIES: readonly OrderPriority[] = ['normal', 'urgente'];
export const ORDER_STATUSES: readonly OrderStatus[] = ['pendiente', 'pedido', 'recibido'];
export const USER_ROLES: readonly UserRole[] = ['admin', 'user'];

// Volumetric & pattern constraints synchronized verbatim with firebase-blueprint.json
export const LIMITS = {
  UID_MAX: 128,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  USERNAME_MIN: 2,
  USERNAME_MAX: 60,
  EMAIL_MIN: 5,
  EMAIL_MAX: 150,
  PRODUCT_NAME_MIN: 1,
  PRODUCT_NAME_MAX: 160,
  QUANTITY_MIN: 1,
  QUANTITY_MAX: 40,
  NOTES_MAX: 500,
} as const;

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_-]+$/,
  USERNAME: /^[a-zA-Z0-9._-]+$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export const SYNTHETIC_EMAIL_DOMAIN = 'pedidos.local';

export function resolveLoginEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes('@')) {
    return clean.slice(0, LIMITS.EMAIL_MAX);
  }
  return `${clean}@${SYNTHETIC_EMAIL_DOMAIN}`.slice(0, LIMITS.EMAIL_MAX);
}

export function extractUsernameFromEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  if (clean.endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)) {
    return clean.slice(0, -(`@${SYNTHETIC_EMAIL_DOMAIN}`.length));
  }
  const localPart = clean.split('@')[0] || clean;
  const sanitized = localPart.replace(/[^a-zA-Z0-9._-]/g, '_');
  return sanitized.slice(0, LIMITS.USERNAME_MAX) || 'usuario';
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function formatTimestamp(ts: { toDate: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const date = ts.toDate();
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} · ${hours}:${minutes}`;
}

export function toDatetimeLocalValue(ts: { toDate: () => Date } | null | undefined): string {
  const d = ts ? ts.toDate() : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
