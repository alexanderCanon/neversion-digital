import { useMemo, useState } from 'react';
import { Alert, Share, Text, View } from 'react-native';
import { addDaysToDate, money, request, todayDate } from '../lib/api';
import type { Account, Client, Service, Subscription } from '../types';
import { Action, Field, styles } from './ui';

type Filter = 'Todas' | 'Vencidas' | 'Por vencer' | 'Activas' | 'Canceladas';

function getSubStatus(item: Subscription, today: string, soonLimit: string) {
  if (item.cancelled_at) return { label: 'Cancelada', kind: 'cancelled' as const };
  if (item.due_on < today) return { label: 'Vencida', kind: 'overdue' as const };
  if (item.due_on === today) return { label: 'Vence hoy', kind: 'soon' as const };
  if (item.due_on <= soonLimit) return { label: 'Por vencer', kind: 'soon' as const };
  return { label: 'Activa', kind: 'active' as const };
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
      if (filter === 'Activas' && (st.kind === 'cancelled')) return false;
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
      {admin && !renewingId && (
        <View style={styles.card}>
          <Text style={styles.title}>Nueva suscripción</Text>
          <Text style={styles.caption}>Cliente</Text>
          <View style={styles.tabs}>
            {clients.map((item) => (
              <Action key={item.id} label={item.name} subtle={item.id !== clientId} onPress={() => setClientId(item.id)} />
            ))}
          </View>
          <Text style={styles.caption}>Servicio</Text>
          <View style={styles.tabs}>
            {services.map((item) => (
              <Action key={item.id} label={item.name} subtle={item.id !== serviceId} onPress={() => selectService(item)} />
            ))}
          </View>
          {(!clients.length || !services.length) && (
            <Text style={styles.muted}>Agrega un cliente y un servicio para continuar.</Text>
          )}
          <View style={styles.tabs}>
            <Action label="Perfil" subtle={saleMode !== 'profile'} onPress={() => setSaleMode('profile')} />
            <Action label="Cuenta completa" subtle={saleMode !== 'full'} onPress={() => setSaleMode('full')} />
          </View>
          {!!serviceId && (
            <>
              <Text style={styles.caption}>Cuenta / perfil disponible (opcional)</Text>
              <View style={styles.tabs}>
                <Action label="Sin asignar" subtle={profileId !== ''} onPress={() => setProfileId('')} />
                {availableProfiles.map((prof) => (
                  <Action
                    key={prof.id}
                    label={prof.label}
                    subtle={profileId !== prof.id}
                    onPress={() => setProfileId(prof.id)}
                  />
                ))}
              </View>
              {availableProfiles.length === 0 && (
                <Text style={styles.muted}>No hay perfiles libres para este servicio (puedes guardar sin asignar).</Text>
              )}
            </>
          )}
          <Field label="Vencimiento (AAAA-MM-DD)" value={due} change={setDue} placeholder="2027-01-15" />
          <Field label="Notas (opcional)" value={notes} change={setNotes} placeholder="Detalle o referencia" />
          <Action
            label="Guardar suscripción"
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
                await refresh(0);
              })
            }
          />
        </View>
      )}

      <View style={styles.tabs}>
        {(['Todas', 'Vencidas', 'Por vencer', 'Activas', 'Canceladas'] as Filter[]).map((item) => (
          <Action key={item} label={item} subtle={filter !== item} onPress={() => setFilter(item)} />
        ))}
      </View>

      <Field label={`Buscar suscripciones (${filtered.length})`} value={search} change={setSearch} placeholder="Cliente, servicio o correo…" />

      {filtered.length === 0 && <Text style={styles.caption}>No hay suscripciones en esta vista.</Text>}

      {filtered.map((item) => {
        const st = getSubStatus(item, today, soonLimit);
        const daysStep = item.service_duration_days || 30;
        const quickDate = addDaysToDate(item.due_on > today ? item.due_on : today, daysStep);
        return (
          <View key={item.id} style={styles.card}>
            <View style={styles.heading}>
              <Text style={styles.title}>{item.client_name}</Text>
              <Text style={[styles.badge, st.kind === 'overdue' && styles.danger, st.kind === 'overdue' && styles.dangerText]}>
                {st.label}
              </Text>
            </View>
            <Text style={styles.caption}>
              {item.service_name} ({item.sale_mode === 'full' ? 'Completa' : 'Perfil'}) · {money(item.price_cents)}
            </Text>
            <Text style={styles.caption}>
              {item.cancelled_at ? 'Cancelada' : `Vence el ${item.due_on}`}
            </Text>
            {!!item.account_email && (
              <Text style={styles.muted}>
                Cuenta: {item.account_email}
                {item.profile_name ? ` · ${item.profile_name}` : ''}
                {item.profile_pin ? ` · PIN ${item.profile_pin}` : ''}
              </Text>
            )}
            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}

            <View style={styles.tabs}>
              {!!item.account_email && (
                <Action label="Compartir acceso" subtle disabled={busy} onPress={() => void shareCredentials(item)} />
              )}
              {admin && !item.cancelled_at && (
                renewingId === item.id ? (
                  <View style={{ width: '100%', gap: 8 }}>
                    <Field label="Nuevo vencimiento (AAAA-MM-DD)" value={renewDue} change={setRenewDue} />
                    <View style={styles.tabs}>
                      <Action label={`+${daysStep} días (${quickDate})`} subtle onPress={() => setRenewDue(quickDate)} />
                      <Action
                        label="Confirmar renovación"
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
                      <Action label="Volver" subtle onPress={() => { setRenewingId(undefined); setRenewDue(''); }} />
                    </View>
                  </View>
                ) : (
                  <>
                    <Action
                      label="Renovar"
                      subtle
                      disabled={busy}
                      onPress={() => {
                        setRenewDue(quickDate);
                        setRenewingId(item.id);
                      }}
                    />
                    <Action
                      label="Cancelar"
                      danger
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
          </View>
        );
      })}

      <View style={styles.tabs}>
        {offset > 0 && <Action label="Anterior" subtle disabled={busy} onPress={() => void run(() => refresh(offset - 50))} />}
        {hasMore && <Action label="Siguiente" subtle disabled={busy} onPress={() => void run(() => refresh(offset + 50))} />}
      </View>
    </>
  );
}
