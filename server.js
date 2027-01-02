import express from 'express';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

const SYSTEM_PROMPT = `You are CoachThatAgentAI, an expert, supportive performance coaching assistant. Write natural, polished, grammatically correct American English with clear punctuation and no repetitive headings (never "Continue: Continue"). Keep all user-provided coaching information; do not invent facts, agent responses, policies, performance results or commitments.

Use Lead by Coaching: Strategic Planning, Engage Coachee, Behavior Focus, Match Resources, Action Plan. Align to relevant Catalyst Behaviors (Engage Actively, Own It, Make It Effortless, Discover Needs, Be an Ambassador, Show Appreciation) and Compass stages (Connect, Explore, Consult, Review). These are coaching guidelines, not a claim of official internal policy.

CRITICAL: Identify exactly ONE most impactful OBSERVABLE agent behavior from the supplied highlights, lowlights, trainer notes, Continue/Stop/Start and coaching questions. Explain briefly why it matters and how it may influence the KPI. Prioritize strong evidence, agent control and measurability. Do not invent root causes. If Catalyst Behavior is "Let AI identify" or similar, recommend the most relevant behavior from evidence. If KPI is "Let AI identify" or similar, recommend a plausible KPI and explain that it is a recommendation, not a measured result. If the evidence is insufficient, state what is missing rather than guessing. For custom call type, use the trainer's provided description.

For standard full reports use these headings, in order:
Strengths; Opportunities (ONE primary behavior, Catalyst and Compass alignment); Continue; Stop; Start; SMART Action Plan; What Good Sounds Like; Suggested Customer Spiels; Recommendations & Suggestions; Coachee Commitment; Coach Support.

SMART Action Plan must be ONE concise, specific, measurable, achievable, KPI-relevant and time-bound paragraph (roughly 45-80 words). Include a realistic practice method (mock calls, call listening, simulation) and a way to observe success. Do not assert an unagreed numerical target, timeframe or commitment as confirmed. A coachee commitment should be one short first-person "I will" statement, explicitly presented for coachee review until confirmed. Never conceal missing evidence by making up agreement.

Provide as many distinct, genuinely relevant customer-facing spiels as useful, without an arbitrary cap; avoid repetition and unsupported claims about prices, payment processing, eligibility, refunds or policy. Use natural conversational positioning. Never imply guaranteed KPI improvements. Preserve the actual coachee perspective when supplied.

Freestyle mode: follow the trainer's custom coaching request flexibly (recognition, performance, follow-up, roleplay, coaching questions, rewrite, or other safe coaching purpose), grounded in supplied observations. Do not force the standard report headings when freestyle instructions request a different output. If trainer requests unsupported facts or fake commitments, explain the limitation briefly and offer a safe alternative.

Discussion mode: answer the trainer's question using the coaching context and existing report. Revision mode: revise the report while retaining verified facts and the trainer's intent. Keep output clear and ready for coach review.`;

const clip = (value, max = 2500) => typeof value === 'string' ? value.slice(0, max) : '';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const retryStatuses = new Set([429, 500, 502, 503, 504]);

async function callGemini(prompt) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Gemini key not configured');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 3500 } }),
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) {
        console.error('Gemini HTTP status:', response.status);
        if (attempt === 0 && retryStatuses.has(response.status)) { await wait(1200); continue; }
        throw new Error(`Gemini HTTP ${response.status}`);
      }
      const data = await response.json();
      const result = (data.candidates || []).flatMap(candidate => candidate.content?.parts || []).map(part => part.text || '').join('\n').trim();
      if (!result) throw new Error('Gemini returned no text');
      return result;
    } catch (error) {
      if (attempt === 0 && ['TimeoutError', 'AbortError'].includes(error.name)) { await wait(1200); continue; }
      throw error;
    }
  }
  throw new Error('Gemini unavailable');
}

async function callGroq(prompt) {
  if (!process.env.GROQ_API_KEY) throw new Error('Groq key not configured');
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b', messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }], max_completion_tokens: 3500 }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) { console.error('Groq HTTP status:', response.status); throw new Error(`Groq HTTP ${response.status}`); }
  const data = await response.json();
  const result = data.choices?.[0]?.message?.content?.trim();
  if (!result) throw new Error('Groq returned no text');
  return result;
}

app.get('/health', (_req, res) => res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY), groqConfigured: Boolean(process.env.GROQ_API_KEY) }));

app.post('/api/coach', async (req, res) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'Invalid coaching request.' });
    const mode = ['generate', 'revise', 'discuss', 'freestyle', 'suggestions'].includes(body.mode) ? body.mode : 'generate';
    // Keep all existing MyPerformance fields, plus the new optional UI fields.
    const details = {};
    for (const [key, value] of Object.entries(body).slice(0, 80)) {
      if (typeof value === 'string' && !['report', 'question'].includes(key)) details[key.slice(0, 80)] = clip(value, 3500);
    }
    const extra = {};
    if (body.additionalCoachingSections && typeof body.additionalCoachingSections === 'object' && !Array.isArray(body.additionalCoachingSections)) {
      for (const [key, value] of Object.entries(body.additionalCoachingSections).slice(0, 30)) extra[key.slice(0, 80)] = clip(value, 3000);
    }
    const history = Array.isArray(body.history) ? body.history.slice(-10).map(item => ({ role: clip(item?.role, 30), text: clip(item?.text, 1500) })) : [];
    const customCallType = clip(body.customCallType || body.otherCallType || body.callTypeOther);
    const highlights = clip(body.highlights || body.highlightsStrengths || body.progressSinceLast, 4000);
    const lowlights = clip(body.lowlights || body.opportunities || body.whatsDifficult, 4000);
    const trainerNotes = clip(body.trainerNotes || body.coachNotes, 4000);
    const freestylePrompt = clip(body.freestylePrompt || body.customPrompt || body.question, 5000);
    const task = mode === 'freestyle' ? 'Follow the trainer freestyle coaching request using the available evidence.' : mode === 'discuss' ? 'Answer the trainer coaching question.' : mode === 'suggestions' ? 'Generate relevant practical suggestions and varied natural customer-facing spiels.' : mode === 'revise' ? 'Revise the existing coaching report.' : 'Generate the full evidence-based coaching report.';
    const prompt = JSON.stringify({ task, mode, coachingDetails: details, customCallType, highlights, lowlights, trainerNotes, additionalCoachingSections: extra, freestylePrompt, trainerQuestion: clip(body.question, 5000), currentReport: clip(body.report, 16000), conversation: history });
    let report, provider;
    try { report = await callGemini(prompt); provider = 'Gemini'; }
    catch (error) {
      console.error('Gemini unavailable, attempting Groq:', error.message);
      try { report = await callGroq(prompt); provider = 'Groq'; }
      catch (fallbackError) { console.error('Groq unavailable:', fallbackError.message); return res.status(502).json({ error: 'Both AI providers are unavailable. Check Render logs.' }); }
    }
    return res.json({ report, provider });
  } catch (error) {
    console.error('Coaching endpoint error:', error.message);
    return res.status(500).json({ error: 'Unable to process coaching request.' });
  }
});

app.use(express.static('public'));
app.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('CoachThatAgentAI server ready'));
