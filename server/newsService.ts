import { db, writeSystemLog } from './db';
import { fetchEconomicCalendar, type EconomicEvent } from './economicCalendar';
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
  economicEvents: EconomicEvent[];
  economicCalendarStatus: 'offline' | 'online';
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

function parseRssItems(xml: string, source: string) {
  const now = Date.now();
  const field = (item: string, tag: string) =>
    (item.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'))?.[1] ?? '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;/g, "'")
      .replace(/\s+/g, ' ').trim();
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 30).flatMap(([, item]) => {
    const title = field(item, 'title');
    const url = field(item, 'link');
    const published = Date.parse(field(item, 'pubDate'));
    if (!title || !validNewsUrl(url) || !Number.isFinite(published) || published > now + 300_000) return [];
    return [{ externalId: url, title, url, publishedAt: new Date(published).toISOString(),
      summary: field(item, 'description').slice(0, 500), source }];
  });
}

function validNewsUrl(value: string) {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

class NewsService {
  public state: NewsEngineStatus = {
    status: 'offline',
    lastScanAt: null,
    lastError: null,
    economicEvents: [],
    economicCalendarStatus: 'offline',
    fearGreed: null,
  };

  public async scanNewsAndSentiment(): Promise<NewsEngineStatus> {
    const nowIso = new Date().toISOString();
    let anySuccess = false;
    const errors: string[] = [];
    const economicCalendar = fetchEconomicCalendar().then((events) => {
      this.state.economicEvents = events;
      this.state.economicCalendarStatus = 'online';
    }).catch(() => {
      this.state.economicEvents = [];
      this.state.economicCalendarStatus = 'offline';
    });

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
        if (!items.length) throw new Error('No valid RSS items');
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
          `https://cryptopanic.com/api/${['developer', 'growth', 'enterprise'].includes(process.env.CRYPTOPANIC_API_PLAN ?? '') ? process.env.CRYPTOPANIC_API_PLAN : 'developer'}/v2/posts/?auth_token=${encodeURIComponent(cpKey)}&kind=news`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (!res.ok) throw new Error('CryptoPanic HTTP ' + res.status);
        {
          const data = (await res.json()) as {
            results?: Array<{ id: number; title: string; url: string; published_at: string; domain: string }>;
          };
          for (const post of (data.results || []).slice(0, 15)) {
            const publishedAt = Date.parse(post.published_at);
            const url = post.url || `https://cryptopanic.com/news/${post.id}/`;
            if (!post.title || !validNewsUrl(url) || !Number.isFinite(publishedAt) || publishedAt > Date.now() + 300_000) continue;
            const { sentiment, score, category } = scoreSentiment(post.title);
            insertStmt.run(
              `CryptoPanic:${post.id}`,
              post.title,
              post.domain || 'CryptoPanic',
              url,
              new Date(publishedAt).toISOString(),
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

    await economicCalendar;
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
