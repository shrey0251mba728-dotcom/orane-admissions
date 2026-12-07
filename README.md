# Orane Admissions

Academic admissions CRM prototype for fictional data. Log student enquiries, track course and stage, schedule follow-ups, and view admissions totals. Each browser gets its own demo workspace via an HTTP-only cookie. Use fictional names and avoid personal information in notes. There is no Zoho account integration.

## Run locally

With Node.js 24, run `node --env-file-if-exists=.env server.mjs` in the project folder and open http://127.0.0.1:3000. Local mode uses SQLite and creates admissions.sqlite automatically.

## Deploy

1. Push these project files to GitHub. The assignment requires the repository to be visible from the public profile.
2. In Vercel, import the repository using the Other framework preset. Keep the repository root as the project root, leave the build command blank, and use Node.js 24.
3. Connect a Postgres database through the Vercel Marketplace. Set `DATABASE_URL` or `POSTGRES_URL` for Production to the database connection string. Redeploy after configuring the variable. The API creates its table on first use.
4. Open the public deployment, add a fictional enquiry, refresh and verify it persists. For Section F, submit the public Vercel URL and the GitHub profile URL.

Database credentials belong in Vercel environment variables or a local .env file.
