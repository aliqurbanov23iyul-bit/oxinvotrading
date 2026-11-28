import { GoogleGenAI, Type } from '@google/genai';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { db, getSettings, writeSystemLog } from './db';
import { binanceService } from './binanceService';
import type { AIModuleStatus, Candle, TechnicalEvaluation, Timeframe } from '../shared/types';

const execFileAsync = promisify(execFile);
const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

class AIEngineService {
  private geminiStats = { analysisCount: 0, errorCount: 0, lastAnalysisAt: null as string | null };
  private ollamaStats = { analysisCount: 0, errorCount: 0, lastAnalysisAt: null as string | null, lastOk: false };
  private pythonWorkerStatus: { online: boolean; lastError: string | null; packages: Record<string, boolean> } = {
    online: false,
    lastError: null,
    packages: {},
  };

  private getPythonBin(): string {
    const localBin = path.resolve('.venv', 'Scripts', 'python.exe');
    return process.env.PYTHON_BIN?.trim() || (existsSync(localBin) ? localBin : undefined) || (process.platform === 'win32' ? 'python' : 'python3');
  }

  public async checkPythonWorker(): Promise<{ online: boolean; detail: string; packages: Record<string, boolean> }> {
    const scriptPath = path.resolve(process.cwd(), 'python_engine', 'ml_worker.py');
    try {
      const { stdout } = await execFileAsync(this.getPythonBin(), [scriptPath, '--action', 'health'], {
        timeout: 8000,
      });
      const parsed = JSON.parse(stdout.trim()) as { ok: boolean; packages?: Record<string, boolean>; python?: string };
      this.pythonWorkerStatus = {
        online: Boolean(parsed.ok),
        lastError: null,
        packages: parsed.packages || {},
      };
      return {
        online: true,
        detail: `Python ${parsed.python || ''} hazırdır`,
        packages: parsed.packages || {},
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.pythonWorkerStatus = { online: false, lastError: msg, packages: {} };
      return { online: false, detail: msg, packages: {} };
    }
  }

  public getModuleCards(): AIModuleStatus[] {
    const settings = getSettings();
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const ollamaUrl = process.env.OLLAMA_BASE_URL?.trim();

    const mlRows = db.prepare(`SELECT * FROM ml_models`).all() as Array<Record<string, unknown>>;
    const mlCards: AIModuleStatus[] = mlRows.map((r) => {
      const modelType = String(r.model_type);
      const statusStr = String(r.status);
      const isTrained = statusStr === 'trained';
      const labelMap: Record<string, string> = {
        xgboost: 'XGBoost ML Mühərriki',
        lightgbm: 'LightGBM ML Mühərriki',
        random_forest: 'Random Forest ML Mühərriki',
      };
      return {
        id: modelType,
        name: labelMap[modelType] || modelType,
        category: 'ML',
        enabled: isTrained,
        status: isTrained ? 'Active' : 'Untrained',
        modelName: `${modelType} (${String(r.version)})`,
        lastAnalysisAt: r.trained_at ? String(r.trained_at) : null,
        analysisCount: Number(r.sample_count || 0),
        errorCount: 0,
        detail: String(r.notes || 'Təlim edilməmiş model proqnoz vermir.'),
        trainedVersion: String(r.version),
        accuracy: r.accuracy === null ? null : Number(r.accuracy),
      };
    });

    const geminiCard: AIModuleStatus = {
      id: 'gemini',
      name: 'Google Gemini AI',
      category: 'LLM',
      enabled: settings.aiProvider === 'gemini',
      status: !geminiConfigured ? 'Not Configured' : this.geminiStats.lastAnalysisAt ? 'Active' : 'Idle',
      modelName: geminiModel(),
      lastAnalysisAt: this.geminiStats.lastAnalysisAt,
      analysisCount: this.geminiStats.analysisCount,
      errorCount: this.geminiStats.errorCount,
      detail: geminiConfigured
        ? 'Server-side GEMINI_API_KEY mövcuddur. Yalnız əlavə analiz rəyi kimi istifadə olunur.'
        : 'Not Configured — GEMINI_API_KEY təyin edilməyib.',
    };

    const ollamaCard: AIModuleStatus = {
      id: 'ollama',
      name: 'Ollama Local AI',
      category: 'LLM',
      enabled: settings.aiProvider === 'ollama',
      status: !ollamaUrl
        ? 'Not Configured'
        : this.ollamaStats.lastOk
          ? settings.aiProvider === 'ollama'
            ? 'Active'
            : 'Idle'
          : 'Offline',
      modelName: process.env.OLLAMA_MODEL || 'llama3.1',
      lastAnalysisAt: this.ollamaStats.lastAnalysisAt,
      analysisCount: this.ollamaStats.analysisCount,
      errorCount: this.ollamaStats.errorCount,
      detail: ollamaUrl
        ? `Lokal ünvan: ${ollamaUrl}`
        : 'Not Configured — OLLAMA_BASE_URL təyin edilməyib.',
    };

    return [...mlCards, geminiCard, ollamaCard];
  }

  public async testConnection(moduleId: string): Promise<{ ok: boolean; status: string; message: string }> {
    if (moduleId === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return { ok: false, status: 'Not Configured', message: 'GEMINI_API_KEY mühit dəyişəni təyin edilməyib.' };
      }
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { timeout: 10_000 },
        });
        const response = await ai.models.generateContent({
          model: geminiModel(),
          contents: 'Cavabı yalnız bir sözlə ver: HAZIR',
        });
        this.geminiStats.lastAnalysisAt = new Date().toISOString();
        return {
          ok: true,
          status: 'Active',
          message: `Google Gemini bağlantısı uğurludur (${(response.text || 'HAZIR').trim().slice(0, 40)}).`,
        };
      } catch (err) {
        this.geminiStats.errorCount++;
        const msg = err instanceof Error ? err.message : String(err);
        return { ok: false, status: 'Error', message: `Gemini xətası: ${msg}` };
      }
    }

    if (moduleId === 'ollama') {
      const base = process.env.OLLAMA_BASE_URL?.trim();
      if (!base) {
        return { ok: false, status: 'Not Configured', message: 'OLLAMA_BASE_URL təyin edilməyib.' };
      }
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        const res = await fetch(`${base.replace(/\/$/, '')}/api/tags`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.ollamaStats.lastOk = true;
        return { ok: true, status: 'Active', message: 'Ollama lokal serveri əlçatandır.' };
      } catch (err) {
        this.ollamaStats.lastOk = false;
        this.ollamaStats.errorCount++;
        return { ok: false, status: 'Offline', message: `Ollama əlçatan deyil: ${err instanceof Error ? err.message : String(err)}` };
      }
    }

    // ML models check Python worker
    const py = await this.checkPythonWorker();
    if (!py.online) {
      return { ok: false, status: 'Offline', message: `Python Worker xətası: ${py.detail}` };
    }
    const pkgReady = py.packages[moduleId] ?? false;
    return {
      ok: pkgReady,
      status: pkgReady ? 'Ready' : 'Missing Package',
      message: pkgReady
        ? `${moduleId} kitabxanası quraşdırılıb. Təlim üçün hazırdır.`
        : `Python işləyir, lakin '${moduleId}' paketi quraşdırılmayıb (pip install -r requirements.txt).`,
    };
  }

  public async trainMLModel(modelType: 'xgboost' | 'lightgbm' | 'random_forest', symbol = 'BTCUSDT'): Promise<{
    ok: boolean;
    message: string;
  }> {
    if (!['xgboost', 'lightgbm', 'random_forest'].includes(modelType) || !/^[A-Z0-9]{2,20}USDT$/.test(symbol)) {
      return { ok: false, message: 'Model və ya simvol yanlışdır.' };
    }
    const candles = (await binanceService.fetchKlines(symbol, '15m', 500)).filter((candle) => candle.closeTime <= Date.now());
    if (candles.length < 150) {
      throw new Error('Model təlimi üçün yetərli tarixi şam məlumatı yoxdur.');
    }

    const scriptPath = path.resolve(process.cwd(), 'python_engine', 'ml_worker.py');
    const payload = JSON.stringify({ model_type: modelType, symbol, candles });

    const { stdout } = await new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
      const child = execFile(
        this.getPythonBin(),
        [scriptPath, '--action', 'train'],
        { timeout: 30000, maxBuffer: 4 * 1024 * 1024 },
        (err, out, errOut) => {
          if (err) reject(new Error(errOut || err.message));
          else resolve({ stdout: out, stderr: errOut });
        }
      );
      child.stdin?.on('error', reject);
      child.stdin?.write(payload);
      child.stdin?.end();
    });

    const result = JSON.parse(stdout.trim()) as {
      ok: boolean;
      error?: string;
      version?: string;
      accuracy?: number;
      precision?: number;
      samples?: number;
      artifact_path?: string;
      baseline?: number;
    };

    if (!result.ok) {
      return { ok: false, message: result.error || 'Model təlimi alınmadı.' };
    }

    if ((result.accuracy ?? 0) <= (result.baseline ?? 1)) {
      return { ok: false, message: 'Model sadə baza göstəricisini üstələmədi və aktivləşdirilmədi.' };
    }
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE ml_models SET
        version = ?, status = 'trained', accuracy = ?, precision_score = ?,
        sample_count = ?, trained_at = ?, artifact_path = ?,
        notes = ?
      WHERE model_type = ?
    `).run(
      result.version || 'v1',
      result.accuracy ?? null,
      result.precision ?? null,
      result.samples ?? candles.length,
      now,
      result.artifact_path ?? null,
      `Out-of-sample test dəqiqliyi: ${((result.accuracy ?? 0) * 100).toFixed(1)}% (${symbol})`,
      modelType
    );

    writeSystemLog('INFO', 'AIEngine', `${modelType} modeli ${symbol} üzərində təlim edildi (${result.version}).`);
    return {
      ok: true,
      message: `${modelType} uğurla təlim edildi (${result.version}, dəqiqlik: ${((result.accuracy ?? 0) * 100).toFixed(1)}%).`,
    };
  }

  public async predictIfTrained(
    symbol: string,
    timeframe: Timeframe,
    candles: Candle[]
  ): Promise<{ direction: 'LONG' | 'SHORT' | 'NEUTRAL'; isTrained: boolean } | null> {
    if (timeframe !== '15m') return null;
    const rows = db.prepare("SELECT artifact_path FROM ml_models WHERE status = 'trained' AND accuracy >= 0.55 ORDER BY accuracy DESC")
      .all() as Array<{ artifact_path: string | null }>;
    const matching = rows.find((row) => row.artifact_path && path.basename(row.artifact_path).split('_').at(-2) === symbol);
    if (!matching?.artifact_path || !existsSync(matching.artifact_path)) return null;
    try {
      const payload = JSON.stringify({ artifact_path: matching.artifact_path, candles });
      const output = await new Promise<string>((resolve, reject) => {
        const child = execFile(this.getPythonBin(), ['python_engine/ml_worker.py', '--action', 'predict'],
          { timeout: 10_000 }, (error, stdout) => error ? reject(error) : resolve(stdout));
        child.stdin?.on('error', reject);
        child.stdin?.end(payload);
      });
      const result = JSON.parse(output) as { bullish?: boolean };
      if (typeof result.bullish !== 'boolean') return null;
      return { direction: result.bullish ? 'LONG' : 'NEUTRAL', isTrained: true };
    } catch {
      return null;
    }
  }

  public async reviewSetup(
    symbol: string,
    timeframe: Timeframe,
    tech: TechnicalEvaluation,
    price: number
  ): Promise<string | null> {
    const settings = getSettings();
    if (settings.aiProvider === 'ollama') {
      const base = process.env.OLLAMA_BASE_URL;
      if (!base) return null;
      const model = process.env.OLLAMA_MODEL || 'llama3.1';
      try {
        const response = await fetch(new URL('/api/generate', base), {
          method: 'POST', headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(12_000),
          body: JSON.stringify({ model, stream: false,
            prompt: `In Azerbaijani, give one brief risk observation for ${symbol} ${timeframe}. Price: ${price}; RSI: ${tech.indicators.rsi14}; trend: ${tech.indicators.trend}.` }),
        });
        if (!response.ok) throw new Error('Ollama HTTP ' + response.status);
        const data = await response.json() as { response?: string };
        const note = data.response?.trim().slice(0, 500);
        if (!note) return null;
        this.ollamaStats.lastOk = true;
        this.ollamaStats.lastAnalysisAt = new Date().toISOString();
        this.ollamaStats.analysisCount++;
        db.prepare("INSERT INTO ai_decisions (symbol, timeframe, provider, model, decision, reasoning, created_at) VALUES (?, ?, 'ollama', ?, ?, ?, ?)")
          .run(symbol, timeframe, model, tech.direction, note, this.ollamaStats.lastAnalysisAt);
        return note;
      } catch {
        this.ollamaStats.lastOk = false;
        this.ollamaStats.errorCount++;
        return null;
      }
    }
    if (settings.aiProvider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) return null;
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { timeout: 10_000 },
        });
        const prompt =
          `Kripto bazar analizi (${symbol}, ${timeframe}, qiymət: ${price}):\n` +
          `Texniki istiqamət: ${tech.direction}, RSI: ${tech.indicators.rsi14.toFixed(1)}, ` +
          `ADX: ${tech.indicators.adx14.toFixed(1)}, Trend: ${tech.indicators.trend}.\n` +
          `Azərbaycan dilində 1 qısa cümləlik obyektiv risk/kontekst qeydi yaz.`;

        const res = await ai.models.generateContent({
          model: geminiModel(),
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                note: { type: Type.STRING },
              },
            },
          },
        });
        this.geminiStats.analysisCount++;
        this.geminiStats.lastAnalysisAt = new Date().toISOString();
        const parsed = JSON.parse((res.text || '{}').trim()) as { note?: string };
        if (parsed.note) {
          db.prepare(
            `INSERT INTO ai_decisions (symbol, timeframe, provider, model, decision, reasoning, created_at) VALUES (?, ?, 'gemini', ?, ?, ?, ?)`
          ).run(symbol, timeframe, geminiModel(), tech.direction, parsed.note, new Date().toISOString());
          return `AI Qeydi: ${parsed.note}`;
        }
      } catch (err) {
        this.geminiStats.errorCount++;
        writeSystemLog('WARN', 'AIEngine', `Gemini analiz xətası: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return null;
  }

  public getWorkerHealth() {
    return this.pythonWorkerStatus;
  }
}

export const aiEngine = new AIEngineService();
