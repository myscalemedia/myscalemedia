# My Scale Media website (live on Vercel)

This repository is the **built** website that Vercel serves: every push to `main` goes live automatically.

- The pages are generated. Change the content in the source project (`Project 01/website`, `tools/site-data.mjs`),
  then run `node tools/package-vercel.mjs`: it rewrites this folder (keeping its git history). Commit and push.
  A text fix made directly in an HTML file here works, but the next rebuild replaces it unless the source has it too.
- `api/contact.js` is the form back end (a Vercel Function): it emails every quote request and call booking
  through FormSubmit. FormSubmit's answers show in Vercel > Logs (`[forms]` lines).
- `vercel.json`: redirects for removed pages, cache headers, the function's time limit.
