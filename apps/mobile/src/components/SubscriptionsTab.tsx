import { useMemo, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { addDaysToDate, money, request, todayDate } from '../lib/api';
import type { Account, Client, Service, Subscription } from '../types';
import { colors } from './theme';
import {
  Action,
  Badge,
  type BadgeTone,
  Card,
  Chip,
  CollapsibleFormCard,
  EmptyState,
  Field,
  SectionHeader,
  StatCard,
  styles,
} from './ui';

type Filter = 'Todas' | 'Vencidas' | 'Por vencer' | 'Activas' | 'Canceladas';

function getSubStatus(item: Subscription, today: string, soonLimit: string) {
  if (item.cancelled_at) return { label: 'Cancelada', kind: 'cancelled' as const, tone: 'neutral' as BadgeTone };
  if (item.due_on < today) return { label: 'Vencida', kind: 'overdue' as const, tone: 'overdue' as BadgeTone };
  if (item.due_on === today) return { label: 'Vence hoy', kind: 'soon' as const, tone: 'soon' as BadgeTone };
  if (item.due_on <= soonLimit) return { label: 'Por vencer', kind: 'soon' as const, tone: 'soon' as BadgeTone };
  return { label: 'Activa', kind: 'active' as const, tone: 'active' as BadgeTone };
}

export function SubscriptionsTab({
  subscriptions,
  clients,
  services,
  accounts,
  admin,
  busy,
  token,
  offset,
  hasMore,
  run,
  refresh,
}: {
  subscriptions: Subscription[];
  clients: Client[];
  services: Service[];
  accounts: Account[];
  admin: boolean;
  busy: boolean;
  token: string;
  offset: number;
  hasMore: boolean;
  run: (work: () => Promise<void>) => Promise<void>;
  refresh: (newOffset?: number) => Promise<void>;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('Todas');
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [saleMode, setSaleMode] = useState<'profile' | 'full'>('profile');
  const [profileId, setProfileId] = useState('');
  const [due, setDue] = useState(todayDate(30));
  const [notes, setNotes] = useState('');
  const [renewingId, setRenewingId] = useState<string>();
  const [renewDue, setRenewDue] = useState('');

  const today = todayDate(0);
  const soonLimit = todayDate(3);

  const summary = useMemo(() => {
    let active = 0;
    let soon = 0;
    let overdue = 0;
    for (const item of subscriptions) {
      const st = getSubStatus(item, today, soonLimit);
      if (st.kind === 'active') active++;
      else if (st.kind === 'soon') soon++;
      else if (st.kind === 'overdue') overdue++;
    }
    return { active: active + soon, soon, overdue };
  }, [subscriptions, today, soonLimit]);

  const availableProfiles = useMemo(() => {
    if (!serviceId) return [];
    return accounts
      .filter((acc) => acc.service_id === serviceId && acc.status === 'active')
      .flatMap((acc) =>
        acc.profiles
          .filter((prof) => prof.status === 'available')
          .map((prof) => ({
            id: prof.id,
            label: `${acc.email} · ${prof.name}${prof.pin ? ` (PIN ${prof.pin})` : ''}`,
          })),
      );
  }, [accounts, serviceId]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return subscriptions.filter((item) => {
      const st = getSubStatus(item, today, soonLimit);
      if (filter === 'Vencidas' && st.kind !== 'overdue') return false;
      if (filter === 'Por vencer' && st.kind !== 'soon') return false;
      if (filter === 'Activas' && st.kind === 'cancelled') return false;
      if (filter === 'Canceladas' && st.kind !== 'cancelled') return false;
      if (!query) return true;
      return [item.client_name, item.service_name, item.account_email ?? '', item.profile_name ?? '', item.notes]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [subscriptions, filter, search, today, soonLimit]);

  function selectService(svc: Service) {
    setServiceId(svc.id);
    setProfileId('');
    setDue(todayDate(svc.duration_days || 30));
  }

  async function shareCredentials(item: Subscription) {
    const lines = [
      `Servicio: ${item.service_name}`,
      item.account_email ? `Correo: ${item.account_email}` : '',
      item.account_password ? `Contraseña: ${item.account_password}` : '',
      item.profile_name ? `Perfil: ${item.profile_name}` : '',
      item.profile_pin ? `PIN: ${item.profile_pin}` : '',
      `Vence: ${item.due_on}`,
    ].filter(Boolean);
    await Share.share({ message: lines.join('\n') });
  }

  return (
    <>
      <View style={styles.statsRow}>
        <StatCard label="Activas" value={summary.active} tone="blue" />
        <StatCard label="Por vencer" value={summary.soon} tone="gold" />
        <StatCard label="Vencidas" value={summary.overdue} tone="danger" />
      </View>

      {admin && !renewingId && (
        <CollapsibleFormCard
          title="Nueva suscripción"
          subtitle="Asigna un servicio y perfil a un cliente"
          open={formOpen}
          onToggle={() => setFormOpen((prev) => !prev)}
          openLabel="+ Nueva"
        >
          <Text style={styles.fieldLabel}>Cliente</Text>
          <View style={styles.tabs}>
            {clients.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                selected={item.id === clientId}
                onPress={() => setClientId(item.id)}
              />
            ))}
          </View>

          <Text style={styles.fieldLabel}>Servicio</Text>
          <View style={styles.tabs}>
            {services.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                selected={item.id === serviceId}
                onPress={() => selectService(item)}
              />
            ))}
          </View>

          {(!clients.length || !services.length) && (
            <Text style={styles.muted}>Agrega un cliente y un servicio para continuar.</Text>
          )}

          <Text style={styles.fieldLabel}>Modalidad</Text>
          <View style={styles.tabs}>
            <Chip label="Perfil" selected={saleMode === 'profile'} tone="gold" onPress={() => setSaleMode('profile')} />
            <Chip label="Cuenta completa" selected={saleMode === 'full'} tone="gold" onPress={() => setSaleMode('full')} />
          </View>

          {!!serviceId && (
            <>
              <Text style={styles.fieldLabel}>Cuenta / perfil disponible (opcional)</Text>
              <View style={styles.tabs}>
                <Chip label="Sin asignar" selected={profileId === ''} onPress={() => setProfileId('')} />
                {availableProfiles.map((prof) => (
                  <Chip
                    key={prof.id}
                    label={prof.label}
                    selected={profileId === prof.id}
                    onPress={() => setProfileId(prof.id)}
                  />
                ))}
              </View>
              {availableProfiles.length === 0 && (
                <Text style={styles.muted}>No hay perfiles libres para este servicio (puedes guardar sin asignar).</Text>
              )}
            </>
          )}

          <View style={styles.row}>
            <Field label="Vencimiento (AAAA-MM-DD)" value={due} change={setDue} placeholder="2027-01-15" />
            <Field label="Notas (opcional)" value={notes} change={setNotes} placeholder="Detalle o referencia" />
          </View>

          <Action
            label="Guardar suscripción"
            variant="primary"
            disabled={busy || !clientId || !serviceId}
            onPress={() =>
              void run(async () => {
                await request('subscriptions', token, 'POST', {
                  clientId,
                  serviceId,
                  profileId: profileId || undefined,
                  saleMode,
                  dueOn: due,
                  notes,
                });
                setProfileId('');
                setNotes('');
                setFormOpen(false);
                await refresh(0);
              })
            }
          />
        </CollapsibleFormCard>
      )}

      <SectionHeader
        title="Suscripciones"
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'}`}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.filterRow}>
        {(['Todas', 'Vencidas', 'Por vencer', 'Activas', 'Canceladas'] as Filter[]).map((item) => (
          <Chip
            key={item}
            label={item}
            selected={filter === item}
            tone={item === 'Por vencer' ? 'gold' : 'blue'}
            onPress={() => setFilter(item)}
          />
        ))}
      </ScrollView>

      <Field
        label="Buscar suscripciones"
        value={search}
        change={setSearch}
        placeholder="Cliente, servicio o correo…"
      />

      {filtered.length === 0 && (
        <EmptyState
          title="No hay suscripciones en esta vista"
          description="Prueba cambiando el filtro o registra una nueva suscripción."
        />
      )}

      {filtered.map((item) => {
        const st = getSubStatus(item, today, soonLimit);
        const daysStep = item.service_duration_days || 30;
        const quickDate = addDaysToDate(item.due_on > today ? item.due_on : today, daysStep);
        const cardAccent =
          st.kind === 'overdue' ? 'danger' : st.kind === 'soon' ? 'gold' : st.kind === 'active' ? 'blue' : undefined;

        return (
          <Card key={item.id} accent={cardAccent}>
            <View style={styles.heading}>
              <View style={localStyles.cardTitleWrap}>
                <Text style={styles.title}>{item.client_name}</Text>
                <Text style={styles.caption}>
                  {item.service_name} · {item.sale_mode === 'full' ? 'Cuenta completa' : 'Perfil'}
                </Text>
              </View>
              <Badge label={st.label} tone={st.tone} />
            </View>

            <View style={localStyles.metaRow}>
              <Text style={styles.priceText}>{money(item.price_cents)}</Text>
              <Text style={styles.muted}>
                {item.cancelled_at ? 'Suscripción cancelada' : `Vence el ${item.due_on}`}
              </Text>
            </View>

            {!!item.account_email && (
              <View style={styles.subPanel}>
                <Text style={localStyles.credLabel}>Credenciales asignadas</Text>
                <Text style={styles.caption}>
                  {item.account_email}
                  {item.profile_name ? ` · ${item.profile_name}` : ''}
                  {item.profile_pin ? ` · PIN ${item.profile_pin}` : ''}
                </Text>
              </View>
            )}

            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}

            <View style={styles.tabs}>
              {!!item.account_email && (
                <Action
                  label="Compartir acceso"
                  accessibilityLabel={`Compartir acceso de ${item.client_name}`}
                  variant="subtle"
                  compact
                  disabled={busy}
                  onPress={() => void shareCredentials(item)}
                />
              )}
              {admin && !item.cancelled_at && (
                renewingId === item.id ? (
                  <View style={localStyles.renewBox}>
                    <Field label="Nuevo vencimiento (AAAA-MM-DD)" value={renewDue} change={setRenewDue} />
                    <View style={styles.tabs}>
                      <Chip label={`+${daysStep} días (${quickDate})`} tone="gold" selected={renewDue === quickDate} onPress={() => setRenewDue(quickDate)} />
                    </View>
                    <View style={styles.tabs}>
                      <Action
                        label="Confirmar renovación"
                        variant="primary"
                        compact
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            await request('subscriptions/' + item.id, token, 'PATCH', { action: 'renew', dueOn: renewDue });
                            setRenewingId(undefined);
                            setRenewDue('');
                            await refresh();
                          })
                        }
                      />
                      <Action
                        label="Volver"
                        variant="outline"
                        compact
                        onPress={() => {
                          setRenewingId(undefined);
                          setRenewDue('');
                        }}
                      />
                    </View>
                  </View>
                ) : (
                  <>
                    <Action
                      label="Renovar"
                      accessibilityLabel={`Renovar suscripción de ${item.client_name}`}
                      variant="gold"
                      compact
                      disabled={busy}
                      onPress={() => {
                        setRenewDue(quickDate);
                        setRenewingId(item.id);
                      }}
                    />
                    <Action
                      label="Cancelar"
                      accessibilityLabel={`Cancelar suscripción de ${item.client_name}`}
                      variant="danger"
                      compact
                      disabled={busy}
                      onPress={() =>
                        Alert.alert(
                          'Cancelar suscripción',
                          `${item.client_name} · ${item.service_name}${item.profile_id ? '\n\nEl perfil asignado volverá a quedar libre.' : ''}`,
                          [
                            { text: 'Volver', style: 'cancel' },
                            {
                              text: 'Confirmar',
                              style: 'destructive',
                              onPress: () =>
                                void run(async () => {
                                  await request('subscriptions/' + item.id, token, 'PATCH', { action: 'cancel' });
                                  await refresh();
                                }),
                            },
                          ],
                        )
                      }
                    />
                  </>
                )
              )}
            </View>
          </Card>
        );
      })}

      {(offset > 0 || hasMore) && (
        <View style={localStyles.paginationRow}>
          {offset > 0 && (
            <Action label="← Anterior" variant="outline" compact disabled={busy} onPress={() => void run(() => refresh(offset - 50))} />
          )}
          {hasMore && (
            <Action label="Siguiente →" variant="subtle" compact disabled={busy} onPress={() => void run(() => refresh(offset + 50))} />
          )}
        </View>
      )}
    </>
  );
}

const localStyles = StyleSheet.create({
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  credLabel: {
    color: colors.gold600,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  renewBox: {
    width: '100%',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.royalBorder,
  },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
});
