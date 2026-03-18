import { Scraper } from "@the-convocation/twitter-scraper";
import * as readline from "readline";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";
import bcrypt from "bcryptjs";

dotenv.config();

// ═══════════════════════════════════════════════════════════════════════
//  CONFIG & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════
const USERS_FILE   = path.resolve("users.json");
const XP_LOGIN     = 10;
const XP_PER_TWEET = 5;
const XP_HASHTAG   = 15;
const XP_STREAK    = 25;
const XP_PER_LEVEL = 100;

const ADMIN_HASHTAGS = (process.env.ADMIN_HASHTAGS || "")
  .split(",").map(h => h.trim().toLowerCase()).filter(Boolean);

// ── Rank Tiers ─────────────────────────────────────────────────────────
const RANKS = [
  { minLevel: 0,  icon: "🥉", tier: "Bronze",    title: "Lurker" },
  { minLevel: 2,  icon: "🥈", tier: "Silver",    title: "Tweeter" },
  { minLevel: 5,  icon: "🥇", tier: "Gold",      title: "Influencer" },
  { minLevel: 10, icon: "💎", tier: "Diamond",   title: "Crypto Hawk" },
  { minLevel: 20, icon: "👑", tier: "Platinum",  title: "Hash Lord" },
  { minLevel: 35, icon: "🔥", tier: "Legendary", title: "Twitter God" },
];

// ── Achievements ───────────────────────────────────────────────────────
const ACHIEVEMENT_DEFS = [
  { id: "first_steps",      icon: "🐣", name: "First Steps",       desc: "First login ever",                        bonus: 20  },
  { id: "on_fire",          icon: "🔥", name: "On Fire",           desc: "3-day streak",                            bonus: 50  },
  { id: "inferno",          icon: "🌋", name: "Inferno",           desc: "7-day streak",                            bonus: 100 },
  { id: "megaphone",        icon: "📢", name: "Megaphone",         desc: "10 tweets with admin hashtag",            bonus: 75  },
  { id: "century",          icon: "💯", name: "Century",           desc: "Reach 100 total XP",                      bonus: 25  },
  { id: "liftoff",          icon: "🚀", name: "Liftoff",           desc: "Reach Level 5",                           bonus: 50  },
  { id: "royalty",          icon: "👑", name: "Royalty",           desc: "Reach Level 20",                          bonus: 200 },
  { id: "engagement_king",  icon: "📊", name: "Engagement King",   desc: "A tweet with 50+ total engagement",       bonus: 100 },
  { id: "tweet_machine",    icon: "🐦", name: "Tweet Machine",     desc: "50 total tweets scanned",                 bonus: 80  },
  { id: "superstar",        icon: "⭐", name: "Superstar",         desc: "Reach 500 total XP",                      bonus: 150 },
];

// ── Daily Quest Templates ──────────────────────────────────────────────
const QUEST_TEMPLATES = [
  { id: "post_2_hashtag",   desc: "Post 2 tweets with an admin hashtag today",   xp: 50, check: (u, tweets) => countTodayHashtagTweets(tweets) >= 2 },
  { id: "post_3_tweets",    desc: "Post 3 tweets today",                         xp: 30, check: (u, tweets) => countTodayTweets(tweets) >= 3 },
  { id: "get_10_likes",     desc: "Get 10+ likes on any tweet today",            xp: 40, check: (u, tweets) => tweets.some(t => isToday(t) && (t.likes || 0) >= 10) },
  { id: "get_5_retweets",   desc: "Get 5+ retweets on any tweet today",         xp: 45, check: (u, tweets) => tweets.some(t => isToday(t) && (t.retweets || 0) >= 5) },
  { id: "post_1_hashtag",   desc: "Post at least 1 tweet with admin hashtag today", xp: 25, check: (u, tweets) => countTodayHashtagTweets(tweets) >= 1 },
  { id: "reach_50_views",   desc: "Get 50+ views on any tweet today",           xp: 35, check: (u, tweets) => tweets.some(t => isToday(t) && (t.views || 0) >= 50) },
];

// ── Shop Items ─────────────────────────────────────────────────────────
const SHOP_ITEMS = [
  { id: "custom_title",    name: "🏷️  Custom Title",     cost: 200, desc: "Set a custom title on your profile",        type: "title" },
  { id: "double_login",    name: "⚡ 2x Login Bonus",    cost: 150, desc: "Double login XP for next 3 logins",         type: "buff" },
  { id: "streak_shield",   name: "🛡️  Streak Shield",    cost: 300, desc: "Protects your streak for 1 missed day",     type: "shield" },
  { id: "xp_boost",        name: "🚀 XP Boost",          cost: 250, desc: "+50% tweet XP for next scan",               type: "boost" },
];

// ═══════════════════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════════════════
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
function ask(q) { return new Promise(r => rl.question(q, r)); }
function sep(c, n) { c = c || "─"; n = n || 62; console.log(c.repeat(n)); }
function hdr(t) { sep("═"); console.log("  " + t); sep("═"); }
function fmt(n) { return n == null ? "N/A" : Number(n).toLocaleString(); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function today() { return new Date().toISOString().slice(0, 10); }
function calcLevel(xp) { return Math.floor(xp / XP_PER_LEVEL); }

function isToday(tweet) {
  if (!tweet.timeParsed) return false;
  return new Date(tweet.timeParsed).toISOString().slice(0, 10) === today();
}
function countTodayTweets(tweets) {
  return tweets.filter(t => isToday(t)).length;
}
function countTodayHashtagTweets(tweets) {
  return tweets.filter(t => isToday(t) && hasAdminTag(t)).length;
}
function hasAdminTag(tweet) {
  const tags = (tweet.hashtags || []).map(h => h.toLowerCase());
  const text = (tweet.text || "").toLowerCase();
  return ADMIN_HASHTAGS.some(at => tags.includes(at) || text.includes("#" + at));
}
function getTweetEngagement(tweet) {
  return (tweet.likes || 0) + (tweet.retweets || 0) + (tweet.replies || 0) + (tweet.quotes || 0) + (tweet.bookmarkCount || 0);
}

function getRank(level) {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) rank = r;
  }
  return rank;
}

function getSeededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

// ═══════════════════════════════════════════════════════════════════════
//  DATA PERSISTENCE
// ═══════════════════════════════════════════════════════════════════════
function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) return {};
  try { return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8")); }
  catch { return {}; }
}
function saveUsers(db) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(db, null, 2), "utf-8");
}
function ensureUserFields(user) {
  user.xp                 = user.xp || 0;
  user.level              = user.level || 0;
  user.streak             = user.streak || 0;
  user.lastLoginDate      = user.lastLoginDate || null;
  user.lastPostCheckDate  = user.lastPostCheckDate || null;
  user.twitterHandle      = user.twitterHandle || null;
  user.checkedTweetIds    = user.checkedTweetIds || [];
  user.achievements       = user.achievements || [];
  user.totalTweetsScanned = user.totalTweetsScanned || 0;
  user.hashtagTweetCount  = user.hashtagTweetCount || 0;
  user.customTitle        = user.customTitle || null;
  user.doubleLoginBonus   = user.doubleLoginBonus || 0;
  user.streakShield       = user.streakShield || 0;
  user.xpBoost            = user.xpBoost || false;
  user.dailyQuestDate     = user.dailyQuestDate || null;
  user.dailyQuestId       = user.dailyQuestId || null;
  user.dailyQuestDone     = user.dailyQuestDone || false;
  user.purchaseHistory    = user.purchaseHistory || [];
  user.loginCount         = user.loginCount || 0;
  return user;
}

// ═══════════════════════════════════════════════════════════════════════
//  ASCII ART
// ═══════════════════════════════════════════════════════════════════════
function showBanner() {
  console.clear();
  const art = `
  ╔════════════════════════════════════════════════════════════╗
  ║                                                            ║
  ║   ████████ ██     ██ ██ ████████ ████████ ██████  ██████   ║
  ║      ██    ██     ██ ██    ██       ██    ██      ██   ██  ║
  ║      ██    ██  █  ██ ██    ██       ██    █████   ██████   ║
  ║      ██    ██ ███ ██ ██    ██       ██    ██      ██   ██  ║
  ║      ██     ███ ███  ██    ██       ██    ██████  ██   ██  ║
  ║                                                            ║
  ║           ██   ██ ██████   ██████   █████  ███    ███      ║
  ║            ██ ██  ██   ██ ██       ██   ██ ████  ████      ║
  ║             ███   ██████  ██  ███  ███████ ██ ████ ██      ║
  ║            ██ ██  ██      ██   ██  ██   ██ ██  ██  ██      ║
  ║           ██   ██ ██       ██████  ██   ██ ██      ██      ║
  ║                                                            ║
  ║                   ⚡ Console Edition ⚡                     ║
  ╚════════════════════════════════════════════════════════════╝`;
  console.log(art);
  console.log();
}

// ═══════════════════════════════════════════════════════════════════════
//  ACHIEVEMENT ENGINE
// ═══════════════════════════════════════════════════════════════════════
function checkAchievements(user, tweets) {
  const unlocked = [];
  const earned = new Set(user.achievements);

  function tryUnlock(id) {
    if (earned.has(id)) return false;
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (!def) return false;
    user.achievements.push(id);
    user.xp += def.bonus;
    unlocked.push(def);
    return true;
  }

  // First Steps
  if (user.loginCount <= 1) tryUnlock("first_steps");

  // Streak achievements
  if (user.streak >= 3) tryUnlock("on_fire");
  if (user.streak >= 7) tryUnlock("inferno");

  // Hashtag count
  if (user.hashtagTweetCount >= 10) tryUnlock("megaphone");

  // XP milestones
  if (user.xp >= 100) tryUnlock("century");
  if (user.xp >= 500) tryUnlock("superstar");

  // Level milestones
  user.level = calcLevel(user.xp);
  if (user.level >= 5) tryUnlock("liftoff");
  if (user.level >= 20) tryUnlock("royalty");

  // Engagement King
  if (tweets && tweets.some(t => getTweetEngagement(t) >= 50)) {
    tryUnlock("engagement_king");
  }

  // Tweet Machine
  if (user.totalTweetsScanned >= 50) tryUnlock("tweet_machine");

  user.level = calcLevel(user.xp);
  return unlocked;
}

// ═══════════════════════════════════════════════════════════════════════
//  DAILY QUEST SYSTEM
// ═══════════════════════════════════════════════════════════════════════
function getDailyQuest(user) {
  const todayStr = today();
  if (user.dailyQuestDate === todayStr && user.dailyQuestId) {
    return QUEST_TEMPLATES.find(q => q.id === user.dailyQuestId) || QUEST_TEMPLATES[0];
  }
  // Pick a new quest based on today's date
  const seed = getSeededRandom(todayStr);
  const quest = QUEST_TEMPLATES[seed % QUEST_TEMPLATES.length];
  user.dailyQuestDate = todayStr;
  user.dailyQuestId = quest.id;
  user.dailyQuestDone = false;
  return quest;
}

function checkDailyQuest(user, tweets) {
  if (user.dailyQuestDone) return null;
  const quest = getDailyQuest(user);
  const tmpl = QUEST_TEMPLATES.find(q => q.id === quest.id);
  if (tmpl && tmpl.check(user, tweets)) {
    user.dailyQuestDone = true;
    user.xp += tmpl.xp;
    user.level = calcLevel(user.xp);
    return tmpl;
  }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════
//  LOGIN
// ═══════════════════════════════════════════════════════════════════════
async function login() {
  showBanner();

  if (ADMIN_HASHTAGS.length) {
    console.log("  📌 Admin hashtags: " + ADMIN_HASHTAGS.map(h => "#" + h).join(", "));
  } else {
    console.log("  ⚠️  No ADMIN_HASHTAGS in .env — no hashtag bonus XP.");
  }
  console.log();

  const email    = (await ask("  📧 Email    : ")).trim();
  const password = (await ask("  🔑 Password : ")).trim();

  if (!email || !password) {
    console.log("\n  ❌ Email and password are required.\n");
    rl.close(); process.exit(1);
  }

  const db = loadUsers();
  let user = db[email];
  let isNew = false;

  if (user) {
    ensureUserFields(user);
    if (!bcrypt.compareSync(password, user.password)) {
      console.log("\n  ❌ Wrong password! Try again.\n");
      rl.close(); process.exit(1);
    }
    user.loginCount++;
    console.log("\n  ✅ Welcome back, " + (user.customTitle ? "[" + user.customTitle + "] " : "") + email + "!");
  } else {
    isNew = true;
    user = ensureUserFields({ password: bcrypt.hashSync(password, 10) });
    user.loginCount = 1;
    db[email] = user;
    console.log("\n  🆕 Account created!");
  }

  // Login XP (with double bonus if purchased)
  let loginXP = XP_LOGIN;
  if (user.doubleLoginBonus > 0) {
    loginXP *= 2;
    user.doubleLoginBonus--;
    console.log("  ⚡ 2x Login Bonus active! (+" + loginXP + " XP)  [" + user.doubleLoginBonus + " uses left]");
  } else {
    console.log("  ➕ Login bonus: +" + loginXP + " XP");
  }

  user.xp += loginXP;
  user.lastLoginDate = today();
  user.level = calcLevel(user.xp);
  saveUsers(db);

  // Check first-login achievement
  const unlocked = checkAchievements(user, []);
  if (unlocked.length) {
    console.log();
    for (const a of unlocked) {
      console.log("  🎖️  ACHIEVEMENT UNLOCKED: " + a.icon + " " + a.name + " — +" + a.bonus + " XP!");
    }
  }
  saveUsers(db);

  const rank = getRank(user.level);
  console.log("  " + rank.icon + " Rank: " + rank.tier + " " + rank.title);
  console.log();

  return { email, user, db, loginXP };
}

// ═══════════════════════════════════════════════════════════════════════
//  TWITTER SCANNER
// ═══════════════════════════════════════════════════════════════════════
async function connectTwitter() {
  const auth_token = process.env.TWITTER_AUTH_TOKEN;
  const ct0        = process.env.TWITTER_CT0;
  const twid       = process.env.TWITTER_TWID;

  if (!auth_token || !ct0 || !twid) {
    console.log("  ❌ Twitter cookies missing in .env");
    return null;
  }

  console.log("  🔄 Authenticating with Twitter ...");
  const scraper = new Scraper();
  const cookies = [
    "auth_token=" + auth_token.trim() + "; Domain=.x.com; Path=/; Secure; HttpOnly",
    "ct0=" + ct0.trim() + "; Domain=.x.com; Path=/; Secure",
    "twid=" + twid.trim() + "; Domain=.x.com; Path=/; Secure",
    "auth_token=" + auth_token.trim() + "; Domain=.twitter.com; Path=/; Secure; HttpOnly",
    "ct0=" + ct0.trim() + "; Domain=.twitter.com; Path=/; Secure",
    "twid=" + twid.trim() + "; Domain=.twitter.com; Path=/; Secure"
  ];

  try { await scraper.setCookies(cookies); }
  catch (e) { console.error("  ❌ Cookie error: " + e.message); return null; }

  if (!(await scraper.isLoggedIn())) {
    console.error("  ❌ Twitter auth failed. Check cookie values.");
    return null;
  }
  console.log("  ✅ Twitter authenticated!\n");
  return scraper;
}

async function scanTweets(session, scraper) {
  const { email, user, db } = session;

  let handle;
  if (user.twitterHandle) {
    const ans = (await ask("  🐦 Twitter handle [@" + user.twitterHandle + "]: ")).trim();
    handle = ans ? ans.replace(/^@/, "") : user.twitterHandle;
  } else {
    handle = (await ask("  🐦 Twitter handle: ")).trim().replace(/^@/, "");
  }
  if (!handle) { console.log("  ❌ No handle.\n"); return null; }

  user.twitterHandle = handle;
  saveUsers(db);

  // Fetch profile
  console.log("\n  📡 Fetching profile @" + handle + " ...");
  let profile;
  try { profile = await scraper.getProfile(handle); }
  catch (e) { console.error("  ❌ " + e.message); return null; }
  console.log("  👤 " + profile.name + " (@" + profile.username + ")  Followers: " + fmt(profile.followersCount));

  // Fetch tweets
  console.log("\n  📥 Fetching tweets ...\n");
  const all = [];
  try {
    for await (const t of scraper.getTweets(handle, 10)) {
      all.push(t);
      process.stdout.write("\r  " + all.length + " tweets fetched ...");
      await sleep(60);
    }
  } catch (e) {
    if (!all.length) { console.error("\n  ❌ " + e.message); return null; }
    console.log("\n  ⚠️  Partial fetch — " + all.length + " tweets.");
  }
  console.log("\n  📊 Total fetched: " + all.length + "\n");

  return all;
}

// ═══════════════════════════════════════════════════════════════════════
//  XP CALCULATION (with engagement bonus & XP boost)
// ═══════════════════════════════════════════════════════════════════════
function calculateXP(session, tweets) {
  const { user, db } = session;
  const todayStr = today();
  const alreadyChecked = new Set(user.checkedTweetIds || []);

  const newTweets = tweets.filter(t => t.id && !alreadyChecked.has(t.id));
  const boostMultiplier = user.xpBoost ? 1.5 : 1.0;

  let tweetXP = 0, hashtagXP = 0, engagementXP = 0;
  let hashtagMatches = 0, postedTodayWithTag = false;

  for (const tweet of newTweets) {
    // Base XP per tweet
    let base = XP_PER_TWEET;
    tweetXP += Math.round(base * boostMultiplier);

    // Hashtag bonus
    if (hasAdminTag(tweet)) {
      hashtagXP += Math.round(XP_HASHTAG * boostMultiplier);
      hashtagMatches++;
      user.hashtagTweetCount = (user.hashtagTweetCount || 0) + 1;
      if (isToday(tweet)) postedTodayWithTag = true;
    }

    // Engagement bonus
    const likes = tweet.likes || 0;
    const retweets = tweet.retweets || 0;
    const views = tweet.views || 0;
    const engBonus = Math.floor(likes / 10) + (retweets * 2) + Math.floor(views / 100);
    engagementXP += Math.round(engBonus * boostMultiplier);

    alreadyChecked.add(tweet.id);
  }

  // Consume XP boost
  if (user.xpBoost) {
    user.xpBoost = false;
  }

  // Update total tweets scanned
  user.totalTweetsScanned = (user.totalTweetsScanned || 0) + newTweets.length;

  // Daily streak
  let streakXP = 0;
  if (postedTodayWithTag) {
    const lastCheck = user.lastPostCheckDate;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (lastCheck === yesterday) {
      user.streak = (user.streak || 0) + 1;
    } else if (lastCheck !== todayStr) {
      user.streak = 1;
    }
    streakXP = XP_STREAK;
  } else {
    if (user.lastPostCheckDate !== todayStr) {
      // Check streak shield
      if (user.streakShield > 0) {
        user.streakShield--;
        console.log("  🛡️  Streak Shield activated! Streak preserved. [" + user.streakShield + " shields left]");
      } else {
        user.streak = 0;
      }
    }
  }

  const totalGained = tweetXP + hashtagXP + engagementXP + streakXP;
  user.xp += totalGained;
  user.level = calcLevel(user.xp);
  user.lastPostCheckDate = todayStr;
  user.checkedTweetIds = [...alreadyChecked];

  // Check achievements
  const unlocked = checkAchievements(user, tweets);

  // Check daily quest
  const questCompleted = checkDailyQuest(user, tweets);

  saveUsers(db);

  return {
    newTweets: newTweets.length,
    totalTweets: tweets.length,
    tweetXP, hashtagMatches, hashtagXP, engagementXP,
    streakXP, postedTodayWithTag, totalGained,
    boosted: boostMultiplier > 1,
    unlocked, questCompleted
  };
}

// ═══════════════════════════════════════════════════════════════════════
//  DISPLAY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════
function showXPBreakdown(session, xpResult) {
  hdr("⚡ XP BREAKDOWN");
  console.log();
  if (xpResult.boosted) console.log("  🚀 XP BOOST was active! (+50% tweet XP)");
  console.log("  Tweets (" + xpResult.newTweets + " new / " + xpResult.totalTweets + " total)  : +" + xpResult.tweetXP + " XP");
  if (ADMIN_HASHTAGS.length) {
    console.log("  Hashtag matches (" + xpResult.hashtagMatches + ")            : +" + xpResult.hashtagXP + " XP");
  }
  console.log("  Engagement bonus                 : +" + xpResult.engagementXP + " XP");
  if (xpResult.postedTodayWithTag) {
    console.log("  Daily streak bonus               : +" + xpResult.streakXP + " XP  🔥");
  } else if (ADMIN_HASHTAGS.length) {
    console.log("  Daily streak bonus               : +0 XP  (no hashtag post today)");
  }
  sep();
  console.log("  SCAN TOTAL                       : +" + xpResult.totalGained + " XP");
  console.log();

  // Newly unlocked achievements
  if (xpResult.unlocked && xpResult.unlocked.length) {
    for (const a of xpResult.unlocked) {
      console.log("  🎖️  ACHIEVEMENT UNLOCKED: " + a.icon + " " + a.name + " — +" + a.bonus + " XP!");
    }
    console.log();
  }

  // Daily quest
  if (xpResult.questCompleted) {
    console.log("  🎯 DAILY QUEST COMPLETE: " + xpResult.questCompleted.desc + " — +" + xpResult.questCompleted.xp + " XP!");
    console.log();
  }
}

function showProfile(session) {
  const { email, user } = session;
  const rank = getRank(user.level);

  hdr("🏆 YOUR PROFILE");
  console.log();
  console.log("  📧 Email      : " + email);
  console.log("  🐦 Handle     : @" + (user.twitterHandle || "not set"));
  if (user.customTitle) {
    console.log("  🏷️  Title      : " + user.customTitle);
  }
  console.log("  " + rank.icon + " Rank       : " + rank.tier + " " + rank.title);
  console.log("  ⭐ Total XP   : " + fmt(user.xp));
  console.log("  📈 Level      : " + user.level);
  console.log("  🔥 Streak     : " + (user.streak || 0) + " day" + ((user.streak || 0) !== 1 ? "s" : ""));
  console.log("  🐦 Tweets     : " + (user.totalTweetsScanned || 0) + " scanned");
  console.log("  📅 Last Check : " + (user.lastPostCheckDate || "never"));
  console.log("  🔑 Logins     : " + (user.loginCount || 0));
  console.log();

  // Progress bar
  const xpInLevel = user.xp % XP_PER_LEVEL;
  const pct = Math.round((xpInLevel / XP_PER_LEVEL) * 20);
  const bar = "█".repeat(pct) + "░".repeat(20 - pct);
  console.log("  Next Level: [" + bar + "] " + xpInLevel + "/" + XP_PER_LEVEL + " XP");

  // Buffs
  const buffs = [];
  if (user.doubleLoginBonus > 0) buffs.push("⚡ 2x Login (" + user.doubleLoginBonus + ")");
  if (user.streakShield > 0) buffs.push("🛡️ Shield (" + user.streakShield + ")");
  if (user.xpBoost) buffs.push("🚀 XP Boost");
  if (buffs.length) console.log("  Buffs     : " + buffs.join("  "));

  // Badges
  if (user.achievements && user.achievements.length) {
    const badges = user.achievements.map(id => {
      const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
      return def ? def.icon : "?";
    }).join(" ");
    console.log("  Badges    : " + badges);
  }
  console.log();
  sep("═");
}

function showStats(session) {
  const { user } = session;
  const rank = getRank(user.level);

  hdr("📊 DETAILED STATS");
  console.log();
  console.log("  ⭐ Total XP            : " + fmt(user.xp));
  console.log("  📈 Level               : " + user.level);
  console.log("  " + rank.icon + " Rank               : " + rank.tier + " " + rank.title);
  console.log("  🔥 Current Streak      : " + (user.streak || 0) + " days");
  console.log("  🐦 Tweets Scanned      : " + (user.totalTweetsScanned || 0));
  console.log("  # Hashtag Tweets       : " + (user.hashtagTweetCount || 0));
  console.log("  🏆 Achievements        : " + (user.achievements ? user.achievements.length : 0) + "/" + ACHIEVEMENT_DEFS.length);
  console.log("  🔑 Total Logins        : " + (user.loginCount || 0));
  console.log("  🛒 Items Purchased     : " + (user.purchaseHistory ? user.purchaseHistory.length : 0));
  console.log();

  // XP to next ranks
  console.log("  ── RANK PROGRESS ──");
  for (const r of RANKS) {
    const xpNeeded = r.minLevel * XP_PER_LEVEL;
    const status = user.xp >= xpNeeded ? "  ✅" : "  🔒 need " + fmt(xpNeeded - user.xp) + " more XP";
    console.log("  " + r.icon + " " + r.tier.padEnd(10) + " " + r.title.padEnd(14) + status);
  }
  console.log();
  sep("═");
}

function showAchievements(session) {
  const { user } = session;
  const earned = new Set(user.achievements || []);

  hdr("🎖️  ACHIEVEMENTS");
  console.log();
  for (const a of ACHIEVEMENT_DEFS) {
    const got = earned.has(a.id);
    const status = got ? " ✅ UNLOCKED" : " 🔒 Locked";
    console.log("  " + a.icon + " " + a.name.padEnd(20) + status + "  +" + a.bonus + " XP");
    console.log("     " + a.desc);
    console.log();
  }
  console.log("  Progress: " + (user.achievements ? user.achievements.length : 0) + "/" + ACHIEVEMENT_DEFS.length + " unlocked");
  console.log();
  sep("═");
}

function showLeaderboard(db) {
  hdr("🏆 LEADERBOARD");
  console.log();

  const entries = Object.entries(db).map(([email, u]) => ({
    email,
    xp: u.xp || 0,
    level: u.level || 0,
    streak: u.streak || 0,
    handle: u.twitterHandle || "N/A",
    title: u.customTitle || null
  })).sort((a, b) => b.xp - a.xp);

  if (!entries.length) {
    console.log("  No players yet!\n");
    sep("═");
    return;
  }

  const medals = ["🥇", "🥈", "🥉"];
  entries.forEach((e, i) => {
    const rank = getRank(e.level);
    const medal = medals[i] || "  ";
    const titleStr = e.title ? " [" + e.title + "]" : "";
    console.log("  " + medal + " #" + (i + 1) + "  " + e.email + titleStr);
    console.log("       " + rank.icon + " " + rank.tier + " " + rank.title + "  |  XP: " + fmt(e.xp) + "  |  Level: " + e.level + "  |  🔥 " + e.streak + "d");
    console.log();
  });
  sep("═");
}

function showDailyQuest(session) {
  const { user } = session;
  const quest = getDailyQuest(user);
  saveUsers(session.db);

  hdr("🎯 DAILY QUEST");
  console.log();
  console.log("  📅 Date: " + today());
  console.log();
  console.log("  Quest: " + quest.desc);
  console.log("  Reward: +" + quest.xp + " XP");
  console.log("  Status: " + (user.dailyQuestDone ? "✅ COMPLETED!" : "⏳ In Progress"));
  console.log();
  if (!user.dailyQuestDone) {
    console.log("  💡 Scan your tweets after completing the quest to claim the reward!");
    console.log();
  }
  sep("═");
}

async function showShop(session) {
  const { user, db } = session;

  hdr("🛒 XP SHOP");
  console.log();
  console.log("  💰 Your XP: " + fmt(user.xp));
  console.log();

  SHOP_ITEMS.forEach((item, i) => {
    const affordable = user.xp >= item.cost ? "  ✅" : "  🔒";
    console.log("  [" + (i + 1) + "] " + item.name.padEnd(22) + " " + fmt(item.cost) + " XP" + affordable);
    console.log("      " + item.desc);
    console.log();
  });
  console.log("  [0] Back to menu\n");

  const choice = (await ask("  Enter choice: ")).trim();
  const idx = parseInt(choice) - 1;

  if (choice === "0" || isNaN(idx) || idx < 0 || idx >= SHOP_ITEMS.length) {
    console.log("  ↩️  Back to menu.\n");
    return;
  }

  const item = SHOP_ITEMS[idx];
  if (user.xp < item.cost) {
    console.log("  ❌ Not enough XP! Need " + fmt(item.cost - user.xp) + " more.\n");
    return;
  }

  // Process purchase
  user.xp -= item.cost;
  user.level = calcLevel(user.xp);
  user.purchaseHistory.push({ id: item.id, date: today() });

  switch (item.type) {
    case "title": {
      const title = (await ask("  Enter your custom title: ")).trim();
      if (title) {
        user.customTitle = title;
        console.log("  ✅ Title set to: " + title);
      } else {
        console.log("  ❌ No title entered. XP refunded.");
        user.xp += item.cost;
        user.level = calcLevel(user.xp);
        user.purchaseHistory.pop();
      }
      break;
    }
    case "buff":
      user.doubleLoginBonus = (user.doubleLoginBonus || 0) + 3;
      console.log("  ✅ 2x Login Bonus activated for 3 logins!");
      break;
    case "shield":
      user.streakShield = (user.streakShield || 0) + 1;
      console.log("  ✅ Streak Shield acquired! Your streak is protected for 1 miss.");
      break;
    case "boost":
      user.xpBoost = true;
      console.log("  ✅ XP Boost activated! +50% tweet XP on your next scan.");
      break;
  }
  console.log();
  saveUsers(db);
}

// ═══════════════════════════════════════════════════════════════════════
//  MAIN MENU LOOP
// ═══════════════════════════════════════════════════════════════════════
async function mainMenu(session) {
  let scraper = null;

  while (true) {
    console.log();
    sep("═");
    const rank = getRank(session.user.level);
    console.log("  " + rank.icon + " " + (session.user.customTitle ? "[" + session.user.customTitle + "] " : "") + session.email + "  |  ⭐ " + fmt(session.user.xp) + " XP  |  Lvl " + session.user.level + "  |  🔥 " + (session.user.streak || 0) + "d");
    sep("═");
    console.log();
    console.log("  [1] 🔍 Scan Tweets       [5] 🛒 Shop");
    console.log("  [2] 🏆 Leaderboard       [6] 🎯 Daily Quest");
    console.log("  [3] 🎖️  Achievements      [7] 👤 Profile");
    console.log("  [4] 📊 My Stats          [8] 🚪 Exit");
    console.log();

    const choice = (await ask("  ▶ Choose: ")).trim();
    console.log();

    switch (choice) {
      case "1": {
        // Connect to Twitter if not already
        if (!scraper) {
          scraper = await connectTwitter();
          if (!scraper) { console.log("  ❌ Could not connect to Twitter.\n"); break; }
        }
        const tweets = await scanTweets(session, scraper);
        if (tweets) {
          const xpResult = calculateXP(session, tweets);
          showXPBreakdown(session, xpResult);
        }
        break;
      }
      case "2":
        showLeaderboard(session.db);
        break;
      case "3":
        showAchievements(session);
        break;
      case "4":
        showStats(session);
        break;
      case "5":
        await showShop(session);
        break;
      case "6":
        showDailyQuest(session);
        break;
      case "7":
        showProfile(session);
        break;
      case "8":
        console.log("  👋 See you tomorrow! Keep tweeting with " + ADMIN_HASHTAGS.map(h => "#" + h).join(", ") + "!\n");
        sep("═");
        rl.close();
        process.exit(0);
        break;
      default:
        console.log("  ❓ Invalid option. Pick 1-8.\n");
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
//  ENTRY POINT
// ═══════════════════════════════════════════════════════════════════════
async function main() {
  try {
    const session = await login();
    await mainMenu(session);
  } catch (e) {
    console.error("\n  ❌ Error: " + e.message);
    rl.close();
    process.exit(1);
  }
}

main();
