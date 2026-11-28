import { db, writeSystemLog } from './db';
import type { NewsItem } from '../shared/types';

export interface FearGreedData {
  value: number;
  classification: string;
  updatedAt: string;
}

export interface NewsEngineStatus {
  status: 'online' | 'degraded' | 'offline';
  lastScanAt: string | null;
  lastError: string | null;
  fearGreed: FearGreedData | null;
}

const POSITIVE_WORDS = [
  'surge', 'rally', 'bullish', 'etf approval', 'inflow', 'adoption', 'breakout',
  'upgrade', 'partnership', 'record high', 'rate cut', 'accumulation', 'gain',
];
const NEGATIVE_WORDS = [
  'hack', 'exploit', 'sec lawsuit', 'ban', 'crash', 'liquidation', 'outflow',
  'bankruptcy', 'fraud', 'rate hike', 'inflation surge', 'drop', 'sell-off', 'fear',
];

function scoreSentiment(text: string): { sentiment: 'Müsbət' | 'Mənfi' | 'Neytral'; score: number; category: string } {
  const lower = text.toLowerCase();
  let score = 0;
  for (const w of POSITIVE_WORDS) {
    if (lower.includes(w)) score += 0.28;
  }
  for (const w of NEGATIVE_WORDS) {
    if (lower.includes(w)) score -= 0.3;
  }
  score = Math.max(-1, Math.min(1, Number(score.toFixed(2))));

  let category = 'Bazar';
  if (lower.includes('fed') || lower.includes('fomc') || lower.includes('cpi') || lower.includes('interest rate')) {
    category = 'Makro / FED';
  } else if (lower.includes('bitcoin') || lower.includes('btc')) {
    category = 'Bitcoin';
  } else if (lower.includes('sec') || lower.includes('regulation')) {
    category = 'Tənzimləmə';
  }

  const sentiment = score >= 0.2 ? 'Müsbət' : score <= -0.2 ? 'Mənfi' : 'Neytral';
  return { sentiment, score, category };
}

function parseRssItems(xml: string, sourceName: string): Array<{
  externalId: string;
  title: string;
  url: string;
  publishedAt: string;
  summary: string;
  source: string;
}> {
  const items: Array<{
    externalId: string;
    title: string;
    url: string;
    publishedAt: string;
    summary: string;
    source: string;
  }> = [];

  const itemRegex = /<item[\s\S]*?<\/item>/gi;
  const matches = xml.match(itemRegex) || [];

  for (const block of matches.slice(0, 15)) {
    const extract = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      if (!m) return '';
      return m[1]
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };
    const title = extract('title');
    const url = extract('link');
    const pubDate = extract('pubDate');
    const description = extract('description');
    if (!title || !url) continue;

    let publishedIso = new Date().toISOString();
    if (pubDate) {
      const parsed = Date.parse(pubDate);
      if (!Number.isNaN(parsed)) publishedIso = new Date(parsed).toISOString();
    }

    items.push({
      externalId: `${sourceName}:${url.slice(0, 180)}`,
      title,
      url,
      publishedAt: publishedIso,
      summary: description.slice(0, 280),
      source: sourceName,
    });
  }
  return items;
}

class NewsService {
  public state: NewsEngineStatus = {
    status: 'offline',
    lastScanAt: null,
    lastError: null,
    fearGreed: null,
  };

  public async scanNewsAndSentiment(): Promise<NewsEngineStatus> {
    const nowIso = new Date().toISOString();
    let anySuccess = false;
    const errors: string[] = [];

    // 1. Fetch Fear & Greed Index
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch('https://api.alternative.me/fng/?limit=1', { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{ value: string; value_classification: string; timestamp: string }>;
        };
        const first = json.data?.[0];
        if (first) {
          this.state.fearGreed = {
            value: Number(first.value),
            classification: first.value_classification,
            updatedAt: new Date(Number(first.timestamp) * 1000).toISOString(),
          };
          anySuccess = true;
        }
      }
    } catch (err) {
      errors.push(`Fear & Greed: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 2. Fetch real RSS feeds
    const rssFeeds = [
      { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
      { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
    ];

    const insertStmt = db.prepare(`
      INSERT INTO news_items (
        external_id, title, source, url, published_at, analyzed_at, sentiment, sentiment_score, category, summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(external_id) DO NOTHING
    `);

    for (const feed of rssFeeds) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(feed.url, {
          signal: ctrl.signal,
          headers: { 'User-Agent': 'OXINVO-NewsScanner/1.0' },
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        const items = parseRssItems(xml, feed.name);
        for (const item of items) {
          const { sentiment, score, category } = scoreSentiment(`${item.title} ${item.summary}`);
          insertStmt.run(
            item.externalId,
            item.title,
            item.source,
            item.url,
            item.publishedAt,
            nowIso,
            sentiment,
            score,
            category,
            item.summary
          );
        }
        anySuccess = true;
      } catch (err) {
        errors.push(`${feed.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // 3. Optional CryptoPanic API
    const cpKey = process.env.CRYPTOPANIC_API_KEY?.trim();
    if (cpKey) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(
          `https://cryptopanic.com/api/v1/posts/?auth_token=${encodeURIComponent(cpKey)}&kind=news`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as {
            results?: Array<{ id: number; title: string; url: string; published_at: string; domain: string }>;
          };
          for (const post of (data.results || []).slice(0, 15)) {
            const { sentiment, score, category } = scoreSentiment(post.title);
            insertStmt.run(
              `CryptoPanic:${post.id}`,
              post.title,
              post.domain || 'CryptoPanic',
              post.url,
              post.published_at || nowIso,
              nowIso,
              sentiment,
              score,
              category,
              ''
            );
          }
          anySuccess = true;
        }
      } catch (err) {
        errors.push(`CryptoPanic: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.state.lastScanAt = nowIso;
    if (anySuccess) {
      this.state.status = errors.length > 0 ? 'degraded' : 'online';
      this.state.lastError = errors.length > 0 ? errors.join(' | ') : null;
    } else {
      this.state.status = 'offline';
      this.state.lastError = errors.join(' | ') || 'Xəbər mənbələrinə qoşulmaq mümkün olmadı';
      writeSystemLog('WARN', 'NewsScanner', this.state.lastError);
    }

    return this.state;
  }

  public getLatestNews(limit = 40): NewsItem[] {
    const rows = db
      .prepare(`SELECT * FROM news_items ORDER BY published_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      externalId: String(r.external_id),
      title: String(r.title),
      source: String(r.source),
      url: String(r.url),
      publishedAt: String(r.published_at),
      analyzedAt: String(r.analyzed_at),
      sentiment: String(r.sentiment) as NewsItem['sentiment'],
      sentimentScore: Number(r.sentiment_score),
      category: String(r.category),
      summary: String(r.summary || ''),
    }));
  }

  public getAverageSentimentScore(): number {
    const row = db
      .prepare(
        `SELECT AVG(sentiment_score) as avg_score FROM (SELECT sentiment_score FROM news_items ORDER BY published_at DESC LIMIT 20)`
      )
      .get() as { avg_score: number | null } | undefined;
    return row?.avg_score ? Number(row.avg_score) : 0;
  }
}

export const newsService = new NewsService();
