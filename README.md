# Twitter / X — Hashtag Engagement Analyzer (Free)

A professional CLI tool to fetch and analyze engagement metrics for specific hashtags from a Twitter/X user's timeline **without a paid API subscription**.

## 🚀 How it works
This version uses the `agent-twitter-client` library, which mimics a browser session to scrape data from the X frontend. This allows for free data retrieval but requires you to provide your X account credentials in a local `.env` file.

## 🛠️ Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   - Open the `.env` file in the root directory.
   - Enter your **X Username**, **Password**, and **Email**:
     ```env
     TWITTER_USERNAME=your_username
     TWITTER_PASSWORD=your_password
     TWITTER_EMAIL=your_email
     ```
   - *Note: These credentials stay 100% local on your machine.*

3. **Run the Analyzer**:
   ```bash
   node index.js
   ```

## 📊 Features
- 🔑 **Automated Login**: Securely logs in to your X account locally.
- 📥 **Batch Fetching**: Fetches recent tweets directly from timelines.
- 🎯 **Hashtag Filtering**: Precision filtering by hashtag (case-insensitive).
- 📈 **Engagement Summary**: Aggregates Likes, Retweets, Replies, and Quotes.
- 🏆 **Best Post Finder**: Automatically identifies the top-performing tweet.
