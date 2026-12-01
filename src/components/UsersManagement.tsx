import { useEffect, useState, type FormEvent } from 'react';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  db,
  FIREBASE_PROJECT_ID,
  handleFirestoreError,
  OperationType,
  secondaryAuth,
} from '../lib/firebase';
import {
  clampText,
  extractUsernameFromEmail,
  formatTimestamp,
  LIMITS,
  PATTERNS,
  resolveLoginEmail,
} from '../lib/validation';
import type { UserAccount, UserRole } from '../types';

interface UsersManagementProps {
  currentAdminUid: string;
}

type AccountMode = 'username' | 'email';

export function UsersManagement({ currentAdminUid }: UsersManagementProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<AccountMode>('username');
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('user');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: UserAccount[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: data.uid ?? d.id,
            displayName: data.displayName ?? '',
            username: data.username ?? '',
            loginEmail: data.loginEmail ?? '',
            role: data.role ?? 'user',
            isPrimary: Boolean(data.isPrimary),
            active: Boolean(data.active),
            createdByUid: data.createdByUid ?? '',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          } as UserAccount;
        });
        setUsers(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'users');
      },
    );

    return () => unsubscribe();
  }, []);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    setNeedsProviderEnable(false);

    const cleanName = clampText(displayName, LIMITS.DISPLAY_NAME_MAX);
    const rawId = identifier.trim().toLowerCase();

    if (!cleanName) {
      setFormError('Introduce el nombre visible de la persona.');
      return;
    }

    if (mode === 'username') {
      if (
        rawId.length < LIMITS.USERNAME_MIN ||
        rawId.length > LIMITS.USERNAME_MAX ||
        !PATTERNS.USERNAME.test(rawId)
      ) {
        setFormError(
          'El nombre de usuario debe tener entre 2 y 60 caracteres (solo letras, números, punto, guion o guion bajo, sin espacios).',
        );
        return;
      }
    } else {
      if (rawId.length > LIMITS.EMAIL_MAX || !PATTERNS.EMAIL.test(rawId)) {
        setFormError('Introduce un correo electrónico válido.');
        return;
      }
    }

    if (password.length < 6) {
      setFormError('La contraseña debe tener al menos 6 caracteres (requisito de Firebase).');
      return;
    }

    const loginEmail = resolveLoginEmail(rawId);
    const username =
      mode === 'username' ? rawId : extractUsernameFromEmail(loginEmail);

    setCreating(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        loginEmail,
        password,
      );
      const newUid = cred.user.uid;
      await signOut(secondaryAuth);

      try {
        await setDoc(doc(db, 'users', newUid), {
          uid: newUid,
          displayName: cleanName,
          username,
          loginEmail,
          role,
          isPrimary: false,
          active: true,
          createdByUid: currentAdminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (firestoreErr) {
        handleFirestoreError(firestoreErr, OperationType.CREATE, `users/${newUid}`);
      }

      setDisplayName('');
      setIdentifier('');
      setPassword('');
      setRole('user');
      setSuccessMsg(
        `Cuenta creada correctamente. Ya puede entrar usando "${rawId}" y su contraseña.`,
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setNeedsProviderEnable(true);
        setFormError(
          'Debes activar el proveedor "Correo electrónico/contraseña" en Firebase Console para crear usuarios con contraseña.',
        );
      } else if (code === 'auth/email-already-in-use') {
        setFormError('Ya existe una cuenta registrada con ese usuario o correo electrónico.');
      } else if (code === 'auth/weak-password') {
        setFormError('La contraseña es demasiado débil (mínimo 6 caracteres).');
      } else if (code === 'auth/invalid-email') {
        setFormError('El formato del usuario o correo electrónico no es válido.');
      } else {
        setFormError('No se pudo crear la cuenta. Inténtalo de nuevo.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggleRole = async (account: UserAccount) => {
    if (account.isPrimary) return;
    const nextRole: UserRole = account.role === 'admin' ? 'user' : 'admin';
    const path = `users/${account.uid}`;
    try {
      await updateDoc(doc(db, 'users', account.uid), {
        displayName: account.displayName,
        role: nextRole,
        active: account.active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleToggleActive = async (account: UserAccount) => {
    if (account.isPrimary) return;
    const path = `users/${account.uid}`;
    try {
      await updateDoc(doc(db, 'users', account.uid), {
        displayName: account.displayName,
        role: account.role,
        active: !account.active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteUser = async (account: UserAccount) => {
    if (account.isPrimary || account.uid === currentAdminUid) return;
    const path = `users/${account.uid}`;
    try {
      await deleteDoc(doc(db, 'users', account.uid));
      setConfirmDeleteUid(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-6">
      {/* Create User Account Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Crear nueva cuenta de acceso
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Crea usuarios con nombre de usuario o correo y contraseña sin cerrar tu sesión actual.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setMode('username');
                setIdentifier('');
                setFormError(null);
              }}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'username'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nombre de usuario
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setIdentifier('');
                setFormError(null);
              }}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'email'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Correo electrónico
            </button>
          </div>
        </div>

        {formError && (
          <div className="mt-4 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <span>{formError}</span>
            </div>
            {needsProviderEnable && (
              <div className="pl-6 text-red-700 space-y-1">
                <p className="font-semibold">Pasos en Firebase Console (100% gratis):</p>
                <p>
                  1. Abre{' '}
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-medium"
                  >
                    Firebase Console &rarr; Authentication &rarr; Sign-in method
                  </a>
                </p>
                <p>
                  2. Haz clic en <strong>Correo electrónico/contraseña</strong>, activa la primera casilla y guarda.
                </p>
                <p>3. Vuelve aquí y pulsa &ldquo;Crear cuenta&rdquo; de nuevo.</p>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleCreateUser} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre visible
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ej. Laura Martínez"
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {mode === 'username' ? 'Nombre de usuario' : 'Correo electrónico'}
              </label>
              <input
                type={mode === 'email' ? 'email' : 'text'}
                required
                maxLength={mode === 'username' ? LIMITS.USERNAME_MAX : LIMITS.EMAIL_MAX}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={mode === 'username' ? 'ej. laura.oficina' : 'ej. laura@empresa.com'}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contraseña (mín. 6 caracteres)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3 pr-10 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Permisos
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                <option value="user">Usuario (solo añadir y ver)</option>
                <option value="admin">Administrador (confirmar y editar)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              {creating ? 'Creando cuenta...' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      </section>

      {/* Users Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Cuentas registradas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              La cuenta principal no se puede degradar ni eliminar. Puedes conceder o revocar permisos de administrador en cualquier momento.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {users.length} cuentas
          </span>
        </div>

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-14 md:h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile List View */}
            <div className="md:hidden divide-y divide-slate-200">
              {users.map((u) => {
                const isSelf = u.uid === currentAdminUid;
                const accessLabel = u.loginEmail.endsWith('@pedidos.local')
                  ? u.username
                  : u.loginEmail;
                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">
                          {u.displayName}
                          {u.isPrimary && (
                            <span className="ml-1.5 text-xs font-normal text-blue-700">
                              · Principal
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 font-mono truncate mt-0.5">
                          {accessLabel}
                        </div>
                      </div>

                      <div className="text-xs shrink-0">
                        {u.active ? (
                          <span className="text-emerald-700 font-medium">Activo</span>
                        ) : (
                          <span className="text-red-700 font-medium">Desactivado</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                            <Shield className="w-3.5 h-3.5" />
                            Administrador
                          </span>
                        ) : (
                          'Usuario estándar'
                        )}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatTimestamp(u.createdAt)}
                      </span>
                    </div>

                    {!u.isPrimary && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleToggleRole(u)}
                          className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {u.role === 'admin' ? 'Pasar a Usuario' : 'Hacer Admin'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {u.active ? 'Desactivar' : 'Activar'}
                        </button>

                        {!isSelf && (
                          confirmDeleteUid === u.uid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                              >
                                Quitar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="min-h-[40px] px-2 text-xs text-slate-600 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(u.uid)}
                              aria-label={`Eliminar acceso de ${u.displayName}`}
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 border border-slate-300 hover:text-red-700 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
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
                  <th className="py-3 pl-6 pr-3">Nombre</th>
                  <th className="py-3 px-3">Acceso (usuario / correo)</th>
                  <th className="py-3 px-3">Rol</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 whitespace-nowrap">Alta</th>
                  <th className="py-3 pl-3 pr-6 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {users.map((u) => {
                  const isSelf = u.uid === currentAdminUid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pl-6 pr-3 font-medium text-slate-900">
                        {u.displayName}
                        {u.isPrimary && (
                          <span className="ml-2 text-xs font-normal text-blue-700">
                            · Cuenta principal
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-600 font-mono">
                        {u.loginEmail.endsWith('@pedidos.local')
                          ? u.username
                          : u.loginEmail}
                      </td>

                      <td className="py-3.5 px-3 text-xs">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                            <Shield className="w-3.5 h-3.5" />
                            Administrador
                          </span>
                        ) : (
                          <span className="text-slate-600">Usuario estándar</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-xs">
                        {u.active ? (
                          <span className="text-emerald-700 font-medium">Activo</span>
                        ) : (
                          <span className="text-red-700 font-medium">Desactivado</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatTimestamp(u.createdAt)}
                      </td>

                      <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                        {u.isPrimary ? (
                          <span className="text-xs text-slate-400">Protegida</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {u.role === 'admin' ? 'Pasar a Usuario' : 'Hacer Admin'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {u.active ? 'Desactivar' : 'Activar'}
                            </button>

                            {!isSelf && (
                              confirmDeleteUid === u.uid ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u)}
                                    className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
                                  >
                                    Quitar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUid(null)}
                                    className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(u.uid)}
                                  aria-label={`Eliminar acceso de ${u.displayName}`}
                                  className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
