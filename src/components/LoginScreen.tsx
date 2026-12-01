import { useState, type FormEvent } from 'react';
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { auth, FIREBASE_PROJECT_ID } from '../lib/firebase';
import { resolveLoginEmail } from '../lib/validation';

export function LoginScreen() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsEmailProviderSetup(false);

    if (!identifier.trim() || !password) {
      setError('Introduce tu usuario (o correo) y tu contraseña.');
      return;
    }

    setLoading(true);
    try {
      const loginEmail = resolveLoginEmail(identifier);
      await signInWithEmailAndPassword(auth, loginEmail, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setNeedsEmailProviderSetup(true);
        setError(
          'El inicio de sesión con usuario/correo y contraseña aún no está activado en Firebase Console.',
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setError('Usuario, correo o contraseña incorrectos.');
      } else if (code === 'auth/too-many-requests') {
        setError('Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.');
      } else {
        setError('No se pudo iniciar sesión. Comprueba tus credenciales.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNeedsEmailProviderSetup(false);
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Has cerrado la ventana de Google antes de completar el acceso.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          'Este dominio no está autorizado en Firebase Authentication. Añádelo en Firebase Console > Authentication > Settings > Authorized domains.',
        );
      } else {
        setError('No se pudo iniciar sesión con Google.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-6 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Informational Panel (second on mobile so login is immediate) */}
        <div className="order-2 lg:order-1 lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium text-blue-700 tracking-wide">
                Gestión compartida de compras
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Central de Pedidos
              </h1>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Listado único en tiempo real para centralizar todo lo que necesita el equipo sin duplicar artículos y con registro automático de fecha y hora.
              </p>
            </div>

            <div className="border-t border-slate-200 pt-6 space-y-5">
              <div className="flex items-start gap-3">
                <ClipboardList className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Listado visible para todos
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Cualquier usuario autorizado consulta lo que ya está solicitado o pedido antes de añadir un artículo nuevo.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Fecha y hora automática
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Cada solicitud registra el instante exacto en el servidor. Solo los administradores pueden editar fechas o detalles.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Confirmación exclusiva de administradores
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Solo la cuenta principal y los administradores autorizados pueden confirmar pedidos y registrar el día y hora de compra.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 mt-8 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Base de datos gratuita en tiempo real con Firebase Firestore</span>
          </div>
        </div>

        {/* Right Sign-in Panel (first on mobile) */}
        <div className="order-1 lg:order-2 lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-5 sm:mb-6">
            <p className="lg:hidden text-xs font-medium text-blue-700 mb-1">
              Central de Pedidos
            </p>
            <h2 className="text-xl font-bold text-slate-900">Iniciar sesión</h2>
            <p className="text-sm text-slate-600 mt-1">
              Accede con tu usuario o correo asignado por el administrador.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs leading-relaxed space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                <span>{error}</span>
              </div>
              {needsEmailProviderSetup && (
                <div className="pl-6 text-red-700 space-y-1">
                  <p className="font-medium">Cómo activarlo en 3 pasos (gratis):</p>
                  <p>
                    1. Entra en Firebase Console ({FIREBASE_PROJECT_ID}) &rarr; Authentication &rarr; Sign-in method.
                  </p>
                  <p>2. Pulsa en &ldquo;Correo electrónico/contraseña&rdquo; y actívalo.</p>
                  <p>
                    3. Mientras tanto, si eres la cuenta principal, entra abajo con Google.
                  </p>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Nombre de usuario o correo electrónico
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="ej. carlos.almacen o carlos@empresa.com"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-11 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-0 px-3.5 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-4 h-4" />
              {loading ? 'Verificando acceso...' : 'Entrar con usuario y contraseña'}
            </button>
          </form>

          <div className="my-5 sm:my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400 whitespace-nowrap">
              o acceso de cuenta principal
            </span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || googleLoading}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {googleLoading ? 'Conectando...' : 'Iniciar sesión con Google'}
          </button>
        </div>
      </div>
    </div>
  );
}
