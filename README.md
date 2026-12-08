# My Scale Media website (live on Vercel)

This repository is the **built** website that Vercel serves: every push to `main` goes live automatically.

- The pages are generated. Change the content in the source project (`Project 01/website`, `tools/site-data.mjs`),
  then run `node tools/package-vercel.mjs`: it rewrites this folder (keeping its git history). Commit and push.
  A text fix made directly in an HTML file here works, but the next rebuild replaces it unless the source has it too.
- `api/contact.js` is the form back end (a Vercel Function): it saves every form to the Neon Postgres database
  (table `form_submissions`) and emails it through Resend (FormSubmit when no Resend key is set). Its log lines start
  with `[forms]` in Vercel > Logs. `/api/contact.php?status=1` says whether the database and email are set up.
- `vercel.json`: redirects for removed pages, cache headers, the function's time limit.
