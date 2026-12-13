# Job Tracker

Keep track of your job applications: the posting, the CV you sent, notes and where each one stands. The stats page shows your response rate and how far applications get.

Everyone signs in with Google and sees only their own data.

## Run it locally

You need Node 22.18+ and Docker.

```bash
docker compose up -d          # start the database
cp .env.example .env.local    # then set SESSION_SECRET and the Google keys in it
npm install
npm run dev               
```