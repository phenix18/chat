import { NextResponse } from 'next/server';
import { requireApprovedUser } from '@/lib/guard';

export const runtime = 'nodejs';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image-preview:generateContent';
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [1000, 2000, 4000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request) {
  const { error } = await requireApprovedUser();
  if (error) return error;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'no_api_key' }, { status: 501 });
  }

  const body = await request.json().catch(() => null);
  const promptText = body?.promptText;
  const imageBase64 = body?.imageBase64;
  const mimeType = body?.mimeType || 'image/png';

  if (!promptText || !imageBase64) {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const payload = {
    contents: [
      {
        parts: [{ text: promptText }, { inlineData: { mimeType, data: imageBase64 } }],
      },
    ],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  };

  let lastError = null;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(`${GEMINI_ENDPOINT}?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const result = await res.json();
        const part = result.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
        if (part?.inlineData) {
          return NextResponse.json({
            imageBase64: part.inlineData.data,
            mimeType: part.inlineData.mimeType || 'image/png',
          });
        }
        return NextResponse.json({ error: 'Aucune image renvoyée par le modèle.' }, { status: 502 });
      }
      lastError = `Gemini a répondu avec le statut ${res.status}.`;
    } catch (err) {
      lastError = err.message;
    }
    if (attempt < MAX_RETRIES - 1) await sleep(RETRY_DELAYS_MS[attempt]);
  }

  return NextResponse.json({ error: lastError || 'Erreur de connexion au service de génération.' }, { status: 502 });
}
