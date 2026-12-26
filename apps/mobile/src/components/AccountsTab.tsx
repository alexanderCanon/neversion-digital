import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { money, parseQuetzales, request } from '../lib/api';
import type { Account, Profile, Service } from '../types';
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

const statusLabels: Record<Account['status'], string> = {
  active: 'Activa',
  suspended: 'Suspendida',
  expired: 'Vencida',
};

const accountStatusTones: Record<Account['status'], BadgeTone> = {
  active: 'active',
  suspended: 'soon',
  expired: 'overdue',
};

const profileStatusLabels: Record<Profile['status'], string> = {
  available: 'Libre',
  occupied: 'Ocupado',
  inactive: 'Inactivo',
};

const profileStatusTones: Record<Profile['status'], BadgeTone> = {
  available: 'active',
  occupied: 'blue',
  inactive: 'neutral',
};

export function AccountsTab({
  accounts,
  services,
  admin,
  busy,
  token,
  run,
  refresh,
}: {
  accounts: Account[];
  services: Service[];
  admin: boolean;
  busy: boolean;
  token: string;
  run: (work: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [filterService, setFilterService] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string>();

  // Account form state
  const [editingId, setEditingId] = useState<string>();
  const [serviceId, setServiceId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saleMode, setSaleMode] = useState<'profile' | 'full'>('profile');
  const [plan, setPlan] = useState('');
  const [cost, setCost] = useState('0');
  const [source, setSource] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [status, setStatus] = useState<Account['status']>('active');
  const [profileCount, setProfileCount] = useState('5');
  const [notes, setNotes] = useState('');

  // Profile edit / add state
  const [editingProfileId, setEditingProfileId] = useState<string>();
  const [profileName, setProfileName] = useState('');
  const [profilePin, setProfilePin] = useState('');
  const [profileStatus, setProfileStatus] = useState<Profile['status']>('available');
  const [addingProfileAccountId, setAddingProfileAccountId] = useState<string>();

  const stats = useMemo(() => {
    let free = 0;
    let occupied = 0;
    for (const acc of accounts) {
      for (const prof of acc.profiles) {
        if (prof.status === 'available') free++;
        else if (prof.status === 'occupied') occupied++;
      }
    }
    return { total: accounts.length, free, occupied };
  }, [accounts]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return accounts.filter((item) => {
      if (filterService && item.service_id !== filterService) return false;
      if (!query) return true;
      return [item.service_name, item.email, item.plan, item.source, item.notes]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [accounts, filterService, search]);

  function resetAccountForm() {
    setEditingId(undefined);
    setServiceId('');
    setEmail('');
    setPassword('');
    setSaleMode('profile');
    setPlan('');
    setCost('0');
    setSource('');
    setRenewalDate('');
    setStatus('active');
    setProfileCount('5');
    setNotes('');
    setFormOpen(false);
  }

  function startEditAccount(item: Account) {
    setEditingId(item.id);
    setServiceId(item.service_id);
    setEmail(item.email);
    setPassword(item.password);
    setSaleMode(item.sale_mode);
    setPlan(item.plan);
    setCost((item.cost_cents / 100).toFixed(2));
    setSource(item.source);
    setRenewalDate(item.renewal_date);
    setStatus(item.status);
    setNotes(item.notes);
    setFormOpen(true);
  }

  function resetProfileForm() {
    setEditingProfileId(undefined);
    setAddingProfileAccountId(undefined);
    setProfileName('');
    setProfilePin('');
    setProfileStatus('available');
  }

  function selectServiceForNew(service: Service) {
    setServiceId(service.id);
    setProfileCount(String(service.max_profiles));
  }

  const isFormVisible = formOpen || !!editingId;

  return (
    <>
      <View style={styles.statsRow}>
        <StatCard label="Cuentas" value={stats.total} tone="blue" />
        <StatCard label="Perfiles libres" value={stats.free} tone="success" />
        <StatCard label="Ocupados" value={stats.occupied} tone="gold" />
      </View>

      {admin && (
        <CollapsibleFormCard
          title={editingId ? 'Editar cuenta' : 'Nueva cuenta de inventario'}
          subtitle={editingId ? 'Actualiza credenciales, costo o estado' : 'Registra una cuenta y genera sus perfiles'}
          open={isFormVisible}
          onToggle={() => {
            if (isFormVisible) resetAccountForm();
            else setFormOpen(true);
          }}
          openLabel="+ Nueva cuenta"
          closeLabel={editingId ? 'Cancelar' : 'Cerrar'}
        >
          {!editingId && (
            <>
              <Text style={styles.fieldLabel}>Servicio</Text>
              <View style={styles.tabs}>
                {services.map((svc) => (
                  <Chip
                    key={svc.id}
                    label={svc.name}
                    selected={svc.id === serviceId}
                    onPress={() => selectServiceForNew(svc)}
                  />
                ))}
              </View>
              {services.length === 0 && (
                <Text style={styles.muted}>Crea primero un servicio en la pestaña Servicios.</Text>
              )}
            </>
          )}

          <View style={styles.row}>
            <Field label="Correo / usuario" value={email} change={setEmail} keyboard="email-address" placeholder="cuenta@correo.com" />
            <Field label="Contraseña" value={password} change={setPassword} placeholder="clave123" />
          </View>

          <Text style={styles.fieldLabel}>Modo de venta</Text>
          <View style={styles.tabs}>
            <Chip label="Por perfiles" selected={saleMode === 'profile'} tone="gold" onPress={() => setSaleMode('profile')} />
            <Chip label="Cuenta completa" selected={saleMode === 'full'} tone="gold" onPress={() => setSaleMode('full')} />
          </View>

          <View style={styles.row}>
            <Field label="Plan (opcional)" value={plan} change={setPlan} placeholder="Premium 4K" />
            <Field label="Costo proveedor (Q)" value={cost} change={setCost} keyboard="decimal-pad" placeholder="0.00" />
          </View>
          <View style={styles.row}>
            <Field label="Proveedor (opcional)" value={source} change={setSource} placeholder="Proveedor / Tarjeta" />
            <Field label="Renovación (AAAA-MM-DD)" value={renewalDate} change={setRenewalDate} placeholder="2027-01-30" />
          </View>

          {!editingId && saleMode === 'profile' && (
            <Field label="Perfiles a generar" value={profileCount} change={setProfileCount} keyboard="number-pad" placeholder="5" />
          )}

          {editingId && (
            <>
              <Text style={styles.fieldLabel}>Estado de la cuenta</Text>
              <View style={styles.tabs}>
                {(['active', 'suspended', 'expired'] as const).map((st) => (
                  <Chip key={st} label={statusLabels[st]} selected={status === st} onPress={() => setStatus(st)} />
                ))}
              </View>
            </>
          )}

          <Field label="Notas (opcional)" value={notes} change={setNotes} placeholder="Detalles del proveedor o cuenta" multiline />

          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Crear cuenta y perfiles'}
              variant="primary"
              disabled={busy || (!editingId && !serviceId)}
              onPress={() =>
                void run(async () => {
                  const costCents = cost.trim() ? parseQuetzales(cost) : 0;
                  if (editingId) {
                    await request('accounts/' + editingId, token, 'PATCH', {
                      email,
                      password,
                      saleMode,
                      plan,
                      costCents,
                      source,
                      renewalDate,
                      status,
                      notes,
                    });
                  } else {
                    await request('accounts', token, 'POST', {
                      serviceId,
                      email,
                      password,
                      saleMode,
                      plan,
                      costCents,
                      source,
                      renewalDate,
                      status: 'active',
                      profileCount: saleMode === 'full' ? 1 : Number(profileCount),
                      notes,
                    });
                  }
                  resetAccountForm();
                  await refresh();
                })
              }
            />
            {editingId && <Action label="Cancelar edición" variant="outline" disabled={busy} onPress={resetAccountForm} />}
          </View>
        </CollapsibleFormCard>
      )}

      <SectionHeader
        title="Inventario de cuentas"
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'cuenta' : 'cuentas'}`}
      />

      {services.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.filterRow}>
          <Chip label="Todos" selected={filterService === ''} onPress={() => setFilterService('')} />
          {services.map((svc) => (
            <Chip
              key={svc.id}
              label={svc.name}
              selected={filterService === svc.id}
              onPress={() => setFilterService(svc.id)}
            />
          ))}
        </ScrollView>
      )}

      <Field
        label="Buscar cuentas"
        value={search}
        change={setSearch}
        placeholder="Correo, servicio, proveedor…"
      />

      {filtered.length === 0 && (
        <EmptyState
          title="No hay cuentas registradas"
          description="Agrega cuentas a tu inventario para asignar perfiles a tus clientes."
        />
      )}

      {filtered.map((item) => {
        const activeProfiles = item.profiles.filter((p) => p.status !== 'inactive');
        const freeProfiles = activeProfiles.filter((p) => p.status === 'available').length;
        const expanded = expandedId === item.id;

        return (
          <Card
            key={item.id}
            accent={item.status === 'active' ? (freeProfiles > 0 ? 'blue' : 'gold') : 'danger'}
          >
            <View style={styles.heading}>
              <Text style={styles.title}>{item.service_name}</Text>
              <View style={localStyles.badgeGroup}>
                <Badge
                  label={`${freeProfiles}/${activeProfiles.length} libres`}
                  tone={freeProfiles > 0 ? 'gold' : 'neutral'}
                />
                <Badge label={statusLabels[item.status]} tone={accountStatusTones[item.status]} />
              </View>
            </View>

            <View style={styles.subPanel}>
              <Text style={styles.caption}>
                {item.email}
                {item.password ? ` · Clave: ${item.password}` : ''}
              </Text>
              <Text style={styles.muted}>
                {item.sale_mode === 'full' ? 'Cuenta completa' : 'Por perfiles'}
                {item.plan ? ` · ${item.plan}` : ''}
                {item.cost_cents > 0 ? ` · Costo: ${money(item.cost_cents)}` : ''}
                {item.renewal_date ? ` · Renueva: ${item.renewal_date}` : ''}
                {item.source ? ` · ${item.source}` : ''}
              </Text>
            </View>

            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}

            <View style={styles.tabs}>
              <Action
                label={expanded ? 'Ocultar perfiles' : `Perfiles (${item.profiles.length})`}
                variant="subtle"
                compact
                onPress={() => {
                  resetProfileForm();
                  setExpandedId(expanded ? undefined : item.id);
                }}
              />
              {admin && (
                <>
                  <Action
                    label="Editar"
                    accessibilityLabel={`Editar cuenta ${item.email}`}
                    variant="outline"
                    compact
                    disabled={busy}
                    onPress={() => startEditAccount(item)}
                  />
                  <Action
                    label="Archivar"
                    accessibilityLabel={`Archivar cuenta ${item.email}`}
                    variant="danger"
                    compact
                    disabled={busy}
                    onPress={() =>
                      Alert.alert('Archivar cuenta', `¿Archivar ${item.email}?`, [
                        { text: 'Volver', style: 'cancel' },
                        {
                          text: 'Archivar',
                          style: 'destructive',
                          onPress: () =>
                            void run(async () => {
                              await request('accounts/' + item.id, token, 'DELETE');
                              if (editingId === item.id) resetAccountForm();
                              await refresh();
                            }),
                        },
                      ])
                    }
                  />
                </>
              )}
            </View>

            {expanded && (
              <View style={localStyles.profilesSection}>
                {item.profiles.map((prof) => (
                  <View key={prof.id} style={localStyles.profileRow}>
                    {editingProfileId === prof.id ? (
                      <>
                        <View style={styles.row}>
                          <Field label="Nombre perfil" value={profileName} change={setProfileName} />
                          <Field label="PIN" value={profilePin} change={setProfilePin} keyboard="number-pad" />
                        </View>
                        <View style={styles.tabs}>
                          {(['available', 'occupied', 'inactive'] as const).map((st) => (
                            <Chip
                              key={st}
                              label={profileStatusLabels[st]}
                              selected={profileStatus === st}
                              onPress={() => setProfileStatus(st)}
                            />
                          ))}
                        </View>
                        <View style={styles.tabs}>
                          <Action
                            label="Guardar perfil"
                            variant="primary"
                            compact
                            disabled={busy}
                            onPress={() =>
                              void run(async () => {
                                await request('profiles/' + prof.id, token, 'PATCH', {
                                  name: profileName,
                                  pin: profilePin,
                                  status: profileStatus,
                                });
                                resetProfileForm();
                                await refresh();
                              })
                            }
                          />
                          <Action label="Cancelar" variant="outline" compact onPress={resetProfileForm} />
                        </View>
                      </>
                    ) : (
                      <View style={styles.heading}>
                        <View style={localStyles.profileInfo}>
                          <Text style={localStyles.profileName}>
                            {prof.name}
                            {prof.pin ? ` · PIN ${prof.pin}` : ''}
                          </Text>
                          <Badge label={profileStatusLabels[prof.status]} tone={profileStatusTones[prof.status]} />
                        </View>
                        {admin && (
                          <Action
                            label="Editar"
                            accessibilityLabel={`Editar perfil ${prof.name}`}
                            variant="outline"
                            compact
                            disabled={busy}
                            onPress={() => {
                              setAddingProfileAccountId(undefined);
                              setEditingProfileId(prof.id);
                              setProfileName(prof.name);
                              setProfilePin(prof.pin);
                              setProfileStatus(prof.status);
                            }}
                          />
                        )}
                      </View>
                    )}
                  </View>
                ))}

                {admin &&
                  (addingProfileAccountId === item.id ? (
                    <View style={localStyles.profileRow}>
                      <View style={styles.row}>
                        <Field
                          label="Nombre del nuevo perfil"
                          value={profileName}
                          change={setProfileName}
                          placeholder="Perfil extra"
                        />
                        <Field
                          label="PIN (opcional)"
                          value={profilePin}
                          change={setProfilePin}
                          keyboard="number-pad"
                        />
                      </View>
                      <View style={styles.tabs}>
                        <Action
                          label="Agregar perfil"
                          variant="primary"
                          compact
                          disabled={busy}
                          onPress={() =>
                            void run(async () => {
                              await request(`accounts/${item.id}/profiles`, token, 'POST', {
                                name: profileName,
                                pin: profilePin,
                              });
                              resetProfileForm();
                              await refresh();
                            })
                          }
                        />
                        <Action label="Cancelar" variant="outline" compact onPress={resetProfileForm} />
                      </View>
                    </View>
                  ) : (
                    <Action
                      label="+ Agregar perfil"
                      variant="gold"
                      compact
                      disabled={busy}
                      onPress={() => {
                        setEditingProfileId(undefined);
                        setProfileName(`Perfil ${item.profiles.length + 1}`);
                        setProfilePin('');
                        setAddingProfileAccountId(item.id);
                      }}
                    />
                  ))}
              </View>
            )}
          </Card>
        );
      })}
    </>
  );
}

const localStyles = StyleSheet.create({
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  badgeGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  profilesSection: {
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  profileRow: {
    gap: 8,
    padding: 12,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  profileInfo: {
    gap: 6,
  },
  profileName: {
    color: colors.inkPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});
