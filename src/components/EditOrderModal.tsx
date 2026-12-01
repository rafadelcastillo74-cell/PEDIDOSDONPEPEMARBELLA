import { useState, type FormEvent } from 'react';
import { Timestamp, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampText,
  LIMITS,
  ORDER_CATEGORIES,
  ORDER_PRIORITIES,
  ORDER_STATUSES,
  toDatetimeLocalValue,
} from '../lib/validation';
import type { OrderCategory, OrderItem, OrderPriority, OrderStatus } from '../types';

interface EditOrderModalProps {
  order: OrderItem;
  currentAdminUid: string;
  currentAdminName: string;
  onClose: () => void;
}

export function EditOrderModal({
  order,
  currentAdminUid,
  currentAdminName,
  onClose,
}: EditOrderModalProps) {
  const [productName, setProductName] = useState(order.productName);
  const [quantity, setQuantity] = useState(order.quantity);
  const [category, setCategory] = useState<OrderCategory>(order.category);
  const [priority, setPriority] = useState<OrderPriority>(order.priority);
  const [notes, setNotes] = useState(order.notes);
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [requestedAtInput, setRequestedAtInput] = useState(
    toDatetimeLocalValue(order.requestedAt),
  );
  const [orderedAtInput, setOrderedAtInput] = useState(
    order.orderedAt ? toDatetimeLocalValue(order.orderedAt) : toDatetimeLocalValue(null),
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = clampText(productName, LIMITS.PRODUCT_NAME_MAX);
    const cleanQty = clampText(quantity, LIMITS.QUANTITY_MAX);
    const cleanNotes = clampText(notes, LIMITS.NOTES_MAX);

    if (!cleanName || !cleanQty) {
      setFormError('El nombre del artículo y la cantidad son obligatorios.');
      return;
    }

    const parsedRequestedDate = new Date(requestedAtInput);
    if (Number.isNaN(parsedRequestedDate.getTime())) {
      setFormError('La fecha de solicitud no es válida.');
      return;
    }

    let nextOrderedAt: Timestamp | null = null;
    let nextOrderedByUid: string | null = null;
    let nextOrderedByName: string | null = null;

    if (status === 'pedido' || status === 'recibido') {
      const parsedOrderedDate = new Date(orderedAtInput);
      if (Number.isNaN(parsedOrderedDate.getTime())) {
        setFormError('La fecha y hora de pedido no es válida.');
        return;
      }
      nextOrderedAt = Timestamp.fromDate(parsedOrderedDate);
      nextOrderedByUid = order.orderedByUid || currentAdminUid;
      nextOrderedByName = order.orderedByName || clampText(currentAdminName, LIMITS.DISPLAY_NAME_MAX);
    }

    setSaving(true);
    const path = `orders/${order.id}`;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        productName: cleanName,
        quantity: cleanQty,
        category,
        priority,
        notes: cleanNotes,
        status,
        requestedAt: Timestamp.fromDate(parsedRequestedDate),
        orderedAt: nextOrderedAt,
        orderedByUid: nextOrderedByUid,
        orderedByName: nextOrderedByName,
        updatedAt: serverTimestamp(),
      });
      onClose();
    } catch (error) {
      setSaving(false);
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h3 id="edit-order-title" className="text-lg font-bold text-slate-900">
              Editar pedido y fechas
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Solicitado originalmente por {order.requestedByName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Artículo / producto
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.PRODUCT_NAME_MAX}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cantidad
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.QUANTITY_MAX}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OrderCategory)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {ORDER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prioridad
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as OrderPriority)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {ORDER_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p === 'urgente' ? 'Urgente' : 'Normal'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estado
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st === 'pendiente'
                      ? 'Pendiente'
                      : st === 'pedido'
                        ? 'Pedido'
                        : 'Recibido'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha y hora de solicitud
              </label>
              <input
                type="datetime-local"
                required
                value={requestedAtInput}
                onChange={(e) => setRequestedAtInput(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            {(status === 'pedido' || status === 'recibido') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fecha y hora en que se pidió
                </label>
                <input
                  type="datetime-local"
                  required
                  value={orderedAtInput}
                  onChange={(e) => setOrderedAtInput(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notas o referencia
            </label>
            <textarea
              rows={2}
              maxLength={LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Proveedor, enlace, referencia o color..."
              className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
