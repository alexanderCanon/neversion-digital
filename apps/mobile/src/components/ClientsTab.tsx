import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { request } from '../lib/api';
import type { Client } from '../types';
import { colors } from './theme';
import {
  Action,
  Card,
  CollapsibleFormCard,
  EmptyState,
  Field,
  SectionHeader,
  styles,
} from './ui';

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function ClientsTab({
  clients,
  admin,
  busy,
  token,
  run,
  refresh,
}: {
  clients: Client[];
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
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return clients;
    return clients.filter((item) =>
      [item.name, item.phone, item.email, item.contact, item.notes]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [clients, search]);

  function resetForm() {
    setEditingId(undefined);
    setName('');
    setPhone('');
    setEmail('');
    setNotes('');
    setFormOpen(false);
  }

  function startEdit(item: Client) {
    setEditingId(item.id);
    setName(item.name);
    setPhone(item.phone || (!item.email ? item.contact : ''));
    setEmail(item.email);
    setNotes(item.notes);
    setFormOpen(true);
  }

  const isFormVisible = formOpen || !!editingId;

  return (
    <>
      {admin && (
        <CollapsibleFormCard
          title={editingId ? 'Editar cliente' : 'Nuevo cliente'}
          subtitle={editingId ? 'Actualiza los datos de contacto' : 'Agrega un cliente a tu directorio'}
          open={isFormVisible}
          onToggle={() => {
            if (isFormVisible) resetForm();
            else setFormOpen(true);
          }}
          openLabel="+ Nuevo cliente"
          closeLabel={editingId ? 'Cancelar' : 'Cerrar'}
        >
          <Field label="Nombre" value={name} change={setName} autoComplete="name" placeholder="Ej. María López" />
          <View style={styles.row}>
            <Field
              label="Teléfono / WhatsApp"
              value={phone}
              change={setPhone}
              keyboard="phone-pad"
              autoComplete="tel"
              placeholder="5555-1234"
            />
            <Field
              label="Correo (opcional)"
              value={email}
              change={setEmail}
              keyboard="email-address"
              autoComplete="email"
              placeholder="correo@ejemplo.com"
            />
          </View>
          <Field
            label="Notas (opcional)"
            value={notes}
            change={setNotes}
            placeholder="Referencias o notas del cliente"
            multiline
          />
          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Guardar cliente'}
              variant="primary"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const payload = { name, phone, email, notes };
                  if (editingId) {
                    await request('clients/' + editingId, token, 'PATCH', payload);
                  } else {
                    await request('clients', token, 'POST', payload);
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
        title="Directorio de clientes"
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'cliente' : 'clientes'}`}
      />

      <Field
        label="Buscar clientes"
        value={search}
        change={setSearch}
        placeholder="Nombre, teléfono, correo o notas…"
      />

      {filtered.length === 0 && (
        <EmptyState
          title="No hay clientes que coincidan"
          description="Prueba con otro término de búsqueda o agrega un cliente nuevo."
        />
      )}

      {filtered.map((item) => {
        const contactLine = [item.phone, item.email].filter(Boolean).join(' · ') || item.contact;
        return (
          <Card key={item.id} accent="blue">
            <View style={localStyles.clientHeader}>
              <View style={localStyles.avatar}>
                <Text style={localStyles.avatarText}>{getInitials(item.name)}</Text>
              </View>
              <View style={localStyles.clientInfo}>
                <Text style={styles.title}>{item.name}</Text>
                {!!contactLine && <Text style={styles.caption}>{contactLine}</Text>}
              </View>
            </View>
            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}
            {admin && (
              <View style={styles.tabs}>
                <Action
                  label="Editar"
                  accessibilityLabel={`Editar cliente ${item.name}`}
                  variant="outline"
                  compact
                  disabled={busy}
                  onPress={() => startEdit(item)}
                />
                <Action
                  label="Archivar"
                  accessibilityLabel={`Archivar cliente ${item.name}`}
                  variant="danger"
                  compact
                  disabled={busy}
                  onPress={() =>
                    Alert.alert(
                      'Archivar cliente',
                      `¿Archivar a ${item.name}? Sus suscripciones históricas se conservan.`,
                      [
                        { text: 'Volver', style: 'cancel' },
                        {
                          text: 'Archivar',
                          style: 'destructive',
                          onPress: () =>
                            void run(async () => {
                              await request('clients/' + item.id, token, 'DELETE');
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
        );
      })}
    </>
  );
}

const localStyles = StyleSheet.create({
  clientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.navy900,
    borderWidth: 1.5,
    borderColor: colors.gold400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.gold400,
    fontSize: 14,
    fontWeight: '800',
  },
  clientInfo: {
    flex: 1,
    gap: 2,
  },
});
