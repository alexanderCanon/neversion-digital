import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { AccountsTab } from '../components/AccountsTab';
import { ClientsTab } from '../components/ClientsTab';
import { ServicesTab } from '../components/ServicesTab';
import { SubscriptionsTab } from '../components/SubscriptionsTab';
import { ToolsTab } from '../components/ToolsTab';
import { Action, Field, styles } from '../components/ui';
import { ApiError, request, sessionKey } from '../lib/api';
import type { Dashboard, Operator, Page, Receipt } from '../types';

export default function NeversionDigital() {
  const [token, setToken] = useState<string>();
  const [dashboard, setDashboard] = useState<Dashboard>();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [page, setPage] = useState<Page>('Suscripciones');
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [operatorEmail, setOperatorEmail] = useState('');
  const [operatorPassword, setOperatorPassword] = useState('');
  const [days, setDays] = useState('7');

  useEffect(() => {
    (async () => {
      const saved = await SecureStore.getItemAsync(sessionKey);
      if (saved) {
        setDashboard(await request<Dashboard>('dashboard', saved));
        setToken(saved);
      }
    })().catch(async (problem: unknown) => {
      if (problem instanceof ApiError && problem.status === 401) await SecureStore.deleteItemAsync(sessionKey);
      else setError(problem instanceof Error ? problem.message : 'No se pudo restaurar la sesión.');
    }).finally(() => setBusy(false));
  }, []);

  async function clearSession() {
    await SecureStore.deleteItemAsync(sessionKey);
    setToken(undefined);
    setDashboard(undefined);
    setOperators([]);
    setReceipts([]);
    setPage('Suscripciones');
    setOffset(0);
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (problem) {
      if (token && problem instanceof ApiError && problem.status === 401) await clearSession();
      setError(problem instanceof Error ? problem.message : 'No se pudo completar la solicitud.');
    } finally {
      setBusy(false);
    }
  }

  async function refresh(newOffset = offset) {
    setDashboard(await request<Dashboard>('dashboard?offset=' + newOffset, token));
    setOffset(newOffset);
  }

  async function refreshOperators() {
    setOperators((await request<{ operators: Operator[] }>('operators', token)).operators);
  }

  async function refreshReceipts() {
    setReceipts((await request<{ receipts: Receipt[] }>('receipts', token)).receipts);
  }

  function choosePage(next: Page) {
    setPage(next);
    setError('');
    if (next === 'Operadores') void run(refreshOperators);
    if (next === 'Herramientas') void run(refreshReceipts);
  }

  const admin = dashboard?.role === 'admin';
  const pages: Page[] = admin
    ? ['Suscripciones', 'Cuentas', 'Clientes', 'Servicios', 'Herramientas', 'Operadores']
    : ['Suscripciones', 'Cuentas', 'Clientes', 'Servicios'];

  return (
    <SafeAreaView style={styles.shell}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Text style={styles.brand}>Neversion Digital</Text>
          {token && (
            <Action
              label="Salir"
              disabled={busy}
              subtle
              onPress={() =>
                void run(async () => {
                  await request('logout', token, 'POST');
                  await clearSession();
                })
              }
            />
          )}
        </View>

        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        {!token || !dashboard ? (
          <View style={styles.card}>
            <Text style={styles.title}>Iniciar sesión</Text>
            <Field label="Correo" value={login} change={setLogin} keyboard="email-address" />
            <Field label="Contraseña" value={password} change={setPassword} secret />
            <Action
              label={busy ? 'Conectando…' : 'Entrar'}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const result = await request<{ token: string }>('login', undefined, 'POST', { email: login, password });
                  const records = await request<Dashboard>('dashboard', result.token);
                  await SecureStore.setItemAsync(sessionKey, result.token);
                  setPassword('');
                  setDashboard(records);
                  setToken(result.token);
                })
              }
            />
          </View>
        ) : (
          <>
            <View style={styles.tabs}>
              {pages.map((item) => (
                <Action key={item} label={item} subtle={page !== item} disabled={busy} onPress={() => choosePage(item)} />
              ))}
            </View>

            {page === 'Suscripciones' && (
              <SubscriptionsTab
                subscriptions={dashboard.subscriptions}
                clients={dashboard.clients}
                services={dashboard.services}
                accounts={dashboard.accounts}
                admin={admin}
                busy={busy}
                token={token}
                offset={offset}
                hasMore={dashboard.hasMore}
                run={run}
                refresh={refresh}
              />
            )}

            {page === 'Cuentas' && (
              <AccountsTab
                accounts={dashboard.accounts}
                services={dashboard.services}
                admin={admin}
                busy={busy}
                token={token}
                run={run}
                refresh={() => refresh()}
              />
            )}

            {page === 'Clientes' && (
              <ClientsTab
                clients={dashboard.clients}
                admin={admin}
                busy={busy}
                token={token}
                run={run}
                refresh={() => refresh()}
              />
            )}

            {page === 'Servicios' && (
              <ServicesTab
                services={dashboard.services}
                admin={admin}
                busy={busy}
                token={token}
                run={run}
                refresh={() => refresh()}
              />
            )}

            {page === 'Herramientas' && admin && (
              <ToolsTab
                receipts={receipts}
                subscriptions={dashboard.subscriptions}
                busy={busy}
                token={token}
                run={run}
                refreshAll={async () => {
                  await refresh();
                  await refreshReceipts();
                }}
              />
            )}

            {page === 'Operadores' && admin && (
              <>
                <View style={styles.card}>
                  <Text style={styles.title}>Crear o renovar acceso</Text>
                  <Field label="Correo del operador" value={operatorEmail} change={setOperatorEmail} keyboard="email-address" />
                  <Field label="Contraseña" value={operatorPassword} change={setOperatorPassword} secret />
                  <Field label="Días de acceso" value={days} change={setDays} keyboard="number-pad" />
                  <Action
                    label="Guardar acceso"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await request('operators', token, 'POST', {
                          email: operatorEmail,
                          password: operatorPassword,
                          days: Number(days),
                        });
                        setOperatorEmail('');
                        setOperatorPassword('');
                        await refreshOperators();
                      })
                    }
                  />
                </View>

                {operators.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <Text style={styles.title}>{item.email}</Text>
                    <Text style={styles.caption}>
                      {item.revoked_at
                        ? 'Revocado'
                        : 'Acceso hasta ' + new Date(item.access_until * 1000).toLocaleString('es-GT')}
                    </Text>
                    {!item.revoked_at && (
                      <Action
                        label="Revocar"
                        disabled={busy}
                        subtle
                        onPress={() =>
                          void run(async () => {
                            await request('operators/' + item.id, token, 'DELETE');
                            await refreshOperators();
                          })
                        }
                      />
                    )}
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
