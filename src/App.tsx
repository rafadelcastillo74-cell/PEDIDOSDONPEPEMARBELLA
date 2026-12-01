import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { LogOut, ShieldAlert } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { OrdersWorkspace } from './components/OrdersWorkspace';
import { UsersManagement } from './components/UsersManagement';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
} from './lib/firebase';
import { clampText, extractUsernameFromEmail, LIMITS } from './lib/validation';
import type { UserAccount } from './types';

type ActiveTab = 'orders' | 'users';

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('orders');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setUnauthorized(false);
        setProfileLoading(false);
        setActiveTab('orders');
      } else {
        setProfileLoading(true);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !authUser) return;

    const isPrimary =
      authUser.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL &&
      authUser.emailVerified === true;

    const userRef = doc(db, 'users', authUser.uid);
    let bootstrapping = false;

    const unsubscribe = onSnapshot(
      userRef,
      async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const account: UserAccount = {
            uid: data.uid ?? snapshot.id,
            displayName: data.displayName ?? authUser.displayName ?? 'Usuario',
            username: data.username ?? '',
            loginEmail: data.loginEmail ?? authUser.email ?? '',
            role: isPrimary ? 'admin' : data.role === 'admin' ? 'admin' : 'user',
            isPrimary: isPrimary || Boolean(data.isPrimary),
            active: isPrimary ? true : Boolean(data.active),
            createdByUid: data.createdByUid ?? authUser.uid,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };

          if (!account.active) {
            setProfile(null);
            setUnauthorized(true);
          } else {
            setProfile(account);
            setUnauthorized(false);
          }
          setProfileLoading(false);
          return;
        }

        if (isPrimary && !bootstrapping) {
          bootstrapping = true;
          const email = (authUser.email || PRIMARY_ADMIN_EMAIL).toLowerCase();
          const displayName =
            clampText(authUser.displayName || 'Administrador Principal', LIMITS.DISPLAY_NAME_MAX) ||
            'Administrador Principal';
          const username = extractUsernameFromEmail(email);

          try {
            await setDoc(userRef, {
              uid: authUser.uid,
              displayName,
              username,
              loginEmail: email,
              role: 'admin',
              isPrimary: true,
              active: true,
              createdByUid: authUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            setProfileLoading(false);
            handleFirestoreError(error, OperationType.CREATE, `users/${authUser.uid}`);
          }
          return;
        }

        if (!isPrimary) {
          setProfile(null);
          setUnauthorized(true);
          setProfileLoading(false);
        }
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, `users/${authUser.uid}`);
      },
    );

    return () => unsubscribe();
  }, [authReady, authUser]);

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady || (authUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Cargando sesión...</div>
      </div>
    );
  }

  if (!authUser) {
    return <LoginScreen />;
  }

  if (unauthorized || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-amber-700">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900">Acceso no autorizado</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            La cuenta <span className="font-mono text-slate-900">{authUser.email}</span> no está dada de alta o ha sido desactivada por el administrador.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = profile.role === 'admin' || profile.isPrimary;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 on desktop, compact on mobile */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          <a
            href="#pedidos"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('orders');
            }}
            className="text-base md:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            Central de Pedidos
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'orders'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Pedidos
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'users'
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Cuentas
              </button>
            )}
          </nav>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-1.5 px-3 md:px-4 min-h-[40px] md:min-h-0 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cerrar sesión</span>
            <span className="sm:hidden">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {isAdmin && (
          <div className="md:hidden grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`min-h-[42px] px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'orders'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Pedidos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`min-h-[42px] px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'users'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Cuentas
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
              {activeTab === 'orders'
                ? 'Listado compartido de pedidos'
                : 'Gestión de usuarios y permisos'}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Sesión: {profile.displayName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">
                {profile.isPrimary
                  ? 'Administrador principal'
                  : isAdmin
                    ? 'Administrador'
                    : 'Usuario estándar'}
              </span>
            </div>
          </div>
        </div>

        {activeTab === 'orders' && (
          <OrdersWorkspace
            currentUserUid={profile.uid}
            currentUserName={profile.displayName}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'users' && isAdmin && (
          <UsersManagement currentAdminUid={profile.uid} />
        )}
      </main>
    </div>
  );
}
