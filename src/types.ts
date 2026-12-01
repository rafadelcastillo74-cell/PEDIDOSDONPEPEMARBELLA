import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'user';
export type OrderStatus = 'pendiente' | 'pedido' | 'recibido';
export type OrderPriority = 'normal' | 'urgente';
export type OrderCategory =
  | 'General'
  | 'Oficina'
  | 'Almacén'
  | 'Informática'
  | 'Limpieza'
  | 'Ferretería'
  | 'Otros';

export interface UserAccount {
  uid: string;
  displayName: string;
  username: string;
  loginEmail: string;
  role: UserRole;
  isPrimary: boolean;
  active: boolean;
  createdByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrderItem {
  id: string;
  productName: string;
  quantity: string;
  category: OrderCategory;
  priority: OrderPriority;
  notes: string;
  status: OrderStatus;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: Timestamp;
  orderedAt: Timestamp | null;
  orderedByUid: string | null;
  orderedByName: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
