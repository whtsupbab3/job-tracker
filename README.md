# Job Tracker

Keep track of your job applications: the posting, the CV you sent, notes and where each one stands. The stats page shows your response rate and how far applications get.

Everyone has their own account (confirmed by email) and sees only their own data.

## Run it locally

You need Node 22.18+ and Docker.

```bash
docker compose up -d          # start the database
cp .env.example .env.local    # then set SESSION_SECRET in it
npm install
npm run dev                   # open http://localhost:3000 and sign up
```

Locally, confirmation and password-reset emails are printed in the terminal instead of being sent.

## Email in production

Emails go through [Resend](https://resend.com). Set these variables:

- `APP_URL`: your site's address, used in email links
- `RESEND_API_KEY`: from Resend
- `EMAIL_FROM`: a sender on a domain you verified in Resend, e.g. `Job Tracker <noreply@yourdomain.com>`
