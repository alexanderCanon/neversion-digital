import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  analyzeReceiptWithGemini,
  guatemalaDate,
  runTelegramReminder,
  type AutomationBindings,
} from './automations';

type Identity = { role: 'admin' | 'operator'; operatorId?: string };
type Bindings = AutomationBindings & {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  LOGIN_LIMIT: RateLimit;
};
type App = {
  Bindings: Bindings;
  Variables: { identity: Identity; sessionHash: string };
};

export const app = new Hono<App>();
const now = () => Math.floor(Date.now() / 1000);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const same = (left: string, right: string) =>
  timingSafeEqual(Buffer.from(hash(left)), Buffer.from(hash(right)));
const email = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length <= max ? value.trim() : null;
export const validPrice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
export const validInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const validSaleMode = (value: unknown): value is 'profile' | 'full' =>
  value === 'profile' || value === 'full';
const validAccountStatus = (value: unknown): value is 'active' | 'suspended' | 'expired' =>
  value === 'active' || value === 'suspended' || value === 'expired';
const validProfileStatus = (value: unknown): value is 'available' | 'occupied' | 'inactive' =>
  value === 'available' || value === 'occupied' || value === 'inactive';

async function input(c: Context<App>): Promise<Record<string, unknown>> {
  const data: unknown = await c.req.json().catch(() => null);
  return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {};
}

function derive(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key.toString('hex'));
    });
  });
}

app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  await next();
});

app.get('/health', async (c) => {
  await c.env.DB.prepare('SELECT id FROM subscriptions LIMIT 1').first();
  return c.json({ ok: true });
});

app.post('/api/login', async (c) => {
  const ip = c.req.header('CF-Connecting-IP') || 'local';
  const allowed = await c.env.LOGIN_LIMIT.limit({ key: ip });
  if (!allowed.success) return c.json({ error: 'Espera un minuto e inténtalo de nuevo.' }, 429);

  const body = await input(c);
  const login = email(body.email);
  const password = body.password;
  if (!isEmail(login) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return c.json({ error: 'Credenciales incorrectas.' }, 401);
  }

  let identity: Identity;
  const adminEmail = email(c.env.ADMIN_EMAIL);
  if (same(login, adminEmail)) {
    const adminPassword = c.env.ADMIN_PASSWORD;
    if (!adminPassword || adminPassword.length < 16 || !same(password, adminPassword)) {
      return c.json({ error: 'Credenciales incorrectas.' }, 401);
    }
    identity = { role: 'admin' };
  } else {
    const operator = await c.env.DB.prepare(
      'SELECT id, password_hash FROM operators WHERE email = ? AND revoked_at IS NULL AND access_until > ?',
    ).bind(login, now()).first<{ id: string; password_hash: string }>();
    const [salt, expected] = operator?.password_hash.split(':') ?? ['invalid-operator-login', ''];
    const verified = same(await derive(password, salt), expected);
    if (!operator || !verified) return c.json({ error: 'Credenciales incorrectas.' }, 401);
    identity = { role: 'operator', operatorId: operator.id };
  }

  const token = randomBytes(32).toString('hex');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now()),
    c.env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(hash(token), identity.operatorId ?? null, now() + 86400),
  ]);
  return c.json({ token, role: identity.role });
});

app.use('/api/*', async (c, next) => {
  const token = c.req.header('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return c.json({ error: 'Inicia sesión.' }, 401);
  const sessionHash = hash(token);
  const session = await c.env.DB.prepare(
    'SELECT s.operator_id FROM sessions s LEFT JOIN operators o ON o.id = s.operator_id ' +
    'WHERE s.token_hash = ? AND s.expires_at > ? AND ' +
    '(s.operator_id IS NULL OR (o.id IS NOT NULL AND o.revoked_at IS NULL AND o.access_until > ?))',
  ).bind(sessionHash, now(), now()).first<{ operator_id: string | null }>();
  if (!session) return c.json({ error: 'Tu sesión terminó. Vuelve a iniciar sesión.' }, 401);
  c.set('identity', session.operator_id ? { role: 'operator', operatorId: session.operator_id } : { role: 'admin' });
  c.set('sessionHash', sessionHash);
  if (session.operator_id && c.req.method !== 'GET' && c.req.path !== '/api/logout') {
    return c.json({ error: 'Este acceso es de solo lectura.' }, 403);
  }
  await next();
});

app.post('/api/logout', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(c.get('sessionHash')).run();
  return c.body(null, 204);
});

type AccountRow = {
  id: string;
  service_id: string;
  service_name: string;
  email: string;
  password: string;
  sale_mode: 'profile' | 'full';
  plan: string;
  cost_cents: number;
  source: string;
  renewal_date: string;
  status: 'active' | 'suspended' | 'expired';
  notes: string;
};

type ProfileRow = {
  id: string;
  account_id: string;
  name: string;
  pin: string;
  is_owner: number;
  status: 'available' | 'occupied' | 'inactive';
};

app.get('/api/dashboard', async (c) => {
  const offset = Number(c.req.query('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
    return c.json({ error: 'Página inválida.' }, 400);
  }
  const [clients, services, accountsRes, profilesRes, subscriptions] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT id, name, contact, phone, email, notes FROM clients WHERE archived_at IS NULL ORDER BY name, id',
    ),
    c.env.DB.prepare(
      'SELECT id, name, category, price_cents, price_full_cents, max_profiles, duration_days ' +
      'FROM services WHERE archived_at IS NULL ORDER BY name, id',
    ),
    c.env.DB.prepare(
      'SELECT a.id, a.service_id, v.name AS service_name, a.email, a.password, a.sale_mode, a.plan, ' +
      'a.cost_cents, a.source, a.renewal_date, a.status, a.notes ' +
      'FROM accounts a JOIN services v ON v.id = a.service_id ' +
      'WHERE a.archived_at IS NULL ORDER BY v.name, a.email, a.id',
    ),
    c.env.DB.prepare(
      'SELECT p.id, p.account_id, p.name, p.pin, p.is_owner, p.status ' +
      'FROM profiles p JOIN accounts a ON a.id = p.account_id ' +
      'WHERE a.archived_at IS NULL ORDER BY p.is_owner DESC, p.name, p.id',
    ),
    c.env.DB.prepare(
      'SELECT s.id, s.client_id, s.service_id, s.profile_id, c.name AS client_name, v.name AS service_name, ' +
      'v.duration_days AS service_duration_days, s.sale_mode, s.price_cents, s.start_date, s.due_on, s.notes, s.cancelled_at, ' +
      'p.name AS profile_name, p.pin AS profile_pin, a.email AS account_email, a.password AS account_password ' +
      'FROM subscriptions s ' +
      'JOIN clients c ON c.id = s.client_id ' +
      'JOIN services v ON v.id = s.service_id ' +
      'LEFT JOIN profiles p ON p.id = s.profile_id ' +
      'LEFT JOIN accounts a ON a.id = p.account_id ' +
      'ORDER BY s.cancelled_at IS NOT NULL, s.due_on, s.id LIMIT 51 OFFSET ?',
    ).bind(offset),
  ]);

  const profilesByAccount = new Map<string, ProfileRow[]>();
  for (const profile of (profilesRes.results as ProfileRow[])) {
    const list = profilesByAccount.get(profile.account_id) ?? [];
    list.push(profile);
    profilesByAccount.set(profile.account_id, list);
  }

  const accounts = (accountsRes.results as AccountRow[]).map((account) => ({
    ...account,
    profiles: profilesByAccount.get(account.id) ?? [],
  }));

  return c.json({
    role: c.get('identity').role,
    clients: clients.results,
    services: services.results,
    accounts,
    subscriptions: subscriptions.results.slice(0, 50),
    hasMore: subscriptions.results.length > 50,
  });
});

// --- Clients ---

function parseClient(body: Record<string, unknown>) {
  const name = text(body.name, 120);
  const phone = text(body.phone ?? '', 40);
  if (body.email !== undefined && body.email !== null && typeof body.email !== 'string') return null;
  const rawEmail = body.email === undefined || body.email === null ? '' : email(body.email);
  const notes = text(body.notes ?? '', 500);
  const rawContact = text(body.contact ?? '', 200);
  if (!name || phone === null || notes === null || rawContact === null || (rawEmail && !isEmail(rawEmail))) {
    return null;
  }
  const contact = rawContact || [phone, rawEmail].filter(Boolean).join(' · ').slice(0, 200);
  return { name, phone, email: rawEmail, notes, contact };
}

app.post('/api/clients', async (c) => {
  const parsed = parseClient(await input(c));
  if (!parsed) return c.json({ error: 'Revisa los datos del cliente (nombre, teléfono, correo y notas).' }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO clients (id, name, contact, phone, email, notes) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, parsed.name, parsed.contact, parsed.phone, parsed.email, parsed.notes).run();
  return c.json({ id }, 201);
});

app.patch('/api/clients/:id', async (c) => {
  const parsed = parseClient(await input(c));
  if (!parsed) return c.json({ error: 'Revisa los datos del cliente (nombre, teléfono, correo y notas).' }, 400);
  const result = await c.env.DB.prepare(
    'UPDATE clients SET name = ?, contact = ?, phone = ?, email = ?, notes = ? WHERE id = ? AND archived_at IS NULL',
  ).bind(parsed.name, parsed.contact, parsed.phone, parsed.email, parsed.notes, c.req.param('id')).run();
  if (!result.meta.changes) return c.json({ error: 'Cliente no encontrado.' }, 404);
  return c.body(null, 204);
});

app.delete('/api/clients/:id', async (c) => {
  await c.env.DB.prepare(
    'UPDATE clients SET archived_at = COALESCE(archived_at, ?) WHERE id = ?',
  ).bind(now(), c.req.param('id')).run();
  return c.body(null, 204);
});

// --- Services ---

function parseService(body: Record<string, unknown>) {
  const name = text(body.name, 120);
  const category = text(body.category ?? '', 60);
  const maxProfiles = body.maxProfiles === undefined ? 1 : body.maxProfiles;
  const durationDays = body.durationDays === undefined ? 30 : body.durationDays;
  const priceFullCents = body.priceFullCents === undefined || body.priceFullCents === null ? null : body.priceFullCents;
  if (
    !name ||
    category === null ||
    !validPrice(body.priceCents) ||
    (priceFullCents !== null && !validPrice(priceFullCents)) ||
    !validInt(maxProfiles, 1, 20) ||
    !validInt(durationDays, 1, 3650)
  ) {
    return null;
  }
  return { name, category, priceCents: body.priceCents, priceFullCents, maxProfiles, durationDays };
}

app.post('/api/services', async (c) => {
  const parsed = parseService(await input(c));
  if (!parsed) return c.json({ error: 'Revisa nombre, categoría, precios, perfiles y duración.' }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO services (id, name, category, price_cents, price_full_cents, max_profiles, duration_days) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(
    id, parsed.name, parsed.category, parsed.priceCents, parsed.priceFullCents, parsed.maxProfiles, parsed.durationDays,
  ).run();
  return c.json({ id }, 201);
});

app.patch('/api/services/:id', async (c) => {
  const parsed = parseService(await input(c));
  if (!parsed) return c.json({ error: 'Revisa nombre, categoría, precios, perfiles y duración.' }, 400);
  const result = await c.env.DB.prepare(
    'UPDATE services SET name = ?, category = ?, price_cents = ?, price_full_cents = ?, max_profiles = ?, duration_days = ? ' +
    'WHERE id = ? AND archived_at IS NULL',
  ).bind(
    parsed.name, parsed.category, parsed.priceCents, parsed.priceFullCents, parsed.maxProfiles, parsed.durationDays,
    c.req.param('id'),
  ).run();
  if (!result.meta.changes) return c.json({ error: 'Servicio no encontrado.' }, 404);
  return c.body(null, 204);
});

app.delete('/api/services/:id', async (c) => {
  await c.env.DB.prepare(
    'UPDATE services SET archived_at = COALESCE(archived_at, ?) WHERE id = ?',
  ).bind(now(), c.req.param('id')).run();
  return c.body(null, 204);
});

// --- Accounts & Profiles ---

function parseAccountFields(body: Record<string, unknown>) {
  const accountEmail = text(body.email, 254);
  const password = text(body.password ?? '', 200);
  const saleMode = body.saleMode === undefined ? 'profile' : body.saleMode;
  const plan = text(body.plan ?? '', 100);
  const costCents = body.costCents === undefined ? 0 : body.costCents;
  const source = text(body.source ?? '', 100);
  const renewalDate = body.renewalDate === undefined || body.renewalDate === '' ? '' : body.renewalDate;
  const status = body.status === undefined ? 'active' : body.status;
  const notes = text(body.notes ?? '', 500);
  if (
    !accountEmail ||
    password === null ||
    !validSaleMode(saleMode) ||
    plan === null ||
    !validPrice(costCents) ||
    source === null ||
    (renewalDate !== '' && !validDate(renewalDate)) ||
    !validAccountStatus(status) ||
    notes === null
  ) {
    return null;
  }
  return { email: accountEmail, password, saleMode, plan, costCents, source, renewalDate, status, notes };
}

app.post('/api/accounts', async (c) => {
  const body = await input(c);
  const serviceId = text(body.serviceId, 36);
  const parsed = parseAccountFields(body);
  if (!serviceId || !parsed) {
    return c.json({ error: 'Revisa servicio, correo, modo de venta, costo y fecha de renovación.' }, 400);
  }
  const service = await c.env.DB.prepare(
    'SELECT id, max_profiles FROM services WHERE id = ? AND archived_at IS NULL',
  ).bind(serviceId).first<{ id: string; max_profiles: number }>();
  if (!service) return c.json({ error: 'Servicio no disponible.' }, 404);

  const requestedProfiles = body.profileCount === undefined ? service.max_profiles : body.profileCount;
  if (!validInt(requestedProfiles, 1, 20)) {
    return c.json({ error: 'Cantidad de perfiles inválida (1 a 20).' }, 400);
  }

  const accountId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'INSERT INTO accounts (id, service_id, email, password, sale_mode, plan, cost_cents, source, renewal_date, status, notes) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(
      accountId, serviceId, parsed.email, parsed.password, parsed.saleMode, parsed.plan,
      parsed.costCents, parsed.source, parsed.renewalDate, parsed.status, parsed.notes,
    ),
  ];

  const count = parsed.saleMode === 'full' ? 1 : requestedProfiles;
  for (let i = 1; i <= count; i++) {
    const isOwner = parsed.saleMode === 'full' ? 1 : 0;
    const profileName = parsed.saleMode === 'full' ? 'Cuenta completa' : `Perfil ${i}`;
    statements.push(
      c.env.DB.prepare(
        'INSERT INTO profiles (id, account_id, name, pin, is_owner, status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(crypto.randomUUID(), accountId, profileName, '', isOwner, 'available'),
    );
  }

  await c.env.DB.batch(statements);
  return c.json({ id: accountId }, 201);
});

app.patch('/api/accounts/:id', async (c) => {
  const parsed = parseAccountFields(await input(c));
  if (!parsed) {
    return c.json({ error: 'Revisa los datos de la cuenta.' }, 400);
  }
  const result = await c.env.DB.prepare(
    'UPDATE accounts SET email = ?, password = ?, sale_mode = ?, plan = ?, cost_cents = ?, source = ?, ' +
    'renewal_date = ?, status = ?, notes = ? WHERE id = ? AND archived_at IS NULL',
  ).bind(
    parsed.email, parsed.password, parsed.saleMode, parsed.plan, parsed.costCents,
    parsed.source, parsed.renewalDate, parsed.status, parsed.notes, c.req.param('id'),
  ).run();
  if (!result.meta.changes) return c.json({ error: 'Cuenta no encontrada.' }, 404);
  return c.body(null, 204);
});

app.delete('/api/accounts/:id', async (c) => {
  await c.env.DB.prepare(
    'UPDATE accounts SET archived_at = COALESCE(archived_at, ?) WHERE id = ?',
  ).bind(now(), c.req.param('id')).run();
  return c.body(null, 204);
});

app.post('/api/accounts/:id/profiles', async (c) => {
  const body = await input(c);
  const name = text(body.name, 80);
  const pin = text(body.pin ?? '', 20);
  const isOwner = body.isOwner ? 1 : 0;
  if (!name || pin === null) return c.json({ error: 'Revisa el nombre y PIN del perfil.' }, 400);

  const account = await c.env.DB.prepare(
    'SELECT id FROM accounts WHERE id = ? AND archived_at IS NULL',
  ).bind(c.req.param('id')).first<{ id: string }>();
  if (!account) return c.json({ error: 'Cuenta no encontrada.' }, 404);

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO profiles (id, account_id, name, pin, is_owner, status) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, account.id, name, pin, isOwner, 'available').run();
  return c.json({ id }, 201);
});

app.patch('/api/profiles/:id', async (c) => {
  const body = await input(c);
  const name = text(body.name, 80);
  const pin = text(body.pin ?? '', 20);
  const status = body.status;
  if (!name || pin === null || !validProfileStatus(status)) {
    return c.json({ error: 'Revisa el nombre, PIN y estado del perfil.' }, 400);
  }
  const result = await c.env.DB.prepare(
    'UPDATE profiles SET name = ?, pin = ?, status = ? WHERE id = ?',
  ).bind(name, pin, status, c.req.param('id')).run();
  if (!result.meta.changes) return c.json({ error: 'Perfil no encontrado.' }, 404);
  return c.body(null, 204);
});

app.delete('/api/profiles/:id', async (c) => {
  const id = c.req.param('id');
  const active = await c.env.DB.prepare(
    'SELECT id FROM subscriptions WHERE profile_id = ? AND cancelled_at IS NULL LIMIT 1',
  ).bind(id).first<{ id: string }>();
  if (active) return c.json({ error: 'Este perfil tiene una suscripción activa.' }, 409);
  await c.env.DB.prepare("UPDATE profiles SET status = 'inactive' WHERE id = ?").bind(id).run();
  return c.body(null, 204);
});

// --- Subscriptions ---

app.post('/api/subscriptions', async (c) => {
  const body = await input(c);
  const clientId = text(body.clientId, 36);
  const serviceId = text(body.serviceId, 36);
  const profileId = body.profileId ? text(body.profileId, 36) : null;
  const saleMode = body.saleMode === undefined ? 'profile' : body.saleMode;
  const startDate = body.startDate === undefined || body.startDate === '' ? guatemalaDate(0) : body.startDate;
  const notes = text(body.notes ?? '', 500);
  const customPrice = body.priceCents === undefined || body.priceCents === null ? null : body.priceCents;

  if (
    !clientId ||
    !serviceId ||
    !validDate(body.dueOn) ||
    !validSaleMode(saleMode) ||
    !validDate(startDate) ||
    notes === null ||
    (customPrice !== null && !validPrice(customPrice)) ||
    (body.profileId !== undefined && body.profileId !== null && body.profileId !== '' && !profileId)
  ) {
    return c.json({ error: 'Selecciona cliente, servicio y fecha válida.' }, 400);
  }

  const [clientRow, serviceRow] = await Promise.all([
    c.env.DB.prepare('SELECT id FROM clients WHERE id = ? AND archived_at IS NULL').bind(clientId).first<{ id: string }>(),
    c.env.DB.prepare(
      'SELECT id, price_cents, price_full_cents FROM services WHERE id = ? AND archived_at IS NULL',
    ).bind(serviceId).first<{ id: string; price_cents: number; price_full_cents: number | null }>(),
  ]);
  if (!clientRow || !serviceRow) {
    return c.json({ error: 'Cliente o servicio no disponible.' }, 409);
  }

  if (profileId) {
    const profileRow = await c.env.DB.prepare(
      'SELECT p.id FROM profiles p JOIN accounts a ON a.id = p.account_id ' +
      "WHERE p.id = ? AND a.service_id = ? AND a.archived_at IS NULL AND a.status = 'active' AND p.status = 'available'",
    ).bind(profileId, serviceId).first<{ id: string }>();
    if (!profileRow) {
      return c.json({ error: 'El perfil seleccionado ya no está disponible.' }, 409);
    }
  }

  const priceCents = customPrice !== null
    ? customPrice
    : (saleMode === 'full' && serviceRow.price_full_cents !== null ? serviceRow.price_full_cents : serviceRow.price_cents);

  const id = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'INSERT INTO subscriptions (id, client_id, service_id, profile_id, sale_mode, price_cents, start_date, due_on, notes) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, clientId, serviceId, profileId, saleMode, priceCents, startDate, body.dueOn, notes),
  ];
  if (profileId) {
    statements.push(
      c.env.DB.prepare("UPDATE profiles SET status = 'occupied' WHERE id = ?").bind(profileId),
    );
  }
  await c.env.DB.batch(statements);
  return c.json({ id }, 201);
});

app.patch('/api/subscriptions/:id', async (c) => {
  const body = await input(c);
  const id = c.req.param('id');

  if (body.action === 'cancel') {
    const sub = await c.env.DB.prepare(
      'SELECT profile_id FROM subscriptions WHERE id = ?',
    ).bind(id).first<{ profile_id: string | null }>();
    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        'UPDATE subscriptions SET cancelled_at = COALESCE(cancelled_at, ?) WHERE id = ?',
      ).bind(now(), id),
    ];
    if (sub?.profile_id) {
      statements.push(
        c.env.DB.prepare(
          "UPDATE profiles SET status = 'available' WHERE id = ? AND status = 'occupied'",
        ).bind(sub.profile_id),
      );
    }
    await c.env.DB.batch(statements);
    return c.body(null, 204);
  }

  if (body.action === 'notes') {
    const notes = text(body.notes ?? '', 500);
    if (notes === null) return c.json({ error: 'Notas inválidas.' }, 400);
    await c.env.DB.prepare('UPDATE subscriptions SET notes = ? WHERE id = ?').bind(notes, id).run();
    return c.body(null, 204);
  }

  if (body.action !== 'renew' || !validDate(body.dueOn)) {
    return c.json({ error: 'Ingresa la nueva fecha de vencimiento.' }, 400);
  }
  const result = await c.env.DB.prepare(
    'UPDATE subscriptions SET due_on = ? WHERE id = ? AND cancelled_at IS NULL AND due_on < ?',
  ).bind(body.dueOn, id, body.dueOn).run();
  if (!result.meta.changes) return c.json({ error: 'La nueva fecha debe ser posterior al vencimiento actual.' }, 409);
  return c.body(null, 204);
});

// --- Receipts & Automations ---

app.get('/api/receipts', async (c) => {
  const result = await c.env.DB.prepare(
    'SELECT r.id, r.subscription_id, r.bank, r.reference, r.amount_cents, r.paid_on, r.summary, r.created_at, ' +
    'c.name AS client_name, v.name AS service_name ' +
    'FROM receipts r ' +
    'LEFT JOIN subscriptions s ON s.id = r.subscription_id ' +
    'LEFT JOIN clients c ON c.id = s.client_id ' +
    'LEFT JOIN services v ON v.id = s.service_id ' +
    'ORDER BY r.created_at DESC LIMIT 50',
  ).all();
  return c.json({ receipts: result.results });
});

app.post('/api/receipts/analyze', async (c) => {
  const body = await input(c);
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!imageBase64 || imageBase64.length > 8_000_000 || !allowedMimes.includes(mimeType)) {
    return c.json({ error: 'Envía una imagen (JPEG/PNG/WebP) o PDF en base64 válido.' }, 400);
  }
  if (!c.env.GEMINI_API_KEY?.trim()) {
    return c.json({ error: 'Configura el secreto GEMINI_API_KEY en el Worker para usar análisis por IA.' }, 503);
  }

  const extracted = await analyzeReceiptWithGemini(c.env, imageBase64, mimeType);
  const existing = extracted.reference
    ? await c.env.DB.prepare(
        'SELECT id, bank, reference, amount_cents, paid_on, created_at FROM receipts WHERE bank = ? AND reference = ?',
      ).bind(extracted.bank, extracted.reference).first()
    : null;

  return c.json({
    extracted,
    isDuplicate: Boolean(existing),
    existingReceipt: existing ?? null,
  });
});

app.post('/api/receipts', async (c) => {
  const body = await input(c);
  const rawBank = text(body.bank, 60);
  const rawRef = text(body.reference, 80);
  const paidOn = body.paidOn === undefined || body.paidOn === '' ? guatemalaDate(0) : body.paidOn;
  const summary = text(body.summary ?? '', 200);
  const subscriptionId = body.subscriptionId ? text(body.subscriptionId, 36) : null;
  const newDueOn = body.newDueOn ? body.newDueOn : null;

  if (
    !rawBank ||
    !rawRef ||
    !validPrice(body.amountCents) ||
    !validDate(paidOn) ||
    summary === null ||
    (newDueOn !== null && !validDate(newDueOn))
  ) {
    return c.json({ error: 'Revisa banco, número de boleta/referencia, monto y fecha.' }, 400);
  }

  const bank = rawBank.toUpperCase();
  const reference = rawRef.replace(/\s+/g, '');

  const duplicate = await c.env.DB.prepare(
    'SELECT id FROM receipts WHERE bank = ? AND reference = ?',
  ).bind(bank, reference).first<{ id: string }>();
  if (duplicate) {
    return c.json({ error: `Comprobante duplicado: ${bank} #${reference} ya fue registrado.` }, 409);
  }

  const id = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'INSERT INTO receipts (id, subscription_id, bank, reference, amount_cents, paid_on, summary, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, subscriptionId, bank, reference, body.amountCents, paidOn, summary, now()),
  ];

  if (subscriptionId && newDueOn) {
    const sub = await c.env.DB.prepare(
      'SELECT due_on FROM subscriptions WHERE id = ? AND cancelled_at IS NULL',
    ).bind(subscriptionId).first<{ due_on: string }>();
    if (!sub) return c.json({ error: 'Suscripción no disponible para renovar.' }, 409);
    if (newDueOn <= sub.due_on) {
      return c.json({ error: 'La nueva fecha debe ser posterior al vencimiento actual.' }, 409);
    }
    statements.push(
      c.env.DB.prepare('UPDATE subscriptions SET due_on = ? WHERE id = ?').bind(newDueOn, subscriptionId),
    );
  }

  await c.env.DB.batch(statements);
  return c.json({ id }, 201);
});

app.post('/api/notifications/test-telegram', async (c) => {
  const result = await runTelegramReminder(c.env, { force: true });
  return c.json(result);
});

// --- Operators ---

app.get('/api/operators', async (c) => {
  if (c.get('identity').role !== 'admin') return c.json({ error: 'Acceso restringido.' }, 403);
  const result = await c.env.DB.prepare(
    'SELECT id, email, access_until, revoked_at FROM operators ORDER BY email',
  ).all();
  return c.json({ operators: result.results });
});

app.post('/api/operators', async (c) => {
  const body = await input(c);
  const login = email(body.email);
  const password = body.password;
  const days = body.days;
  if (!isEmail(login) || login === email(c.env.ADMIN_EMAIL) || typeof password !== 'string' ||
      password.length < 12 || password.length > 128 || typeof days !== 'number' ||
      !Number.isInteger(days) || days < 1 || days > 90) {
    return c.json({ error: 'Revisa el correo, la contraseña (12 caracteres o más) y los días de acceso (1 a 90).' }, 400);
  }
  const salt = randomBytes(16).toString('hex');
  const passwordHash = salt + ':' + await derive(password, salt);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE operator_id = (SELECT id FROM operators WHERE email = ?)').bind(login),
    c.env.DB.prepare(
      'INSERT INTO operators (id, email, password_hash, access_until) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, ' +
      'access_until = excluded.access_until, revoked_at = NULL',
    ).bind(crypto.randomUUID(), login, passwordHash, now() + days * 86400),
  ]);
  return c.body(null, 204);
});

app.delete('/api/operators/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE operators SET revoked_at = ? WHERE id = ?').bind(now(), id),
    c.env.DB.prepare('DELETE FROM sessions WHERE operator_id = ?').bind(id),
  ]);
  return c.body(null, 204);
});

app.onError((error, c) => {
  console.error('Request failed', error.name);
  return c.json({ error: 'Ocurrió un error. Intenta de nuevo.' }, 500);
});

export default {
  fetch: app.fetch,
  request: app.request.bind(app),
  async scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runTelegramReminder(env).catch((error) => {
      console.error('Telegram reminder failed', error instanceof Error ? error.message : String(error));
    }));
  },
};
