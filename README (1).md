# Twitter Hashtag Engagement Analyzer

A pure Node.js backend CLI tool — no UI, no frontend.  
Enter a Twitter username + hashtag in the console, get all matching posts with full engagement metrics.

---

## Prerequisites

- Node.js v18+
- A **Twitter Developer Account** with a project/app

---

## Setup

### 1. Get a Bearer Token
1. Go to [developer.twitter.com](https://developer.twitter.com/en/portal/dashboard)
2. Create a **Project** → Create an **App**
3. Navigate to **Keys and Tokens** → copy your **Bearer Token**
4. The **Free / Basic tier** is sufficient for reading user timelines

### 2. Install dependencies
```bash
cd twitter-hashtag-search
npm install
```

### 3. Add your Bearer Token
```bash
cp .env.example .env
# Edit .env and paste your Bearer Token
```

---

## Run

```bash
node index.js
```

You will be prompted:
```
Enter Twitter username (with or without @): elonmusk
Enter hashtag (with or without #): tesla
```

---

## Sample Output

```
══════════════════════════════════════════════════════════════════════
  🐦  TWITTER / X  —  HASHTAG ENGAGEMENT ANALYZER
══════════════════════════════════════════════════════════════════════
  Enter Twitter username (with or without @): NASA
  Enter hashtag (with or without #): Mars

  🔍  Resolving user: @NASA …
  ✅  Found user: NASA (@NASA)
      Followers: 9,84,12,301  |  Tweets: 77,521

  ⬇️   Fetching tweets (up to 500) …
  📥  Fetched 320 tweets so far …

  🎯  Found 4 tweet(s) with #Mars.

──────────────────────────────────────────────────────────────────────
  📌 POST #1
──────────────────────────────────────────────────────────────────────
  🆔  Tweet ID   : 178XXXXXXXXXXX
  📅  Created At : 2024-09-12T14:30:00.000Z
  🔗  URL        : https://twitter.com/i/web/status/178XXXXXXXXXXX

  📝  Text:
     We're heading to #Mars! 🚀 New mission update...

  🏷️   Hashtags   : #Mars  #Space  #NASA

  📊  ENGAGEMENT METRICS
·····················································
     ❤️  Likes       : 18,423
     🔁  Retweets    : 4,201
     💬  Replies     : 938
     📣  Quotes      : 312
     🔖  Bookmarks   : 5,100
     👁️  Impressions : N/A (elevated access needed)
     🔥  Total Engmt : 28,974
```

---

## Metrics Explained

| Metric | Description |
|---|---|
| Likes | ❤️ hearts on the tweet |
| Retweets | Direct retweets (reshares) |
| Replies | Comments/replies |
| Quotes | Quote-tweets with added commentary |
| Bookmarks | Saves (private, shown in your own tweets) |
| Impressions | Views — requires **Elevated/Pro API access** |
| Total Engagement | Sum of all the above |

---

## Rate Limits (Twitter Free/Basic Tier)

| Endpoint | Limit |
|---|---|
| User timeline | 900 req / 15 min |
| User lookup | 900 req / 15 min |

If you hit a 429 error, wait 15 minutes and re-run.

---

## Notes

- The tool fetches up to **500 most recent tweets** by default (configurable in `index.js` line: `fetchAllTweets(user.id, 500)`)
- **Impressions** require Twitter API **Pro** tier or above
- Retweets made *by* the user (not original content) are included in the timeline but typically won't contain the hashtag unless it was in the original
