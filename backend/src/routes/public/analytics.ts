import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

export const publicAnalyticsRouter = Router();

export const ANALYTICS_ROW_ID = 'site-analytics';
const LEGACY_SETTINGS_ANALYTICS_ID = 'analytics';

export type AnalyticsCategory = 'catalog' | 'whatsapp' | 'agenda' | 'social' | 'page' | 'other';

export interface LinkStatItem {
  key: string;
  label: string;
  category: AnalyticsCategory;
  url?: string;
  clicks: number;
  lastClickedAt: string;
  daily: Record<string, number>;
}

export interface AnalyticsStore {
  totalVisits: number;
  totalClicks: number;
  items: Record<string, LinkStatItem>;
  updatedAt: string;
}

export function getLimaDateKey(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function emptyAnalyticsStore(): AnalyticsStore {
  return {
    totalVisits: 0,
    totalClicks: 0,
    items: {},
    updatedAt: new Date().toISOString(),
  };
}

export async function readAnalyticsStore(): Promise<AnalyticsStore> {
  // Clean up legacy BusinessSettings(id='analytics') row if present and migrate its data
  let legacyJson: string | null = null;
  try {
    const legacyRow = await prisma.businessSettings.findUnique({
      where: { id: LEGACY_SETTINGS_ANALYTICS_ID },
    });
    if (legacyRow) {
      legacyJson = legacyRow.generalTexts || null;
      await prisma.businessSettings.delete({ where: { id: LEGACY_SETTINGS_ANALYTICS_ID } }).catch(() => {});
    }
  } catch {
    // Non-blocking cleanup
  }

  const row = await prisma.eventConfig.findUnique({
    where: { id: ANALYTICS_ROW_ID },
  });

  const rawJson = row?.actividadJson || legacyJson;
  if (!rawJson) return emptyAnalyticsStore();
  try {
    const parsed = JSON.parse(rawJson);
    const store: AnalyticsStore = {
      totalVisits: Number(parsed?.totalVisits) || 0,
      totalClicks: Number(parsed?.totalClicks) || 0,
      items: parsed?.items && typeof parsed.items === 'object' ? parsed.items : {},
      updatedAt: parsed?.updatedAt || new Date().toISOString(),
    };
    if (!row && legacyJson) {
      await writeAnalyticsStore(store).catch(() => {});
    }
    return store;
  } catch {
    return emptyAnalyticsStore();
  }
}

export async function writeAnalyticsStore(store: AnalyticsStore): Promise<void> {
  const payload = JSON.stringify(store);
  await prisma.eventConfig.upsert({
    where: { id: ANALYTICS_ROW_ID },
    update: { actividadJson: payload },
    create: {
      id: ANALYTICS_ROW_ID,
      titulo: 'Site Analytics Store',
      subtitulo: 'Internal analytics counters',
      fecha: 'N/A',
      actividadJson: payload,
    },
  });
}

function pruneOldDaily(daily: Record<string, number>): Record<string, number> {
  const keys = Object.keys(daily).sort();
  if (keys.length <= 45) return daily;
  const kept: Record<string, number> = {};
  for (const k of keys.slice(-45)) {
    kept[k] = daily[k];
  }
  return kept;
}

const VALID_CATEGORIES = new Set<AnalyticsCategory>([
  'catalog',
  'whatsapp',
  'agenda',
  'social',
  'page',
  'other',
]);

// POST /api/analytics/track
publicAnalyticsRouter.post('/track', async (req: Request, res: Response): Promise<void> => {
  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const rawKey = String(body?.key || '').trim().slice(0, 120);
    const rawLabel = String(body?.label || '').trim().slice(0, 160);
    const rawCat = String(body?.category || 'other').trim().toLowerCase() as AnalyticsCategory;
    const rawUrl = body?.url ? String(body.url).trim().slice(0, 500) : undefined;

    if (!rawKey) {
      res.status(400).json({ success: false, message: 'key is required' });
      return;
    }

    const category: AnalyticsCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'other';
    const label = rawLabel || rawKey;
    const nowIso = new Date().toISOString();
    const todayKey = getLimaDateKey();

    const store = await readAnalyticsStore();
    const prev = store.items[rawKey];
    const daily = pruneOldDaily({
      ...(prev?.daily || {}),
      [todayKey]: (prev?.daily?.[todayKey] || 0) + 1,
    });

    store.items[rawKey] = {
      key: rawKey,
      label,
      category,
      url: rawUrl || prev?.url,
      clicks: (prev?.clicks || 0) + 1,
      lastClickedAt: nowIso,
      daily,
    };

    if (category === 'page') {
      store.totalVisits += 1;
    } else {
      store.totalClicks += 1;
    }
    store.updatedAt = nowIso;

    await writeAnalyticsStore(store);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
