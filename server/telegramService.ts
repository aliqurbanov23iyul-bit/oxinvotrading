import { db, getSettings, writeSystemLog } from './db';
import { getActiveSignals, getSignalByUid, getSignals } from './signalService';
import { getPaperAccount, getPaperSummary } from './paperTrading';
import { binanceService } from './binanceService';
import type { SignalRecord, TelegramAllowEntry, TelegramMessageLog } from '../shared/types';

export interface TelegramBotStatus {
  configured: boolean;
  connected: boolean;
  polling: boolean;
  botName: string | null;
  botUsername: string | null;
  lastPollAt: string | null;
  lastError: string | null;
}

class TelegramService {
  private pollingActive = false;
  private pollOffset = 0;
  private pollTimer: NodeJS.Timeout | null = null;
  private runtimeStatusProvider: (() => { botRunning: boolean; uptimeSec: number; todaySignals: number }) | null = null;

  public status: TelegramBotStatus = {
    configured: false,
    connected: false,
    polling: false,
    botName: null,
    botUsername: null,
    lastPollAt: null,
    lastError: null,
  };

  public setRuntimeStatusProvider(fn: () => { botRunning: boolean; uptimeSec: number; todaySignals: number }) {
    this.runtimeStatusProvider = fn;
  }

  private getToken(): string | null {
    const t = process.env.TELEGRAM_BOT_TOKEN?.trim();
    return t && t.length > 10 ? t : null;
  }

  private async apiCall<T = unknown>(method: string, body?: Record<string, unknown>): Promise<T> {
    const token = this.getToken();
    if (!token) throw new Error('TELEGRAM_BOT_TOKEN konfiqurasiya edilməyib.');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 32000);
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const json = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!json.ok) {
      throw new Error(json.description || `Telegram API xətası (${method})`);
    }
    return json.result as T;
  }

  public async initializeAndStart() {
    const token = this.getToken();
    if (!token) {
      this.status.configured = false;
      this.status.connected = false;
      this.status.polling = false;
      this.status.botName = null;
      this.status.botUsername = null;
      return;
    }

    this.status.configured = true;
    try {
      const me = await this.apiCall<{ id: number; first_name: string; username: string }>('getMe');
      this.status.botName = me.first_name;
      this.status.botUsername = me.username;
      this.status.connected = true;
      this.status.lastError = null;
      writeSystemLog('INFO', 'Telegram', `Telegram bot qoşuldu: @${me.username}`);
      this.startPolling();
    } catch (err) {
      this.status.connected = false;
      this.status.lastError = err instanceof Error ? err.message : String(err);
      writeSystemLog('ERROR', 'Telegram', `Telegram bot bağlantısı alınmadı: ${this.status.lastError}`);
    }
  }

  public startPolling() {
    if (this.pollingActive || !this.getToken()) return;
    this.pollingActive = true;
    this.status.polling = true;
    this.scheduleNextPoll(100);
  }

  public stopPolling() {
    this.pollingActive = false;
    this.status.polling = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private scheduleNextPoll(delayMs: number) {
    if (!this.pollingActive) return;
    this.pollTimer = setTimeout(() => this.pollLoop(), delayMs);
  }

  private async pollLoop() {
    if (!this.pollingActive) return;
    try {
      const updates = await this.apiCall<Array<Record<string, unknown>>>('getUpdates', {
        offset: this.pollOffset,
        timeout: 25,
        allowed_updates: ['message', 'callback_query'],
      });
      this.status.lastPollAt = new Date().toISOString();
      this.status.connected = true;
      this.status.lastError = null;

      for (const upd of updates) {
        const updateId = Number(upd.update_id);
        if (updateId >= this.pollOffset) this.pollOffset = updateId + 1;
        await this.handleUpdate(upd);
      }
      this.scheduleNextPoll(200);
    } catch (err) {
      this.status.lastError = err instanceof Error ? err.message : String(err);
      this.status.connected = false;
      this.scheduleNextPoll(5000);
    }
  }

  private isAllowedUser(telegramId: string): TelegramAllowEntry | null {
    const row = db
      .prepare(`SELECT * FROM telegram_allowlist WHERE telegram_id = ? AND is_active = 1`)
      .get(telegramId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: Number(row.id),
      telegramId: String(row.telegram_id),
      label: String(row.label),
      username: row.username ? String(row.username) : null,
      isActive: Number(row.is_active) === 1,
      isConnected: Number(row.is_connected) === 1,
      lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : null,
      createdAt: String(row.created_at),
    };
  }

  private logMessage(
    telegramId: string,
    direction: 'IN' | 'OUT',
    messageType: string,
    content: string,
    status: string,
    error?: string
  ) {
    db.prepare(
      `INSERT INTO telegram_messages (telegram_id, direction, message_type, content, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(telegramId, direction, messageType, content.slice(0, 1500), status, error ?? null, new Date().toISOString());
  }

  private async handleUpdate(upd: Record<string, unknown>) {
    if (upd.message && typeof upd.message === 'object') {
      const msg = upd.message as Record<string, unknown>;
      const chat = msg.chat as { id: number; type: string } | undefined;
      const from = msg.from as { id: number; username?: string } | undefined;
      const text = typeof msg.text === 'string' ? msg.text.trim() : '';

      // Strictly private chats only
      if (!chat || chat.type !== 'private' || !from || chat.id !== from.id) return;
      const tid = String(from.id);
      const allowed = this.isAllowedUser(tid);

      // Completely ignore unauthorized users (zero reply)
      if (!allowed) return;

      const nowIso = new Date().toISOString();
      db.prepare(`UPDATE telegram_allowlist SET last_seen_at = ?, username = COALESCE(?, username) WHERE telegram_id = ?`).run(
        nowIso,
        from.username || null,
        tid
      );

      this.logMessage(tid, 'IN', 'command', text || '[media]', 'RECEIVED');

      const cmd = text.split(/\s+/)[0]?.toLowerCase() || '';
      if (cmd === '/start') {
        db.prepare(`UPDATE telegram_allowlist SET is_connected = 1 WHERE telegram_id = ?`).run(tid);
        await this.sendMenu(tid);
      } else if (cmd === '/status') {
        await this.sendStatus(tid);
      } else if (cmd === '/signals') {
        await this.sendActiveSignals(tid);
      } else if (cmd === '/balance') {
        await this.sendBalance(tid);
      } else if (cmd === '/profit') {
        await this.sendProfit(tid);
      } else if (cmd === '/history') {
        await this.sendHistory(tid);
      } else if (cmd === '/market') {
        await this.sendMarketSummary(tid);
      } else if (cmd === '/help') {
        await this.sendHelp(tid);
      } else {
        await this.sendMenu(tid);
      }
      return;
    }

    if (upd.callback_query && typeof upd.callback_query === 'object') {
      const cb = upd.callback_query as Record<string, unknown>;
      const from = cb.from as { id: number } | undefined;
      const msg = cb.message as { chat?: { id: number; type: string } } | undefined;
      const data = typeof cb.data === 'string' ? cb.data : '';
      const cbId = String(cb.id);

      if (!from || !msg?.chat || msg.chat.type !== 'private' || msg.chat.id !== from.id) return;
      const tid = String(from.id);
      if (!this.isAllowedUser(tid)) return;

      await this.apiCall('answerCallbackQuery', { callback_query_id: cbId }).catch(() => {});

      if (data === 'menu:status') await this.sendStatus(tid);
      else if (data === 'menu:signals') await this.sendActiveSignals(tid);
      else if (data === 'menu:balance') await this.sendBalance(tid);
      else if (data === 'menu:profit') await this.sendProfit(tid);
      else if (data === 'menu:history') await this.sendHistory(tid);
      else if (data === 'menu:market') await this.sendMarketSummary(tid);
      else if (data === 'menu:help') await this.sendHelp(tid);
      else if (data.startsWith('sig_detail:')) {
        const uid = data.replace('sig_detail:', '');
        const sig = getSignalByUid(uid);
        const text = sig
          ? `🔎 *Siqnal Təfərrüatı (${sig.signalUid})*\n\nCoin: ${sig.symbol}\nİstiqamət: ${sig.direction}\nGiriş Aralığı: ${sig.entryLow} - ${sig.entryHigh}\nR/R: ${sig.riskReward}\nEtibarlıdır: ${new Date(sig.expiresAt).toLocaleString('az-AZ')}\n\n🧠 Səbəb:\n${sig.reason}`
          : 'Siqnal tapılmadı.';
        await this.sendToUser(tid, text, 'callback_detail');
      } else if (data.startsWith('sig_status:')) {
        const uid = data.replace('sig_status:', '');
        const sig = getSignalByUid(uid);
        const text = sig
          ? `📊 *Siqnal Statusu (${sig.signalUid})*\nStatus: *${sig.status}*\nGiriş: ${sig.entryPrice}\nCari/Çıxış: ${sig.exitPrice ?? binanceService.livePrices.get(sig.symbol)?.price ?? '-'}`
          : 'Siqnal tapılmadı.';
        await this.sendToUser(tid, text, 'callback_status');
      }
    }
  }

  public async sendToUser(
    telegramId: string,
    text: string,
    messageType: string,
    replyMarkup?: Record<string, unknown>
  ): Promise<boolean> {
    if (!this.getToken()) {
      this.logMessage(telegramId, 'OUT', messageType, text, 'FAILED', 'TELEGRAM_BOT_TOKEN yoxdur');
      return false;
    }

    // Enforce backend allowlist check before sending any message
    const allowed = this.isAllowedUser(telegramId);
    if (!allowed) {
      this.logMessage(telegramId, 'OUT', messageType, text, 'BLOCKED', 'İcazə siyahısında deyil və ya deaktivdir');
      return false;
    }

    try {
      await this.apiCall('sendMessage', {
        chat_id: telegramId,
        text,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      });
      this.logMessage(telegramId, 'OUT', messageType, text, 'SENT');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logMessage(telegramId, 'OUT', messageType, text, 'FAILED', msg);
      return false;
    }
  }

  public async sendMenu(telegramId: string) {
    const text = `🔷 *OXINVO — Şəxsi AI Kripto Siqnal Sistemi*\n\nXoş gəldiniz! Aşağıdakı menyudan əməliyyat seçin:`;
    const replyMarkup = {
      inline_keyboard: [
        [
          { text: '📊 Sistem Statusu', callback_data: 'menu:status' },
          { text: '📡 Aktiv Siqnallar', callback_data: 'menu:signals' },
        ],
        [
          { text: '💼 Virtual Balans', callback_data: 'menu:balance' },
          { text: '📈 Qazanc / Zərər', callback_data: 'menu:profit' },
        ],
        [
          { text: '📜 Tarixçə', callback_data: 'menu:history' },
          { text: '🌐 Bazar Vəziyyəti', callback_data: 'menu:market' },
        ],
        [{ text: '❓ Komandalar', callback_data: 'menu:help' }],
      ],
    };
    await this.sendToUser(telegramId, text, 'menu', replyMarkup);
  }

  public async sendStatus(telegramId: string) {
    const rt = this.runtimeStatusProvider?.() ?? { botRunning: true, uptimeSec: 0, todaySignals: 0 };
    const settings = getSettings();
    const text =
      `📊 *OXINVO Sistem Statusu*\n\n` +
      `• Bot: ${rt.botRunning ? 'Aktiv' : 'Dayandırılıb'}\n` +
      `• Emergency Stop: ${settings.emergencyStop ? 'AKTİV' : 'Deaktiv'}\n` +
      `• İzlənən Coinlər: ${binanceService.status.trackedCount}\n` +
      `• WebSocket: ${binanceService.status.wsStatus}\n` +
      `• Bugünkü Siqnallar: ${rt.todaySignals}\n` +
      `• İşləmə Müddəti: ${Math.floor(rt.uptimeSec / 60)} dəq`;
    await this.sendToUser(telegramId, text, 'status');
  }

  public async sendActiveSignals(telegramId: string) {
    const active = getActiveSignals().slice(0, 8);
    if (active.length === 0) {
      await this.sendToUser(telegramId, '📡 Hazırda aktiv siqnal yoxdur.', 'signals');
      return;
    }
    const lines = active.map(
      (s) => `• *${s.symbol}* (${s.direction}) — Giriş: ${s.entryPrice} | Status: ${s.status} | ID: \`${s.signalUid}\``
    );
    await this.sendToUser(telegramId, `📡 *Aktiv Siqnallar*\n\n${lines.join('\n')}`, 'signals');
  }

  public async sendBalance(telegramId: string) {
    const spot = getPaperAccount('spot');
    const futures = getPaperAccount('futures');
    const text =
      `💼 *Paper Trading Virtual Balans*\n\n` +
      `• Spot Balans: *${spot.currentBalance.toFixed(2)} USDT* (Bloklanmış: ${spot.lockedMargin.toFixed(2)} USDT)\n` +
      `• Futures Balans: *${futures.currentBalance.toFixed(2)} USDT* (Bloklanmış: ${futures.lockedMargin.toFixed(2)} USDT)\n` +
      `• Qeyd: Leverage deaktivdir, real pul istifadə edilmir.`;
    await this.sendToUser(telegramId, text, 'balance');
  }

  public async sendProfit(telegramId: string) {
    const spot = getPaperSummary('spot');
    const futures = getPaperSummary('futures');
    const text =
      `📈 *Virtual Qazanc və Zərər*\n\n` +
      `• Spot Xalis PnL: *${spot.account.realizedPnl >= 0 ? '+' : ''}${spot.account.realizedPnl.toFixed(2)} USDT* (Win Rate: ${spot.metrics.winRatePct}%)\n` +
      `• Futures Xalis PnL: *${futures.account.realizedPnl >= 0 ? '+' : ''}${futures.account.realizedPnl.toFixed(2)} USDT* (Win Rate: ${futures.metrics.winRatePct}%)\n` +
      `• Günlük Spot PnL: ${spot.dailyPnl >= 0 ? '+' : ''}${spot.dailyPnl.toFixed(2)} USDT`;
    await this.sendToUser(telegramId, text, 'profit');
  }

  public async sendHistory(telegramId: string) {
    const recent = getSignals({ limit: 6 });
    if (recent.length === 0) {
      await this.sendToUser(telegramId, '📜 Hələ siqnal tarixçəsi yoxdur.', 'history');
      return;
    }
    const lines = recent.map(
      (s) => `• ${s.symbol} ${s.direction} (${s.status}) — PnL: ${s.pnlPct !== null ? `${s.pnlPct}%` : '-'}`
    );
    await this.sendToUser(telegramId, `📜 *Son Siqnal Tarixçəsi*\n\n${lines.join('\n')}`, 'history');
  }

  public async sendMarketSummary(telegramId: string) {
    const coins = binanceService.getCachedMarketCoins().slice(0, 6);
    if (coins.length === 0) {
      await this.sendToUser(telegramId, '🌐 Bazar məlumatı hələ yüklənməyib.', 'market');
      return;
    }
    const lines = coins.map(
      (c) => `• *${c.symbol}*: $${c.price} (${c.change24h >= 0 ? '+' : ''}${c.change24h.toFixed(2)}%) — ${c.trend}`
    );
    await this.sendToUser(telegramId, `🌐 *Bazar Vəziyyəti*\n\n${lines.join('\n')}`, 'market');
  }

  public async sendHelp(telegramId: string) {
    const text =
      `❓ *OXINVO Telegram Komandaları*\n\n` +
      `/start — Botun əsas menyusu\n` +
      `/status — Sistem statusu\n` +
      `/signals — Aktiv siqnallar\n` +
      `/balance — Virtual balans\n` +
      `/profit — Qazanc və zərər\n` +
      `/history — Əməliyyat tarixçəsi\n` +
      `/market — Bazar vəziyyəti\n` +
      `/help — Komandalar`;
    await this.sendToUser(telegramId, text, 'help');
  }

  public formatSignalMessage(sig: SignalRecord): string {
    const dateStr = new Date(sig.createdAt).toLocaleString('az-AZ');
    return (
      `🔷 OXINVO | AI SIGNAL\n\n` +
      `🪙 Coin: ${sig.symbol}\n` +
      `📈 Direction: ${sig.direction}\n` +
      `🎯 Entry: ${sig.entryPrice} (${sig.entryLow} - ${sig.entryHigh})\n` +
      `💰 Take Profit 1: ${sig.tp1}\n` +
      `💰 Take Profit 2: ${sig.tp2}\n` +
      `💰 Take Profit 3: ${sig.tp3}\n` +
      `🛑 Stop Loss: ${sig.sl}\n` +
      `⏱ Timeframe: ${sig.timeframe.toUpperCase()}\n` +
      `⚖️ Risk/Reward: ${sig.riskReward}\n` +
      `⚠️ Risk: ${sig.riskLevel}\n\n` +
      `🧠 Analiz:\n${sig.reason}\n\n` +
      `📅 Tarix və saat: ${dateStr}\n` +
      `🔖 Signal ID: ${sig.signalUid}\n\n` +
      `⚠️ _Qeyd: Bütün siqnallar test xarakterlidir və qazanc zəmanəti vermir._`
    );
  }

  public async broadcastSignal(sig: SignalRecord) {
    const allowlist = this.getAllowlist().filter((a) => a.isActive);
    if (allowlist.length === 0) return;

    const text = this.formatSignalMessage(sig);
    const replyMarkup = {
      inline_keyboard: [
        [
          { text: '🧠 Ətraflı analiz', callback_data: `sig_detail:${sig.signalUid}` },
          { text: '📊 Siqnal statusu', callback_data: `sig_status:${sig.signalUid}` },
        ],
        [
          {
            text: '📈 Binance qrafiki',
            url: `https://www.binance.com/en/trade/${sig.symbol.replace('USDT', '_USDT')}`,
          },
          { text: '💼 Virtual balans', callback_data: 'menu:balance' },
        ],
      ],
    };

    for (const user of allowlist) {
      await this.sendToUser(user.telegramId, text, 'signal', replyMarkup);
    }
  }

  public async broadcastTpSlHit(sig: SignalRecord, statusNote: string) {
    const allowlist = this.getAllowlist().filter((a) => a.isActive);
    if (allowlist.length === 0) return;

    const emoji = statusNote.includes('Stop Loss') ? '🛑' : '✅';
    const text =
      `${emoji} *OXINVO | Siqnal Nəticəsi*\n\n` +
      `🪙 Coin: ${sig.symbol} (${sig.direction})\n` +
      `📌 Nəticə: *${statusNote}*\n` +
      `🎯 Giriş: ${sig.entryPrice}\n` +
      `🏁 Qiymət: ${sig.exitPrice ?? '-'}\n` +
      `📊 Dəyişim: ${sig.pnlPct !== null ? `${sig.pnlPct >= 0 ? '+' : ''}${sig.pnlPct}%` : '-'}\n` +
      `🔖 Signal ID: ${sig.signalUid}\n\n` +
      `_Test xarakterli nəticədir, qazanc zəmanəti vermir._`;

    for (const user of allowlist) {
      await this.sendToUser(user.telegramId, text, 'tp_sl_result');
    }
  }

  public async sendTestMessage(telegramId: string): Promise<{ ok: boolean; error?: string }> {
    const text = `✅ *OXINVO Test Bildirişi*\n\nTelegram bağlantınız uğurla işləyir. Tarix: ${new Date().toLocaleString('az-AZ')}`;
    const ok = await this.sendToUser(telegramId, text, 'test');
    return ok ? { ok: true } : { ok: false, error: 'Mesaj göndərilmədi (Telegram token və ya icazə statusunu yoxlayın).' };
  }

  public getAllowlist(): TelegramAllowEntry[] {
    const rows = db.prepare(`SELECT * FROM telegram_allowlist ORDER BY created_at DESC`).all() as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => ({
      id: Number(r.id),
      telegramId: String(r.telegram_id),
      label: String(r.label),
      username: r.username ? String(r.username) : null,
      isActive: Number(r.is_active) === 1,
      isConnected: Number(r.is_connected) === 1,
      lastSeenAt: r.last_seen_at ? String(r.last_seen_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  public addAllowlistId(telegramId: string, label: string): TelegramAllowEntry {
    const cleanId = telegramId.trim();
    if (!/^\d{5,15}$/.test(cleanId)) {
      throw new Error('Telegram ID yalnız 5-15 rəqəmdən ibarət olmalıdır.');
    }
    const cleanLabel = label.trim() || `İstifadəçi ${cleanId}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO telegram_allowlist (telegram_id, label, is_active, is_connected, created_at) VALUES (?, ?, 1, 0, ?)`
    ).run(cleanId, cleanLabel, now);
    writeSystemLog('INFO', 'Telegram', `Allowlist-ə yeni Telegram ID əlavə edildi: ${cleanId}`);
    return this.getAllowlist().find((a) => a.telegramId === cleanId)!;
  }

  public toggleAllowlistId(telegramId: string, isActive: boolean) {
    db.prepare(`UPDATE telegram_allowlist SET is_active = ? WHERE telegram_id = ?`).run(isActive ? 1 : 0, telegramId);
  }

  public deleteAllowlistId(telegramId: string) {
    db.prepare(`DELETE FROM telegram_allowlist WHERE telegram_id = ?`).run(telegramId);
  }

  public getMessageHistory(limit = 60): TelegramMessageLog[] {
    const rows = db
      .prepare(`SELECT * FROM telegram_messages ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      telegramId: String(r.telegram_id),
      direction: String(r.direction) as 'IN' | 'OUT',
      messageType: String(r.message_type),
      content: String(r.content),
      status: String(r.status),
      error: r.error ? String(r.error) : null,
      createdAt: String(r.created_at),
    }));
  }
}

export const telegramService = new TelegramService();
