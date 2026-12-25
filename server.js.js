import express from 'express';
const app=express();
app.disable('x-powered-by');
app.use(express.json({limit:'20kb'}));
const prompt=`You are TeleCoach, an encouraging telecommunications agent coach. Create a concise personalized report using these exact headings: Strengths; Opportunities; Coaching Suggestions; Good Words to Use; Simple Daily Habits; 3-Day SMART Action Plan; Coachee Commitment; Coach Commitment; Success Check. Only describe strengths supported by observations; if absent say they need verification. Focus on one opportunity. Give two natural customer-facing phrases that do not promise unverified results, prices, eligibility or policies. Each of the three days: listen to one call, do two mock calls and give feedback. On day three assess three scenarios with a target of 3/3 independent demonstrations. Keep habits simple, specific and repeatable. Include distinct agent and coach commitments. Refer to approved internal knowledge resources for uncertain facts. Never invent customer details.`;
app.get('/health',(req,res)=>res.json({ok:true,aiConfigured:!!process.env.GEMINI_API_KEY,provider:'Gemini'}));
app.post('/api/coach',async(req,res)=>{
 try{
  if(!process.env.GEMINI_API_KEY)return res.status(503).json({error:'Set GEMINI_API_KEY in Render Environment.'});
  const b=req.body||{}, fields=['name','coach','callType','opportunity','strength','observation'],input={};
  for(const f of fields){if(typeof b[f]!=='string')return res.status(400).json({error:'Invalid field: '+f});input[f]=b[f].slice(0,f==='observation'?2500:1000)}
  if(!input.opportunity.trim())return res.status(400).json({error:'Choose a coaching opportunity.'});
  const model=process.env.GEMINI_MODEL||'gemini-3.8-flash';
  const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
   method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
   body:JSON.stringify({systemInstruction:{parts:[{text:prompt}]},contents:[{role:'user',parts:[{text:JSON.stringify(input)}]}],generationConfig:{maxOutputTokens:1800}}),signal:AbortSignal.timeout(45000)
  });
  const data=await response.json();
  if(!response.ok){console.error('Gemini API status:',response.status,'code:',data?.error?.status||'unknown');return res.status(502).json({error:response.status===429?'Gemini free-tier limit reached. Check your quota in Google AI Studio.':response.status===400||response.status===404?'Check GEMINI_MODEL and available models in Google AI Studio.':response.status===403?'Check Gemini API key permissions and project access.':'Gemini request failed (HTTP '+response.status+'). Check Render logs.'})}
  const report=(data.candidates||[]).flatMap(c=>c.content?.parts||[]).map(p=>p.text||'').join('\n').trim();
  if(!report)return res.status(502).json({error:'Gemini returned no text. Try a shorter observation.'});
  res.json({report});
 }catch(e){console.error('Gemini request exception:',e?.name||'unknown');res.status(502).json({error:'Could not contact Gemini. Check Render logs and try again.'})}
});
app.use(express.static('public'));
app.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('TeleCoach Gemini server ready'));
