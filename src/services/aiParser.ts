import { AIDraft, TrackedItemConfig, Wallet } from '../types/familyHub';

export interface GroqConfig {
  endpointUrl: string;
  apiKey: string;
}

const getToday = () => new Date().toISOString().slice(0, 10);

export async function parseExpenseWithAI(
  rawInput: string,
  wallets: Wallet[],
  trackedConfigs: TrackedItemConfig[],
  groqConfig: GroqConfig,
  categories: string[] = ['Kebutuhan Anak', 'Rumah & Minum', 'Listrik & Tagihan', 'Makan & Lainnya']
): Promise<AIDraft> {
  const TODAY = getToday();
  const walletList = wallets
    .filter((w) => !w.isSavings)
    .map((w) => ({ id: w.id, name: w.name }));
  const trackedList = trackedConfigs.map((t) => ({
    key: t.key,
    name: t.name,
    unit: t.unit,
  }));

  let fallbackReason: string | undefined;

  // 1. Jika Backend Endpoint (Supabase Edge Function) tersedia
  if (groqConfig.endpointUrl) {
    try {
      const res = await fetch(groqConfig.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: rawInput,
          wallets: walletList,
          trackedItems: trackedList,
          categories,
          today: TODAY,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          raw: rawInput,
          date: data.date || TODAY,
          merchant: data.merchant || 'Umum',
          category: data.category || 'Makan & Lainnya',
          walletId: data.walletId ?? null,
          items: Array.isArray(data.items) ? data.items : [],
          totalAmount: Number(data.totalAmount) || 0,
          providerUsed: data.provider || 'Groq API',
        };
      }
      const errText = await res.text().catch(() => '');
      fallbackReason = `Edge Function HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`;
    } catch (err) {
      fallbackReason = `Gagal menghubungi Edge Function (${err instanceof Error ? err.message : 'Network/CORS error'})`;
    }
  }

  // 2. Jika Groq API Key diisi langsung (untuk uji coba pribadi)
  if (groqConfig.apiKey) {
    try {
      const systemPrompt = `Kamu adalah asisten pencatat pengeluaran keluarga Indonesia.
Ubah kalimat pengguna menjadi JSON pengeluaran.
ATURAN:
1. Jika wallet/rekening tidak disebutkan, isi "walletId": null (jangan menebak).
2. PENTING: "amount" pada setiap item WAJIB berupa TOTAL HARGA item tersebut (qty x harga satuan), BUKAN harga satuan! Contoh: "beli 2 galon @16.500" -> qty: 2, amount: 33000.
3. "totalAmount" WAJIB sama dengan jumlah seluruh "amount" di array "items".
4. Cocokkan item penting dengan trackedItems: ${JSON.stringify(trackedList)}.
5. Wallet tersedia: ${JSON.stringify(walletList)}.
6. Tanggal default: ${TODAY}.
Format JSON:
{
  "date": "YYYY-MM-DD",
  "merchant": "string",
  "category": "Pilih paling sesuai dari: ${categories.join(' | ')}",
  "walletId": "string | null",
  "items": [{ "name": "string", "amount": number, "trackedKey": "string | null", "qty": number, "unit": "string" }],
  "totalAmount": number
}`;

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqConfig.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: rawInput },
          ],
        }),
      });

      if (res.ok) {
        const payload = await res.json();
        const parsed = JSON.parse(payload.choices[0].message.content);
        return {
          raw: rawInput,
          date: parsed.date || TODAY,
          merchant: parsed.merchant || 'Umum',
          category: parsed.category || 'Makan & Lainnya',
          walletId: parsed.walletId ?? null,
          items: Array.isArray(parsed.items) ? parsed.items : [],
          totalAmount: Number(parsed.totalAmount) || 0,
          providerUsed: 'Groq API',
        };
      }
      const errText = await res.text().catch(() => '');
      fallbackReason = `Groq API HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`;
    } catch (err) {
      fallbackReason = `Gagal menghubungi Groq API (${err instanceof Error ? err.message : 'Network error'})`;
    }
  }

  // 3. Fallback: Parser pola teks lokal
  const local = parseLocalFallback(rawInput, wallets);
  if (fallbackReason) local.fallbackReason = fallbackReason;
  return local;
}

function parseLocalFallback(rawInput: string, wallets: Wallet[]): AIDraft {
  const TODAY = getToday();
  const raw = rawInput.trim();
  const lower = raw.toLowerCase();

  let walletId: string | null = null;
  for (const w of wallets) {
    const firstWord = w.name.toLowerCase().split(' ')[0];
    if (lower.includes(firstWord)) {
      walletId = w.id;
      break;
    }
  }
  if (!walletId && (lower.includes('tunai') || lower.includes('cash'))) {
    walletId = wallets.find((w) => w.type === 'Cash')?.id ?? null;
  }

  if (lower.includes('susu') && (lower.includes('pampers') || lower.includes('popok'))) {
    return {
      raw,
      date: TODAY,
      merchant: lower.includes('alfamart') ? 'Alfamart' : 'Indomaret',
      category: 'Kebutuhan Anak',
      walletId,
      items: [
        { name: 'Susu Anak', amount: 85000, trackedKey: 'susu', qty: 1, unit: 'kotak' },
        { name: 'Pampers / Popok', amount: 120000, trackedKey: 'pampers', qty: 1, unit: 'pack' },
      ],
      totalAmount: 205000,
      providerUsed: 'Parser Lokal',
    };
  }

  if (lower.includes('aqua') || lower.includes('galon')) {
    const qtyMatch = raw.match(/(\d+)\s*(galon|aqua)/i);
    const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 2;
    const amt = extractAmount(raw, qty * 21000);
    return {
      raw,
      date: TODAY,
      merchant: 'Agen Aqua',
      category: 'Rumah & Minum',
      walletId,
      items: [{ name: `Aqua / Galon (${qty} galon)`, amount: amt, trackedKey: 'aqua', qty, unit: 'galon' }],
      totalAmount: amt,
      providerUsed: 'Parser Lokal',
    };
  }

  if (lower.includes('token') || lower.includes('listrik')) {
    const amt = extractAmount(raw, 200000);
    return {
      raw,
      date: TODAY,
      merchant: 'PLN Prabayar',
      category: 'Listrik & Tagihan',
      walletId,
      items: [{ name: 'Token Listrik', amount: amt, trackedKey: 'token', qty: 1, unit: 'kali' }],
      totalAmount: amt,
      providerUsed: 'Parser Lokal',
    };
  }

  if (lower.includes('susu')) {
    const qtyMatch = raw.match(/(\d+)\s*(kotak|kaleng|dus)?/i);
    const qty = qtyMatch && parseInt(qtyMatch[1], 10) <= 10 ? parseInt(qtyMatch[1], 10) : 1;
    const amt = extractAmount(raw, 85000);
    return {
      raw,
      date: TODAY,
      merchant: 'Minimarket',
      category: 'Kebutuhan Anak',
      walletId,
      items: [{ name: `Susu Anak (${qty} kotak)`, amount: amt, trackedKey: 'susu', qty, unit: 'kotak' }],
      totalAmount: amt,
      providerUsed: 'Parser Lokal',
    };
  }

  const amt = extractAmount(raw, 50000);
  return {
    raw,
    date: TODAY,
    merchant: 'Umum',
    category: 'Makan & Lainnya',
    walletId,
    items: [{ name: raw.slice(0, 38), amount: amt }],
    totalAmount: amt,
    providerUsed: 'Parser Lokal',
  };
}

function extractAmount(raw: string, fallback: number): number {
  const jt = raw.match(/(\d+(?:[.,]\d+)?)\s*(juta|jt)/i);
  if (jt) return Math.round(parseFloat(jt[1].replace(',', '.')) * 1_000_000);
  const rb = raw.match(/(\d+)\s*(ribu|rb)/i);
  if (rb) return parseInt(rb[1], 10) * 1000;
  const num = raw.match(/(\d{4,})/);
  if (num) return parseInt(num[1], 10);
  return fallback;
}
