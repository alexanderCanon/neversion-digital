import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { money, parseQuetzales, request } from '../lib/api';
import type { Service } from '../types';
import { colors } from './theme';
import {
  Action,
  Badge,
  Card,
  CollapsibleFormCard,
  EmptyState,
  Field,
  SectionHeader,
  styles,
} from './ui';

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
  const [formOpen, setFormOpen] = useState(false);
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
    setFormOpen(false);
  }

  function startEdit(item: Service) {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setPriceProfile((item.price_cents / 100).toFixed(2));
    setPriceFull(item.price_full_cents !== null ? (item.price_full_cents / 100).toFixed(2) : '');
    setMaxProfiles(String(item.max_profiles));
    setDurationDays(String(item.duration_days));
    setFormOpen(true);
  }

  const isFormVisible = formOpen || !!editingId;

  return (
    <>
      {admin && (
        <CollapsibleFormCard
          title={editingId ? 'Editar servicio' : 'Nuevo servicio'}
          subtitle={editingId ? 'Ajusta tarifas, duración o perfiles' : 'Define precios por perfil o cuenta completa'}
          open={isFormVisible}
          onToggle={() => {
            if (isFormVisible) resetForm();
            else setFormOpen(true);
          }}
          openLabel="+ Nuevo servicio"
          closeLabel={editingId ? 'Cancelar' : 'Cerrar'}
        >
          <View style={styles.row}>
            <Field label="Nombre" value={name} change={setName} placeholder="Ej. Netflix 4K" />
            <Field label="Categoría (opcional)" value={category} change={setCategory} placeholder="Streaming, Música, IA…" />
          </View>
          <View style={styles.row}>
            <Field
              label="Precio perfil (Q)"
              value={priceProfile}
              change={setPriceProfile}
              keyboard="decimal-pad"
              placeholder="35.00"
            />
            <Field
              label="Precio cuenta completa (Q)"
              value={priceFull}
              change={setPriceFull}
              keyboard="decimal-pad"
              placeholder="140.00"
            />
          </View>
          <View style={styles.row}>
            <Field label="Máx. perfiles" value={maxProfiles} change={setMaxProfiles} keyboard="number-pad" placeholder="5" />
            <Field label="Duración (días)" value={durationDays} change={setDurationDays} keyboard="number-pad" placeholder="30" />
          </View>
          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Guardar servicio'}
              variant="primary"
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
            {editingId && <Action label="Cancelar edición" variant="outline" disabled={busy} onPress={resetForm} />}
          </View>
        </CollapsibleFormCard>
      )}

      <SectionHeader
        title="Catálogo de servicios"
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'servicio' : 'servicios'}`}
      />

      <Field
        label="Buscar servicios"
        value={search}
        change={setSearch}
        placeholder="Nombre o categoría…"
      />

      {filtered.length === 0 && (
        <EmptyState
          title="No hay servicios que coincidan"
          description="Agrega servicios a tu catálogo para comenzar a vender suscripciones."
        />
      )}

      {filtered.map((item) => (
        <Card key={item.id} accent="gold">
          <View style={styles.heading}>
            <Text style={styles.title}>{item.name}</Text>
            {!!item.category && <Badge label={item.category} tone="gold" showDot={false} />}
          </View>

          <View style={localStyles.pricingRow}>
            <View style={localStyles.priceBox}>
              <Text style={localStyles.priceLabel}>Perfil</Text>
              <Text style={styles.priceText}>{money(item.price_cents)}</Text>
            </View>
            {item.price_full_cents !== null && (
              <View style={localStyles.priceBox}>
                <Text style={localStyles.priceLabel}>Cuenta completa</Text>
                <Text style={styles.priceText}>{money(item.price_full_cents)}</Text>
              </View>
            )}
          </View>

          <Text style={styles.muted}>
            {item.max_profiles} {item.max_profiles === 1 ? 'perfil' : 'perfiles'} · Ciclo de {item.duration_days} días
          </Text>

          {admin && (
            <View style={styles.tabs}>
              <Action
                label="Editar"
                accessibilityLabel={`Editar servicio ${item.name}`}
                variant="outline"
                compact
                disabled={busy}
                onPress={() => startEdit(item)}
              />
              <Action
                label="Archivar"
                accessibilityLabel={`Archivar servicio ${item.name}`}
                variant="danger"
                compact
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    'Archivar servicio',
                    `¿Archivar ${item.name}? Las suscripciones existentes se conservan.`,
                    [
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
                    ],
                  )
                }
              />
            </View>
          )}
        </Card>
      ))}
    </>
  );
}

const localStyles = StyleSheet.create({
  pricingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  priceBox: {
    flex: 1,
    minWidth: 120,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  priceLabel: {
    color: colors.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
