# Job Tracker

Keep track of your job applications: the posting, the CV you sent, notes and where each one stands. The stats page shows your response rate, how far applications get, and which CV works best.

Everyone has their own account and sees only their own data.

## Run it locally

You need Node 22.18+ and Docker.

```bash
docker compose up -d          # start the database
cp .env.example .env.local    # then set SESSION_SECRET in it
npm install
npm run dev                   # open http://localhost:3000 and sign up
```