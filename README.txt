CoachThatAgentAI Professional Interface Upgrade

This is a NEW standalone draft based on your described features, not a patch against your latest GitHub code. Back up your working repository before replacing files.

FILES TO UPLOAD:
- server.js -> repository root
- package.json -> repository root (compare with your existing dependencies first)
- public/index.html -> public/index.html

RENDER:
Build command: npm install
Start command: npm start
Environment: GEMINI_API_KEY, GEMINI_MODEL, GROQ_API_KEY, GROQ_MODEL (keep keys private).

WHAT CHANGED:
- Professional navy/blue responsive design, separate page-style navigation
- Overview, Continue/Stop/Start, Suggestions, Coaching Report
- Coaching Suggestions & Notes fields retained
- Natural writing rules, one main behavior, concise SMART paragraph
- Proposed coachee commitment and realistic spiels
- Gemini retry with Groq fallback, /health endpoint

LIMITATIONS:
- This replacement does NOT include Supabase login, permanent saved coaching records, or any previous custom features not shown in this package.
- The AI report is editable plain text; it does not render rich Markdown headings.
- No API calls or Render deployment were tested. JavaScript syntax was checked.
- Never use sensitive employee or customer data until approved authentication and privacy controls exist.
- Do not publish API keys in GitHub.
