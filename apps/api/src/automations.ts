export type AutomationBindings = {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

type DueRow = {
  id: string;
  client_name: string;
  client_phone: string;
  service_name: string;
  due_on: string;
  price_cents: number;
};

export function guatemalaDate(offsetDays = 0): string {
  const shifted = new Date(Date.now() - 6 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return shifted.toISOString().slice(0, 10);
}

const formatQ = (cents: number) => 'Q' + (cents / 100).toFixed(2);

export async function runTelegramReminder(
  env: AutomationBindings,
  options: { force?: boolean } = {},
): Promise<{
  configured: boolean;
  sent: boolean;
  overdueCount: number;
  dueSoonCount: number;
  preview: string;
}> {
  const today = guatemalaDate(0);
  const horizon = guatemalaDate(3);

  const query = await env.DB.prepare(
    'SELECT s.id, c.name AS client_name, c.phone AS client_phone, v.name AS service_name, s.due_on, s.price_cents ' +
    'FROM subscriptions s ' +
    'JOIN clients c ON c.id = s.client_id ' +
    'JOIN services v ON v.id = s.service_id ' +
    'WHERE s.cancelled_at IS NULL AND s.due_on <= ? ' +
    'ORDER BY s.due_on, c.name LIMIT 100',
  ).bind(horizon).all<DueRow>();

  const rows = query.results ?? [];
  const overdue = rows.filter((row) => row.due_on < today);
  const dueToday = rows.filter((row) => row.due_on === today);
  const dueSoon = rows.filter((row) => row.due_on > today);

  const lines: string[] = [`Neversion Digital · Resumen ${today}`];
  if (!rows.length) {
    lines.push('Sin suscripciones vencidas ni por vencer en los próximos 3 días.');
  } else {
    if (overdue.length) {
      lines.push('', `Vencidas (${overdue.length}):`);
      for (const r of overdue) {
        lines.push(`- ${r.client_name} · ${r.service_name} (${formatQ(r.price_cents)}) · venció ${r.due_on}`);
      }
    }
    if (dueToday.length) {
      lines.push('', `Vencen hoy (${dueToday.length}):`);
      for (const r of dueToday) {
        lines.push(`- ${r.client_name} · ${r.service_name} (${formatQ(r.price_cents)})`);
      }
    }
    if (dueSoon.length) {
      lines.push('', `Próximos 3 días (${dueSoon.length}):`);
      for (const r of dueSoon) {
        lines.push(`- ${r.client_name} · ${r.service_name} (${formatQ(r.price_cents)}) · vence ${r.due_on}`);
      }
    }
  }

  const preview = lines.join('\n').slice(0, 3900);
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  const configured = Boolean(token && chatId);

  if (!configured || (!options.force && rows.length === 0)) {
    return {
      configured,
      sent: false,
      overdueCount: overdue.length,
      dueSoonCount: dueToday.length + dueSoon.length,
      preview,
    };
  }

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: preview,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`Telegram respondió HTTP ${response.status}.`);
  }

  if (rows.length > 0) {
    const nowSec = Math.floor(Date.now() / 1000);
    const statements = rows.map((row) =>
      env.DB.prepare(
        'INSERT OR IGNORE INTO notification_log (id, subscription_id, stage, sent_at) VALUES (?, ?, ?, ?)',
      ).bind(crypto.randomUUID(), row.id, `${today}:${row.due_on}`, nowSec),
    );
    await env.DB.batch(statements);
  }

  return {
    configured,
    sent: true,
    overdueCount: overdue.length,
    dueSoonCount: dueToday.length + dueSoon.length,
    preview,
  };
}

export type ExtractedReceipt = {
  bank: string;
  reference: string;
  amountCents: number;
  paidOn: string;
  summary: string;
};

export async function analyzeReceiptWithGemini(
  env: AutomationBindings,
  imageBase64: string,
  mimeType: string,
): Promise<ExtractedReceipt> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Configura el secreto GEMINI_API_KEY en el Worker de Cloudflare para analizar imágenes/PDF.');
  }
  const model = env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const prompt =
    'Analiza este comprobante de pago o transferencia bancaria (frecuentemente de bancos de Guatemala como BI, Banrural, BAC, G&T, Promerica, Bantrab, Nexa) ' +
    'y devuelve ÚNICAMENTE un objeto JSON con estas claves exactas: ' +
    '{"bank": "nombre corto del banco en mayúsculas", "reference": "número de autorización, boleta o referencia sin espacios", ' +
    '"amountQuetzales": numero decimal del monto en quetzales, "paidOn": "AAAA-MM-DD o vacío si no aparece", ' +
    '"summary": "resumen corto en español (máx 120 caracteres)"}.';

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini respondió HTTP ${response.status}.`);
  }

  const payload = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('No se pudo extraer información del comprobante.');

  const parsed = JSON.parse(rawText) as {
    bank?: unknown;
    reference?: unknown;
    amountQuetzales?: unknown;
    paidOn?: unknown;
    summary?: unknown;
  };

  const bank = typeof parsed.bank === 'string' ? parsed.bank.trim().toUpperCase().slice(0, 60) : 'DESCONOCIDO';
  const reference = typeof parsed.reference === 'string' ? parsed.reference.trim().replace(/\s+/g, '').slice(0, 80) : '';
  const amountNum = typeof parsed.amountQuetzales === 'number' && Number.isFinite(parsed.amountQuetzales) && parsed.amountQuetzales >= 0
    ? Math.round(parsed.amountQuetzales * 100)
    : 0;
  const paidOn = typeof parsed.paidOn === 'string' && /^20\d\d-\d\d-\d\d$/.test(parsed.paidOn.trim())
    ? parsed.paidOn.trim()
    : '';
  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 200) : '';

  return { bank: bank || 'DESCONOCIDO', reference, amountCents: amountNum, paidOn, summary };
}
