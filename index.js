import { Scraper } from "@the-convocation/twitter-scraper";
import * as readline from "readline";
import * as dotenv from "dotenv";

dotenv.config();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
function ask(q) { return new Promise(r => rl.question(q, r)); }
function sep(c,n){c=c||"-";n=n||70;console.log(c.repeat(n));}
function hdr(t){sep("=");console.log("  "+t);sep("=");}
function fmt(n){if(n==null)return"N/A";return Number(n).toLocaleString();}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

function printCard(tweet, i) {
  sep();
  console.log("  POST #"+(i+1));
  sep();
  const id = tweet.id || "N/A";
  const at = tweet.timeParsed ? new Date(tweet.timeParsed).toLocaleString() : "N/A";
  console.log("  Tweet ID   : "+id);
  console.log("  Created At : "+at);
  console.log("  URL        : https://x.com/i/web/status/"+id);
  console.log("\n  Text:\n\n     "+(tweet.text||"").replace(/\n/g,"\n     ")+"\n");
  const tags = tweet.hashtags && tweet.hashtags.length ? tweet.hashtags.map(function(h){return "#"+h;}).join("  ") : (tweet.text||"").match(/#\w+/g)?.join("  ")||"none";
  console.log("  Hashtags   : "+tags+"\n");
  console.log("  ENGAGEMENT METRICS");
  sep(".");
  console.log("  Likes       : "+fmt(tweet.likes));
  console.log("  Retweets    : "+fmt(tweet.retweets));
  console.log("  Replies     : "+fmt(tweet.replies));
  console.log("  Quotes      : "+fmt(tweet.quotes));
  console.log("  Bookmarks   : "+fmt(tweet.bookmarkCount));
  console.log("  Views       : "+fmt(tweet.views));
  var total=(tweet.likes||0)+(tweet.retweets||0)+(tweet.replies||0)+(tweet.quotes||0)+(tweet.bookmarkCount||0);
  console.log("  Total Engmt : "+fmt(total));
}

function hasTag(tweet, tag) {
  var t = tag.toLowerCase();
  if (tweet.hashtags && tweet.hashtags.some(function(h){return h.toLowerCase()===t;})) return true;
  return (tweet.text||"").toLowerCase().includes("#"+t);
}

function summary(user, tag, list) {
  hdr("SUMMARY -- @"+user+"  #"+tag);
  var T = {likes:0,retweets:0,replies:0,quotes:0,bookmarks:0,views:0};
  list.forEach(function(t){
    T.likes+=(t.likes||0); T.retweets+=(t.retweets||0);
    T.replies+=(t.replies||0); T.quotes+=(t.quotes||0);
    T.bookmarks+=(t.bookmarkCount||0); T.views+=(t.views||0);
  });
  console.log("  User         : @"+user);
  console.log("  Hashtag      : #"+tag);
  console.log("  Posts found  : "+list.length+"\n");
  sep(".");
  console.log("  Total Likes      : "+fmt(T.likes));
  console.log("  Total Retweets   : "+fmt(T.retweets));
  console.log("  Total Replies    : "+fmt(T.replies));
  console.log("  Total Quotes     : "+fmt(T.quotes));
  console.log("  Total Bookmarks  : "+fmt(T.bookmarks));
  console.log("  Total Views      : "+fmt(T.views));
  console.log("  Grand Total      : "+fmt(T.likes+T.retweets+T.replies+T.quotes+T.bookmarks));
  if(list.length){var b=list.reduce(function(a,x){return((x.likes||0)+(x.retweets||0)>(a.likes||0)+(a.retweets||0)?x:a);});console.log("\n  Best Post : https://x.com/i/web/status/"+b.id);}
  sep("=");
}

async function main() {
  hdr("TWITTER/X -- HASHTAG ENGAGEMENT ANALYZER (Free, Auto-Cookie)");
  
  const auth_token = process.env.TWITTER_AUTH_TOKEN;
  const ct0        = process.env.TWITTER_CT0;
  const twid       = process.env.TWITTER_TWID;

  if (!auth_token || !ct0 || !twid || auth_token.includes('paste_') || twid.includes('paste_')) {
    console.warn("  ⚠️  Cookie values missing in .env file.");
    console.log("  Please provide them once below, and I will strictly use them from now on.\n");
    var token_in = await ask("  Paste auth_token : ");
    var ct0_in   = await ask("  Paste ct0        : ");
    var twid_in  = await ask("  Paste twid       : ");
    console.log("\n  (Tip: You can save these permanently in your .env file to skip this step)\n");
    return startScraping(token_in, ct0_in, twid_in);
  }

  await startScraping(auth_token, ct0, twid);
}

async function startScraping(auth_token, ct0, twid) {
  var target  = await ask("  TARGET username to search in  : ");
  var tagRaw  = await ask("  Hashtag to search             : ");
  var hashtag = tagRaw.replace(/^#/,"").trim();
  rl.close();

  console.log("\n  Authenticating via cookies ...");
  var scraper = new Scraper();

  var cookies = [
    "auth_token="+auth_token.trim()+"; Domain=.x.com; Path=/; Secure; HttpOnly",
    "ct0="+ct0.trim()+"; Domain=.x.com; Path=/; Secure",
    "twid="+twid.trim()+"; Domain=.x.com; Path=/; Secure",
    "auth_token="+auth_token.trim()+"; Domain=.twitter.com; Path=/; Secure; HttpOnly",
    "ct0="+ct0.trim()+"; Domain=.twitter.com; Path=/; Secure",
    "twid="+twid.trim()+"; Domain=.twitter.com; Path=/; Secure"
  ];

  try { await scraper.setCookies(cookies); }
  catch(e) { console.error("  Cookie error: "+e.message); process.exit(1); }

  var loggedIn = await scraper.isLoggedIn();
  if (!loggedIn) {
    console.error("  Auth failed. Make sure your values in .env are correct and not expired.");
    process.exit(1);
  }
  console.log("  Authenticated!\n");

  var clean = target.replace(/^@/,"").trim();
  console.log("  Fetching profile @"+clean+" ...");
  var profile;
  try { profile = await scraper.getProfile(clean); }
  catch(e) { console.error("  Could not fetch profile: "+e.message); process.exit(1); }
  console.log("  Found: "+profile.name+" (@"+profile.username+")  Followers: "+fmt(profile.followersCount)+"\n");

  console.log("  Fetching up to 500 tweets from @"+clean+" ...\n");
  var all = [];
  try {
    for await (var t of scraper.getTweets(clean, 10)) {
      all.push(t);
      process.stdout.write("\r  "+all.length+" tweets fetched ...");
      await sleep(80);
    }
  } catch(e) {
    if (!all.length) { console.error("\n  "+e.message); process.exit(1); }
    console.log("\n  Partial fetch -- continuing with "+all.length+" tweets.");
  }
  console.log("\n  Total fetched: "+all.length+"\n");

  var matched = all.filter(function(t){return hasTag(t,hashtag);});
  if (!matched.length) { console.log("  No tweets with #"+hashtag+" found.\n"); process.exit(0); }
  console.log("  "+matched.length+" tweet(s) with #"+hashtag+"\n");

  hdr("MATCHING POSTS -- @"+clean+"  #"+hashtag);
  matched.forEach(function(t,i){printCard(t,i);});
  sep();
  summary(clean, hashtag, matched);
}

main().catch(function(e){console.error("\n  Error: "+e.message);process.exit(1);});
