import fs from 'node:fs';
import path from 'node:path';

export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function discoverTranscriptFiles(dataRoots) {
  const files = [];
  for (const rootDir of dataRoots || []) {
    if (!rootDir || !fs.existsSync(rootDir)) {
      continue;
    }
    let entries;
    try {
      entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const conversationId = entry.name;
      const transcriptPath = path.join(rootDir, conversationId, '.system_generated', 'logs', 'transcript.jsonl');
      if (fs.existsSync(transcriptPath)) {
        files.push({ conversationId, transcriptPath });
      }
    }
  }
  return files;
}

function parseTranscriptRecords(filePath, conversationId) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const records = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      // Ignore partial or malformed trailing JSON lines while a session is writing.
      continue;
    }
    if (!parsed || parsed.type !== 'PLANNER_RESPONSE') {
      continue;
    }
    const timestampMs = Date.parse(parsed.created_at || '');
    if (!Number.isFinite(timestampMs)) {
      continue;
    }
    const inputTokens = Number(parsed.input_tokens) || 0;
    const cacheReadTokens = Number(parsed.cache_read_tokens) || 0;
    const outputTokens = Number(parsed.output_tokens) || 0;
    records.push({
      conversationId,
      timestampMs,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : 'unknown',
      inputTokens,
      cacheReadTokens,
      outputTokens,
      netTokens: inputTokens + outputTokens,
      weightedTokens: inputTokens + outputTokens + Math.round(cacheReadTokens * 0.1),
      totalTokens: inputTokens + outputTokens + cacheReadTokens,
    });
  }

  return records;
}

function createEmptyWindow() {
  return {
    invocations: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    netTokens: 0,
    weightedTokens: 0,
    totalTokens: 0,
    earliestEventAt: null,
    latestEventAt: null,
    byModel: [],
  };
}

export function summarizeRecords(records, startMs, endMs) {
  const windowStats = createEmptyWindow();
  const modelMap = new Map();
  let earliestMs = Infinity;
  let latestMs = -Infinity;

  for (const rec of records) {
    if (rec.timestampMs < startMs || rec.timestampMs > endMs) {
      continue;
    }
    windowStats.invocations += 1;
    windowStats.inputTokens += rec.inputTokens;
    windowStats.cacheReadTokens += rec.cacheReadTokens;
    windowStats.outputTokens += rec.outputTokens;
    windowStats.netTokens += rec.netTokens;
    windowStats.weightedTokens += rec.weightedTokens;
    windowStats.totalTokens += rec.totalTokens;

    if (rec.timestampMs < earliestMs) {
      earliestMs = rec.timestampMs;
    }
    if (rec.timestampMs > latestMs) {
      latestMs = rec.timestampMs;
    }

    const existing = modelMap.get(rec.model) || {
      model: rec.model,
      invocations: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      netTokens: 0,
      weightedTokens: 0,
      totalTokens: 0,
    };
    existing.invocations += 1;
    existing.inputTokens += rec.inputTokens;
    existing.cacheReadTokens += rec.cacheReadTokens;
    existing.outputTokens += rec.outputTokens;
    existing.netTokens += rec.netTokens;
    existing.weightedTokens += rec.weightedTokens;
    existing.totalTokens += rec.totalTokens;
    modelMap.set(rec.model, existing);
  }

  if (Number.isFinite(earliestMs)) {
    windowStats.earliestEventAt = new Date(earliestMs).toISOString();
  }
  if (Number.isFinite(latestMs)) {
    windowStats.latestEventAt = new Date(latestMs).toISOString();
  }

  windowStats.byModel = [...modelMap.values()].sort((a, b) => b.weightedTokens - a.weightedTokens);
  return windowStats;
}

export class TranscriptScanner {
  constructor(dataRoots = []) {
    this.dataRoots = dataRoots;
    this.fileCache = new Map();
  }

  setDataRoots(dataRoots) {
    this.dataRoots = dataRoots || [];
  }

  collectRecords() {
    const discovered = discoverTranscriptFiles(this.dataRoots);
    const activePaths = new Set();
    const allRecords = [];

    for (const { conversationId, transcriptPath } of discovered) {
      activePaths.add(transcriptPath);
      let stat;
      try {
        stat = fs.statSync(transcriptPath);
      } catch {
        continue;
      }

      const signature = `${stat.mtimeMs}:${stat.size}`;
      const cached = this.fileCache.get(transcriptPath);
      if (cached && cached.signature === signature) {
        allRecords.push(...cached.records);
        continue;
      }

      try {
        const records = parseTranscriptRecords(transcriptPath, conversationId);
        this.fileCache.set(transcriptPath, { signature, records });
        allRecords.push(...records);
      } catch {
        continue;
      }
    }

    for (const cachedPath of this.fileCache.keys()) {
      if (!activePaths.has(cachedPath)) {
        this.fileCache.delete(cachedPath);
      }
    }

    allRecords.sort((a, b) => a.timestampMs - b.timestampMs);
    return allRecords;
  }

  scan(nowMs = Date.now()) {
    const allRecords = this.collectRecords();
    const fiveHourStart = nowMs - FIVE_HOURS_MS;
    const weeklyStart = nowMs - SEVEN_DAYS_MS;

    const localNow = new Date(nowMs);
    const todayStart = new Date(
      localNow.getFullYear(),
      localNow.getMonth(),
      localNow.getDate(),
      0,
      0,
      0,
      0
    ).getTime();

    const fiveHour = summarizeRecords(allRecords, fiveHourStart, nowMs);
    const weekly = summarizeRecords(allRecords, weeklyStart, nowMs);
    const today = summarizeRecords(allRecords, todayStart, nowMs);

    const lastRecord = allRecords.length > 0 ? allRecords[allRecords.length - 1] : null;

    return {
      scannedAt: new Date(nowMs).toISOString(),
      transcriptFilesCount: this.fileCache.size,
      totalRecordsScanned: allRecords.length,
      lastEvent: lastRecord
        ? {
            conversationId: lastRecord.conversationId,
            model: lastRecord.model,
            at: new Date(lastRecord.timestampMs).toISOString(),
          }
        : null,
      fiveHour,
      weekly,
      today,
      records: allRecords,
    };
  }
}
