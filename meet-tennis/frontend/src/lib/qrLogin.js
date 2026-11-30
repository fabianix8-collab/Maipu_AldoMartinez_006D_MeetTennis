// El QR contiene credenciales de prueba en el fragmento (#), que no se envía
// al servidor al abrir la página. Nunca se publican contraseñas en el código.
export const CUENTAS_QR = Object.freeze([
  'usuario@prueba1.cl',
  'usuario@prueba2.cl',
  'usuario@prueba3.cl',
]);
export const QR_INVALIDO = 'Este QR no es válido. Escanea uno de los códigos de presentación.';
const pendientes = new WeakMap();
const solicitudes = new WeakMap();

function accesoValido(acceso) {
  return acceso && CUENTAS_QR.includes(acceso.email) &&
    typeof acceso.password === 'string' && acceso.password.length > 0 && acceso.password.length <= 128;
}

export function borrarAccesoQr(entorno = globalThis.window) {
  if (entorno) pendientes.delete(entorno);
}

// La memoria permite la doble ejecución de efectos de React StrictMode.
// La contraseña no se conserva en localStorage, sessionStorage ni el historial.
export function leerAccesoQr(entorno = globalThis.window) {
  if (!entorno) return null;
  const { hash, pathname, search } = entorno.location;
  if (!hash) return pendientes.get(entorno) || null;
  borrarAccesoQr(entorno);
  entorno.history.replaceState(entorno.history.state, '', pathname + search);
  if (hash.length > 1024) return null;
  const params = new URLSearchParams(hash.slice(1));
  if (params.getAll('email').length !== 1 || params.getAll('password').length !== 1) return null;
  const acceso = { email: params.get('email').trim().toLowerCase(), password: params.get('password') };
  if (!accesoValido(acceso)) return null;
  pendientes.set(entorno, acceso);
  return acceso;
}

async function solicitarSesion(acceso, fetchFn) {
  const controller = new AbortController();
  // Render puede necesitar unos segundos para despertar durante la presentación.
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetchFn('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: acceso.email, password: acceso.password }),
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(response.status === 429
        ? 'Demasiados intentos de inicio de sesión. Espera unos minutos e intenta de nuevo.'
        : response.status === 401
          ? 'No se pudo iniciar sesión con este QR. Revisa que la cuenta y su contraseña sigan vigentes.'
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.');
    }
    const { user, profile, session } = result.data || {};
    if (!user?.id || user.email?.toLowerCase() !== acceso.email || profile?.id !== user.id ||
      !session?.access_token || !session?.refresh_token) {
      throw new Error('No se pudo validar la sesión. Inténtalo de nuevo.');
    }
    // Solo se guardan los mismos datos de sesión que en el login habitual.
    return { user, profile, session };
  } finally {
    clearTimeout(timeout);
  }
}

export function iniciarSesionQr(acceso, fetchFn = globalThis.fetch) {
  if (!accesoValido(acceso)) return Promise.reject(new Error(QR_INVALIDO));
  if (solicitudes.has(acceso)) return solicitudes.get(acceso);
  const solicitud = solicitarSesion(acceso, fetchFn).finally(() => solicitudes.delete(acceso));
  solicitudes.set(acceso, solicitud);
  return solicitud;
}
