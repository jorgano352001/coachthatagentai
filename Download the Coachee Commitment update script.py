from pathlib import Path
import sys
p=Path(sys.argv[1] if len(sys.argv)>1 else 'server.js')
s=p.read_text(encoding='utf-8')
if 'ALWAYS GENERATE A PROPOSED COACHEE COMMITMENT' in s:
 print('Already updated');sys.exit(0)
needle='const rules='
if needle not in s:
 raise SystemExit('Could not find const rules=; no changes made')
insert='''const coacheeCommitmentRule = `\nALWAYS GENERATE A PROPOSED COACHEE COMMITMENT in every full coaching report, including revisions. Add a separate heading "Proposed Coachee Commitment" after the SMART Action Plan or under Coachee Perspective & Commitments. Write ONE concise, first-person, agent-friendly commitment beginning "I will". Align it with the ONE identified primary behavior, Catalyst Behavior, KPI, SMART measurable target, achievable practice, and follow-up timeframe. If the trainer has not supplied an agreed target or date, label those details "proposed" and make them editable; never imply the coachee already agreed. Never fabricate coachee statements or commitments. Keep the commitment distinct from the coach's commitment. For discussion-mode responses, offer a draft commitment when relevant.\n`;\n'''
s=s.replace(needle,insert+needle,1)
# Append instruction to the system rules expression without altering provider code.
# Works when rules is declared as a string literal or template literal ending in semicolon.
start=s.index('const rules=')
end=s.find(';',start)
if end<0:raise SystemExit('Rules declaration not terminated; no file written')
s=s[:end]+ ' + coacheeCommitmentRule'+s[end:]
out=p.with_name('server_with_coachee_commitment.js')
out.write_text(s,encoding='utf-8')
print('Wrote',out)
