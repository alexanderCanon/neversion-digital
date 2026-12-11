import { useState } from 'react';
import { Text, View } from 'react-native';
import { addDaysToDate, money, parseQuetzales, request, todayDate } from '../lib/api';
import type { Receipt, Subscription } from '../types';
import {
  Action,
  Badge,
  Card,
  Chip,
  CollapsibleFormCard,
  EmptyState,
  Field,
  SectionHeader,
  styles,
} from './ui';

type TelegramResult = {
  configured: boolean;
  sent: boolean;
  overdueCount: number;
  dueSoonCount: number;
  preview: string;
};

export function ToolsTab({
  receipts,
  subscriptions,
  busy,
  token,
  run,
  refreshAll,
}: {
  receipts: Receipt[];
  subscriptions: Subscription[];
  busy: boolean;
  token: string;
  run: (work: () => Promise<void>) => Promise<void>;
  refreshAll: () => Promise<void>;
}) {
  const [receiptFormOpen, setReceiptFormOpen] = useState(true);
  const [bank, setBank] = useState('');
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayDate(0));
  const [summary, setSummary] = useState('');
  const [subId, setSubId] = useState('');
  const [newDueOn, setNewDueOn] = useState('');
  const [telegramResult, setTelegramResult] = useState<TelegramResult>();

  const activeSubs = subscriptions.filter((s) => !s.cancelled_at);

  function chooseSubscription(sub: Subscription) {
    if (subId === sub.id) {
      setSubId('');
      setNewDueOn('');
      return;
    }
    setSubId(sub.id);
    const today = todayDate(0);
    const base = sub.due_on > today ? sub.due_on : today;
    setNewDueOn(addDaysToDate(base, sub.service_duration_days || 30));
    if (!amount) setAmount((sub.price_cents / 100).toFixed(2));
  }

  return (
    <>
      <Card accent="gold" highlight>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>Notificador de Telegram</Text>
          <Badge label="Diario · 8:00 AM" tone="gold" />
        </View>
        <Text style={styles.muted}>
          El Worker ejecuta un recordatorio automático todos los días a las 8:00 AM (hora Guatemala).
          Requiere los secretos TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID en Cloudflare.
        </Text>
        <Action
          label="Enviar resumen a Telegram ahora"
          variant="primary"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const result = await request<TelegramResult>('notifications/test-telegram', token, 'POST');
              setTelegramResult(result);
            })
          }
        />
        {telegramResult && (
          <View style={styles.subPanel}>
            <View style={styles.heading}>
              <Text style={styles.caption}>
                {telegramResult.sent
                  ? 'Enviado a Telegram correctamente.'
                  : telegramResult.configured
                    ? 'Telegram configurado (sin pendientes).'
                    : 'Vista previa local (Telegram sin configurar):'}
              </Text>
              <Badge
                label={telegramResult.sent ? 'Enviado' : 'Vista previa'}
                tone={telegramResult.sent ? 'active' : 'gold'}
              />
            </View>
            <Text style={styles.muted}>
              Vencidas: {telegramResult.overdueCount} · Por vencer: {telegramResult.dueSoonCount}
            </Text>
            <Text style={styles.muted}>{telegramResult.preview}</Text>
          </View>
        )}
      </Card>

      <CollapsibleFormCard
        title="Registrar comprobante"
        subtitle="Control anti-duplicados por banco y referencia"
        open={receiptFormOpen}
        onToggle={() => setReceiptFormOpen((prev) => !prev)}
        openLabel="+ Registrar"
      >
        <Text style={styles.muted}>
          Evita boletas repetidas por banco + referencia. También puedes vincularlo para renovar una suscripción al instante.
        </Text>
        <View style={styles.row}>
          <Field label="Banco" value={bank} change={setBank} placeholder="BI, BANRURAL, BAC…" />
          <Field label="No. boleta / referencia" value={reference} change={setReference} placeholder="123456789" />
        </View>
        <View style={styles.row}>
          <Field label="Monto (Q)" value={amount} change={setAmount} keyboard="decimal-pad" placeholder="35.00" />
          <Field label="Fecha pago (AAAA-MM-DD)" value={paidOn} change={setPaidOn} />
        </View>
        <Field label="Resumen / nota (opcional)" value={summary} change={setSummary} placeholder="Transferencia mensual" />

        {activeSubs.length > 0 && (
          <>
            <Text style={styles.fieldLabel}>Renovar suscripción con este pago (opcional)</Text>
            <View style={styles.tabs}>
              <Chip
                label="Solo registrar"
                selected={subId === ''}
                onPress={() => {
                  setSubId('');
                  setNewDueOn('');
                }}
              />
              {activeSubs.slice(0, 12).map((sub) => (
                <Chip
                  key={sub.id}
                  label={`${sub.client_name} · ${sub.service_name}`}
                  selected={subId === sub.id}
                  tone="gold"
                  onPress={() => chooseSubscription(sub)}
                />
              ))}
            </View>
            {!!subId && (
              <Field label="Nuevo vencimiento (AAAA-MM-DD)" value={newDueOn} change={setNewDueOn} />
            )}
          </>
        )}

        <Action
          label={subId ? 'Guardar comprobante y renovar' : 'Guardar comprobante'}
          variant="primary"
          disabled={busy || !bank.trim() || !reference.trim() || !amount.trim()}
          onPress={() =>
            void run(async () => {
              await request('receipts', token, 'POST', {
                bank,
                reference,
                amountCents: parseQuetzales(amount),
                paidOn,
                summary,
                subscriptionId: subId || undefined,
                newDueOn: subId ? newDueOn : undefined,
              });
              setBank('');
              setReference('');
              setAmount('');
              setSummary('');
              setSubId('');
              setNewDueOn('');
              await refreshAll();
            })
          }
        />
      </CollapsibleFormCard>

      <SectionHeader
        title="Últimos comprobantes"
        subtitle={`${receipts.length} ${receipts.length === 1 ? 'registro' : 'registros'}`}
      />

      {receipts.length === 0 && (
        <EmptyState
          title="Todavía no hay comprobantes registrados"
          description="Registra una boleta bancaria arriba para llevar el control anti-duplicados."
        />
      )}

      {receipts.map((item) => (
        <Card key={item.id} accent="blue">
          <View style={styles.heading}>
            <Text style={styles.title}>{item.bank} #{item.reference}</Text>
            <Badge label={money(item.amount_cents)} tone="gold" showDot={false} />
          </View>
          <Text style={styles.caption}>
            Fecha: {item.paid_on}
            {item.client_name ? ` · ${item.client_name} (${item.service_name})` : ''}
          </Text>
          {!!item.summary && <Text style={styles.muted}>{item.summary}</Text>}
        </Card>
      ))}
    </>
  );
}
