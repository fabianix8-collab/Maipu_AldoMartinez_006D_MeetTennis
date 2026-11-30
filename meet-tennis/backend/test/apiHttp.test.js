import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const userId = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const jwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(JSON.stringify({
  sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600,
})).toString('base64url')}.cHJ1ZWJh`;

// Supabase simulado SOLO en el proceso hijo. Cualquier otra salida de red falla.
// El proceso recibe claves sinteticas que prevalecen sobre los .env de la app.
const provider = `
const userId = ${JSON.stringify(userId)};
const token = ${JSON.stringify(jwt)};
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input.url || input);
  if (url.origin !== 'https://supabase.test') throw new Error('Red externa bloqueada en la prueba');
  const headers = new Headers(options.headers || input.headers);
  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
  });
  if (url.pathname === '/auth/v1/user' && (options.method || 'GET') === 'GET') {
    return headers.get('authorization') === 'Bearer ' + token
      ? json({ id: userId, aud: 'authenticated', role: 'authenticated', email: 'jugador@example.test' })
      : json({ code: 'bad_jwt', message: 'Sesion de prueba invalida' }, 401);
  }
  if (url.pathname === '/rest/v1/usuario' && url.searchParams.get('select') === 'rol') {
    return json([{ rol: 'jugador' }]);
  }
  throw new Error('Operacion de Supabase no prevista: ' + (options.method || 'GET') + ' ' + url.pathname);
};
`;

let child;
let base;
let diagnostics = '';

before(async () => {
  // Reservar un puerto dinamico evita interferir con servidores del usuario.
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(provider)}`, 'src/index.js'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      PORT: String(port), NODE_ENV: 'production',
      SUPABASE_URL: 'https://supabase.test', SUPABASE_ANON_KEY: 'anon-sintetica',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-sintetica',
      CORS_ORIGIN: 'https://app.example.test', FRONTEND_URL: 'https://app.example.test',
      // Aunque figure como respaldo, rol=jugador debe impedir acceso admin.
      MONITORING_EMAILS: 'jugador@example.test',
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const collect = (chunk) => { diagnostics = (diagnostics + chunk).slice(-2000); };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) })).ok) return;
    } catch { /* esperar el inicio del proceso propio */ }
    if (child.exitCode !== null) throw new Error(`La API no inicio: ${diagnostics}`);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error(`La API no respondio: ${diagnostics}`);
});

after(async () => {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await exited;
  }
});

const request = (path, body, authorization = `Bearer ${jwt}`) => fetch(`${base}${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: authorization },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(3000),
});
const validSlot = { dias: [1], desde: '18:00', hasta: '20:00', modalidad: 'Disponible para jugar' };

test('HTTP-01: JSON malformado devuelve 400 y el contrato de error JSON', async () => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.data, null);
  assert.equal(typeof body.error, 'string');
  assert.equal(JSON.stringify(body).includes('SyntaxError'), false);
});

test('HTTP-02: cuerpo JSON mayor al limite devuelve 413 sin exponer el contenido', async () => {
  const res = await request('/api/auth/login', { email: 'x'.repeat(130 * 1024) });
  assert.equal(res.status, 413);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.ok(JSON.stringify(body).length < 300);
});

test('HTTP-03: una ruta inexistente devuelve 404 con respuesta uniforme', async () => {
  const res = await fetch(`${base}/api/ruta-inexistente`);
  assert.equal(res.status, 404);
  assert.deepEqual(Object.keys(await res.json()).sort(), ['data', 'error', 'success']);
});

test('HTTP-04: sesion falsa se rechaza antes de guardar disponibilidad', async () => {
  const res = await request('/api/availability', validSlot, 'Bearer falso.invalido.token');
  assert.equal(res.status, 401);
});

test('HTTP-05: un jugador no modifica el perfil de otro usuario', async () => {
  const res = await fetch(`${base}/api/profile/${otherId}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'No autorizado' }),
  });
  assert.equal(res.status, 403);
});

test('HTTP-06: rol jugador no accede al monitoreo aunque el correo este en el respaldo', async () => {
  const res = await fetch(`${base}/api/monitoring`, { headers: { Authorization: `Bearer ${jwt}` } });
  assert.equal(res.status, 403);
});

for (const [name, change] of [
  ['dias vacios', { dias: [] }],
  ['dia fuera de rango', { dias: [8] }],
  ['hora fuera de formato', { desde: '25:00' }],
  ['hora final anterior a inicial', { hasta: '17:00' }],
  ['modalidad desconocida', { modalidad: 'Inexistente' }],
  ['comuna y cancha simultaneas', { comuna: 'Maipu', cancha_id: 1 }],
]) {
  test(`HTTP-07: disponibilidad rechaza ${name}`, async () => {
    const res = await request('/api/availability', { ...validSlot, ...change });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).success, false);
  });
}

test('HTTP-08: la API de resenas rechaza seis estrellas antes de persistir', async () => {
  const res = await request('/api/reviews', { jugador_id: otherId, calificacion: 6 });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /1 y 5/);
});

test('HTTP-09: no se permite una autorresena', async () => {
  const res = await request('/api/reviews', { jugador_id: userId, calificacion: 5 });
  assert.equal(res.status, 400);
});

test('HTTP-10: comentario de mas de 300 caracteres se rechaza', async () => {
  const res = await request('/api/reviews', { jugador_id: otherId, calificacion: 5, comentario: 'x'.repeat(301) });
  assert.equal(res.status, 400);
});

test('HTTP-11: CORS permite solo el origen configurado y aplica cabeceras de proteccion', async () => {
  const allowed = await fetch(`${base}/api/health`, { headers: { Origin: 'https://app.example.test' } });
  const denied = await fetch(`${base}/api/health`, { headers: { Origin: 'https://otro.example.test' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.example.test');
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  assert.equal(allowed.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(allowed.headers.get('x-frame-options'), 'DENY');
});

test('HTTP-12: login limita el undecimo intento sin contactar cuentas reales', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await request('/api/auth/login', {})).status, 400);
  assert.equal((await request('/api/auth/login', {})).status, 429);
});
