import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUENTAS_QR, QR_INVALIDO, borrarAccesoQr, iniciarSesionQr, leerAccesoQr } from '../src/lib/qrLogin.js';

const password = 'clave-sintetica-de-prueba';
const acceso = (email = CUENTAS_QR[0]) => ({ email, password });
function navegador(hash = '') {
  const location = { hash, pathname: '/acceso-qr', search: '' };
  return { location, history: { state: { key: 'ruta-qr' }, replaceState(state, _title, url) {
    this.state = state; this.url = url; location.hash = '';
  } } };
}
function respuesta(email = CUENTAS_QR[0], id = 'usuario-de-prueba') {
  return { success: true, data: {
    user: { id, email }, profile: { id, nombre: 'Profesor de prueba' },
    session: { access_token: 'token-sintetico', refresh_token: 'renovacion-sintetica' },
  } };
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

test('los tres QR se leen sin vencimiento y retiran las credenciales del historial', () => {
  for (const email of CUENTAS_QR) {
    const browser = navegador('#' + new URLSearchParams({ email, password }));
    assert.deepEqual(leerAccesoQr(browser), acceso(email));
    assert.equal(browser.location.hash, '');
    assert.equal(browser.history.url, '/acceso-qr');
    assert.deepEqual(browser.history.state, { key: 'ruta-qr' });
    // StrictMode vuelve a ejecutar el efecto con la URL ya limpia.
    assert.deepEqual(leerAccesoQr(browser), acceso(email));
    borrarAccesoQr(browser);
    assert.equal(leerAccesoQr(browser), null);
    assert.deepEqual(leerAccesoQr(navegador('#' + new URLSearchParams({ email, password }))), acceso(email));
  }
});

test('un QR nuevo reemplaza la cuenta anterior y una entrada inválida no la reutiliza', () => {
  const browser = navegador('#' + new URLSearchParams(acceso()));
  leerAccesoQr(browser);
  browser.location.hash = '#' + new URLSearchParams(acceso(CUENTAS_QR[1]));
  assert.equal(leerAccesoQr(browser).email, CUENTAS_QR[1]);
  browser.location.hash = '#email=otra@cuenta.cl&password=clave';
  assert.equal(leerAccesoQr(browser), null);
  assert.equal(leerAccesoQr(browser), null);
});

test('rechaza códigos incompletos, otras cuentas, campos duplicados y entradas excesivas', async () => {
  const hashes = ['#email=usuario@prueba1.cl', '#password=clave', '#email=otra@cuenta.cl&password=clave',
    '#email=usuario@prueba1.cl&password=', '#email=usuario@prueba1.cl&password=a&password=b',
    '#email=usuario@prueba1.cl&email=usuario@prueba2.cl&password=clave', '#email=usuario@prueba1.cl&password=' + 'x'.repeat(129), '#'.padEnd(1026, 'x')];
  for (const hash of hashes) {
    const browser = navegador(hash);
    assert.equal(leerAccesoQr(browser), null);
    assert.equal(browser.location.hash, '');
  }
  let llamadas = 0;
  for (const data of [null, {}, acceso('otra@cuenta.cl')]) {
    await assert.rejects(iniciarSesionQr(data, () => { llamadas++; }), { message: QR_INVALIDO });
  }
  assert.equal(llamadas, 0);
  assert.equal(leerAccesoQr(), null);
});

test('usa el login real para cada cuenta, recibe sesiones renovables y no conserva la contraseña', async () => {
  for (const email of CUENTAS_QR) {
    const data = await iniciarSesionQr(acceso(email), async (url, options) => {
      assert.equal(url, '/api/auth/login');
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), acceso(email));
      assert.ok(options.signal instanceof AbortSignal);
      return json(respuesta(email));
    });
    assert.equal(data.user.email, email);
    assert.equal(data.session.refresh_token, 'renovacion-sintetica');
    assert.equal(JSON.stringify(data).includes(password), false);
  }
});

test('la doble ejecución simultánea comparte una solicitud y un nuevo escaneo puede iniciar otra sesión', async () => {
  let llamadas = 0;
  const fetchFn = async () => { llamadas++; return json(respuesta()); };
  const datos = acceso();
  const primera = iniciarSesionQr(datos, fetchFn);
  const segunda = iniciarSesionQr(datos, fetchFn);
  assert.equal(primera, segunda);
  await Promise.all([primera, segunda]);
  assert.equal(llamadas, 1);
  await iniciarSesionQr(datos, fetchFn);
  assert.equal(llamadas, 2);
});

test('credenciales incorrectas, límite de intentos y caídas permiten reintentar sin guardar una sesión', async () => {
  const datos = acceso();
  for (const status of [401, 429, 503]) {
    await assert.rejects(iniciarSesionQr(datos, async () => json({ success: false, error: password }, status)),
      (error) => !error.message.includes(password));
  }
  await assert.rejects(iniciarSesionQr(datos, async () => { throw new TypeError('Failed to fetch'); }));
  assert.equal((await iniciarSesionQr(datos, async () => json(respuesta()))).user.email, datos.email);
});

test('una respuesta incompleta o de otra cuenta nunca se acepta como una sesión válida', async () => {
  const sinRenovacion = respuesta();
  delete sinRenovacion.data.session.refresh_token;
  const otroPerfil = respuesta();
  otroPerfil.data.profile.id = 'otro-usuario';
  for (const data of [respuesta(CUENTAS_QR[1]), sinRenovacion, otroPerfil, { success: true }]) {
    await assert.rejects(iniciarSesionQr(acceso(), async () => json(data)), /validar la sesión/);
  }
});
