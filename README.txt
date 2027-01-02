CoachThatAgentAI preservation-first revision kit

This kit contains the complete build prompt and coaching writing rules. It deliberately does NOT overwrite server.js or index.html because the latest original MyPerformance files are not available in this session. Blindly replacing them risks deleting embedded questions and features again.

1. Back up your current GitHub repository.
2. Give your website-building AI the MASTER_WEBSITE_BUILD_PROMPT.txt plus your CURRENT GitHub server.js, public/index.html, package.json and supporting files.
3. Require an inventory of all existing MyPerformance questions before any code is modified.
4. Have it produce updated files, a diff, and test results, then review before deployment.
5. Keep API keys only in Render environment variables. Do not upload confidential employee or customer data.

COACHING_WRITING_RULES.txt is a smaller standalone prompt for the existing Gemini/Groq system instructions.

No production deployment or API integration test has been performed.
