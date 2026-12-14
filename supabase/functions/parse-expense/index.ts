// Supabase Edge Function: parse-expense
// Uses Groq AI (fast text parsing) with automatic model discovery
// Secret: npx supabase secrets set GROQ_API_KEY=gsk_...
// Deploy: npx supabase functions deploy parse-expense --no-verify-jwt

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const groqKey = Deno.env.get('GROQ_API_KEY');
    if (!groqKey) {
      return new Response(
        JSON.stringify({ error: 'GROQ_API_KEY belum diset di Supabase secrets.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { prompt, wallets, trackedItems, categories, today } = await req.json();
    const categoryList = Array.isArray(categories) && categories.length > 0
      ? categories.join(' | ')
      : 'Kebutuhan Anak | Rumah & Minum | Listrik & Tagihan | Makan & Lainnya';

    const systemPrompt = `Kamu adalah asisten pencatat pengeluaran keluarga Indonesia (Family Hub).
Ubah kalimat pengguna menjadi JSON terstruktur untuk transaksi pengeluaran.
ATURAN KETAT:
1. Jika wallet/rekening tidak disebutkan secara eksplisit, isi "walletId": null (JANGAN menebak).
2. PENTING: "amount" pada setiap item WAJIB berupa TOTAL HARGA untuk item tersebut (qty x harga satuan), BUKAN harga satuan! Contoh: "beli 2 galon @16.500" -> qty: 2, amount: 33000.
3. "totalAmount" WAJIB sama dengan jumlah seluruh "amount" di dalam array "items".
4. Cocokkan item penting dengan daftar trackedItems berikut jika relevan: ${JSON.stringify(trackedItems)}.
5. Daftar wallet tersedia: ${JSON.stringify(wallets)}.
6. Tanggal default hari ini jika tidak jelas: ${today}.
7. Kembalikan HANYA JSON valid dengan format:
{
  "date": "YYYY-MM-DD",
  "merchant": "string",
  "category": "Pilih paling cocok dari daftar berikut: ${categoryList}",
  "walletId": "string | null",
  "items": [
    { "name": "string", "amount": number, "trackedKey": "string | null", "qty": number, "unit": "string" }
  ],
  "totalAmount": number
}`;

    const tryGroqModel = async (model: string) => {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = await groqRes.json();
      if (groqRes.ok && data?.choices?.[0]?.message?.content) {
        return { ok: true as const, data: JSON.parse(data.choices[0].message.content), model };
      }
      return {
        ok: false as const,
        error: `${model}: ${data?.error?.message || `HTTP ${groqRes.status}`}`,
      };
    };

    const preferredModels = [
      'llama-3.1-8b-instant',
      'llama-3.3-70b-versatile',
      'openai/gpt-oss-20b',
      'qwen/qwen3-32b',
    ];
    const errors: string[] = [];

    for (const model of preferredModels) {
      const attempt = await tryGroqModel(model);
      if (attempt.ok) {
        return new Response(
          JSON.stringify({ ...attempt.data, provider: `Groq (${attempt.model})` }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      errors.push(attempt.error);
    }

    // Auto-discover model teks yang aktif di API key Groq pengguna
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${groqKey}` },
    });
    if (modelsRes.ok) {
      const modelsJson = await modelsRes.json();
      const availableIds: string[] = (modelsJson?.data ?? [])
        .map((m: { id: string }) => m.id)
        .filter((id: string) => !/whisper|tts|guard|safeguard/i.test(id));

      for (const candidate of availableIds) {
        if (preferredModels.includes(candidate)) continue;
        const retry = await tryGroqModel(candidate);
        if (retry.ok) {
          return new Response(
            JSON.stringify({ ...retry.data, provider: `Groq (${retry.model})` }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        errors.push(retry.error);
      }
      errors.push(`Model aktif: ${availableIds.slice(0, 6).join(', ') || 'kosong'}`);
    }

    return new Response(JSON.stringify({ error: errors[0] || 'Groq gagal' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
