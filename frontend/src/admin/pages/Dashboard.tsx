import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import {
  Package,
  Layers,
  Sparkles,
  Eye,
  TrendingUp,
  MousePointerClick,
  Trophy,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  ExternalLink,
  BarChart3,
} from 'lucide-react';

interface CatalogRankItem {
  key: string;
  slug: string;
  label: string;
  url?: string;
  clicks: number;
  todayClicks: number;
  waClicks: number;
  lastClickedAt: string;
  rank: number;
  sharePct: number;
}

interface OtherLinkItem {
  key: string;
  label: string;
  category: string;
  url?: string;
  clicks: number;
  todayClicks: number;
  lastClickedAt: string;
}

interface AnalyticsSummary {
  totalVisits: number;
  totalClicks: number;
  todayVisits: number;
  todayClicks: number;
  last7DaysClicks: number;
  whatsappTotalClicks: number;
  totalCatalogClicks: number;
  mostViewedCatalog: CatalogRankItem | null;
  catalogRanking: CatalogRankItem[];
  otherLinks: OtherLinkItem[];
  updatedAt: string;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return '—';
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Hace un momento';
    if (mins < 60) return `Hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    return `Hace ${days} d`;
  } catch {
    return '—';
  }
}

export const Dashboard: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const [stats, setStats] = useState({
    totalProducts: 0,
    publishedProducts: 0,
    totalCategories: 0,
    activeCampaigns: 0,
    featuredProducts: 0,
  });
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [refreshingAnalytics, setRefreshingAnalytics] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [recentProducts, setRecentProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadAnalytics = async (showSpinner = false) => {
    try {
      if (showSpinner) setRefreshingAnalytics(true);
      const res = await apiFetch('/admin/analytics').catch(() => ({ success: false, data: null }));
      if (res?.success && res?.data) {
        setAnalytics(res.data);
      }
    } catch (error) {
      console.error('Error loading analytics:', error);
    } finally {
      setRefreshingAnalytics(false);
    }
  };

  const handleResetAnalytics = async () => {
    if (!confirm('¿Reiniciar todos los contadores de visitas y clics en links a cero?')) return;
    try {
      setResetting(true);
      await apiFetch('/admin/analytics/reset', { method: 'DELETE' });
      await loadAnalytics(false);
    } catch (error) {
      console.error('Error resetting analytics:', error);
    } finally {
      setResetting(false);
    }
  };

  const loadDashboardData = async () => {
    try {
      const [prodRes, catRes, campRes, analyticsRes] = await Promise.all([
        apiFetch('/admin/products').catch(() => ({ success: false, data: [] })),
        apiFetch('/admin/categories').catch(() => ({ success: false, data: [] })),
        apiFetch('/admin/campaigns').catch(() => ({ success: false, data: [] })),
        apiFetch('/admin/analytics').catch(() => ({ success: false, data: null })),
      ]);

      const products = prodRes.data || [];
      const categories = catRes.data || [];
      const campaigns = campRes.data || [];

      setStats({
        totalProducts: products.length,
        publishedProducts: products.filter((p: any) => p.published).length,
        featuredProducts: products.filter((p: any) => p.featured).length,
        totalCategories: categories.length,
        activeCampaigns: campaigns.filter((c: any) => c.status === 'active').length,
      });
      if (analyticsRes?.success && analyticsRes?.data) {
        setAnalytics(analyticsRes.data);
      }
      setRecentProducts(products.slice(0, 5));
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    {
      title: 'Total Productos',
      value: stats.totalProducts,
      subtitle: `${stats.publishedProducts} publicados`,
      icon: Package,
      color: 'bg-purple-50 text-[#9A80BD]',
      tab: 'products',
    },
    {
      title: 'Categorías Activas',
      value: stats.totalCategories,
      subtitle: 'En catálogo',
      icon: Layers,
      color: 'bg-pink-50 text-[#F472B6]',
      tab: 'categories',
    },
    {
      title: 'Campañas Activas',
      value: stats.activeCampaigns,
      subtitle: 'Promociones vigentes',
      icon: Sparkles,
      color: 'bg-amber-50 text-amber-600',
      tab: 'campaigns',
    },
    {
      title: 'Destacados Catálogo',
      value: stats.featuredProducts,
      subtitle: 'Con insignia especial',
      icon: Eye,
      color: 'bg-emerald-50 text-emerald-600',
      tab: 'publications',
    },
  ];

  const maxCatalogClicks = Math.max(
    1,
    ...(analytics?.catalogRanking?.map((c) => c.clicks) || [1])
  );

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#9A80BD] to-[#7D60A6] rounded-3xl p-8 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 max-w-xl space-y-2">
          <span className="text-[11px] uppercase font-bold tracking-widest text-purple-200">
            Centro de Control
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold font-['Quicksand',sans-serif]">
            ¡Bienvenido al Atelier de Ovejita Sorpresas! 🌸
          </h2>
          <p className="text-xs sm:text-sm text-purple-100 font-light leading-relaxed">
            Desde este panel puedes controlar el catálogo en tiempo real: visitas, clics en catálogos, productos, fotografías y el número de WhatsApp.
          </p>
        </div>
      </div>

      {/* Analytics Section: Link & Catalog Click Counters */}
      <div className="bg-white rounded-3xl border border-purple-200/70 p-6 space-y-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-purple-50 text-[#8A5BC4]">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                Contador de Visitas, Links y Catálogos Más Vistos
              </h3>
              <p className="text-xs text-slate-400">
                Seguimiento en tiempo real de cuánta gente revisa tus links y qué catálogo prefieren
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAnalytics(true)}
              disabled={refreshingAnalytics}
              className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#7D60A6] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingAnalytics ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleResetAnalytics}
              disabled={resetting}
              className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Reiniciar contadores a cero"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar</span>
            </button>
          </div>
        </div>

        {/* Analytics KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-50/80 to-white border border-purple-100 flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-500">Visitas a la Página</span>
              <p className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {analytics?.totalVisits ?? 0}
              </p>
              <span className="text-[11px] font-semibold text-[#8A5BC4] block">
                +{analytics?.todayVisits ?? 0} hoy
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white text-[#8A5BC4] shadow-2xs">
              <Eye className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50/80 to-white border border-blue-100 flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-500">Clics en Links</span>
              <p className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {analytics?.totalClicks ?? 0}
              </p>
              <span className="text-[11px] font-semibold text-blue-600 block">
                +{analytics?.todayClicks ?? 0} hoy · {analytics?.last7DaysClicks ?? 0} (7d)
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white text-blue-600 shadow-2xs">
              <MousePointerClick className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/90 to-white border border-amber-200 flex items-start justify-between">
            <div className="space-y-1 min-w-0 pr-2">
              <span className="text-[11px] font-semibold text-amber-800">Catálogo Más Visto 🏆</span>
              <p className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {analytics?.mostViewedCatalog?.label || 'Aún sin clics'}
              </p>
              <span className="text-[11px] font-semibold text-amber-700 block">
                {analytics?.mostViewedCatalog
                  ? `${analytics.mostViewedCatalog.clicks} vistas (${analytics.mostViewedCatalog.sharePct}%)`
                  : 'Esperando visitas'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white text-amber-500 shadow-2xs shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-white border border-emerald-100 flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-500">Clics WhatsApp / Agenda</span>
              <p className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {analytics?.whatsappTotalClicks ?? 0}
              </p>
              <span className="text-[11px] font-semibold text-emerald-600 block">
                Consultas directas
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white text-emerald-600 shadow-2xs">
              <MessageCircle className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Ranking de Catálogos + Otros Links */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Catalog Ranking */}
          <div className="lg:col-span-7 bg-slate-50/70 rounded-2xl border border-slate-200/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#8A5BC4]" />
                <span>Ranking de Catálogos Más Vistos</span>
              </h4>
              <span className="text-[11px] font-bold text-slate-400">
                {analytics?.totalCatalogClicks ?? 0} clics totales
              </span>
            </div>

            {analytics && analytics.catalogRanking.length > 0 ? (
              <div className="space-y-2.5">
                {analytics.catalogRanking.map((cat) => {
                  const pct = Math.max(8, Math.round((cat.clicks / maxCatalogClicks) * 100));
                  const isTop = cat.rank === 1;
                  return (
                    <div
                      key={cat.key}
                      className={`p-3 rounded-xl bg-white border transition-all ${
                        isTop ? 'border-amber-300 shadow-2xs' : 'border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
                              isTop
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-purple-50 text-[#8A5BC4]'
                            }`}
                          >
                            #{cat.rank}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                            {cat.label}
                          </span>
                          {cat.url && (
                            <a
                              href={cat.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-[#8A5BC4] shrink-0"
                              title="Abrir catálogo"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs">
                          <span className="font-extrabold text-slate-900 tabular-nums">
                            {cat.clicks} {cat.clicks === 1 ? 'vista' : 'vistas'}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#7D60A6]">
                            {cat.sharePct}%
                          </span>
                        </div>
                      </div>

                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-1.5">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isTop
                              ? 'bg-gradient-to-r from-amber-400 to-[#D96B91]'
                              : 'bg-gradient-to-r from-[#9A80BD] to-[#7D60A6]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                        <div className="flex items-center gap-3">
                          <span>Hoy: <strong>{cat.todayClicks}</strong></span>
                          <span>WhatsApp: <strong className="text-emerald-700">{cat.waClicks}</strong></span>
                        </div>
                        <span>Último clic: {formatRelativeTime(cat.lastClickedAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                Todavía no hay clics registrados en catálogos. Cuando alguien haga clic en "Ver catálogo", aparecerá aquí automáticamente.
              </div>
            )}
          </div>

          {/* Other Tracked Links (Agenda 2027, WhatsApp, Social) */}
          <div className="lg:col-span-5 bg-slate-50/70 rounded-2xl border border-slate-200/70 p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <MousePointerClick className="w-3.5 h-3.5 text-blue-600" />
              <span>Otros Links Revisados</span>
            </h4>

            {analytics && analytics.otherLinks.length > 0 ? (
              <div className="divide-y divide-slate-100 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                {analytics.otherLinks.map((item) => (
                  <div key={item.key} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{item.label}</div>
                      <div className="text-[10.5px] text-slate-400">
                        Hoy: {item.todayClicks} · {formatRelativeTime(item.lastClickedAt)}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-extrabold tabular-nums shrink-0">
                      {item.clicks}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                Aquí verás los clics en Agenda 2027, botones de WhatsApp y redes sociales.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              onClick={() => onNavigate(card.tab)}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer group flex items-start justify-between"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-slate-500">{card.title}</span>
                <p className="text-2xl font-bold text-slate-800">{card.value}</p>
                <span className="text-[10px] text-slate-400 block">{card.subtitle}</span>
              </div>
              <div className={`p-3 rounded-xl ${card.color} group-hover:scale-110 transition-transform`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Productos Recientes</h3>
            <p className="text-xs text-slate-400">Últimos artículos registrados en el maestro</p>
          </div>
          <button
            onClick={() => onNavigate('products')}
            className="text-xs font-bold text-[#9A80BD] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                <th className="pb-3 font-semibold">Producto</th>
                <th className="pb-3 font-semibold">SKU</th>
                <th className="pb-3 font-semibold">Precio Base</th>
                <th className="pb-3 font-semibold">Precio Final</th>
                <th className="pb-3 font-semibold">Stock</th>
                <th className="pb-3 font-semibold">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 font-semibold text-slate-800 flex items-center gap-3">
                    <img
                      src={p.images?.[0]?.url || '/images/LOGO.jpg'}
                      alt=""
                      className="w-9 h-9 rounded-lg object-cover border border-slate-100"
                    />
                    <span>{p.name}</span>
                  </td>
                  <td className="py-3 text-slate-500 font-mono text-[11px]">{p.sku}</td>
                  <td className="py-3 text-slate-500">S/ {Number(p.price).toFixed(2)}</td>
                  <td className="py-3 font-bold text-[#9A80BD]">
                    S/ {Number(p.finalPrice).toFixed(2)}
                  </td>
                  <td className="py-3 text-slate-600">{p.stock} unid.</td>
                  <td className="py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.published
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {p.published ? 'Publicado' : 'Borrador'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
