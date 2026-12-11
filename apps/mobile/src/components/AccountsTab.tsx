import { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { money, parseQuetzales, request } from '../lib/api';
import type { Account, Profile, Service } from '../types';
import { Action, Field, styles } from './ui';

const statusLabels: Record<Account['status'], string> = {
  active: 'Activa',
  suspended: 'Suspendida',
  expired: 'Vencida',
};

const profileStatusLabels: Record<Profile['status'], string> = {
  available: 'Libre',
  occupied: 'Ocupado',
  inactive: 'Inactivo',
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

  return (
    <>
      {admin && (
        <View style={styles.card}>
          <Text style={styles.title}>{editingId ? 'Editar cuenta' : 'Nueva cuenta de inventario'}</Text>
          {!editingId && (
            <>
              <Text style={styles.caption}>Servicio</Text>
              <View style={styles.tabs}>
                {services.map((svc) => (
                  <Action
                    key={svc.id}
                    label={svc.name}
                    subtle={svc.id !== serviceId}
                    onPress={() => selectServiceForNew(svc)}
                  />
                ))}
              </View>
              {services.length === 0 && <Text style={styles.muted}>Crea primero un servicio en la pestaña Servicios.</Text>}
            </>
          )}
          <View style={styles.row}>
            <Field label="Correo / usuario" value={email} change={setEmail} keyboard="email-address" placeholder="cuenta@correo.com" />
            <Field label="Contraseña" value={password} change={setPassword} placeholder="clave123" />
          </View>
          <Text style={styles.caption}>Modo de venta</Text>
          <View style={styles.tabs}>
            <Action label="Por perfiles" subtle={saleMode !== 'profile'} onPress={() => setSaleMode('profile')} />
            <Action label="Cuenta completa" subtle={saleMode !== 'full'} onPress={() => setSaleMode('full')} />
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
              <Text style={styles.caption}>Estado de la cuenta</Text>
              <View style={styles.tabs}>
                {(['active', 'suspended', 'expired'] as const).map((st) => (
                  <Action key={st} label={statusLabels[st]} subtle={status !== st} onPress={() => setStatus(st)} />
                ))}
              </View>
            </>
          )}
          <Field label="Notas (opcional)" value={notes} change={setNotes} placeholder="Detalles del proveedor o cuenta" multiline />
          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Crear cuenta y perfiles'}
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
            {editingId && <Action label="Cancelar edición" subtle disabled={busy} onPress={resetAccountForm} />}
          </View>
        </View>
      )}

      {services.length > 0 && (
        <View style={styles.tabs}>
          <Action label="Todos" subtle={filterService !== ''} onPress={() => setFilterService('')} />
          {services.map((svc) => (
            <Action
              key={svc.id}
              label={svc.name}
              subtle={filterService !== svc.id}
              onPress={() => setFilterService(svc.id)}
            />
          ))}
        </View>
      )}

      <Field label={`Buscar cuentas (${filtered.length})`} value={search} change={setSearch} placeholder="Correo, servicio, proveedor…" />

      {filtered.length === 0 && <Text style={styles.caption}>No hay cuentas registradas.</Text>}

      {filtered.map((item) => {
        const activeProfiles = item.profiles.filter((p) => p.status !== 'inactive');
        const freeProfiles = activeProfiles.filter((p) => p.status === 'available').length;
        const expanded = expandedId === item.id;
        return (
          <View key={item.id} style={styles.card}>
            <View style={styles.heading}>
              <Text style={styles.title}>{item.service_name}</Text>
              <Text style={styles.badge}>
                {freeProfiles}/{activeProfiles.length} libres · {statusLabels[item.status]}
              </Text>
            </View>
            <Text style={styles.caption}>{item.email}{item.password ? ` · Clave: ${item.password}` : ''}</Text>
            <Text style={styles.muted}>
              {item.sale_mode === 'full' ? 'Cuenta completa' : 'Por perfiles'}
              {item.plan ? ` · ${item.plan}` : ''}
              {item.cost_cents > 0 ? ` · Costo: ${money(item.cost_cents)}` : ''}
              {item.renewal_date ? ` · Renueva: ${item.renewal_date}` : ''}
              {item.source ? ` · ${item.source}` : ''}
            </Text>
            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}

            <View style={styles.tabs}>
              <Action
                label={expanded ? 'Ocultar perfiles' : `Ver perfiles (${item.profiles.length})`}
                subtle
                onPress={() => {
                  resetProfileForm();
                  setExpandedId(expanded ? undefined : item.id);
                }}
              />
              {admin && (
                <>
                  <Action label="Editar" subtle disabled={busy} onPress={() => startEditAccount(item)} />
                  <Action
                    label="Archivar"
                    danger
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
              <View style={{ gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#27324A' }}>
                {item.profiles.map((prof) => (
                  <View key={prof.id} style={{ gap: 6, padding: 10, backgroundColor: '#0B101D', borderRadius: 10 }}>
                    {editingProfileId === prof.id ? (
                      <>
                        <View style={styles.row}>
                          <Field label="Nombre perfil" value={profileName} change={setProfileName} />
                          <Field label="PIN" value={profilePin} change={setProfilePin} keyboard="number-pad" />
                        </View>
                        <View style={styles.tabs}>
                          {(['available', 'occupied', 'inactive'] as const).map((st) => (
                            <Action
                              key={st}
                              label={profileStatusLabels[st]}
                              subtle={profileStatus !== st}
                              onPress={() => setProfileStatus(st)}
                            />
                          ))}
                        </View>
                        <View style={styles.tabs}>
                          <Action
                            label="Guardar perfil"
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
                          <Action label="Cancelar" subtle onPress={resetProfileForm} />
                        </View>
                      </>
                    ) : (
                      <View style={styles.heading}>
                        <View>
                          <Text style={styles.caption}>
                            {prof.name}{prof.pin ? ` · PIN: ${prof.pin}` : ''}
                          </Text>
                          <Text style={styles.muted}>{profileStatusLabels[prof.status]}</Text>
                        </View>
                        {admin && (
                          <Action
                            label="Editar"
                            subtle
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

                {admin && (
                  addingProfileAccountId === item.id ? (
                    <View style={{ gap: 8, padding: 10, backgroundColor: '#0B101D', borderRadius: 10 }}>
                      <View style={styles.row}>
                        <Field label="Nombre del nuevo perfil" value={profileName} change={setProfileName} placeholder="Perfil extra" />
                        <Field label="PIN (opcional)" value={profilePin} change={setProfilePin} keyboard="number-pad" />
                      </View>
                      <View style={styles.tabs}>
                        <Action
                          label="Agregar perfil"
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
                        <Action label="Cancelar" subtle onPress={resetProfileForm} />
                      </View>
                    </View>
                  ) : (
                    <Action
                      label="+ Agregar perfil"
                      subtle
                      disabled={busy}
                      onPress={() => {
                        setEditingProfileId(undefined);
                        setProfileName(`Perfil ${item.profiles.length + 1}`);
                        setProfilePin('');
                        setAddingProfileAccountId(item.id);
                      }}
                    />
                  )
                )}
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}
