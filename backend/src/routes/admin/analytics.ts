import { Router, Response } from 'express';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import {
  emptyAnalyticsStore,
  getLimaDateKey,
  readAnalyticsStore,
  writeAnalyticsStore,
} from '../public/analytics';

export const adminAnalyticsRouter = Router();
adminAnalyticsRouter.use(requireAuth);

function getRecentDateKeys(days: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    keys.push(getLimaDateKey(d));
  }
  return keys;
}

// GET /api/admin/analytics
adminAnalyticsRouter.get('/', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const store = await readAnalyticsStore();
    const todayKey = getLimaDateKey();
    const last7Keys = new Set(getRecentDateKeys(7));

    const allItems = Object.values(store.items || {});

    let todayVisits = 0;
    let todayClicks = 0;
    let last7DaysClicks = 0;
    let whatsappTotalClicks = 0;

    for (const item of allItems) {
      const todayCount = item.daily?.[todayKey] || 0;
      let weekCount = 0;
      for (const [dKey, cnt] of Object.entries(item.daily || {})) {
        if (last7Keys.has(dKey)) weekCount += cnt;
      }

      if (item.category === 'page') {
        todayVisits += todayCount;
      } else {
        todayClicks += todayCount;
        last7DaysClicks += weekCount;
      }

      if (item.category === 'whatsapp' || item.category === 'agenda') {
        whatsappTotalClicks += item.clicks;
      }
    }

    // Build WhatsApp clicks lookup by catalog suffix (e.g. "whatsapp:papeleria" -> "papeleria")
    const waByCatalogSlug = new Map<string, number>();
    for (const item of allItems) {
      if (item.category === 'whatsapp' && item.key.startsWith('whatsapp:')) {
        const slug = item.key.slice('whatsapp:'.length);
        waByCatalogSlug.set(slug, item.clicks);
      }
    }

    const catalogItems = allItems
      .filter((i) => i.category === 'catalog')
      .map((i) => {
        const slug = i.key.startsWith('catalog:') ? i.key.slice('catalog:'.length) : i.key;
        const todayCount = i.daily?.[todayKey] || 0;
        return {
          key: i.key,
          slug,
          label: i.label,
          url: i.url,
          clicks: i.clicks,
          todayClicks: todayCount,
          waClicks: waByCatalogSlug.get(slug) || 0,
          lastClickedAt: i.lastClickedAt,
        };
      })
      .sort((a, b) => b.clicks - a.clicks || b.waClicks - a.waClicks);

    const totalCatalogClicks = catalogItems.reduce((s, c) => s + c.clicks, 0);
    const catalogRanking = catalogItems.map((c, idx) => ({
      ...c,
      rank: idx + 1,
      sharePct: totalCatalogClicks > 0 ? Math.round((c.clicks / totalCatalogClicks) * 100) : 0,
    }));

    const otherLinks = allItems
      .filter((i) => i.category !== 'page' && i.category !== 'catalog')
      .map((i) => ({
        key: i.key,
        label: i.label,
        category: i.category,
        url: i.url,
        clicks: i.clicks,
        todayClicks: i.daily?.[todayKey] || 0,
        lastClickedAt: i.lastClickedAt,
      }))
      .sort((a, b) => b.clicks - a.clicks);

    res.json({
      success: true,
      data: {
        totalVisits: store.totalVisits,
        totalClicks: store.totalClicks,
        todayVisits,
        todayClicks,
        last7DaysClicks,
        whatsappTotalClicks,
        totalCatalogClicks,
        mostViewedCatalog: catalogRanking[0] || null,
        catalogRanking,
        otherLinks,
        updatedAt: store.updatedAt,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/admin/analytics/reset
adminAnalyticsRouter.delete('/reset', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await writeAnalyticsStore(emptyAnalyticsStore());
    res.json({ success: true, message: 'Contadores reiniciados correctamente' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
