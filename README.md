# Central de Pedidos

Aplicación web gratuita y 100% estática conectada a **Firebase Firestore** y **Firebase Authentication** para gestionar pedidos compartidos con control de roles y fechas.

## Funciones principales

- **Listado compartido en tiempo real**: Todos los usuarios autorizados ven lo que ya está solicitado o pedido para evitar duplicados (con aviso automático si escriben un artículo parecido).
- **Registro automático de fecha y hora**: Al añadir un artículo queda guardada la fecha y hora exacta en el servidor. Solo los administradores pueden editarla.
- **Confirmación exclusiva de administradores**: Solo la cuenta principal y los usuarios con rol de administrador pueden editar artículos, modificar fechas o confirmar pedidos (individualmente o seleccionando varios a la vez), dejando registrado qué día, a qué hora y quién realizó el pedido.
- **Gestión de cuentas**: Desde la pestaña **Cuentas**, los administradores pueden crear accesos con **nombre de usuario + contraseña** o **correo + contraseña**, cambiar permisos o desactivar cuentas.
- **Exportación a CSV**: Permite descargar el listado filtrado para enviarlo a proveedores.

## Pasos para subir a GitHub y publicar gratis (GitHub Pages)

1. Sube todos los archivos de este proyecto a un repositorio en GitHub (en la rama `main`).
2. En GitHub, entra en **Settings → Pages** y en **Source** selecciona **GitHub Actions**.
3. El flujo `.github/workflows/deploy.yml` compilará automáticamente la carpeta `dist/` y publicará la web gratis.

## Configuración única en Firebase Console (plan gratuito Spark)

1. **Activar Usuario / Correo y contraseña** (para las cuentas creadas desde la app):
   - Entra en [Firebase Console](https://console.firebase.google.com/project/rock-insight-kwh4c/authentication/providers) → **Authentication → Sign-in method**.
   - Selecciona **Correo electrónico/contraseña**, actívalo y guarda.
2. **Autorizar tu dominio de GitHub Pages** (para el inicio de sesión con Google):
   - Entra en **Authentication → Settings → Dominios autorizados**.
   - Añade `tu-usuario.github.io`.

## Compilar manualmente como carpeta estática (`index.html`)

```bash
npm install
npm run build
```

La carpeta resultante `dist/` contiene el `index.html` y los archivos estáticos listos para cualquier hosting gratuito.
