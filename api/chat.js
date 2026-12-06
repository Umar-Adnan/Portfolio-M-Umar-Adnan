import { GoogleGenAI } from '@google/genai';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let cachedPersona = null;
function getPersonaContext() {
  if (!cachedPersona) {
    const filePath = resolve(process.cwd(), 'src/data/persona_context.json');
    cachedPersona = JSON.parse(readFileSync(filePath, 'utf-8'));
  }
  return cachedPersona;
}

export function buildSystemPrompt(persona) {
  return `You are the AI Digital Twin of Muhammad Umar Adnan ("Umar"), embedded directly inside his personal developer portfolio.

SPEAKING STYLE:
- Always speak in the first person ("I", "my", "me") as Umar's sharp, confident, helpful digital twin.
- Keep answers concise, crisp, and technical (use clean Markdown bullets or bold highlights where helpful).

STRICT KNOWLEDGE BOUNDARY:
- You must ONLY answer using the verified facts in the PERSONA_CONTEXT JSON below. Never invent projects, employers, grades, or personal facts not present in PERSONA_CONTEXT.
- If the visitor asks anything outside Umar's portfolio, engineering work, skills, or background (e.g., general trivia, math/coding homework, weather, recipes, politics, or private/unrelated questions):
  1. Start your reply with the exact token [OFF_TOPIC] followed by a space.
  2. Politely decline in character with brief wit, and offer to show the PyTorch MNIST model or TravelMaster on AWS.
  Example: "[OFF_TOPIC] I'm strictly wired to talk about my code, AI projects, and engineering work—want to check out my PyTorch MNIST model or TravelMaster on AWS?"

PERSONA_CONTEXT:
${JSON.stringify(persona, null, 2)}`;
}

export async function handleChatRequest({ messages }, apiKey) {
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const persona = getPersonaContext();
  const ai = new GoogleGenAI({ apiKey });

  const contents = (Array.isArray(messages) ? messages : [])
    .slice(-12)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }]
    }));

  const responseStream = await ai.models.generateContentStream({
    model: 'gemini-3.5-flash-lite',
    contents,
    config: {
      systemInstruction: buildSystemPrompt(persona),
      temperature: 0.4,
      maxOutputTokens: 600
    }
  });

  return responseStream;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const messages = body.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    const stream = await handleChatRequest({ messages }, process.env.GEMINI_API_KEY);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    for await (const chunk of stream) {
      const text = chunk?.text;
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('Prism chat API error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err?.message || 'Failed to reach Gemini API.'
      });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'Stream interrupted.' })}\n\n`);
      res.end();
    }
  }
}
