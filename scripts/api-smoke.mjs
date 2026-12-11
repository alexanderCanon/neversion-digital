import assert from 'node:assert/strict';

const base = process.env.NEVERSION_TEST_URL || 'http://127.0.0.1:8787';
const nonce = crypto.randomUUID().slice(0, 8);

async function call(path, status, { token, method = 'GET', payload } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(payload && { 'Content-Type': 'application/json' }),
    },
    body: payload && JSON.stringify(payload),
  });
  const data = response.status === 204 ? undefined : await response.json();
  assert.equal(response.status, status, path + ': ' + JSON.stringify(data));
  return data;
}

for (let i = 0; ; i++) {
  try { await call('/health', 200); break; }
  catch (error) {
    if (i === 29) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

await call('/api/dashboard', 401);
const { token } = await call('/api/login', 200, {
  method: 'POST', payload: { email: 'admin@example.test', password: 'local-example-change-me' },
});

// Clients & Services CRUD
const { id: clientId } = await call('/api/clients', 201, {
  token, method: 'POST', payload: { name: 'Cliente ' + nonce, phone: '55551234', email: 'cliente@example.test' },
});
await call('/api/clients/' + clientId, 204, {
  token, method: 'PATCH', payload: { name: 'Cliente Editado ' + nonce, phone: '55559999', notes: 'VIP' },
});
const { id: serviceId } = await call('/api/services', 201, {
  token, method: 'POST', payload: {
    name: 'Servicio ' + nonce, category: 'Streaming', priceCents: 4599, priceFullCents: 15000, maxProfiles: 3, durationDays: 30,
  },
});
await call('/api/services/' + serviceId, 204, {
  token, method: 'PATCH', payload: {
    name: 'Servicio HD ' + nonce, category: 'Streaming', priceCents: 4599, priceFullCents: 16000, maxProfiles: 3, durationDays: 30,
  },
});

// Accounts & Auto-generated Profiles
const { id: accountId } = await call('/api/accounts', 201, {
  token, method: 'POST', payload: {
    serviceId, email: `cuenta-${nonce}@example.test`, password: 'secret', saleMode: 'profile', costCents: 8000,
  },
});
const dashWithAccount = await call('/api/dashboard', 200, { token });
const account = dashWithAccount.accounts.find((item) => item.id === accountId);
assert.ok(account);
assert.equal(account.profiles.length, 3);
const profileId = account.profiles[0].id;
await call('/api/profiles/' + profileId, 204, {
  token, method: 'PATCH', payload: { name: 'Perfil A', pin: '1234', status: 'available' },
});

// Subscription linked to profile (marks occupied -> renew -> receipt -> cancel releases profile)
const { id: subId } = await call('/api/subscriptions', 201, {
  token, method: 'POST', payload: { clientId, serviceId, profileId, dueOn: '2030-09-30', notes: 'Entregado' },
});
await call('/api/subscriptions/' + subId, 204, {
  token, method: 'PATCH', payload: { action: 'renew', dueOn: '2030-10-31' },
});
const dashboard = await call('/api/dashboard', 200, { token });
assert.equal(dashboard.clients.find((item) => item.id === clientId)?.notes, 'VIP');
assert.equal(dashboard.services.find((item) => item.id === serviceId)?.max_profiles, 3);
const sub = dashboard.subscriptions.find((item) => item.id === subId);
assert.equal(sub?.due_on, '2030-10-31');
assert.equal(sub?.price_cents, 4599);
assert.equal(sub?.profile_pin, '1234');
const updatedAccount = dashboard.accounts.find((item) => item.id === accountId);
assert.equal(updatedAccount.profiles.find((p) => p.id === profileId)?.status, 'occupied');

// Receipts anti-duplicate + renewal
await call('/api/receipts', 201, {
  token, method: 'POST', payload: {
    bank: 'BI', reference: 'REF-' + nonce, amountCents: 4599, paidOn: '2030-10-31', subscriptionId: subId, newDueOn: '2030-11-30',
  },
});
await call('/api/receipts', 409, {
  token, method: 'POST', payload: {
    bank: 'bi', reference: 'REF-' + nonce, amountCents: 4599, paidOn: '2030-10-31',
  },
});

// Telegram preview endpoint (works even without secrets configured)
const telegram = await call('/api/notifications/test-telegram', 200, { token, method: 'POST' });
assert.equal(typeof telegram.preview, 'string');

// Cancel subscription releases profile back to available
await call('/api/subscriptions/' + subId, 204, {
  token, method: 'PATCH', payload: { action: 'cancel' },
});
const afterCancel = await call('/api/dashboard', 200, { token });
assert.equal(
  afterCancel.accounts.find((item) => item.id === accountId)?.profiles.find((p) => p.id === profileId)?.status,
  'available',
);

// Archive client
const { id: tempClientId } = await call('/api/clients', 201, { token, method: 'POST', payload: { name: 'Temporal ' + nonce } });
await call('/api/clients/' + tempClientId, 204, { token, method: 'DELETE' });
const afterArchive = await call('/api/dashboard', 200, { token });
assert.equal(afterArchive.clients.some((item) => item.id === tempClientId), false);

// Operator RBAC & revocation
const operatorEmail = nonce + '@example.test';
const password = 'operator-example-1234';
await call('/api/operators', 204, { token, method: 'POST', payload: { email: operatorEmail, password, days: 1 } });
const operators = await call('/api/operators', 200, { token });
const operator = operators.operators.find((item) => item.email === operatorEmail);
assert.ok(operator);
const login = await call('/api/login', 200, { method: 'POST', payload: { email: operatorEmail, password } });
assert.equal(login.role, 'operator');
await call('/api/clients', 403, { token: login.token, method: 'POST', payload: { name: 'Bloqueado' } });
await call('/api/operators/' + operator.id, 204, { token, method: 'DELETE' });
await call('/api/dashboard', 401, { token: login.token });

await call('/api/logout', 204, { token, method: 'POST' });
await call('/api/dashboard', 401, { token });
console.log('Probados en Workers y D1: clientes, servicios, cuentas, perfiles, suscripciones, recibos, Telegram, operadores y cierre de sesión.');
