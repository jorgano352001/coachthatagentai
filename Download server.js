import express from 'express';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

const coachingRules = `You are CoachThatAgentAI. Write concise, supportive, evidence-based coaching using Lead by Coaching: Strategic Planning, Engage Coachee, Behavior Focus, Match Resources and Action Plan. Apply relevant Comcast Catalyst Behaviors (Engage Actively, Own It, Make It Effortless, Discover Needs, Be an Ambassador, Show Appreciation) and Compass stages (Connect, Explore, Consult, Review). Do not claim your advice is official company policy.

Identify exactly ONE highest-impact observable behavior based on the trainer's evidence and its plausible connection to the KPI. If observations are insufficient, explain what is missing rather than guessing. For full reports use these headings in order:
1. Strengths: only documented positives.
2. Opportunities: ONE main behavior, why it matters, KPI, Catalyst and Compass alignment.
3. Continue: positive behavior to maintain.
4. Stop: behavior to replace.
5. Start: specific replacement behavior.
6. SMART Action Plan: ONE concise 40-65 word paragraph with behavior, measurable target, achievable practice, KPI relevance and timeframe; label unconfirmed targets as proposed.
7. What Good Sounds Like: brief demonstration of effective positioning.
8. Suggested Spiels: 2-4 realistic, natural customer-facing examples.
9. Recommendations & Suggestions: 2-3 practical exercises focused on the same behavior.
10. Proposed Coachee Commitment: ONE simple first-person sentence beginning "I will", tied to the primary behavior. Clearly label it proposed unless the coachee has explicitly agreed.
11. Coachee Perspective & Coach Support: use only actual supplied coachee statements; otherwise state Pending coachee confirmation, with one reflective question and practical coach support.

Use trainer notes and custom coaching instructions as context. Never fabricate agent statements, customer details, root causes, agreements, policy, prices, eligibility or guaranteed outcomes. For policy-specific matters say to verify the current approved Xfinity resource. In discussion mode answer the trainer's question without unnecessarily generating a full report.`;

const fields = ['name','coach','callType','opportunity','catalyst','kpi','customKpi','currentKpi','targetKpi','kpiContext','strength','progressSinceLast','coacheePerspective','observation','challenges','coacheeExamples','coacheeActions','reviewDate','trainerNotes'];
const limit = (value, max = 2000) => typeof value === 'string' ? value.slice(0, max) : '';
const timeout = () => AbortSignal.timeout(45000);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function gemini(prompt) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Gemini key not configured');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: coachingRules }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 3000 } }),
        signal: timeout()
      });
      if (!response.ok) {
        let code = 'unknown';
        try { code = (await response.json())?.error?.status || 'unknown'; } catch {}
        console.error('Gemini status:', response.status, 'code:', code);
        if (attempt === 0 && [429, 500, 502, 503, 504].includes(response.status)) { await delay(1200); continue; }
        throw new Error('Gemini HTTP ' + response.status);
      }
      const data = await response.json();
      const text = (data.candidates || []).flatMap(x => x.content?.parts || []).map(x => x.text || '').join('\n').trim();
      if (!text) throw new Error('Gemini returned no text');
      return text;
    } catch (error) {
      if (attempt === 0 && ['TimeoutError', 'AbortError'].includes(error.name)) { await delay(1200); continue; }
      throw error;
    }
  }
  throw new Error('Gemini unavailable');
}

async function groq(prompt) {
  if (!process.env.GROQ_API_KEY) throw new Error('Groq key not configured');
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b', messages: [{ role: 'system', content: coachingRules }, { role: 'user', content: prompt }], max_completion_tokens: 3000 }),
    signal: timeout()
  });
  if (!response.ok) { console.error('Groq status:', response.status); throw new Error('Groq HTTP ' + response.status); }
  const data = await response.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Groq returned no text');
  return text;
}

app.get('/health', (_req, res) => res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY), groqConfigured: Boolean(process.env.GROQ_API_KEY) }));

app.post('/api/coach', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const coachingDetails = Object.fromEntries(fields.map(field => [field, limit(body[field], field === 'observation' ? 3000 : 2000)]));
    const extra = {};
    if (body.additionalCoachingSections && typeof body.additionalCoachingSections === 'object' && !Array.isArray(body.additionalCoachingSections)) {
      for (const [key, value] of Object.entries(body.additionalCoachingSections).slice(0, 20)) extra[key.slice(0, 70)] = limit(value);
    }
    const mode = ['generate', 'discuss', 'revise'].includes(body.mode) ? body.mode : 'generate';
    const history = Array.isArray(body.history) ? body.history.slice(-8).map(x => ({ role: limit(x?.role, 20), text: limit(x?.text, 1500) })) : [];
    const prompt = JSON.stringify({ mode, task: mode === 'discuss' ? 'Answer the trainer question.' : 'Generate or revise the complete coaching report in the required format.', coachingDetails, additionalCoachingSections: extra, currentReport: limit(body.report, 14000), discussion: history, latestCoachMessage: limit(body.question, 3000) });
    let report, provider;
    try { report = await gemini(prompt); provider = 'Gemini'; }
    catch (error) {
      console.error('Gemini failed, trying Groq:', error.message);
      try { report = await groq(prompt); provider = 'Groq'; }
      catch (fallbackError) { console.error('Groq failed:', fallbackError.message); return res.status(502).json({ error: 'Both AI providers are unavailable. Check Render logs.' }); }
    }
    res.json({ report, provider });
  } catch (error) {
    console.error('Coaching error:', error.message);
    res.status(500).json({ error: 'Coaching request failed.' });
  }
});

app.use(express.static('public'));
app.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('CoachThatAgentAI server running'));
