import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { AccountsTab } from '../components/AccountsTab';
import { ClientsTab } from '../components/ClientsTab';
import { ServicesTab } from '../components/ServicesTab';
import { SubscriptionsTab } from '../components/SubscriptionsTab';
import { ToolsTab } from '../components/ToolsTab';
import { colors, shadows } from '../components/theme';
import {
  Action,
  Badge,
  Card,
  CollapsibleFormCard,
  EmptyState,
  ErrorBanner,
  Field,
  SectionHeader,
  styles,
} from '../components/ui';
import { ApiError, request, sessionKey } from '../lib/api';
import type { Dashboard, Operator, Page, Receipt } from '../types';

const brandLogo = require('../../assets/logo.jpg');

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
  const [operatorFormOpen, setOperatorFormOpen] = useState(false);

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
    setOperatorFormOpen(false);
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

  if (!token || !dashboard) {
    return (
      <SafeAreaView style={styles.shell} edges={['top', 'left', 'right', 'bottom']}>
        <ScrollView
          style={localStyles.loginScroll}
          contentContainerStyle={localStyles.loginContainer}
          keyboardShouldPersistTaps="handled"
        >
          <View style={localStyles.loginHero}>
            <View style={localStyles.logoFrameLarge}>
              <Image
                source={brandLogo}
                style={localStyles.logoImageLarge}
                resizeMode="contain"
                accessibilityLabel="Logo de Neversion Digital"
              />
            </View>
            <View style={localStyles.goldRule} />
            <Text style={localStyles.loginTagline}>
              Gestión elegante de suscripciones, cuentas y clientes
            </Text>
          </View>

          <View style={localStyles.loginCard}>
            <View style={localStyles.loginCardAccent} />
            <View style={localStyles.loginCardBody}>
              <Text accessibilityRole="header" style={localStyles.loginCardTitle}>
                Iniciar sesión
              </Text>
              <Text style={styles.muted}>
                Ingresa tus credenciales para acceder al panel operativo.
              </Text>

              {!!error && <ErrorBanner message={error} />}

              <Field
                label="Correo electrónico"
                value={login}
                change={setLogin}
                keyboard="email-address"
                autoComplete="email"
                placeholder="admin@neversion.com"
              />
              <Field
                label="Contraseña"
                value={password}
                change={setPassword}
                secret
                autoComplete="current-password"
                placeholder="••••••••"
              />

              <Action
                label={busy ? 'Conectando…' : 'Entrar al panel'}
                variant="primary"
                fullWidth
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    const result = await request<{ token: string }>('login', undefined, 'POST', {
                      email: login,
                      password,
                    });
                    const records = await request<Dashboard>('dashboard', result.token);
                    await SecureStore.setItemAsync(sessionKey, result.token);
                    setPassword('');
                    setDashboard(records);
                    setToken(result.token);
                  })
                }
              />

              {busy && (
                <View style={localStyles.loadingRow}>
                  <ActivityIndicator size="small" color={colors.gold600} />
                  <Text style={styles.muted}>Verificando sesión…</Text>
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.shell} edges={['top', 'left', 'right']}>
      {/* Executive Royal Blue & Gold Header */}
      <View style={localStyles.header}>
        <View style={localStyles.headerInner}>
          <View style={localStyles.brandGroup}>
            <View style={localStyles.logoBadge}>
              <Image
                source={brandLogo}
                style={localStyles.logoBadgeImage}
                resizeMode="contain"
                accessibilityLabel="Neversion Digital"
              />
            </View>
            <View>
              <Text accessibilityRole="header" style={localStyles.brandTitle}>
                Neversion Digital
              </Text>
              <View style={localStyles.roleRow}>
                <View style={localStyles.roleDot} />
                <Text style={localStyles.roleText}>
                  {admin ? 'Panel Administrador' : 'Panel Operador'}
                </Text>
              </View>
            </View>
          </View>

          <View style={localStyles.headerActions}>
            {busy && <ActivityIndicator size="small" color={colors.gold400} />}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar sesión"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await request('logout', token, 'POST');
                  await clearSession();
                })
              }
              style={({ pressed }) => [
                localStyles.logoutBtn,
                pressed && !busy && { opacity: 0.78 },
                busy && styles.disabled,
              ]}
            >
              <Text style={localStyles.logoutText}>Salir</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Gold Accent Hairline */}
      <View style={localStyles.headerGoldTrim} />

      {/* Horizontal Pill Navigation */}
      <View style={localStyles.navBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={localStyles.navScroll}
        >
          {pages.map((item) => {
            const active = page === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: active, disabled: busy }}
                disabled={busy}
                onPress={() => choosePage(item)}
                style={({ pressed }) => [
                  localStyles.navPill,
                  active && localStyles.navPillActive,
                  pressed && !busy && { opacity: 0.85 },
                ]}
              >
                {active && <View style={localStyles.navActiveDot} />}
                <Text style={[localStyles.navPillText, active && localStyles.navPillTextActive]}>
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Porcelain Canvas */}
      <ScrollView
        style={styles.bodySurface}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {!!error && <ErrorBanner message={error} />}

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
            <CollapsibleFormCard
              title="Acceso de operadores"
              subtitle="Crea o renueva credenciales temporales"
              open={operatorFormOpen}
              onToggle={() => setOperatorFormOpen((prev) => !prev)}
              openLabel="+ Nuevo acceso"
            >
              <Field
                label="Correo del operador"
                value={operatorEmail}
                change={setOperatorEmail}
                keyboard="email-address"
                autoComplete="email"
                placeholder="operador@neversion.com"
              />
              <View style={styles.row}>
                <Field
                  label="Contraseña"
                  value={operatorPassword}
                  change={setOperatorPassword}
                  secret
                  placeholder="••••••••"
                />
                <Field
                  label="Días de acceso"
                  value={days}
                  change={setDays}
                  keyboard="number-pad"
                  placeholder="7"
                />
              </View>
              <Action
                label="Guardar acceso"
                variant="primary"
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
                    setOperatorFormOpen(false);
                    await refreshOperators();
                  })
                }
              />
            </CollapsibleFormCard>

            <SectionHeader
              title="Operadores"
              subtitle={`${operators.length} ${operators.length === 1 ? 'cuenta registrada' : 'cuentas registradas'}`}
            />

            {operators.length === 0 && (
              <EmptyState
                title="Sin operadores registrados"
                description="Otorga acceso temporal a un operador desde el botón superior."
              />
            )}

            {operators.map((item) => (
              <Card key={item.id} accent={item.revoked_at ? undefined : 'gold'}>
                <View style={styles.heading}>
                  <Text style={styles.title}>{item.email}</Text>
                  <Badge
                    label={item.revoked_at ? 'Revocado' : 'Activo'}
                    tone={item.revoked_at ? 'neutral' : 'active'}
                  />
                </View>
                <Text style={styles.caption}>
                  {item.revoked_at
                    ? 'Este acceso fue revocado.'
                    : 'Válido hasta ' + new Date(item.access_until * 1000).toLocaleString('es-GT')}
                </Text>
                {!item.revoked_at && (
                  <View style={styles.tabs}>
                    <Action
                      label="Revocar acceso"
                      variant="danger"
                      compact
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await request('operators/' + item.id, token, 'DELETE');
                          await refreshOperators();
                        })
                      }
                    />
                  </View>
                )}
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const localStyles = StyleSheet.create({
  // Login screen
  loginScroll: {
    flex: 1,
    backgroundColor: colors.navy900,
  },
  loginContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 22,
    gap: 24,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  loginHero: {
    alignItems: 'center',
    gap: 10,
  },
  logoFrameLarge: {
    width: 156,
    height: 156,
    borderRadius: 28,
    backgroundColor: colors.navy900,
    borderWidth: 1.5,
    borderColor: 'rgba(229, 188, 91, 0.4)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.elevated,
  },
  logoImageLarge: {
    width: 152,
    height: 152,
  },
  goldRule: {
    width: 48,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold400,
  },
  loginTagline: {
    color: colors.inkOnDarkMuted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  loginCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.royalBorder,
    ...shadows.elevated,
  },
  loginCardAccent: {
    height: 5,
    backgroundColor: colors.gold500,
  },
  loginCardBody: {
    padding: 22,
    gap: 14,
  },
  loginCardTitle: {
    color: colors.inkPrimary,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 4,
  },

  // Main Header
  header: {
    backgroundColor: colors.navy900,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.navy900,
    borderWidth: 1.5,
    borderColor: colors.gold400,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  logoBadgeImage: {
    width: 64,
    height: 64,
  },
  brandTitle: {
    color: colors.inkOnDark,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold400,
  },
  roleText: {
    color: colors.inkOnDarkMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoutBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(229, 188, 91, 0.45)',
    justifyContent: 'center',
  },
  logoutText: {
    color: colors.gold300,
    fontSize: 13,
    fontWeight: '700',
  },
  headerGoldTrim: {
    height: 2,
    backgroundColor: colors.gold500,
  },

  // Horizontal Navigation Bar
  navBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  navScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    alignItems: 'center',
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  navPillActive: {
    backgroundColor: colors.royal700,
    borderColor: colors.royal700,
  },
  navActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold400,
  },
  navPillText: {
    color: colors.inkSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  navPillTextActive: {
    color: colors.inkOnDark,
  },
});
