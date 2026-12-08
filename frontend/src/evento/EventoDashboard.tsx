import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar,
  Code2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Home,
  LayoutGrid,
  Link2,
  Menu,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Share2,
  Shield,
  Shuffle,
  Trash2,
  Users,
  UserX,
  X,
} from 'lucide-react';
import type {
  AsistentesJsonResponse,
  CompanionItem,
  EventAttendee,
  EventState,
} from './api';
import {
  PASTOR_META,
  TEAM_META,
  eventoFetch,
  getAsistentesJsonUrl,
} from './api';

type ViewKey =
  | 'inicio'
  | 'equipos'
  | 'mesas'
  | 'integrantes'
  | 'vinculos'
  | 'acompanantes'
  | 'estadisticas'
  | 'api';

interface FamilyUnit {
  tag: string;
  members: EventAttendee[];
  total: number;
  hasLider: boolean;
}

interface TableUnit {
  key: string;
  titulo: string;
  tag: string;
  fueSeparado: boolean;
  tagOriginal: string;
  members: EventAttendee[];
  total: number;
  esPastor: boolean;
  tieneLider: boolean;
  mesaNumero: number | null;
}

function buildFamilyUnits(list: EventAttendee[]): FamilyUnit[] {
  const byTag = new Map<string, FamilyUnit>();
  const unidades: FamilyUnit[] = [];
  for (const p of list) {
    const tag = (p.familiaTag || '').trim();
    if (tag) {
      const k = tag.toLowerCase();
      if (!byTag.has(k)) {
        const u: FamilyUnit = { tag, members: [], total: 0, hasLider: false };
        byTag.set(k, u);
        unidades.push(u);
      }
      const u = byTag.get(k)!;
      u.members.push(p);
      u.total += p.total;
      if (p.lider) u.hasLider = true;
    } else {
      unidades.push({ tag: '', members: [p], total: p.total, hasLider: p.lider });
    }
  }
  return unidades;
}

export const EventoDashboard: React.FC = () => {
  const [state, setState] = useState<EventState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<ViewKey>('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [searchEquipos, setSearchEquipos] = useState('');
  const [searchMesas, setSearchMesas] = useState('');
  const [searchDir, setSearchDir] = useState('');
  const [filterDirEquipo, setFilterDirEquipo] = useState<number>(-1);
  const [combinarColores, setCombinarColores] = useState<boolean>(() => {
    try {
      return localStorage.getItem('evento_combinar_colores') === 'true';
    } catch {
      return false;
    }
  });

  // Drag & swap states
  const [draggedPersonId, setDraggedPersonId] = useState<string | null>(null);
  const [draggedTableUnit, setDraggedTableUnit] = useState<TableUnit | null>(null);
  const [swapSourceUnit, setSwapSourceUnit] = useState<TableUnit | null>(null);

  // Modals
  const [editPersonModal, setEditPersonModal] = useState<{
    open: boolean;
    esPastor: boolean;
    item: EventAttendee | null;
  }>({ open: false, esPastor: false, item: null });
  const [formPerson, setFormPerson] = useState<{
    nombre: string;
    total: number;
    nombrados: number;
    grupo: number;
    detalle: string;
    familiaTag: string;
    lider: boolean;
    acompanantesLista: CompanionItem[];
  }>({
    nombre: '',
    total: 1,
    nombrados: 0,
    grupo: 0,
    detalle: 'Solo',
    familiaTag: '',
    lider: false,
    acompanantesLista: [],
  });

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkTag, setLinkTag] = useState('');
  const [linkMemberIds, setLinkMemberIds] = useState<string[]>([]);
  const [linkTitularId, setLinkTitularId] = useState<string>('');

  // API JSON Preview state
  const [apiJsonData, setApiJsonData] = useState<AsistentesJsonResponse | null>(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiFilterColor, setApiFilterColor] = useState('');
  const [apiFilterMesa, setApiFilterMesa] = useState('');
  const [apiFilterAgrupado, setApiFilterAgrupado] = useState('');
  const [apiIncludePastors, setApiIncludePastors] = useState(true);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadState = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await eventoFetch<{ success: boolean; data: EventState }>('/estado');
      if (res.success && res.data) {
        setState(res.data);
      }
    } catch (e: any) {
      setError(e.message || 'No se pudo cargar el evento');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const loadApiJson = useCallback(async () => {
    setApiLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('incluirPastores', String(apiIncludePastors));
      if (apiFilterColor) params.set('color', apiFilterColor);
      if (apiFilterMesa) params.set('mesa', apiFilterMesa);
      if (apiFilterAgrupado) params.set('agrupado', apiFilterAgrupado);
      const data = await eventoFetch<AsistentesJsonResponse>(`/asistentes?${params.toString()}`);
      setApiJsonData(data);
    } catch (e: any) {
      showToast(e.message || 'Error al cargar API JSON');
    } finally {
      setApiLoading(false);
    }
  }, [apiIncludePastors, apiFilterColor, apiFilterMesa, apiFilterAgrupado, showToast]);

  useEffect(() => {
    if (view === 'api') {
      loadApiJson();
    }
  }, [view, loadApiJson]);

  const runAction = async (fn: () => Promise<any>, toastMsg?: string) => {
    setBusy(true);
    try {
      await fn();
      await loadState(true);
      if (toastMsg) showToast(toastMsg);
    } catch (e: any) {
      showToast(e.message || 'Ocurrió un error');
    } finally {
      setBusy(false);
    }
  };

  // Derived stats
  const computed = useMemo(() => {
    if (!state) return null;
    const { people, pastors, config } = state;

    const pastorsInTeams = pastors.filter((p) => p.grupo >= 0 && p.grupo <= 3);
    const pastorsUnassigned = pastors.filter((p) => p.grupo < 0 || p.grupo > 3);
    const hasPastorsInTeams = pastorsInTeams.length > 0;

    const teamStats = TEAM_META.map((t) => {
      const list = [...people, ...pastors].filter((x) => x.grupo === t.id);
      const unidades = buildFamilyUnits(list);
      const total = list.reduce((s, x) => s + x.total, 0);
      const titulares = list.length;
      const fam2 = unidades.filter((u) => u.total >= 2).length;
      const solos = unidades.filter((u) => u.total === 1).length;
      const lideres = list.filter((x) => x.lider).length;
      const nombrados = list.reduce((s, x) => s + x.nombrados, 0);
      const noEsp = list.reduce((s, x) => s + Math.max(0, x.total - 1 - x.nombrados), 0);
      return { ...t, list, unidades, total, titulares, fam2, solos, lideres, nombrados, noEsp };
    });

    const allUnidades = buildFamilyUnits(people);
    const totalFamilias = allUnidades.length; // solos + vinculados + de 2+
    const totalVinculadas = allUnidades.filter((u) => Boolean(u.tag)).length;
    const totalFam2SinVinculo = allUnidades.filter((u) => !u.tag && u.total >= 2).length;
    const totalPersonas = people.reduce((s, x) => s + x.total, 0);
    const totalLideres = teamStats.reduce((s, x) => s + x.lideres, 0);
    const totalFam2 = teamStats.reduce((s, x) => s + x.fam2, 0);
    const totalSolos = teamStats.reduce((s, x) => s + x.solos, 0);
    const totalNombrados = teamStats.reduce((s, x) => s + x.nombrados, 0);
    const totalNoEsp = teamStats.reduce((s, x) => s + x.noEsp, 0);
    const maxTeam = Math.max(...teamStats.map((x) => x.total), 1);
    const minTeam = Math.min(...teamStats.map((x) => x.total));
    const balance = maxTeam - minTeam;
    const totalPastores = pastors.reduce((s, x) => s + x.total, 0);

    // Vinculos map
    const vinculosMap = new Map<string, EventAttendee[]>();
    for (const p of people) {
      const tag = (p.familiaTag || '').trim();
      if (!tag) continue;
      if (!vinculosMap.has(tag)) vinculosMap.set(tag, []);
      vinculosMap.get(tag)!.push(p);
    }

    // Table units
    const byTag = new Map<string, TableUnit>();
    const tableUnits: TableUnit[] = [];
    const pushTablePerson = (p: EventAttendee) => {
      const tag = (p.familiaTag || '').trim();
      if (config.agruparVinculos && tag && !p.separadoDeVinculo) {
        const k = 'TAG:' + tag.toLowerCase();
        if (!byTag.has(k)) {
          const u: TableUnit = {
            key: k,
            titulo: `Familia ${tag}`,
            tag,
            fueSeparado: false,
            tagOriginal: tag,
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
          fueSeparado: !!(tag && p.separadoDeVinculo),
          tagOriginal: tag,
          members: [p],
          total: p.total,
          esPastor: p.esPastor,
          tieneLider: p.lider,
          mesaNumero: p.mesaNumero,
        });
      }
    };

    people.forEach(pushTablePerson);
    if (config.modoPastores === 'MEZCLAR') {
      pastors.forEach(pushTablePerson);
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

    const totalSentados = mesas.reduce((s, m) => s + m.sillas, 0);
    const minSillas = mesas.length ? Math.min(...mesas.map((m) => m.sillas)) : 0;
    const maxSillas = mesas.length ? Math.max(...mesas.map((m) => m.sillas)) : 0;
    const promSillas = config.numMesas > 0 ? (totalSentados / config.numMesas).toFixed(1) : '0';

    return {
      teamStats,
      pastorsInTeams,
      pastorsUnassigned,
      hasPastorsInTeams,
      allUnidades,
      totalFamilias,
      totalVinculadas,
      totalFam2SinVinculo,
      totalPersonas,
      totalLideres,
      totalFam2,
      totalSolos,
      totalNombrados,
      totalNoEsp,
      maxTeam,
      balance,
      totalPastores,
      vinculosMap,
      tableUnits,
      mesas,
      totalSentados,
      minSillas,
      maxSillas,
      promSillas,
    };
  }, [state]);

  // Modal helpers
  const openEditPerson = (item: EventAttendee | null, esPastor = false) => {
    if (item) {
      setFormPerson({
        nombre: item.nombre,
        total: item.total,
        nombrados: item.nombrados,
        grupo: item.grupo,
        detalle: item.detalle,
        familiaTag: item.familiaTag || '',
        lider: item.lider,
        acompanantesLista: Array.isArray(item.acompanantesLista)
          ? item.acompanantesLista.map((c) => ({
              nombre: c.nombre || '',
              parentesco: c.parentesco || '',
              nota: c.nota || '',
            }))
          : [],
      });
    } else {
      setFormPerson({
        nombre: '',
        total: 1,
        nombrados: 0,
        grupo: esPastor ? 4 : 0,
        detalle: 'Solo',
        familiaTag: '',
        lider: false,
        acompanantesLista: [],
      });
    }
    setEditPersonModal({ open: true, esPastor, item });
  };

  const addCompanionRow = () => {
    setFormPerson((prev) => {
      const nextList = [...prev.acompanantesLista, { nombre: '', parentesco: '', nota: '' }];
      return {
        ...prev,
        acompanantesLista: nextList,
        total: Math.max(prev.total, nextList.length + 1),
        nombrados: nextList.length,
      };
    });
  };

  const importCompanionsFromText = () => {
    setFormPerson((prev) => {
      const cleaned = (prev.detalle || '')
        .replace(/\(\s*\+\d+[^)]*\)/gi, '')
        .replace(/\+\d+[^,]*/gi, '')
        .trim();
      const parts = cleaned
        .split(/,| y /i)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !/^(solo|sola)$/i.test(s));
      const expected = Math.max(parts.length, Math.max(0, prev.total - 1));
      const list: CompanionItem[] = [];
      for (let i = 0; i < expected; i++) {
        list.push({ nombre: '', parentesco: parts[i] || '', nota: '' });
      }
      return { ...prev, acompanantesLista: list, nombrados: list.length };
    });
  };

  const handleSavePerson = async () => {
    if (!formPerson.nombre.trim()) {
      showToast('Ingresa un nombre');
      return;
    }
    const { item, esPastor } = editPersonModal;
    await runAction(async () => {
      if (item) {
        await eventoFetch(`/personas/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify(formPerson),
        });
      } else {
        await eventoFetch('/personas', {
          method: 'POST',
          body: JSON.stringify({ ...formPerson, esPastor }),
        });
      }
      setEditPersonModal({ open: false, esPastor: false, item: null });
    }, item ? 'Integrante actualizado' : 'Integrante agregado');
  };

  const handleDeletePerson = async () => {
    const item = editPersonModal.item;
    if (!item || !confirm(`¿Eliminar definitivamente a "${item.nombre}" (sin enviarlo a No Asisten)?`)) return;
    await runAction(async () => {
      await eventoFetch(`/personas/${item.id}`, { method: 'DELETE' });
      setEditPersonModal({ open: false, esPastor: false, item: null });
    }, `Eliminado: ${item.nombre}`);
  };

  const handleMarkNotAttending = async (item: EventAttendee) => {
    if (
      !confirm(
        `¿Marcar a "${item.nombre}" como "No va a ir"?\n\nSe sacará de su equipo, mesa, vínculos familiares, ruleta y API JSON, y quedará guardado en la lista de No Asisten.`
      )
    ) {
      return;
    }
    await runAction(async () => {
      await eventoFetch(`/personas/${item.id}/no-asiste`, { method: 'POST' });
      setEditPersonModal({ open: false, esPastor: false, item: null });
    }, `${item.nombre} movido a "No Asisten"`);
  };

  const openLinkModal = (prefillTag = '') => {
    if (!state) return;
    setLinkTag(prefillTag);
    if (prefillTag) {
      const members = state.people.filter(
        (p) => p.familiaTag.trim().toLowerCase() === prefillTag.trim().toLowerCase()
      );
      setLinkMemberIds(members.map((m) => m.id));
      const tit = members.find((m) => m.esTitularFamilia) || members[0];
      setLinkTitularId(tit?.id || '');
    } else {
      setLinkMemberIds([]);
      setLinkTitularId('');
    }
    setLinkModalOpen(true);
  };

  const handleSaveLink = async () => {
    if (!linkTag.trim() || linkMemberIds.length < 2) {
      showToast('Escribe el nombre de la familia y elige al menos 2 integrantes');
      return;
    }
    await runAction(async () => {
      await eventoFetch('/vinculos', {
        method: 'POST',
        body: JSON.stringify({
          tag: linkTag.trim(),
          memberIds: linkMemberIds,
          titularId: linkTitularId || linkMemberIds[0],
        }),
      });
      setLinkModalOpen(false);
    }, `Vínculo "${linkTag.trim()}" guardado`);
  };

  const handleSwapClick = async (unit: TableUnit) => {
    if (!swapSourceUnit) {
      setSwapSourceUnit(unit);
      return;
    }
    if (swapSourceUnit.key === unit.key) {
      setSwapSourceUnit(null);
      return;
    }
    const mesaA = swapSourceUnit.mesaNumero ?? 1;
    const mesaB = unit.mesaNumero ?? 1;
    await runAction(async () => {
      await eventoFetch('/mesas/intercambiar', {
        method: 'POST',
        body: JSON.stringify({
          memberIdsA: swapSourceUnit.members.map((m) => m.id),
          mesaA,
          memberIdsB: unit.members.map((m) => m.id),
          mesaB,
        }),
      });
      setSwapSourceUnit(null);
    }, `Lugares intercambiados entre Mesa ${mesaA} y Mesa ${mesaB}`);
  };

  // WhatsApp export helpers
  const copyTeamsWhatsApp = () => {
    if (!state || !computed) return;
    const lines = [`*COMPETENCIA DE EQUIPOS · ${state.config.fecha.toUpperCase()} (${computed.totalPersonas} PERSONAS)*`, ''];
    computed.teamStats.forEach((s) => {
      const sorted = [...s.list].sort(
        (a, b) => Number(b.lider) - Number(a.lider) || b.total - a.total
      );
      lines.push(`*${s.nombre.toUpperCase()} (${s.total} personas)*`);
      sorted.forEach((a) =>
        lines.push(
          `• ${a.lider ? '[LÍDER] ' : ''}${a.nombre} (${a.total})${a.familiaTag ? ` [${a.familiaTag}]` : ''} - ${a.detalle}`
        )
      );
      lines.push('');
    });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => showToast('Equipos copiados para WhatsApp'));
  };

  const copyTablesWhatsApp = () => {
    if (!state || !computed) return;
    const lines = [`*DISTRIBUCIÓN DE MESAS · ${state.config.fecha.toUpperCase()}*`, ''];
    if (state.config.modoPastores === 'MESA_PASTORAL' && state.pastors.length > 0) {
      lines.push(`*MESA PASTORAL (${computed.totalPastores} sillas)*`);
      state.pastors.forEach((p) => lines.push(`• ${p.nombre} (${p.total}) - ${p.detalle}`));
      lines.push('');
    }
    computed.mesas.forEach((m) => {
      lines.push(`*MESA ${m.num} (${m.sillas} sillas)*`);
      m.uList.forEach((u) => {
        if (u.tag) {
          lines.push(
            `• *${u.titulo}* (${u.total}): ${u.members.map((mb) => `${mb.nombre} [${mb.total}]`).join(' + ')}`
          );
        } else {
          const mb = u.members[0];
          lines.push(`• ${mb.nombre} (${mb.total}) - ${mb.detalle}`);
        }
      });
      lines.push('');
    });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => showToast('Mesas copiadas para WhatsApp'));
  };

  const getPublicViewUrl = (tab?: 'mesas' | 'equipos') => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = `${origin}/evento/vista`;
    return tab ? `${base}?tab=${tab}` : base;
  };

  const copyPublicViewLink = (tab?: 'mesas' | 'equipos') => {
    const url = getPublicViewUrl(tab);
    navigator.clipboard
      ?.writeText(url)
      .then(() => showToast('Link público copiado para compartir'))
      .catch(() => showToast(url));
  };

  if (loading || !state || !computed) {
    return (
      <div className="min-h-screen bg-[#EEF3F9] flex items-center justify-center p-6">
        {error ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center space-y-3 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Error de conexión con el servidor</h2>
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
            <p className="text-xs font-semibold text-slate-600">Cargando organización del evento...</p>
          </div>
        )}
      </div>
    );
  }

  const navItems: Array<{ key: ViewKey; label: string; icon: React.ReactNode; badge?: string | number }> = [
    { key: 'inicio', label: 'Inicio', icon: <Home className="w-4 h-4" /> },
    { key: 'equipos', label: 'Equipos', icon: <Shield className="w-4 h-4" />, badge: 4 },
    {
      key: 'mesas',
      label: 'Mesas',
      icon: <LayoutGrid className="w-4 h-4" />,
      badge: state.config.modoPastores === 'MESA_PASTORAL' ? `${state.config.numMesas}+1` : state.config.numMesas,
    },
    { key: 'integrantes', label: 'Integrantes', icon: <Users className="w-4 h-4" />, badge: state.people.length },
    {
      key: 'vinculos',
      label: 'Vínculos Familiares',
      icon: <Link2 className="w-4 h-4" />,
      badge: computed.vinculosMap.size,
    },
    { key: 'acompanantes', label: 'Acompañantes y Pastores', icon: <Crown className="w-4 h-4" /> },
    { key: 'estadisticas', label: 'Estadísticas', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'api', label: 'API JSON', icon: <Code2 className="w-4 h-4" />, badge: 'JSON' },
  ];

  const existingTags = Array.from(new Set(state.people.map((p) => p.familiaTag.trim()).filter(Boolean)));

  const currentApiUrl = getAsistentesJsonUrl({
    incluirPastores: String(apiIncludePastors),
    ...(apiFilterColor ? { color: apiFilterColor } : {}),
    ...(apiFilterMesa ? { mesa: apiFilterMesa } : {}),
    ...(apiFilterAgrupado ? { agrupado: apiFilterAgrupado } : {}),
  });

  return (
    <div className="min-h-screen bg-[#EEF3F9] text-slate-900 flex flex-col">
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-40 bg-[#071C38] text-white px-4 h-14 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2 font-extrabold text-sm">
          <Calendar className="w-4 h-4 text-amber-400" />
          <span>{state.config.fecha} · Evento Especial</span>
        </div>
        <button
          onClick={() => setSidebarOpen((o) => !o)}
          className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-gradient-to-b from-[#071B36] via-[#0A2547] to-[#06162D] text-white flex flex-col shrink-0 transition-transform duration-200 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="p-6 text-center border-b border-white/10">
            <div className="w-12 h-12 mx-auto mb-2.5 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-amber-300" />
            </div>
            <div className="text-lg font-extrabold tracking-tight">{state.config.fecha}</div>
            <div className="text-xs text-sky-200/80 mt-0.5">Competencia de Equipos</div>
          </div>

          <nav className="p-3 flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => (
              <button
                key={item.key}
                onClick={() => {
                  setView(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-3 transition-all cursor-pointer ${
                  view === item.key
                    ? 'bg-gradient-to-r from-[#1B74E8] to-[#2C86F7] text-white shadow-md'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="ml-auto text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/15 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}

            <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
              <a
                href="/evento/vista"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 transition-colors"
              >
                <Eye className="w-4 h-4 text-emerald-300" />
                <span>Vista Pública (Mesas y Colores)</span>
                <ExternalLink className="w-3.5 h-3.5 ml-auto opacity-80 shrink-0" />
              </a>
              <a
                href="/evento/ruleta"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 transition-colors"
              >
                <Shuffle className="w-4 h-4 text-amber-300" />
                <span>Ruleta de Premios</span>
                <ExternalLink className="w-3.5 h-3.5 ml-auto opacity-80" />
              </a>
            </div>
          </nav>

          <div className="p-5 text-center text-xs italic text-sky-200/80 border-t border-white/10">
            Unidos en un mismo propósito
          </div>
        </aside>

        {/* Backdrop on mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Hero Header */}
          <header className="bg-gradient-to-r from-[#DBEAFE] via-[#E0F2FE] to-[#1E3A8A]/20 border-b border-slate-300/70 px-5 sm:px-7 pt-6 pb-14">
            <div className="max-w-6xl mx-auto flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-[#0A2547] tracking-tight">
                  Bienvenidos al Evento
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 font-medium mt-1">
                  Organización de equipos, mesas, vínculos familiares y sorteo conectados a la base de datos
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        eventoFetch('/equipos/rebalancear', {
                          method: 'POST',
                          body: JSON.stringify({ aleatorio: true, incluirPastores: computed.hasPastorsInTeams }),
                        }),
                      'Equipos sorteados y balanceados'
                    )
                  }
                  className="px-3.5 py-2 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Shuffle className="w-3.5 h-3.5 text-blue-600" />
                  <span>Sortear Equipos</span>
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        eventoFetch('/equipos/rebalancear', {
                          method: 'POST',
                          body: JSON.stringify({ aleatorio: false, incluirPastores: computed.hasPastorsInTeams }),
                        }),
                      'Equipos rebalanceados equitativamente'
                    )
                  }
                  className="px-3.5 py-2 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Scale className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Rebalancear</span>
                </button>
                <button
                  onClick={() => openEditPerson(null, false)}
                  className="px-3.5 py-2 rounded-full bg-[#0A2547] text-white text-xs font-bold hover:bg-[#133868] shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar Persona</span>
                </button>
                <button
                  onClick={() => copyPublicViewLink()}
                  className="px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-400 text-emerald-900 text-xs font-bold hover:bg-emerald-100 shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                  title="Copiar enlace público para que otras personas vean mesas y grupos de colores"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Copiar Link Público</span>
                </button>
                <a
                  href="/evento/vista"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-full bg-white border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>Vista Pública</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/evento/ruleta"
                  className="px-3.5 py-2 rounded-full bg-amber-100 border border-amber-400 text-amber-950 text-xs font-bold hover:bg-amber-200 shadow-xs inline-flex items-center gap-1.5"
                >
                  <span>Ruleta de Premios</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </header>

          {/* Floating KPI Strip */}
          <section className="max-w-6xl w-full mx-auto px-5 sm:px-7 -mt-9 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tabular-nums">{computed.totalPersonas}</div>
                <div className="text-xs font-semibold text-slate-500">
                  Personas <span className="text-violet-700">(+{computed.totalPastores} past.)</span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tabular-nums">{computed.totalLideres}</div>
                <div className="text-xs font-semibold text-slate-500">Líderes</div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tabular-nums">{computed.totalFamilias}</div>
                <div className="text-[11px] font-semibold text-slate-500 leading-tight">
                  Familias{' '}
                  <span className="text-slate-400">
                    ({computed.totalVinculadas} vínc. · {computed.totalFam2SinVinculo} de 2+ · {computed.totalSolos} solos)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Scale className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tabular-nums">±{computed.balance}</div>
                <div className="text-xs font-semibold text-slate-500">Balance entre equipos</div>
              </div>
            </div>
          </section>

          {/* Dynamic View Content */}
          <main className="max-w-6xl w-full mx-auto px-5 sm:px-7 py-6 space-y-5 flex-1">
            {/* ==================== 1. INICIO ==================== */}
            {view === 'inicio' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 space-y-5">
                  {/* Distribución por Equipo */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold">Distribución de Equipos</h2>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                        Base de datos sincronizada
                      </span>
                    </div>
                    <div className="p-5 space-y-4">
                      {computed.teamStats.map((s) => {
                        const pct = Math.max(12, (s.total / computed.maxTeam) * 100);
                        return (
                          <div key={s.id} className="grid grid-cols-[130px_1fr_42px] items-center gap-3">
                            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800">
                              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.hex }} />
                              <span>{s.nombre}</span>
                            </div>
                            <div className="h-3.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{ width: `${pct}%`, backgroundColor: s.hex }}
                              />
                            </div>
                            <div className="text-right text-lg font-black text-slate-900 tabular-nums">
                              {s.total}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4 Tarjetas de Equipos */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold">Equipos y Miembros</h2>
                      <button
                        onClick={() => setView('equipos')}
                        className="text-xs font-bold px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                      >
                        Ver detalles →
                      </button>
                    </div>
                    <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {computed.teamStats.map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl overflow-hidden border flex flex-col text-center"
                          style={{ backgroundColor: s.softBg, borderColor: s.softBorder }}
                        >
                          <div className="py-2 px-3 text-xs font-extrabold text-white" style={{ backgroundColor: s.hex }}>
                            {s.nombre}
                          </div>
                          <div className="p-4 flex-1 flex flex-col items-center justify-between gap-2">
                            <div>
                              <div className="text-3xl font-black text-slate-900 tabular-nums">{s.total}</div>
                              <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                {s.unidades.length} familias ({s.fam2} de 2+ · {s.solos} solos)
                              </div>
                            </div>
                            <button
                              onClick={() => setView('equipos')}
                              className="mt-1 px-3 py-1 rounded-full bg-white border border-slate-300 text-[11px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                            >
                              Gestionar →
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: Summary & Activity */}
                <div className="lg:col-span-4 space-y-5">
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                      <h2 className="text-sm font-extrabold">Resumen del Evento</h2>
                    </div>
                    <div className="p-5 space-y-3.5 text-xs">
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-semibold">Fecha</span>
                        <span className="font-extrabold text-slate-900">{state.config.fecha}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-semibold">Total en Equipos</span>
                        <span className="font-extrabold text-slate-900">{computed.totalPersonas} personas</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-semibold">Pastores y Familias</span>
                        <span className="font-extrabold text-violet-700">{computed.totalPastores} personas</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-semibold">Gran Total Evento</span>
                        <span className="font-black text-emerald-700">
                          {computed.totalPersonas + computed.totalPastores} personas
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="text-slate-500 font-semibold">Mesas Distribuidas</span>
                        <span className="font-extrabold text-slate-900">{state.config.numMesas} mesas</span>
                      </div>
                      <button
                        onClick={() => setView('api')}
                        className="w-full mt-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Code2 className="w-4 h-4" />
                        <span>Ver API JSON de Asistentes</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                      <h2 className="text-sm font-extrabold">Actividad Reciente</h2>
                    </div>
                    <div className="p-4 space-y-2.5 max-h-64 overflow-y-auto">
                      {state.config.actividad.length > 0 ? (
                        state.config.actividad.slice(0, 8).map((a, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 last:border-0 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: a.colorDot }}
                              />
                              <span className="text-slate-700 font-medium truncate">{a.texto}</span>
                            </div>
                            <span className="text-[10.5px] text-slate-400 font-mono shrink-0">{a.hora}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">Sin cambios recientes registrados.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 2. EQUIPOS ==================== */}
            {view === 'equipos' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[240px] max-w-sm">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchEquipos}
                      onChange={(e) => setSearchEquipos(e.target.value)}
                      placeholder="Buscar miembro, líder o familia..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                        computed.hasPastorsInTeams
                          ? 'bg-violet-50 border-violet-400 text-violet-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                      title="Incluye y reparte automáticamente a los pastores en los 4 grupos de colores (o arrástralos manualmente abajo)"
                    >
                      <input
                        type="checkbox"
                        checked={computed.hasPastorsInTeams}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          runAction(
                            () =>
                              eventoFetch('/equipos/rebalancear', {
                                method: 'POST',
                                body: JSON.stringify(
                                  checked
                                    ? { aleatorio: false, incluirPastores: true }
                                    : { quitarPastoresDeColores: true }
                                ),
                              }),
                            checked
                              ? 'Pastores incluidos y repartidos en los colores'
                              : 'Pastores retirados de los grupos de colores'
                          );
                        }}
                      />
                      <Crown className="w-3.5 h-3.5 text-violet-600" />
                      <span>Incluir pastores en colores</span>
                    </label>
                    <button
                      onClick={() => openLinkModal()}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Conectar Familiares</span>
                    </button>
                    <button
                      onClick={copyTeamsWhatsApp}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Equipos WhatsApp</span>
                    </button>
                    <button
                      onClick={() => copyPublicViewLink('equipos')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copiar Link Público</span>
                    </button>
                  </div>
                </div>

                {/* Draggable Pastors Strip for Color Assignment */}
                {state.pastors.length > 0 && (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedPersonId) {
                        const target = state.pastors.find((p) => p.id === draggedPersonId);
                        if (target) {
                          runAction(
                            () =>
                              eventoFetch('/equipos/mover', {
                                method: 'POST',
                                body: JSON.stringify({ id: draggedPersonId, grupo: 4 }),
                              }),
                            `${target.nombre} devuelto a Pastores (sin color)`
                          );
                        }
                        setDraggedPersonId(null);
                      }
                    }}
                    className="bg-violet-50/90 border border-violet-200 rounded-2xl p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-violet-950">
                        <Crown className="w-4 h-4 text-violet-700" />
                        <span>
                          Pastores disponibles para jalar a un color ({computed.pastorsUnassigned.length} sin color ·{' '}
                          {computed.pastorsInTeams.length} en colores)
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-violet-700">
                        Arrastra un pastor a cualquier equipo o suéltalo aquí para quitarle color
                      </span>
                    </div>

                    {computed.pastorsUnassigned.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {computed.pastorsUnassigned.map((p) => (
                          <div
                            key={p.id}
                            draggable
                            onDragStart={() => setDraggedPersonId(p.id)}
                            className="bg-white border border-violet-300 rounded-xl px-3 py-2 flex items-center gap-2 shadow-2xs cursor-grab hover:border-violet-500"
                          >
                            <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9.5px] font-black">
                              PASTOR
                            </span>
                            <div className="text-xs font-bold text-slate-900">
                              {p.nombre}{' '}
                              <span className="text-[11px] font-semibold text-slate-500">({p.total})</span>
                            </div>
                            <select
                              value={4}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (val >= 0 && val <= 3) {
                                  runAction(
                                    () =>
                                      eventoFetch('/equipos/mover', {
                                        method: 'POST',
                                        body: JSON.stringify({ id: p.id, grupo: val }),
                                      }),
                                    `${p.nombre} asignado a ${TEAM_META[val].nombre}`
                                  );
                                }
                              }}
                              className="text-[10.5px] font-bold px-1.5 py-0.5 rounded border border-violet-300 bg-violet-50 text-violet-900 cursor-pointer"
                            >
                              <option value={4}>Asignar color...</option>
                              {TEAM_META.map((tm) => (
                                <option key={tm.id} value={tm.id}>
                                  {tm.corto}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] font-semibold text-violet-700/80">
                        Todos los pastores ya están asignados a un equipo de color. Puedes arrastrar cualquiera aquí para dejarlo sin color.
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  {computed.teamStats.map((s) => {
                    const q = searchEquipos.trim().toLowerCase();
                    const list = s.list
                      .filter(
                        (x) =>
                          !q ||
                          `${x.nombre} ${x.detalle} ${x.familiaTag} ${x.lider ? 'lider' : ''}`
                            .toLowerCase()
                            .includes(q)
                      )
                      .sort(
                        (a, b) =>
                          Number(b.lider) - Number(a.lider) ||
                          b.total - a.total ||
                          a.nombre.localeCompare(b.nombre)
                      );

                    return (
                      <div
                        key={s.id}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedPersonId) {
                            runAction(
                              () =>
                                eventoFetch('/equipos/mover', {
                                  method: 'POST',
                                  body: JSON.stringify({ id: draggedPersonId, grupo: s.id }),
                                }),
                              `Movido a ${s.nombre}`
                            );
                            setDraggedPersonId(null);
                          }
                        }}
                        className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col"
                      >
                        <div
                          className="px-4 py-3 text-white flex items-center justify-between"
                          style={{ backgroundColor: s.hex }}
                        >
                          <div>
                            <div className="text-sm font-extrabold">{s.nombre}</div>
                            <div className="text-[11px] opacity-90">
                              {s.lideres} líder · {s.unidades.length} familias ({s.solos} solos)
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                            {s.total} p.
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {list.map((a) => (
                            <div
                              key={a.id}
                              draggable
                              onDragStart={() => setDraggedPersonId(a.id)}
                              className={`px-3.5 py-2.5 flex items-start justify-between gap-2 hover:bg-slate-50 cursor-grab ${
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
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {a.detalle}
                                  {a.mesaNumero ? ` · Mesa ${a.mesaNumero}` : ''}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="min-w-[24px] text-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-extrabold">
                                  {a.total}
                                </span>
                                <button
                                  onClick={() => openEditPerson(a, a.esPastor)}
                                  className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                                  title="Editar"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => handleMarkNotAttending(a)}
                                  className="p-1 rounded border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 cursor-pointer"
                                  title="Marcar como No va a ir (sacar de todo y pasar a No Asisten)"
                                >
                                  <UserX className="w-3 h-3" />
                                </button>
                                <select
                                  value={a.grupo}
                                  onChange={(e) =>
                                    runAction(
                                      () =>
                                        eventoFetch('/equipos/mover', {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            id: a.id,
                                            grupo: parseInt(e.target.value, 10),
                                          }),
                                        }),
                                      'Equipo actualizado'
                                    )
                                  }
                                  className="text-[10.5px] font-bold px-1 py-0.5 rounded border border-slate-300 bg-white cursor-pointer"
                                >
                                  {TEAM_META.map((tm) => (
                                    <option key={tm.id} value={tm.id}>
                                      {tm.corto}
                                    </option>
                                  ))}
                                  {a.esPastor && <option value={4}>Sin color</option>}
                                </select>
                              </div>
                            </div>
                          ))}
                          {list.length === 0 && (
                            <div className="p-4 text-center text-xs text-slate-400">Sin coincidencias</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ==================== 3. MESAS ==================== */}
            {view === 'mesas' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold">Distribución Dinámica de Mesas</h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openEditPerson(null, true)}
                      className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                    >
                      + Agregar Pastor
                    </button>
                    <button
                      onClick={copyTablesWhatsApp}
                      className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Mesas WhatsApp</span>
                    </button>
                    <button
                      onClick={() => copyPublicViewLink('mesas')}
                      className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/50 hover:bg-emerald-500/35 text-emerald-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Copiar link público para compartir cómo se agruparon las mesas y colores"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copiar Link Vista</span>
                    </button>
                    <a
                      href="/evento/vista?tab=mesas"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Vista</span>
                    </a>
                  </div>
                </div>

                {/* Controls Bar */}
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-2 bg-white border border-slate-300 px-3 py-1.5 rounded-xl">
                      <span className="text-xs font-bold text-slate-700">Mesas:</span>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={state.config.numMesas}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(40, parseInt(e.target.value, 10) || 10));
                          runAction(
                            () =>
                              eventoFetch('/mesas/config', {
                                method: 'POST',
                                body: JSON.stringify({ numMesas: v, combinarColores }),
                              }),
                            `Repartido en ${v} mesas${combinarColores ? ' combinando colores' : ''}`
                          );
                        }}
                        className="w-12 text-center text-xs font-extrabold border border-slate-300 rounded-md py-0.5"
                      />
                      {[8, 10, 12, 15].map((preset) => (
                        <button
                          key={preset}
                          onClick={() =>
                            runAction(
                              () =>
                                eventoFetch('/mesas/config', {
                                  method: 'POST',
                                  body: JSON.stringify({ numMesas: preset, combinarColores }),
                                }),
                              `Repartido en ${preset} mesas${combinarColores ? ' combinando colores' : ''}`
                            )
                          }
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                            state.config.numMesas === preset
                              ? 'bg-[#0A2547] text-white border-[#0A2547]'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <select
                      value={state.config.modoPastores}
                      onChange={(e) =>
                        runAction(
                          () =>
                            eventoFetch('/mesas/config', {
                              method: 'POST',
                              body: JSON.stringify({ modoPastores: e.target.value, combinarColores }),
                            }),
                          'Modo de pastores actualizado'
                        )
                      }
                      className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-300 bg-white cursor-pointer"
                    >
                      <option value="MEZCLAR">Pastores: Mezclados en mesas</option>
                      <option value="MESA_PASTORAL">Pastores: Mesa Pastoral aparte</option>
                      <option value="EXCLUIR">Pastores: Excluir de mesas</option>
                    </select>

                    <label className="flex items-center gap-1.5 bg-white border border-slate-300 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.config.agruparVinculos}
                        onChange={(e) =>
                          runAction(
                            () =>
                              eventoFetch('/mesas/config', {
                                method: 'POST',
                                body: JSON.stringify({ agruparVinculos: e.target.checked, combinarColores }),
                              }),
                            e.target.checked
                              ? 'Vínculos familiares unidos en mesas'
                              : 'Modo individual por persona activado'
                          )
                        }
                      />
                      <span>Unir vínculos</span>
                    </label>

                    <label
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                        combinarColores
                          ? 'bg-violet-50 border-violet-400 text-violet-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                      title="Agrupa las mesas por color de equipo (cada mesa queda asignada a un color)"
                    >
                      <input
                        type="checkbox"
                        checked={combinarColores}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setCombinarColores(checked);
                          try {
                            localStorage.setItem('evento_combinar_colores', String(checked));
                          } catch {}
                          runAction(
                            () =>
                              eventoFetch('/mesas/repartir', {
                                method: 'POST',
                                body: JSON.stringify({ aleatorio: false, combinarColores: checked }),
                              }),
                            checked
                              ? 'Mesas agrupadas por color de equipo'
                              : 'Mesas balanceadas mezclando todos los equipos'
                          );
                        }}
                      />
                      <Palette className="w-3.5 h-3.5 text-violet-600" />
                      <span>Agrupar mesas por color</span>
                    </label>

                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () =>
                            eventoFetch('/mesas/repartir', {
                              method: 'POST',
                              body: JSON.stringify({ aleatorio: true, combinarColores }),
                            }),
                          combinarColores ? 'Mesas mezcladas combinando colores' : 'Mesas mezcladas'
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-400 text-amber-950 text-xs font-bold hover:bg-amber-200 cursor-pointer"
                    >
                      Mezclar
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () =>
                            eventoFetch('/mesas/repartir', {
                              method: 'POST',
                              body: JSON.stringify({ aleatorio: false, combinarColores }),
                            }),
                          combinarColores ? 'Mesas balanceadas combinando colores' : 'Mesas balanceadas'
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Balancear
                    </button>
                  </div>

                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchMesas}
                      onChange={(e) => setSearchMesas(e.target.value)}
                      placeholder="¿En qué mesa está...?"
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Swap Active Banner */}
                {swapSourceUnit && (
                  <div className="px-5 py-2.5 bg-amber-100 border-b border-amber-300 flex items-center justify-between gap-2 text-xs font-bold text-amber-950">
                    <span>
                      Seleccionado "{swapSourceUnit.titulo}" (Mesa {swapSourceUnit.mesaNumero}). Haz clic en el botón de intercambio (⇄) de otra persona o familia para cambiarlos de lugar.
                    </span>
                    <button
                      onClick={() => setSwapSourceUnit(null)}
                      className="px-2.5 py-1 rounded bg-white border border-amber-400 text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                {/* Summary Strip */}
                <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap gap-5 text-xs font-semibold text-slate-600">
                  <span>
                    Personas en {state.config.numMesas} mesas:{' '}
                    <strong className="text-slate-900">{computed.totalSentados}</strong>
                  </span>
                  <span>
                    Promedio: <strong className="text-blue-700">{computed.promSillas} sillas/mesa</strong>
                  </span>
                  <span>
                    Rango:{' '}
                    <strong className="text-emerald-700">
                      Mín {computed.minSillas} — Máx {computed.maxSillas} sillas
                    </strong>
                  </span>
                  {state.config.modoPastores === 'MESA_PASTORAL' && (
                    <span className="text-violet-700 font-bold">
                      +1 Mesa Pastoral ({computed.totalPastores} sillas)
                    </span>
                  )}
                </div>

                {/* Tables Grid */}
                <div className="p-4 bg-slate-100/80 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {/* Mesa Pastoral if enabled */}
                  {state.config.modoPastores === 'MESA_PASTORAL' && state.pastors.length > 0 && (
                    <div className="bg-white border-2 border-violet-400 rounded-2xl overflow-hidden shadow-xs">
                      <div className="px-4 py-3 bg-gradient-to-r from-violet-700 to-purple-600 text-white flex items-center justify-between">
                        <div>
                          <div className="text-sm font-extrabold">Mesa Pastoral</div>
                          <div className="text-[11px] opacity-90">{state.pastors.length} pastores y familias</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                          {computed.totalPastores} sillas
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {state.pastors.map((p) => (
                          <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-violet-900">{p.nombre}</div>
                              <div className="text-[11px] text-slate-500">{p.detalle}</div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-extrabold">
                                {p.total}
                              </span>
                              <button
                                onClick={() => openEditPerson(p, true)}
                                className="p-1 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3 text-slate-600" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {computed.mesas.map((m) => {
                    const q = searchMesas.trim().toLowerCase();
                    const filtered = m.uList.filter((u) => {
                      if (!q) return true;
                      return `${u.titulo} ${u.members.map((x) => `${x.nombre} ${x.detalle}`).join(' ')}`
                        .toLowerCase()
                        .includes(q);
                    });
                    if (q && filtered.length === 0) return null;

                    const presentTeamColors = TEAM_META.filter((tm) => (m.colorTotals[tm.id] || 0) > 0);
                    const singleColor = presentTeamColors.length === 1 ? presentTeamColors[0] : null;

                    return (
                      <div
                        key={m.num}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedTableUnit) {
                            runAction(
                              () =>
                                eventoFetch('/mesas/mover', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    memberIds: draggedTableUnit.members.map((mb) => mb.id),
                                    mesaNumero: m.num,
                                  }),
                                }),
                              `Movido a Mesa ${m.num}`
                            );
                            setDraggedTableUnit(null);
                          }
                        }}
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
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                            {TEAM_META.map((tm) => {
                              const cnt = m.colorTotals[tm.id] || 0;
                              if (cnt === 0) return null;
                              return (
                                <span
                                  key={tm.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-white"
                                  title={`${tm.nombre}: ${cnt} personas`}
                                >
                                  <span
                                    className="w-2 h-2 rounded-full ring-1 ring-white/70"
                                    style={{ backgroundColor: tm.hex }}
                                  />
                                  <span>{cnt}</span>
                                </span>
                              );
                            })}
                            {m.colorTotals[4] > 0 && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-violet-400/25 text-[10px] font-bold text-violet-100"
                                title={`Pastores: ${m.colorTotals[4]} personas`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full ring-1 ring-white/70"
                                  style={{ backgroundColor: PASTOR_META.hex }}
                                />
                                <span>{m.colorTotals[4]}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 flex-1">
                          {filtered.map((u) => {
                            const isSwapSrc = swapSourceUnit?.key === u.key;
                            return (
                              <div
                                key={u.key}
                                draggable
                                onDragStart={() => setDraggedTableUnit(u)}
                                className={`px-3.5 py-2.5 flex items-start justify-between gap-2 cursor-grab hover:bg-slate-50 ${
                                  isSwapSrc ? 'bg-amber-50 ring-2 ring-inset ring-amber-400' : ''
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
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
                                    {u.fueSeparado && (
                                      <button
                                        onClick={() =>
                                          runAction(
                                            () =>
                                              eventoFetch('/mesas/mover', {
                                                method: 'POST',
                                                body: JSON.stringify({
                                                  memberIds: [u.members[0].id],
                                                  mesaNumero: m.num,
                                                  reunir: true,
                                                  familiaTag: u.tagOriginal,
                                                }),
                                              }),
                                            `Reunido con Familia ${u.tagOriginal}`
                                          )
                                        }
                                        className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-300 text-indigo-700 text-[9.5px] font-bold cursor-pointer"
                                      >
                                        ↩ Unir {u.tagOriginal}
                                      </button>
                                    )}
                                  </div>

                                  {u.members.length > 1 ? (
                                    <div className="mt-1.5 space-y-1">
                                      {u.members.map((mb) => {
                                        const tm =
                                          mb.grupo >= 0 && mb.grupo <= 3
                                            ? TEAM_META[mb.grupo]
                                            : mb.esPastor
                                            ? PASTOR_META
                                            : TEAM_META[0];
                                        return (
                                          <div
                                            key={mb.id}
                                            className="flex items-center justify-between gap-1.5 text-[11px] text-slate-600 pt-1 border-t border-dashed border-slate-200"
                                          >
                                            <span className="truncate">
                                              <span
                                                className="inline-block w-2 h-2 rounded-full mr-1"
                                                style={{ backgroundColor: tm.hex }}
                                              />
                                              <strong>{mb.nombre}</strong> ({mb.total} · {mb.detalle})
                                            </span>
                                            <select
                                              value={m.num}
                                              onChange={(e) =>
                                                runAction(
                                                  () =>
                                                    eventoFetch('/mesas/mover', {
                                                      method: 'POST',
                                                      body: JSON.stringify({
                                                        memberIds: [mb.id],
                                                        mesaNumero: parseInt(e.target.value, 10),
                                                        separar: true,
                                                      }),
                                                    }),
                                                  `${mb.nombre} movido individualmente`
                                                )
                                              }
                                              title="Mover solo a esta persona a otra mesa"
                                              className="text-[10px] font-bold border border-slate-300 rounded px-1 py-0.5 bg-white cursor-pointer"
                                            >
                                              {Array.from({ length: state.config.numMesas }, (_, k) => (
                                                <option key={k + 1} value={k + 1}>
                                                  ↗ M{k + 1}
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor: (u.members[0].grupo >= 0 && u.members[0].grupo <= 3
                                            ? TEAM_META[u.members[0].grupo]
                                            : u.members[0].esPastor
                                            ? PASTOR_META
                                            : TEAM_META[0]
                                          ).hex,
                                        }}
                                      />
                                      <span className="truncate">{u.members[0].detalle}</span>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="min-w-[24px] text-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-extrabold">
                                    {u.total}
                                  </span>
                                  <button
                                    onClick={() => handleSwapClick(u)}
                                    title="Intercambiar lugar con otra mesa"
                                    className={`p-1 rounded border cursor-pointer ${
                                      isSwapSrc
                                        ? 'bg-amber-500 text-white border-amber-600'
                                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    <ArrowLeftRight className="w-3 h-3" />
                                  </button>
                                  <select
                                    value={m.num}
                                    onChange={(e) =>
                                      runAction(
                                        () =>
                                          eventoFetch('/mesas/mover', {
                                            method: 'POST',
                                            body: JSON.stringify({
                                              memberIds: u.members.map((mb) => mb.id),
                                              mesaNumero: parseInt(e.target.value, 10),
                                            }),
                                          }),
                                        `Movido a Mesa ${e.target.value}`
                                      )
                                    }
                                    className="text-[10.5px] font-bold border border-slate-300 rounded px-1 py-0.5 bg-white cursor-pointer"
                                  >
                                    {Array.from({ length: state.config.numMesas }, (_, k) => (
                                      <option key={k + 1} value={k + 1}>
                                        M{k + 1}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                          {filtered.length === 0 && (
                            <div className="p-5 text-center text-xs text-slate-400">Arrastra a alguien aquí</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ==================== 4. INTEGRANTES ==================== */}
            {view === 'integrantes' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold">Directorio Completo de Integrantes</h2>
                  <button
                    onClick={() => openEditPerson(null, false)}
                    className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                  >
                    + Nuevo
                  </button>
                </div>
                <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3 items-center">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchDir}
                      onChange={(e) => setSearchDir(e.target.value)}
                      placeholder="Filtrar por nombre, acompañante o vínculo..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <select
                    value={filterDirEquipo}
                    onChange={(e) => setFilterDirEquipo(parseInt(e.target.value, 10))}
                    className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-300 bg-white cursor-pointer"
                  >
                    <option value={-1}>Todos los equipos</option>
                    {TEAM_META.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase text-slate-500">
                        <th className="py-2.5 px-4">#</th>
                        <th className="py-2.5 px-4">Titular / Rol</th>
                        <th className="py-2.5 px-4">Vínculo Familiar</th>
                        <th className="py-2.5 px-4">Acompañantes</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                        <th className="py-2.5 px-4">Equipo</th>
                        <th className="py-2.5 px-4">Mesa</th>
                        <th className="py-2.5 px-4 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...state.people]
                        .filter((p) => filterDirEquipo < 0 || p.grupo === filterDirEquipo)
                        .filter(
                          (p) =>
                            !searchDir.trim() ||
                            `${p.nombre} ${p.detalle} ${p.familiaTag}`
                              .toLowerCase()
                              .includes(searchDir.trim().toLowerCase())
                        )
                        .sort((a, b) => a.nombre.localeCompare(b.nombre))
                        .map((p, i) => {
                          const tm = TEAM_META[p.grupo] || TEAM_META[0];
                          return (
                            <tr key={p.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4 text-slate-400">{i + 1}</td>
                              <td className="py-2.5 px-4 font-bold text-slate-900">
                                {p.nombre}{' '}
                                {p.lider && (
                                  <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9.5px] font-black">
                                    LÍDER
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                {p.familiaTag ? (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-[11px]">
                                    {p.familiaTag}
                                    {p.esTitularFamilia ? ' (Titular)' : ''}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-slate-600">{p.detalle}</td>
                              <td className="py-2.5 px-4 text-right font-extrabold">{p.total}</td>
                              <td className="py-2.5 px-4">
                                <span
                                  className="inline-flex items-center gap-1.5 font-bold"
                                  style={{ color: tm.hex }}
                                >
                                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tm.hex }} />
                                  {tm.nombre}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 font-semibold text-slate-700">
                                {p.mesaNumero ? `Mesa ${p.mesaNumero}` : '—'}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => openEditPerson(p, false)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    onClick={() => handleMarkNotAttending(p)}
                                    className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    title="Sacar de equipos, mesas y vínculos y pasar a No Asisten"
                                  >
                                    <UserX className="w-3 h-3" />
                                    <span>No va a ir</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== 5. VÍNCULOS FAMILIARES ==================== */}
            {view === 'vinculos' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold">
                    Vínculos Familiares (1 sola familia en equipos, mesas, ruleta y API JSON)
                  </h2>
                  <button
                    onClick={() => openLinkModal()}
                    className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                  >
                    + Crear Vínculo
                  </button>
                </div>

                <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from(computed.vinculosMap.entries()).map(([tag, members]) => {
                    const tot = members.reduce((s, m) => s + m.total, 0);
                    const tm = TEAM_META[members[0].grupo] || TEAM_META[0];
                    const titular =
                      members.find((m) => m.esTitularFamilia) ||
                      [...members].sort((a, b) => Number(b.lider) - Number(a.lider) || b.total - a.total)[0];

                    return (
                      <div key={tag} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                            <strong className="text-sm font-extrabold text-indigo-950">Familia {tag}</strong>
                            <span className="text-xs font-extrabold" style={{ color: tm.hex }}>
                              {tm.corto} · {tot} p.
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 mt-1.5">
                            Titular: <strong className="text-slate-800">{titular?.nombre}</strong>
                            {titular?.mesaNumero ? ` · Mesa ${titular.mesaNumero}` : ''}
                          </div>
                          <div className="mt-2.5 space-y-1.5">
                            {members.map((m) => (
                              <div key={m.id} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                                <span className="truncate">
                                  • <strong>{m.nombre}</strong> ({m.total}p — {m.detalle})
                                </span>
                                <button
                                  onClick={() =>
                                    runAction(
                                      () =>
                                        eventoFetch('/vinculos/quitar-miembro', {
                                          method: 'POST',
                                          body: JSON.stringify({ id: m.id }),
                                        }),
                                      `Quitado ${m.nombre} de Familia ${tag}`
                                    )
                                  }
                                  className="p-1 rounded border border-slate-300 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Quitar del vínculo"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                          <button
                            onClick={() => openLinkModal(tag)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold hover:bg-slate-100 cursor-pointer"
                          >
                            Editar / Titular
                          </button>
                          <button
                            onClick={() =>
                              runAction(
                                () => eventoFetch(`/vinculos/${encodeURIComponent(tag)}`, { method: 'DELETE' }),
                                `Vínculo "${tag}" desconectado`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Desconectar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {computed.vinculosMap.size === 0 && (
                    <p className="text-xs text-slate-500">No hay vínculos familiares activos.</p>
                  )}
                </div>
              </div>
            )}

            {/* ==================== 6. ACOMPAÑANTES Y PASTORES ==================== */}
            {view === 'acompanantes' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold">
                        Pastores y sus Familias ({computed.totalPastores} personas)
                      </h2>
                      <button
                        onClick={() => openEditPerson(null, true)}
                        className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                      >
                        + Pastor
                      </button>
                    </div>
                    <div className="p-4 space-y-2">
                      {state.pastors.map((p) => (
                        <div
                          key={p.id}
                          className="p-3 rounded-xl bg-violet-50/70 border border-violet-200 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-violet-950">{p.nombre}</div>
                            <div className="text-[11px] text-violet-700">
                              {p.total} pers. · {p.detalle}
                              {p.mesaNumero === 0
                                ? ' · Mesa Pastoral'
                                : p.mesaNumero
                                ? ` · Mesa ${p.mesaNumero}`
                                : ''}
                            </div>
                          </div>
                          <button
                            onClick={() => openEditPerson(p, true)}
                            className="p-1.5 rounded-lg bg-white border border-violet-200 text-violet-700 hover:bg-violet-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                      <h2 className="text-sm font-extrabold">No Asisten ({state.config.noAsisten.length})</h2>
                    </div>
                    <div className="p-4 flex flex-wrap gap-2">
                      {state.config.noAsisten.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700"
                        >
                          <span>{name}</span>
                          <button
                            onClick={() =>
                              runAction(
                                () =>
                                  eventoFetch('/no-asisten/quitar', {
                                    method: 'POST',
                                    body: JSON.stringify({ nombre: name, restaurar: true }),
                                  }),
                                `${name} reingresado al evento`
                              )
                            }
                            title="Volver a incluir en el evento"
                            className="p-0.5 rounded hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() =>
                              runAction(
                                () =>
                                  eventoFetch('/no-asisten/quitar', {
                                    method: 'POST',
                                    body: JSON.stringify({ nombre: name, restaurar: false }),
                                  }),
                                `${name} quitado de No Asisten`
                              )
                            }
                            title="Quitar de esta lista"
                            className="p-0.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                    <h2 className="text-sm font-extrabold">Familias con Acompañantes (2 o más integrantes)</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase text-slate-500">
                          <th className="py-2.5 px-4">Titular</th>
                          <th className="py-2.5 px-4">Detalle Acompañantes</th>
                          <th className="py-2.5 px-4 text-right">Nombrados</th>
                          <th className="py-2.5 px-4 text-right">No Esp.</th>
                          <th className="py-2.5 px-4 text-right">Total</th>
                          <th className="py-2.5 px-4">Equipo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {state.people
                          .filter((p) => p.total >= 2)
                          .sort((a, b) => b.total - a.total)
                          .map((p) => {
                            const tm = TEAM_META[p.grupo] || TEAM_META[0];
                            const noE = Math.max(0, p.total - 1 - p.nombrados);
                            return (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="py-2.5 px-4 font-bold text-slate-900">{p.nombre}</td>
                                <td className="py-2.5 px-4 text-slate-600">{p.detalle}</td>
                                <td className="py-2.5 px-4 text-right">{p.nombrados}</td>
                                <td className="py-2.5 px-4 text-right">{noE}</td>
                                <td className="py-2.5 px-4 text-right font-extrabold">{p.total}</td>
                                <td className="py-2.5 px-4 font-bold" style={{ color: tm.hex }}>
                                  {tm.nombre}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 7. ESTADÍSTICAS ==================== */}
            {view === 'estadisticas' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                    <h2 className="text-sm font-extrabold">Resumen Comparativo por Equipo</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase text-slate-500">
                          <th className="py-2.5 px-4">Equipo</th>
                          <th className="py-2.5 px-4 text-right">Líderes</th>
                          <th className="py-2.5 px-4 text-right">Titulares</th>
                          <th className="py-2.5 px-4 text-right">Total Familias</th>
                          <th className="py-2.5 px-4 text-right">De 2+</th>
                          <th className="py-2.5 px-4 text-right">Solos (1)</th>
                          <th className="py-2.5 px-4 text-right">Acomp. Nom.</th>
                          <th className="py-2.5 px-4 text-right">No Esp.</th>
                          <th className="py-2.5 px-4 text-right">Total Pers.</th>
                          <th className="py-2.5 px-4 text-right">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {computed.teamStats.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-extrabold" style={{ color: s.hex }}>
                              {s.nombre}
                            </td>
                            <td className="py-2.5 px-4 text-right">{s.lideres}</td>
                            <td className="py-2.5 px-4 text-right">{s.titulares}</td>
                            <td className="py-2.5 px-4 text-right font-extrabold text-amber-800">{s.unidades.length}</td>
                            <td className="py-2.5 px-4 text-right">{s.fam2}</td>
                            <td className="py-2.5 px-4 text-right">{s.solos}</td>
                            <td className="py-2.5 px-4 text-right">{s.nombrados}</td>
                            <td className="py-2.5 px-4 text-right">{s.noEsp}</td>
                            <td className="py-2.5 px-4 text-right font-black">{s.total}</td>
                            <td className="py-2.5 px-4 text-right">
                              {((s.total * 100) / Math.max(computed.totalPersonas, 1)).toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-100 font-extrabold border-t-2 border-slate-300">
                          <td className="py-2.5 px-4">TOTAL EN EQUIPOS</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalLideres}</td>
                          <td className="py-2.5 px-4 text-right">{state.people.length}</td>
                          <td className="py-2.5 px-4 text-right text-amber-900">{computed.totalFamilias}</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalFam2}</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalSolos}</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalNombrados}</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalNoEsp}</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalPersonas}</td>
                          <td className="py-2.5 px-4 text-right">100%</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-4 font-bold text-violet-700">+ Pastores (aparte)</td>
                          <td className="py-2.5 px-4 text-right">—</td>
                          <td className="py-2.5 px-4 text-right">{state.pastors.length}</td>
                          <td className="py-2.5 px-4 text-right font-bold text-violet-700">{state.pastors.length}</td>
                          <td className="py-2.5 px-4 text-right">
                            {state.pastors.filter((p) => p.total >= 2).length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {state.pastors.filter((p) => p.total === 1).length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalPastores - state.pastors.length}
                          </td>
                          <td className="py-2.5 px-4 text-right">0</td>
                          <td className="py-2.5 px-4 text-right font-extrabold text-violet-700">
                            {computed.totalPastores}
                          </td>
                          <td className="py-2.5 px-4 text-right">—</td>
                        </tr>
                        <tr className="bg-emerald-50 font-black text-emerald-900">
                          <td className="py-2.5 px-4">GRAN TOTAL EVENTO</td>
                          <td className="py-2.5 px-4 text-right">{computed.totalLideres}</td>
                          <td className="py-2.5 px-4 text-right">
                            {state.people.length + state.pastors.length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalFamilias + state.pastors.length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalFam2 + state.pastors.filter((p) => p.total >= 2).length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalSolos + state.pastors.filter((p) => p.total === 1).length}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalNombrados + (computed.totalPastores - state.pastors.length)}
                          </td>
                          <td className="py-2.5 px-4 text-right">{computed.totalNoEsp}</td>
                          <td className="py-2.5 px-4 text-right">
                            {computed.totalPersonas + computed.totalPastores}
                          </td>
                          <td className="py-2.5 px-4 text-right">100%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5">
                    <h2 className="text-sm font-extrabold">Distribución por Tamaño de Familia (Contando Vínculos)</h2>
                  </div>
                  <div className="p-5 space-y-3">
                    {[
                      { label: '1 pers. (Solo)', items: computed.allUnidades.filter((u) => u.total === 1) },
                      { label: '2 personas', items: computed.allUnidades.filter((u) => u.total === 2) },
                      { label: '3 personas', items: computed.allUnidades.filter((u) => u.total === 3) },
                      { label: '4 personas', items: computed.allUnidades.filter((u) => u.total === 4) },
                      { label: '5+ personas', items: computed.allUnidades.filter((u) => u.total >= 5) },
                    ].map((b) => {
                      const cnt = b.items.length;
                      const pers = b.items.reduce((s, x) => s + x.total, 0);
                      const maxCnt = Math.max(computed.allUnidades.length * 0.45, 1);
                      const w = Math.min(100, (cnt / maxCnt) * 100);
                      return (
                        <div key={b.label} className="flex items-center gap-3 text-xs">
                          <div className="w-28 font-bold text-slate-700">{b.label}</div>
                          <div className="flex-1 h-4 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-600 to-sky-400 rounded-full"
                              style={{ width: `${w}%` }}
                            />
                          </div>
                          <div className="w-32 text-right font-extrabold text-slate-800">
                            {cnt} fam ({pers} pers.)
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 8. API JSON ==================== */}
            {view === 'api' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-gradient-to-r from-[#092241] to-[#0F315C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold">Endpoint Público JSON de Asistentes y Familias</h2>
                    <p className="text-[11px] text-sky-200">
                      Agrupa automáticamente los vínculos familiares con un titular, campo agrupado (boolean), color y mesa
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={currentApiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <span>Abrir JSON</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(window.location.origin.includes('localhost') && currentApiUrl.startsWith('/') ? window.location.origin + currentApiUrl : currentApiUrl)
                          .then(() => showToast('URL del endpoint copiada'));
                      }}
                      className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar URL</span>
                    </button>
                    <button
                      onClick={() => {
                        if (!apiJsonData) return;
                        const blob = new Blob([JSON.stringify(apiJsonData, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'asistentes_evento.json';
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-1.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/35 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar .json</span>
                    </button>
                  </div>
                </div>

                {/* Endpoint URL & Filters */}
                <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
                  <div className="flex items-center gap-2 bg-slate-900 text-emerald-300 font-mono text-xs px-3.5 py-2.5 rounded-xl overflow-x-auto">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold shrink-0">
                      GET
                    </span>
                    <span className="truncate">{currentApiUrl}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={apiFilterColor}
                      onChange={(e) => setApiFilterColor(e.target.value)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
                    >
                      <option value="">Todos los colores</option>
                      <option value="Rojo">Rojo</option>
                      <option value="Azul">Azul</option>
                      <option value="Amarillo">Amarillo</option>
                      <option value="Verde">Verde</option>
                      <option value="Pastores">Pastores</option>
                    </select>

                    <select
                      value={apiFilterMesa}
                      onChange={(e) => setApiFilterMesa(e.target.value)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
                    >
                      <option value="">Todas las mesas</option>
                      {Array.from({ length: state.config.numMesas }, (_, i) => (
                        <option key={i + 1} value={String(i + 1)}>
                          Mesa {i + 1}
                        </option>
                      ))}
                    </select>

                    <select
                      value={apiFilterAgrupado}
                      onChange={(e) => setApiFilterAgrupado(e.target.value)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
                    >
                      <option value="">Agrupados e individuales</option>
                      <option value="true">Solo agrupados (agrupado: true)</option>
                      <option value="false">Solo individuales (agrupado: false)</option>
                    </select>

                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-300 px-3 py-1.5 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={apiIncludePastors}
                        onChange={(e) => setApiIncludePastors(e.target.checked)}
                      />
                      <span>Incluir Pastores</span>
                    </label>

                    <button
                      onClick={loadApiJson}
                      className="px-3 py-1.5 rounded-lg bg-[#0A2547] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${apiLoading ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>

                    <button
                      onClick={() => {
                        if (!apiJsonData) return;
                        navigator.clipboard
                          ?.writeText(JSON.stringify(apiJsonData, null, 2))
                          .then(() => showToast('JSON copiado al portapapeles'));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar JSON</span>
                    </button>
                  </div>
                </div>

                {/* JSON Output Preview */}
                <div className="p-4">
                  <pre className="bg-slate-950 text-slate-100 rounded-xl p-4 text-[11.5px] font-mono overflow-x-auto max-h-[540px] leading-relaxed">
                    {apiLoading
                      ? 'Cargando respuesta JSON...'
                      : apiJsonData
                      ? JSON.stringify(apiJsonData, null, 2)
                      : 'Sin datos'}
                  </pre>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* MODAL 1: EDIT / ADD PERSON OR PASTOR */}
      {editPersonModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setEditPersonModal({ open: false, esPastor: false, item: null })}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#071C38] text-white flex items-center justify-between shrink-0">
              <strong className="text-sm">
                {editPersonModal.item
                  ? editPersonModal.esPastor
                    ? 'Editar Pastor y Familia'
                    : 'Editar Integrante'
                  : editPersonModal.esPastor
                  ? 'Agregar Pastor y Familia'
                  : 'Agregar Integrante'}
              </strong>
              <button
                onClick={() => setEditPersonModal({ open: false, esPastor: false, item: null })}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Nombre</label>
                <input
                  type="text"
                  value={formPerson.nombre}
                  onChange={(e) => setFormPerson({ ...formPerson, nombre: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  placeholder="Ej. Sebastian Mercado"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Total Pers.</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={formPerson.total}
                    onChange={(e) =>
                      setFormPerson({ ...formPerson, total: Math.max(1, parseInt(e.target.value, 10) || 1) })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                {!editPersonModal.esPastor && (
                  <>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Nombrados</label>
                      <input
                        type="number"
                        min={0}
                        max={24}
                        value={formPerson.nombrados}
                        onChange={(e) =>
                          setFormPerson({
                            ...formPerson,
                            nombrados: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Equipo</label>
                      <select
                        value={formPerson.grupo}
                        onChange={(e) =>
                          setFormPerson({ ...formPerson, grupo: parseInt(e.target.value, 10) })
                        }
                        className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {TEAM_META.map((tm) => (
                          <option key={tm.id} value={tm.id}>
                            {tm.corto}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Resumen de Acompañantes (texto general)</label>
                <input
                  type="text"
                  value={formPerson.detalle}
                  onChange={(e) => setFormPerson({ ...formPerson, detalle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  placeholder="Ej. mamá, papá (+1 no esp.)"
                />
              </div>

              {/* Detalle uno por uno de acompañantes */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-slate-800">
                      Quiénes van a acompañar ({formPerson.acompanantesLista.length})
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      Se incluye detallado y agrupado en la API JSON (acompanantesDetalle)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {formPerson.acompanantesLista.length === 0 && formPerson.total > 1 && (
                      <button
                        type="button"
                        onClick={importCompanionsFromText}
                        className="px-2 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-[10.5px] font-bold hover:bg-indigo-100 cursor-pointer"
                      >
                        Crear {formPerson.total - 1} filas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addCompanionRow}
                      className="px-2.5 py-1 rounded-lg bg-[#0A2547] text-white text-[10.5px] font-bold hover:bg-[#133868] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Acompañante</span>
                    </button>
                  </div>
                </div>

                {formPerson.acompanantesLista.length > 0 ? (
                  <div className="space-y-2">
                    {formPerson.acompanantesLista.map((comp, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-[1fr_115px_auto] gap-1.5 items-center"
                      >
                        <input
                          type="text"
                          value={comp.nombre}
                          onChange={(e) => {
                            const next = [...formPerson.acompanantesLista];
                            next[idx] = { ...next[idx], nombre: e.target.value };
                            setFormPerson({ ...formPerson, acompanantesLista: next });
                          }}
                          placeholder={`Nombre acompañante #${idx + 1}`}
                          className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                        />
                        <input
                          type="text"
                          value={comp.parentesco || ''}
                          onChange={(e) => {
                            const next = [...formPerson.acompanantesLista];
                            next[idx] = { ...next[idx], parentesco: e.target.value };
                            setFormPerson({ ...formPerson, acompanantesLista: next });
                          }}
                          placeholder="Parentesco (Mamá...)"
                          className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = formPerson.acompanantesLista.filter((_, i) => i !== idx);
                            setFormPerson({
                              ...formPerson,
                              acompanantesLista: next,
                              nombrados: next.length,
                            });
                          }}
                          className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer justify-self-end"
                          title="Quitar acompañante"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Sin acompañantes detallados aún. Pulsa "+ Acompañante" para registrar nombre y parentesco de cada persona que irá con él/ella.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Vínculo Familiar (opcional)</label>
                <input
                  type="text"
                  list="familias-datalist"
                  value={formPerson.familiaTag}
                  onChange={(e) => setFormPerson({ ...formPerson, familiaTag: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  placeholder="Ej. Zavaleta Salas, Alvarados..."
                />
                <datalist id="familias-datalist">
                  {existingTags.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              {!editPersonModal.esPastor && (
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={formPerson.lider}
                    onChange={(e) => setFormPerson({ ...formPerson, lider: e.target.checked })}
                  />
                  <span>Es Líder de equipo</span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                {editPersonModal.item ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleMarkNotAttending(editPersonModal.item!)}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-bold hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
                      title="Saca de equipo, mesa y vínculos y guarda en lista No Asisten"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>No va a ir</span>
                    </button>
                    <button
                      onClick={handleDeletePerson}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Eliminar definitivamente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditPersonModal({ open: false, esPastor: false, item: null })}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={busy}
                    onClick={handleSavePerson}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: FAMILY LINKS MANAGER */}
      {linkModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setLinkModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#071C38] text-white flex items-center justify-between">
              <strong className="text-sm">Conectar Familiares y Elegir Titular</strong>
              <button onClick={() => setLinkModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Nombre de la Familia</label>
                <input
                  type="text"
                  value={linkTag}
                  onChange={(e) => setLinkTag(e.target.value)}
                  placeholder="Ej. Familia Padilla"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">
                  Selecciona integrantes ({linkMemberIds.length} seleccionados)
                </label>
                <div className="border border-slate-300 rounded-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {[...state.people]
                    .sort((a, b) => a.nombre.localeCompare(b.nombre))
                    .map((p) => {
                      const checked = linkMemberIds.includes(p.id);
                      const tm = TEAM_META[p.grupo] || TEAM_META[0];
                      return (
                        <label
                          key={p.id}
                          className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 ${
                            checked ? 'bg-indigo-50/60' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  const next = [...linkMemberIds, p.id];
                                  setLinkMemberIds(next);
                                  if (!linkTitularId) setLinkTitularId(p.id);
                                } else {
                                  const next = linkMemberIds.filter((id) => id !== p.id);
                                  setLinkMemberIds(next);
                                  if (linkTitularId === p.id) setLinkTitularId(next[0] || '');
                                }
                              }}
                            />
                            <span className="font-bold text-slate-800 truncate">{p.nombre}</span>
                            <span className="text-[10.5px] text-slate-500">({p.total}p)</span>
                          </div>
                          <span className="text-[10.5px] font-bold shrink-0" style={{ color: tm.hex }}>
                            {tm.corto}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>

              {linkMemberIds.length >= 2 && (
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Titular de esta Familia (para la API JSON y listados)
                  </label>
                  <select
                    value={linkTitularId}
                    onChange={(e) => setLinkTitularId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                  >
                    {linkMemberIds.map((id) => {
                      const p = state.people.find((x) => x.id === id);
                      if (!p) return null;
                      return (
                        <option key={id} value={id}>
                          {p.nombre} ({p.total}p)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  onClick={() => setLinkModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  disabled={busy}
                  onClick={handleSaveLink}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Guardar Vínculo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#071C38] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
};
