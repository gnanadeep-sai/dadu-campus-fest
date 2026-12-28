# Putting it online

Vercel serves the page. Render runs Express and PostgreSQL.

```
Browser ──> Vercel ──page──────────> client/dist
               └──/api/...─────────> Render: Express ──> Render: PostgreSQL
```

The browser only ever talks to Vercel, which passes `/api` on to Render (`vercel.json`). So the page and the API share one address, the login cookie works as it does locally, and no CORS setup is needed.

## First time

1. **GitHub:** create an empty repository and push `main` to it.
2. **Render:** New > Blueprint, and choose the repository. It reads `render.yaml` and asks for:
   - `GOOGLE_CLIENT_ID`: the same as in `.env`
   - `ADMIN_EMAILS`: the same as in `.env`
3. When it is live, open `https://dadu-campus-fest-api.onrender.com/api/health`. It should say `{"status":"ok"}`. If Render gave the service a different address, put that one in `vercel.json` and push.
4. **Vercel:** Add New > Project, and import the same repository. Leave the root folder and build settings as they are (`vercel.json` sets them). Add the environment variable `GOOGLE_CLIENT_ID`.
5. **Google Cloud:** Google Auth Platform > Clients > our client > Authorised JavaScript origins: add the Vercel address, such as `https://something.vercel.app`, without a slash at the end. It can take a while to work.

## Emails to guests (optional)

Without this, an admin copies each guest's link by hand.

1. Create a free account at [Brevo](https://www.brevo.com) and add your email address as a sender. It sends you a code to confirm it.
2. Create an API key there (SMTP & API > API keys). It is a secret: only in `.env` and in Render, never in the code or a chat.
3. Set three values, in `.env` or in Render: `BREVO_API_KEY`, `EMAIL_FROM` (the confirmed address) and `APP_URL` (the Vercel address).

- We use Brevo's web API because Render's free plan [blocks the ports for ordinary email](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports).
- With a Gmail address as the sender, Brevo [replaces the address](https://help.brevo.com/hc/en-us/articles/14925263522578) people see with one of its own. Such emails may land in spam. Only an own domain avoids that.

## Every time after that

Push to `main`. Both sites update themselves. Render also applies new migrations and adds missing seed data.

## Free plan limits (checked 2026-12-26)

- **The API sleeps after 15 minutes without visitors.** The next visit wakes it and is slow. Open the site a few minutes before a demo.
- **The database expires 30 days after it is created**, and is deleted 14 days later unless upgraded. If judging runs past that, create a new PostgreSQL database anywhere and change `DATABASE_URL` in Render.
- Migrations run during the build, because the free plan has no separate step for them. A migration must therefore also work with the version of the code that is still running.

Sources: [Render free plan](https://render.com/docs/free), [Render Blueprints](https://render.com/docs/blueprint-spec), [Vercel rewrites](https://vercel.com/docs/routing/rewrites)
