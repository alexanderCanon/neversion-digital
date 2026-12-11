import { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { money, parseQuetzales, request } from '../lib/api';
import type { Service } from '../types';
import { Action, Field, styles } from './ui';

export function ServicesTab({
  services,
  admin,
  busy,
  token,
  run,
  refresh,
}: {
  services: Service[];
  admin: boolean;
  busy: boolean;
  token: string;
  run: (work: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [priceProfile, setPriceProfile] = useState('');
  const [priceFull, setPriceFull] = useState('');
  const [maxProfiles, setMaxProfiles] = useState('5');
  const [durationDays, setDurationDays] = useState('30');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return services;
    return services.filter((item) =>
      [item.name, item.category].join(' ').toLowerCase().includes(query),
    );
  }, [services, search]);

  function resetForm() {
    setEditingId(undefined);
    setName('');
    setCategory('');
    setPriceProfile('');
    setPriceFull('');
    setMaxProfiles('5');
    setDurationDays('30');
  }

  function startEdit(item: Service) {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setPriceProfile((item.price_cents / 100).toFixed(2));
    setPriceFull(item.price_full_cents !== null ? (item.price_full_cents / 100).toFixed(2) : '');
    setMaxProfiles(String(item.max_profiles));
    setDurationDays(String(item.duration_days));
  }

  return (
    <>
      {admin && (
        <View style={styles.card}>
          <Text style={styles.title}>{editingId ? 'Editar servicio' : 'Nuevo servicio'}</Text>
          <View style={styles.row}>
            <Field label="Nombre" value={name} change={setName} placeholder="Ej. Netflix 4K" />
            <Field label="Categoría (opcional)" value={category} change={setCategory} placeholder="Streaming, Música, IA…" />
          </View>
          <View style={styles.row}>
            <Field label="Precio perfil (Q)" value={priceProfile} change={setPriceProfile} keyboard="decimal-pad" placeholder="35.00" />
            <Field label="Precio cuenta completa (Q, opcional)" value={priceFull} change={setPriceFull} keyboard="decimal-pad" placeholder="140.00" />
          </View>
          <View style={styles.row}>
            <Field label="Máx. perfiles" value={maxProfiles} change={setMaxProfiles} keyboard="number-pad" placeholder="5" />
            <Field label="Duración (días)" value={durationDays} change={setDurationDays} keyboard="number-pad" placeholder="30" />
          </View>
          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Guardar servicio'}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const priceCents = parseQuetzales(priceProfile);
                  const priceFullCents = priceFull.trim() ? parseQuetzales(priceFull) : null;
                  const payload = {
                    name,
                    category,
                    priceCents,
                    priceFullCents,
                    maxProfiles: Number(maxProfiles),
                    durationDays: Number(durationDays),
                  };
                  if (editingId) {
                    await request('services/' + editingId, token, 'PATCH', payload);
                  } else {
                    await request('services', token, 'POST', payload);
                  }
                  resetForm();
                  await refresh();
                })
              }
            />
            {editingId && <Action label="Cancelar edición" subtle disabled={busy} onPress={resetForm} />}
          </View>
        </View>
      )}

      <Field label={`Buscar servicios (${filtered.length})`} value={search} change={setSearch} placeholder="Nombre o categoría…" />

      {filtered.length === 0 && <Text style={styles.caption}>No hay servicios que coincidan.</Text>}

      {filtered.map((item) => (
        <View key={item.id} style={styles.card}>
          <View style={styles.heading}>
            <Text style={styles.title}>{item.name}</Text>
            {!!item.category && <Text style={styles.badge}>{item.category}</Text>}
          </View>
          <Text style={styles.caption}>
            Perfil: {money(item.price_cents)}
            {item.price_full_cents !== null ? ` · Completa: ${money(item.price_full_cents)}` : ''}
          </Text>
          <Text style={styles.muted}>
            {item.max_profiles} {item.max_profiles === 1 ? 'perfil' : 'perfiles'} · {item.duration_days} días
          </Text>
          {admin && (
            <View style={styles.tabs}>
              <Action label="Editar" subtle disabled={busy} onPress={() => startEdit(item)} />
              <Action
                label="Archivar"
                danger
                disabled={busy}
                onPress={() =>
                  Alert.alert('Archivar servicio', `¿Archivar ${item.name}? Las suscripciones existentes se conservan.`, [
                    { text: 'Volver', style: 'cancel' },
                    {
                      text: 'Archivar',
                      style: 'destructive',
                      onPress: () =>
                        void run(async () => {
                          await request('services/' + item.id, token, 'DELETE');
                          if (editingId === item.id) resetForm();
                          await refresh();
                        }),
                    },
                  ])
                }
              />
            </View>
          )}
        </View>
      ))}
    </>
  );
}
