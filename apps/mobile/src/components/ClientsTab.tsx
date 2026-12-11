import { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { request } from '../lib/api';
import type { Client } from '../types';
import { Action, Field, styles } from './ui';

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
  }

  function startEdit(item: Client) {
    setEditingId(item.id);
    setName(item.name);
    setPhone(item.phone || (!item.email ? item.contact : ''));
    setEmail(item.email);
    setNotes(item.notes);
  }

  return (
    <>
      {admin && (
        <View style={styles.card}>
          <Text style={styles.title}>{editingId ? 'Editar cliente' : 'Nuevo cliente'}</Text>
          <Field label="Nombre" value={name} change={setName} placeholder="Ej. María López" />
          <View style={styles.row}>
            <Field label="Teléfono / WhatsApp" value={phone} change={setPhone} keyboard="phone-pad" placeholder="5555-1234" />
            <Field label="Correo (opcional)" value={email} change={setEmail} keyboard="email-address" placeholder="correo@ejemplo.com" />
          </View>
          <Field label="Notas (opcional)" value={notes} change={setNotes} placeholder="Referencias o notas del cliente" multiline />
          <View style={styles.tabs}>
            <Action
              label={editingId ? 'Guardar cambios' : 'Guardar cliente'}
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
            {editingId && <Action label="Cancelar edición" subtle disabled={busy} onPress={resetForm} />}
          </View>
        </View>
      )}

      <Field label={`Buscar clientes (${filtered.length})`} value={search} change={setSearch} placeholder="Nombre, teléfono, correo o notas…" />

      {filtered.length === 0 && <Text style={styles.caption}>No hay clientes que coincidan.</Text>}

      {filtered.map((item) => {
        const contactLine = [item.phone, item.email].filter(Boolean).join(' · ') || item.contact;
        return (
          <View key={item.id} style={styles.card}>
            <Text style={styles.title}>{item.name}</Text>
            {!!contactLine && <Text style={styles.caption}>{contactLine}</Text>}
            {!!item.notes && <Text style={styles.muted}>{item.notes}</Text>}
            {admin && (
              <View style={styles.tabs}>
                <Action label="Editar" subtle disabled={busy} onPress={() => startEdit(item)} />
                <Action
                  label="Archivar"
                  danger
                  disabled={busy}
                  onPress={() =>
                    Alert.alert('Archivar cliente', `¿Archivar a ${item.name}? Sus suscripciones históricas se conservan.`, [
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
                    ])
                  }
                />
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}
