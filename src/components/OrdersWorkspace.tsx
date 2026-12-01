import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampText,
  formatTimestamp,
  LIMITS,
  ORDER_CATEGORIES,
} from '../lib/validation';
import type { OrderCategory, OrderItem, OrderPriority, OrderStatus } from '../types';
import { EditOrderModal } from './EditOrderModal';

interface OrdersWorkspaceProps {
  currentUserUid: string;
  currentUserName: string;
  isAdmin: boolean;
}

type StatusFilter = 'todos' | OrderStatus;

export function OrdersWorkspace({
  currentUserUid,
  currentUserName,
  isAdmin,
}: OrdersWorkspaceProps) {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  // New order form state
  const [productName, setProductName] = useState('');
  const [quantity, setQuantity] = useState('1 ud');
  const [category, setCategory] = useState<OrderCategory>('General');
  const [priority, setPriority] = useState<OrderPriority>('normal');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Filters & search
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin selection, editing & inline delete confirmation
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'orders'),
      where('status', 'in', ['pendiente', 'pedido', 'recibido']),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: OrderItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            productName: data.productName ?? '',
            quantity: data.quantity ?? '',
            category: data.category ?? 'General',
            priority: data.priority ?? 'normal',
            notes: data.notes ?? '',
            status: data.status ?? 'pendiente',
            requestedByUid: data.requestedByUid ?? '',
            requestedByName: data.requestedByName ?? '',
            requestedAt: data.requestedAt,
            orderedAt: data.orderedAt ?? null,
            orderedByUid: data.orderedByUid ?? null,
            orderedByName: data.orderedByName ?? null,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          } as OrderItem;
        });

        list.sort((a, b) => {
          const timeA =
            a.requestedAt && typeof a.requestedAt.toMillis === 'function'
              ? a.requestedAt.toMillis()
              : Date.now();
          const timeB =
            b.requestedAt && typeof b.requestedAt.toMillis === 'function'
              ? b.requestedAt.toMillis()
              : Date.now();
          return timeB - timeA;
        });

        setOrders(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );

    return () => unsubscribe();
  }, []);

  // Live duplicate detector to prevent repeating existing orders
  const duplicateMatches = useMemo(() => {
    const term = productName.trim().toLowerCase();
    if (term.length < 3) return [];
    return orders
      .filter(
        (item) =>
          item.status !== 'recibido' &&
          item.productName.toLowerCase().includes(term),
      )
      .slice(0, 3);
  }, [orders, productName]);

  // KPIs
  const metrics = useMemo(() => {
    let pending = 0;
    let ordered = 0;
    let received = 0;
    let urgentPending = 0;
    for (const o of orders) {
      if (o.status === 'pendiente') {
        pending += 1;
        if (o.priority === 'urgente') urgentPending += 1;
      } else if (o.status === 'pedido') {
        ordered += 1;
      } else if (o.status === 'recibido') {
        received += 1;
      }
    }
    return { pending, ordered, received, urgentPending };
  }, [orders]);

  // Filtered rows
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((item) => {
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'todas' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.productName} ${item.notes} ${item.requestedByName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, categoryFilter, searchQuery]);

  const handleAddOrder = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitNotice(null);

    const cleanName = clampText(productName, LIMITS.PRODUCT_NAME_MAX);
    const cleanQty = clampText(quantity, LIMITS.QUANTITY_MAX);
    const cleanNotes = clampText(notes, LIMITS.NOTES_MAX);
    const cleanRequester = clampText(currentUserName, LIMITS.DISPLAY_NAME_MAX) || 'Usuario';

    if (!cleanName || !cleanQty) {
      setFormError('Indica el nombre del artículo y la cantidad.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'orders'), {
        productName: cleanName,
        quantity: cleanQty,
        category,
        priority,
        notes: cleanNotes,
        status: 'pendiente',
        requestedByUid: currentUserUid,
        requestedByName: cleanRequester,
        requestedAt: serverTimestamp(),
        orderedAt: null,
        orderedByUid: null,
        orderedByName: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProductName('');
      setQuantity('1 ud');
      setPriority('normal');
      setNotes('');
      setSubmitNotice('Artículo añadido al listado con fecha y hora registradas.');
      setTimeout(() => setSubmitNotice(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSingle = async (item: OrderItem) => {
    if (!isAdmin) return;
    const path = `orders/${item.id}`;
    try {
      await updateDoc(doc(db, 'orders', item.id), {
        status: 'pedido',
        orderedAt: serverTimestamp(),
        orderedByUid: currentUserUid,
        orderedByName: clampText(currentUserName, LIMITS.DISPLAY_NAME_MAX) || 'Administrador',
        updatedAt: serverTimestamp(),
      });
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleMarkReceived = async (item: OrderItem) => {
    if (!isAdmin) return;
    const path = `orders/${item.id}`;
    try {
      await updateDoc(doc(db, 'orders', item.id), {
        status: 'recibido',
        orderedAt: item.orderedAt ?? serverTimestamp(),
        orderedByUid: item.orderedByUid ?? currentUserUid,
        orderedByName:
          item.orderedByName ?? (clampText(currentUserName, LIMITS.DISPLAY_NAME_MAX) || 'Administrador'),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleBatchConfirm = async () => {
    if (!isAdmin || selectedIds.length === 0) return;
    setBatchProcessing(true);
    try {
      const batch = writeBatch(db);
      const adminName = clampText(currentUserName, LIMITS.DISPLAY_NAME_MAX) || 'Administrador';
      for (const id of selectedIds) {
        batch.update(doc(db, 'orders', id), {
          status: 'pedido',
          orderedAt: serverTimestamp(),
          orderedByUid: currentUserUid,
          orderedByName: adminName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setSelectedIds([]);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'orders');
    } finally {
      setBatchProcessing(false);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!isAdmin) return;
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      setConfirmDeleteId(null);
      setSelectedIds((prev) => prev.filter((id) => id !== orderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Artículo',
      'Cantidad',
      'Categoría',
      'Prioridad',
      'Estado',
      'Solicitado por',
      'Fecha solicitud',
      'Confirmado por',
      'Fecha pedido',
      'Notas',
    ];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredOrders.map((o) => [
      escapeCsv(o.productName),
      escapeCsv(o.quantity),
      escapeCsv(o.category),
      escapeCsv(o.priority),
      escapeCsv(o.status),
      escapeCsv(o.requestedByName),
      escapeCsv(formatTimestamp(o.requestedAt)),
      escapeCsv(o.orderedByName ?? ''),
      escapeCsv(formatTimestamp(o.orderedAt)),
      escapeCsv(o.notes),
    ]);
    const csvContent =
      '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pedidos_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const pendingFilteredIds = filteredOrders
    .filter((o) => o.status === 'pendiente')
    .map((o) => o.id);

  const allPendingSelected =
    pendingFilteredIds.length > 0 &&
    pendingFilteredIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pendingFilteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pendingFilteredIds])));
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Pendientes por pedir</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.pending}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Pedidos confirmados</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {metrics.ordered}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Recibidos</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-700 font-mono tabular-nums">
            {metrics.received}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Urgentes pendientes</p>
          <p className="mt-1.5 text-2xl font-bold text-red-700 font-mono tabular-nums">
            {metrics.urgentPending}
          </p>
        </div>
      </div>

      {/* Add New Order Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">Añadir artículo al pedido</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comprueba primero el listado para no duplicar compras. La fecha y hora se registran al instante.
            </p>
          </div>
          {!isAdmin && (
            <span className="text-xs text-slate-500">
              Permiso: añadir artículos · solo lectura en el listado
            </span>
          )}
        </div>

        <form onSubmit={handleAddOrder} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3 sm:gap-4">
            <div className="sm:col-span-2 md:col-span-5">
              <label
                htmlFor="order-product-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Artículo o producto
              </label>
              <input
                id="order-product-name"
                type="text"
                required
                maxLength={LIMITS.PRODUCT_NAME_MAX}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="ej. Folios A4 80g, Tóner HP 85A"
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="order-quantity"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Cantidad
              </label>
              <input
                id="order-quantity"
                type="text"
                required
                maxLength={LIMITS.QUANTITY_MAX}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="ej. 3 cajas"
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="order-category"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Categoría
              </label>
              <select
                id="order-category"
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

            <div className="md:col-span-2">
              <label
                htmlFor="order-priority"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Prioridad
              </label>
              <select
                id="order-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as OrderPriority)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                <option value="normal">Normal</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
          </div>

          {/* Live Duplicate Warning */}
          {duplicateMatches.length > 0 && (
            <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Posible artículo ya registrado en el listado:</span>
              </div>
              <ul className="pl-5 space-y-0.5 text-amber-800">
                {duplicateMatches.map((m) => (
                  <li key={m.id}>
                    {m.productName} ({m.quantity}) — {m.status === 'pendiente' ? 'Pendiente' : 'Pedido'} · solicitado por {m.requestedByName} el {formatTimestamp(m.requestedAt)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="order-notes"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Notas o referencia (opcional)
              </label>
              <input
                id="order-notes"
                type="text"
                maxLength={LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Proveedor habitual, enlace o detalle adicional..."
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Guardando...' : 'Agregar al pedido'}
            </button>
          </div>

          {formError && (
            <p className="text-xs text-red-700">{formError}</p>
          )}
          {submitNotice && (
            <p className="text-xs text-emerald-700 font-medium">{submitNotice}</p>
          )}
        </form>
      </section>

      {/* Orders List Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Filter & Search Toolbar */}
        <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'pendiente', label: 'Pendientes' },
                  { id: 'pedido', label: 'Pedidos' },
                  { id: 'recibido', label: 'Recibidos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[38px] sm:min-h-0 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrar por categoría"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-1.5 text-base sm:text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            >
              <option value="todas">Todas las categorías</option>
              {ORDER_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar artículo o persona..."
                className="w-full pl-9 pr-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div className="flex items-center gap-2">
              {isAdmin && selectedIds.length > 0 && (
                <button
                  type="button"
                  disabled={batchProcessing}
                  onClick={handleBatchConfirm}
                  className="flex-1 sm:flex-none min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  {batchProcessing
                    ? 'Confirmando...'
                    : `Confirmar ${selectedIds.length} pedidos`}
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredOrders.length === 0}
                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>
          </div>
        </div>

        {/* Content: Mobile Card Rows (< md) + Desktop Table (>= md) */}
        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-14 md:h-11 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 sm:p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              No hay artículos en esta vista
            </p>
            <p className="text-xs text-slate-500">
              Añade el primer artículo arriba o cambia los filtros para ver el historial completo.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile List View (zero horizontal scroll) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredOrders.map((item) => {
                const isPending = item.status === 'pendiente';
                const isOrdered = item.status === 'pedido';
                const isSelected = selectedIds.includes(item.id);

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isAdmin && isPending && (
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${item.productName}`}
                            checked={isSelected}
                            onChange={() => toggleSelectRow(item.id)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 leading-snug">
                            {item.productName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>{item.category}</span>
                            {item.priority === 'urgente' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-red-700">Urgente</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                        {item.quantity}
                      </div>
                    </div>

                    {item.notes && (
                      <p className="text-xs text-slate-600 leading-relaxed">{item.notes}</p>
                    )}

                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-slate-600">
                        <span>Solicitado por {item.requestedByName}</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {formatTimestamp(item.requestedAt)}
                        </span>
                      </div>

                      {isPending && (
                        <div className="inline-flex items-center gap-1.5 font-medium text-amber-700 pt-0.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Pendiente de pedir</span>
                        </div>
                      )}

                      {isOrdered && (
                        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Pedido{item.orderedByName ? ` · ${item.orderedByName}` : ''}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {formatTimestamp(item.orderedAt)}
                          </span>
                        </div>
                      )}

                      {item.status === 'recibido' && (
                        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5 text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                            <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>Recibido</span>
                          </span>
                          {item.orderedAt && (
                            <span className="font-mono tabular-nums text-slate-500">
                              Pedido: {formatTimestamp(item.orderedAt)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handleConfirmSingle(item)}
                            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirmar pedido
                          </button>
                        )}

                        {isOrdered && (
                          <button
                            type="button"
                            onClick={() => handleMarkReceived(item)}
                            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            Marcar recibido
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setEditingOrder(item)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(item.id)}
                              className="min-h-[42px] px-3 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                            >
                              Confirmar borrado
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[42px] px-2.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Eliminar ${item.productName}`}
                            className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-slate-500 border border-slate-300 hover:text-red-700 hover:border-red-300 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  {isAdmin && (
                    <th className="py-3 pl-6 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todos los pendientes"
                        checked={allPendingSelected}
                        disabled={pendingFilteredIds.length === 0}
                        onChange={toggleSelectAllPending}
                        className="rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className={`py-3 ${isAdmin ? 'px-3' : 'pl-6 pr-3'}`}>Artículo</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cantidad</th>
                  <th className="py-3 px-3 whitespace-nowrap">Solicitado el</th>
                  <th className="py-3 px-3 whitespace-nowrap">Estado y confirmación</th>
                  {isAdmin && (
                    <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      Acciones
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredOrders.map((item) => {
                  const isPending = item.status === 'pendiente';
                  const isOrdered = item.status === 'pedido';
                  const isSelected = selectedIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors align-top"
                    >
                      {isAdmin && (
                        <td className="py-3.5 pl-6 pr-2">
                          {isPending ? (
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${item.productName}`}
                              checked={isSelected}
                              onChange={() => toggleSelectRow(item.id)}
                              className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                            />
                          ) : (
                            <span className="inline-block w-4" />
                          )}
                        </td>
                      )}

                      <td className={`py-3.5 ${isAdmin ? 'px-3' : 'pl-6 pr-3'} min-w-[240px]`}>
                        <div className="font-medium text-slate-900">
                          {item.productName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{item.category}</span>
                          {item.priority === 'urgente' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700">Urgente</span>
                            </>
                          )}
                          {item.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">{item.notes}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {item.quantity}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800 tabular-nums">
                          {formatTimestamp(item.requestedAt)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          por {item.requestedByName}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 min-w-[210px]">
                        {isPending && (
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Pendiente de pedir</span>
                          </div>
                        )}

                        {isOrdered && (
                          <div>
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Pedido confirmado</span>
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-slate-700 tabular-nums">
                              {formatTimestamp(item.orderedAt)}
                            </div>
                            {item.orderedByName && (
                              <div className="text-xs text-slate-500">
                                por {item.orderedByName}
                              </div>
                            )}
                          </div>
                        )}

                        {item.status === 'recibido' && (
                          <div>
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                              <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Recibido</span>
                            </div>
                            {item.orderedAt && (
                              <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                                Pedido: {formatTimestamp(item.orderedAt)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {isAdmin && (
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => handleConfirmSingle(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Confirmar pedido
                              </button>
                            )}

                            {isOrdered && (
                              <button
                                type="button"
                                onClick={() => handleMarkReceived(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                Recibido
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setEditingOrder(item)}
                              aria-label={`Editar ${item.productName}`}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {confirmDeleteId === item.id ? (
                              <div className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrder(item.id)}
                                  className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
                                >
                                  Borrar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Eliminar ${item.productName}`}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>

      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          currentAdminUid={currentUserUid}
          currentAdminName={currentUserName}
          onClose={() => setEditingOrder(null)}
        />
      )}
    </div>
  );
}
