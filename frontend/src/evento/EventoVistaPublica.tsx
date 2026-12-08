import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Crown,
  LayoutGrid,
  Palette,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { EventAttendee, EventState } from './api';
import { PASTOR_META, TEAM_META, eventoFetch } from './api';

type PublicTab = 'mesas' | 'equipos';

interface PublicTableUnit {
  key: string;
  titulo: string;
  tag: string;
  members: EventAttendee[];
  total: number;
  esPastor: boolean;
  tieneLider: boolean;
  mesaNumero: number | null;
}

function formatMesa(mesaNumero: number | null, esPastor: boolean, modoPastores: string): string {
  if (esPastor && modoPastores === 'MESA_PASTORAL') return 'Mesa Pastoral';
  if (esPastor && modoPastores === 'EXCLUIR') return 'Sin asignar';
  if (mesaNumero === 0) return 'Mesa Pastoral';
  if (typeof mesaNumero === 'number' && mesaNumero > 0) return `Mesa ${mesaNumero}`;
  return 'Sin asignar';
}

export const EventoVistaPublica: React.FC = () => {
  const [state, setState] = useState<EventState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<PublicTab>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p === 'equipos') return 'equipos';
    }
    return 'mesas';
  });
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState<number>(-1);
  const [copied, setCopied] = useState(false);

  const loadState = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const res = await eventoFetch<{ success: boolean; data: EventState }>('/estado');
      if (res.success && res.data) {
        setState(res.data);
      }
    } catch (e: any) {
      setError(e.message || 'No se pudo cargar la información del evento');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/evento/vista${tab === 'equipos' ? '?tab=equipos' : ''}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  };

  const computed = useMemo(() => {
    if (!state) return null;
    const { people, pastors, config } = state;

    const teamStats = TEAM_META.map((t) => {
      const list = [...people, ...pastors]
        .filter((x) => x.grupo === t.id)
        .sort(
          (a, b) =>
            Number(b.esPastor) - Number(a.esPastor) ||
            Number(b.lider) - Number(a.lider) ||
            b.total - a.total ||
            a.nombre.localeCompare(b.nombre)
        );
      const total = list.reduce((s, x) => s + x.total, 0);
      const lideres = list.filter((x) => x.lider).length;
      return { ...t, list, total, lideres };
    });

    const pastorsWithoutColor = pastors.filter((p) => p.grupo < 0 || p.grupo > 3);
    const totalPersonas = people.reduce((s, x) => s + x.total, 0);
    const totalPastores = pastors.reduce((s, p) => s + p.total, 0);

    const byTag = new Map<string, PublicTableUnit>();
    const tableUnits: PublicTableUnit[] = [];

    const pushPerson = (p: EventAttendee) => {
      const tag = (p.familiaTag || '').trim();
      if (config.agruparVinculos && tag && !p.separadoDeVinculo) {
        const k = 'TAG:' + tag.toLowerCase();
        if (!byTag.has(k)) {
          const u: PublicTableUnit = {
            key: k,
            titulo: `Familia ${tag}`,
            tag,
            members: [],
            total: 0,
            esPastor: false,
            tieneLider: false,
            mesaNumero: p.mesaNumero,
          };
          byTag.set(k, u);
          tableUnits.push(u);
        }
        const u = byTag.get(k)!;
        u.members.push(p);
        u.total += p.total;
        if (p.esPastor) u.esPastor = true;
        if (p.lider) u.tieneLider = true;
        if (!u.mesaNumero && p.mesaNumero) u.mesaNumero = p.mesaNumero;
      } else {
        tableUnits.push({
          key: 'ID:' + p.id,
          titulo: p.nombre,
          tag: '',
          members: [p],
          total: p.total,
          esPastor: p.esPastor,
          tieneLider: p.lider,
          mesaNumero: p.mesaNumero,
        });
      }
    };

    people.forEach(pushPerson);
    if (config.modoPastores === 'MEZCLAR') {
      pastors.forEach(pushPerson);
    }

    const mesas = Array.from({ length: config.numMesas }, (_, i) => {
      const num = i + 1;
      const uList = tableUnits.filter((u) => u.mesaNumero === num);
      const sillas = uList.reduce((s, u) => s + u.total, 0);
      const colorTotals = [0, 0, 0, 0, 0];
      for (const u of uList) {
        for (const mb of u.members) {
          const idx = mb.grupo >= 0 && mb.grupo <= 3 ? mb.grupo : mb.esPastor ? 4 : 0;
          colorTotals[idx] += mb.total;
        }
      }
      return { num, uList, sillas, colorTotals };
    });

    const allAttendees = [...people, ...pastors];

    return {
      teamStats,
      pastorsWithoutColor,
      totalPersonas,
      totalPastores,
      mesas,
      allAttendees,
    };
  }, [state]);

  const quickResults = useMemo(() => {
    if (!state || !computed) return [];
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return computed.allAttendees.filter((a) => {
      const team = a.grupo >= 0 && a.grupo <= 3 ? TEAM_META[a.grupo] : a.esPastor ? PASTOR_META : TEAM_META[0];
      const mesaStr = formatMesa(a.mesaNumero, a.esPastor, state.config.modoPastores);
      return `${a.nombre} ${a.detalle} ${a.familiaTag} ${team.nombre} ${mesaStr}`.toLowerCase().includes(q);
    });
  }, [search, state, computed]);

  if (loading || !state || !computed) {
    return (
      <div className="min-h-screen bg-[#EEF3F9] flex items-center justify-center p-6">
        {error ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center space-y-3 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Error al cargar la vista del evento</h2>
            <p className="text-xs text-slate-600">{error}</p>
            <button
              onClick={() => loadState()}
              className="px-4 py-2 rounded-lg bg-[#0A2547] text-white text-xs font-bold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-2 border-[#0A2547] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-600">Cargando mesas y grupos de colores...</p>
          </div>
        )}
      </div>
    );
  }

  const q = search.trim().toLowerCase();

  return (
    <div className="min-h-screen bg-[#EEF3F9] text-slate-900 flex flex-col">
      {/* Top Hero Banner */}
      <header className="bg-gradient-to-br from-[#071B36] via-[#0B2A52] to-[#154580] text-white px-4 sm:px-6 pt-7 pb-14">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-sky-200">
                <Calendar className="w-3.5 h-3.5 text-amber-300" />
                <span>{state.config.fecha} · Vista Oficial de Agrupación</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{state.config.titulo}</h1>
              <p className="text-xs sm:text-sm text-sky-100/85">
                Consulta cómo se agruparon las mesas y los equipos por color en tiempo real
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleCopyLink}
                className="px-3.5 py-2 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 text-xs font-bold hover:bg-emerald-500/30 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'Link copiado' : 'Compartir Link'}</span>
              </button>
              <button
                onClick={() => loadState(true)}
                disabled={refreshing}
                className="px-3.5 py-2 rounded-full bg-white/10 border border-white/20 text-white text-xs font-bold hover:bg-white/20 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {/* Summary Pills */}
          <div className="mt-5 flex flex-wrap gap-2.5 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-bold inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-300" />
              {computed.totalPersonas + computed.totalPastores} personas
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-bold inline-flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-amber-300" />
              {state.config.numMesas} mesas
              {state.config.modoPastores === 'MESA_PASTORAL' ? ' + 1 Pastoral' : ''}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-bold inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-emerald-300" />4 grupos de colores
            </span>
          </div>
        </div>
      </header>

      {/* Floating Search + Tab Switcher */}
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 -mt-8 space-y-5 flex-1 pb-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-md space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="¿En qué mesa y color estoy? Busca tu nombre o familia..."
                className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-2.5 p-1 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Segmented Tab Switcher */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0">
              <button
                onClick={() => setTab('mesas')}
                className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  tab === 'mesas'
                    ? 'bg-[#0A2547] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Ver Mesas ({state.config.numMesas})</span>
              </button>
              <button
                onClick={() => setTab('equipos')}
                className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  tab === 'equipos'
                    ? 'bg-[#0A2547] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Grupos de Colores (4)</span>
              </button>
            </div>
          </div>

          {/* Color filter pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Filtrar color:</span>
            <button
              onClick={() => setColorFilter(-1)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                colorFilter === -1
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Todos
            </button>
            {TEAM_META.map((tm) => (
              <button
                key={tm.id}
                onClick={() => setColorFilter(colorFilter === tm.id ? -1 : tm.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  colorFilter === tm.id ? 'text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
                style={
                  colorFilter === tm.id
                    ? { backgroundColor: tm.hex, borderColor: tm.hex }
                    : { borderColor: tm.softBorder }
                }
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: colorFilter === tm.id ? '#fff' : tm.hex,
                  }}
                />
                <span>{tm.corto}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Instant Search Match Card */}
        {q && (
          <div className="bg-white border-2 border-blue-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-200 flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-900">
                Resultados para "{search.trim()}" ({quickResults.length})
              </span>
            </div>
            {quickResults.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {quickResults.map((a) => {
                  const tm = a.grupo >= 0 && a.grupo <= 3 ? TEAM_META[a.grupo] : a.esPastor ? PASTOR_META : TEAM_META[0];
                  const mesaLabel = formatMesa(a.mesaNumero, a.esPastor, state.config.modoPastores);
                  return (
                    <div key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
                          {a.lider && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9.5px] font-black">
                              LÍDER
                            </span>
                          )}
                          <span>{a.nombre}</span>
                          {a.familiaTag && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                              Familia {a.familiaTag}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {a.total} {a.total === 1 ? 'persona' : 'personas'} · {a.detalle}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white"
                          style={{ backgroundColor: tm.hex }}
                        >
                          {tm.nombre}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#0A2547] text-amber-200 text-[11px] font-extrabold">
                          {mesaLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 text-center text-xs text-slate-500">
                No se encontraron personas o familias con ese nombre.
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 1: MESAS ==================== */}
        {tab === 'mesas' && (
          <div className="space-y-4">
            {/* Color Legend */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {computed.teamStats.map((s) => (
                <div
                  key={s.id}
                  className="bg-white rounded-xl border px-3.5 py-2.5 flex items-center justify-between shadow-2xs"
                  style={{ borderColor: s.softBorder }}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.hex }} />
                    <span className="text-xs font-extrabold text-slate-800">{s.nombre}</span>
                  </div>
                  <span className="text-xs font-black tabular-nums" style={{ color: s.text }}>
                    {s.total} p.
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* Mesa Pastoral */}
              {state.config.modoPastores === 'MESA_PASTORAL' &&
                state.pastors.length > 0 &&
                colorFilter === -1 && (
                  <div className="bg-white border-2 border-violet-300 rounded-2xl overflow-hidden shadow-xs flex flex-col">
                    <div className="px-4 py-3 bg-gradient-to-r from-violet-700 to-purple-600 text-white flex items-center justify-between">
                      <div>
                        <div className="text-sm font-extrabold flex items-center gap-1.5">
                          <Crown className="w-4 h-4 text-amber-300" />
                          <span>Mesa Pastoral</span>
                        </div>
                        <div className="text-[11px] opacity-90">{state.pastors.length} pastores y familias</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                        {computed.totalPastores} sillas
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {state.pastors.map((p) => (
                        <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-violet-950">{p.nombre}</div>
                            <div className="text-[11px] text-slate-500">{p.detalle}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-violet-50 border border-violet-200 text-[11px] font-extrabold text-violet-800">
                            {p.total}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Regular Mesas */}
              {computed.mesas.map((m) => {
                const filteredUnits = m.uList.filter((u) => {
                  const matchesColor =
                    colorFilter === -1 || u.members.some((mb) => mb.grupo === colorFilter);
                  const matchesSearch =
                    !q ||
                    `mesa ${m.num} ${u.titulo} ${u.members.map((x) => `${x.nombre} ${x.detalle}`).join(' ')}`
                      .toLowerCase()
                      .includes(q);
                  return matchesColor && matchesSearch;
                });

                if ((q || colorFilter !== -1) && filteredUnits.length === 0) return null;

                const presentTeamColors = TEAM_META.filter((tm) => (m.colorTotals[tm.id] || 0) > 0);
                const singleColor = presentTeamColors.length === 1 ? presentTeamColors[0] : null;

                return (
                  <div
                    key={m.num}
                    className="bg-white border rounded-2xl overflow-hidden shadow-xs flex flex-col"
                    style={singleColor ? { borderColor: singleColor.softBorder } : undefined}
                  >
                    <div
                      className="px-4 py-3 text-white space-y-2"
                      style={
                        singleColor
                          ? { background: `linear-gradient(135deg, ${singleColor.hex}, ${singleColor.text})` }
                          : { background: 'linear-gradient(to right, #0B2545, #194A84)' }
                      }
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-extrabold flex items-center gap-1.5">
                            <span>Mesa {m.num}</span>
                            {singleColor && (
                              <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wide">
                                {singleColor.nombre}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] opacity-85">{m.uList.length} grupo(s)</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white/20 border border-white/30 text-white text-xs font-black">
                          {m.sillas} sillas
                        </span>
                      </div>

                      {/* Color composition badges */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                        {TEAM_META.map((tm) => {
                          const cnt = m.colorTotals[tm.id] || 0;
                          if (cnt === 0) return null;
                          return (
                            <span
                              key={tm.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-white"
                            >
                              <span
                                className="w-2 h-2 rounded-full ring-1 ring-white/70"
                                style={{ backgroundColor: tm.hex }}
                              />
                              <span>
                                {tm.corto}: {cnt}
                              </span>
                            </span>
                          );
                        })}
                        {m.colorTotals[4] > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-400/25 text-[10px] font-bold text-violet-100">
                            <span
                              className="w-2 h-2 rounded-full ring-1 ring-white/70"
                              style={{ backgroundColor: PASTOR_META.hex }}
                            />
                            <span>Pastores: {m.colorTotals[4]}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 flex-1">
                      {filteredUnits.map((u) => {
                        const first = u.members[0];
                        const tm =
                          first.grupo >= 0 && first.grupo <= 3
                            ? TEAM_META[first.grupo]
                            : first.esPastor
                            ? PASTOR_META
                            : TEAM_META[0];
                        return (
                          <div key={u.key} className="px-3.5 py-2.5 flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: tm.hex }}
                                  title={tm.nombre}
                                />
                                {u.esPastor && (
                                  <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[9.5px] font-bold">
                                    PASTOR
                                  </span>
                                )}
                                {u.tieneLider && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9.5px] font-black">
                                    LÍDER
                                  </span>
                                )}
                                {u.tag ? (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10.5px] font-extrabold">
                                    {u.titulo}
                                  </span>
                                ) : (
                                  <span>{u.titulo}</span>
                                )}
                              </div>

                              {u.members.length > 1 ? (
                                <div className="mt-1 space-y-0.5 pl-4">
                                  {u.members.map((mb) => {
                                    const mbTm = mb.esPastor ? PASTOR_META : TEAM_META[mb.grupo] || TEAM_META[0];
                                    return (
                                      <div key={mb.id} className="text-[11px] text-slate-600 flex items-center gap-1">
                                        <span
                                          className="w-1.5 h-1.5 rounded-full shrink-0"
                                          style={{ backgroundColor: mbTm.hex }}
                                        />
                                        <span className="truncate">
                                          <strong>{mb.nombre}</strong> ({mb.total} · {mb.detalle})
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500 mt-0.5 pl-4 truncate">
                                  {first.detalle}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold"
                                style={{
                                  backgroundColor: tm.softBg,
                                  color: tm.text,
                                  border: `1px solid ${tm.softBorder}`,
                                }}
                              >
                                {tm.corto}
                              </span>
                              <span className="min-w-[24px] text-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-extrabold">
                                {u.total}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: GRUPOS DE COLORES ==================== */}
        {tab === 'equipos' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {computed.teamStats
                .filter((s) => colorFilter === -1 || s.id === colorFilter)
                .map((s) => {
                  const list = s.list.filter(
                    (a) =>
                      !q ||
                      `${a.nombre} ${a.detalle} ${a.familiaTag} mesa ${a.mesaNumero ?? ''}`
                        .toLowerCase()
                        .includes(q)
                  );
                  return (
                    <div
                      key={s.id}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col"
                    >
                      <div
                        className="px-4 py-3 text-white flex items-center justify-between"
                        style={{ backgroundColor: s.hex }}
                      >
                        <div>
                          <div className="text-sm font-extrabold">{s.nombre}</div>
                          <div className="text-[11px] opacity-90">
                            {s.lideres} líder(es) · {s.list.length} registros
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                          {s.total} p.
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 flex-1">
                        {list.map((a) => {
                          const mesaLabel = formatMesa(a.mesaNumero, false, state.config.modoPastores);
                          return (
                            <div
                              key={a.id}
                              className={`px-3.5 py-2.5 flex items-start justify-between gap-2 ${
                                a.lider ? 'bg-amber-50/60' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                  {a.esPastor && (
                                    <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9.5px] font-black">
                                      PASTOR
                                    </span>
                                  )}
                                  {a.lider && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9.5px] font-black">
                                      LÍDER
                                    </span>
                                  )}
                                  <span>{a.nombre}</span>
                                  {a.familiaTag && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9.5px] font-bold">
                                      {a.familiaTag}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">{a.detalle}</div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-extrabold text-slate-700">
                                  {mesaLabel}
                                </span>
                                <span className="min-w-[24px] text-center px-1.5 py-0.5 rounded bg-slate-900 text-white text-[11px] font-extrabold">
                                  {a.total}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                        {list.length === 0 && (
                          <div className="p-4 text-center text-xs text-slate-400">Sin coincidencias</div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Pastors section if any without team color */}
            {computed.pastorsWithoutColor.length > 0 && colorFilter === -1 && (
              <div className="bg-white border border-violet-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-gradient-to-r from-violet-700 to-purple-600 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <Crown className="w-4 h-4 text-amber-300" />
                    <span>Pastores y Familias</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                    {computed.pastorsWithoutColor.reduce((s, p) => s + p.total, 0)} personas
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-3 p-3">
                  {computed.pastorsWithoutColor.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl border border-violet-100 bg-violet-50/40 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-violet-950">{p.nombre}</div>
                        <div className="text-[11px] text-slate-500">{p.detalle}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-white border border-violet-200 text-[10px] font-extrabold text-violet-800">
                          {formatMesa(p.mesaNumero, true, state.config.modoPastores)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-violet-700 text-white text-[11px] font-extrabold">
                          {p.total}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="py-5 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white">
        {state.config.titulo} · Vista de solo lectura sincronizada en vivo
      </footer>
    </div>
  );
};
