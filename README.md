# CoachThatAgentAI interface upgrade

## Contents
- `public/index.html`: five-page-style coaching workspace, Continue/Stop/Start notes, AI action plan suggestions, SMART plan, customer positioning suggestions, final coaching log.
- `server.js`: existing Gemini coaching endpoint with extra workflow fields passed into Gemini.
- `package.json`: Node.js/Express application definition.

## Deploy on GitHub + Render
1. Back up your existing GitHub repository before replacing files.
2. Review the files and compare with your current version, especially `server.js` and `package.json`.
3. Place `index.html` inside the repository's `public/` directory; place `server.js` and `package.json` at the repository root.
4. Keep `GEMINI_API_KEY` and `GEMINI_MODEL` in Render Environment settings. Do not commit secrets.
5. Render build command: `npm install`; start command: `npm start`.
6. Commit to GitHub and deploy. Open `/health` to check that the server responds; then test Generate Coaching and the AI suggestions on the website.

## Important limitations
- No login or Supabase security is implemented. The coaching API remains public. Do not use confidential customer/employee information.
- Groq is NOT integrated into this package. Gemini is the only AI provider in this version.
- The page navigation uses URL hashes (`#page/...`) and stays within one HTML document. Notes are held in the browser session and are lost on refresh or closing the tab.
- The AI-generated action plan is inserted into the SMART Specific field as a draft, for manual splitting into SMART components.
- API integration and deployment were not tested against live credentials.
- The existing Gemini model setting must refer to an available model in your account.
