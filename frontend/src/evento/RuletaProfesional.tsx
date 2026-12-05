import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Gift,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  EventAttendee,
  EventPrize,
  EventState,
  EventWinner,
} from './api';
import {
  PASTOR_META,
  TEAM_META,
  eventoFetch,
} from './api';

interface WheelParticipant {
  key: string;
  label: string;
  titular: string;
  membersText: string;
  total: number;
  grupo: number;
  color: string;
  colorHex: string;
  equipo: string;
  mesa: string;
}

// Rich, classic print/editorial pigments (no neon AI gradients)
const HERITAGE_TEAM_SLICE: Record<number, [string, string]> = {
  0: ['#B91C1C', '#991B1B'], // Crimson
  1: ['#1D4ED8', '#1E40AF'], // Cobalt
  2: ['#B45309', '#92400E'], // Ochre Brass
  3: ['#15803D', '#166534'], // Forest
  4: ['#6D28D9', '#5B21B6'], // Plum (Pastores)
};

const FILTERED_PALETTE = [
  '#B91C1C',
  '#1E3A5F',
  '#B45309',
  '#166534',
  '#5B21B6',
  '#0F766E',
  '#9A3412',
  '#3730A3',
];

function formatMesa(mesaNumero: number | null, esPastor: boolean, modoPastores: string): string {
  if (esPastor && modoPastores === 'MESA_PASTORAL') return 'Mesa Pastoral';
  if (mesaNumero === 0) return 'Mesa Pastoral';
  if (typeof mesaNumero === 'number' && mesaNumero > 0) return `Mesa ${mesaNumero}`;
  return 'Sin asignar';
}

export const RuletaProfesional: React.FC = () => {
  const [state, setState] = useState<EventState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPrizeId, setSelectedPrizeId] = useState<string | null>(null);
  const [newPrizeName, setNewPrizeName] = useState('');
  const [noRepetir, setNoRepetir] = useState(true);
  const [incluirPastores, setIncluirPastores] = useState(false);
  const [filtroEquipo, setFiltroEquipo] = useState<number>(-1);
  const [soundOn, setSoundOn] = useState(true);
  const [restoredKeys, setRestoredKeys] = useState<boolean>(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [liveTicker, setLiveTicker] = useState<string>('');
  const [pointerKick, setPointerKick] = useState(false);
  const [activeWinnerModal, setActiveWinnerModal] = useState<{
    participant: WheelParticipant;
    premio: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadState = useCallback(async () => {
    try {
      setError(null);
      const res = await eventoFetch<{ success: boolean; data: EventState }>('/estado');
      if (res.success && res.data) {
        setState(res.data);
        setSelectedPrizeId((prev) => {
          if (prev && res.data.prizes.some((p) => p.id === prev)) return prev;
          const pending = res.data.prizes.find((p) => !p.entregado);
          return pending ? pending.id : res.data.prizes[0]?.id || null;
        });
      }
    } catch (e: any) {
      setError(e.message || 'No se pudo cargar el estado del evento');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Audio synthesis: realistic wooden peg click + warm acoustic chime
  const ensureAudio = () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  };

  const playPegClick = useCallback(() => {
    if (!soundOn) return;
    try {
      ensureAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;

      // Short percussive wood-click burst
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.022);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Ignore audio errors
    }
  }, [soundOn]);

  const playWarmChime = useCallback(() => {
    if (!soundOn) return;
    try {
      ensureAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      // Warm major 9th arpeggio
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t0 = ctx.currentTime + i * 0.095;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.14, t0);
        gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.7);
      });
    } catch {
      // Ignore audio errors
    }
  }, [soundOn]);

  const excludedKeys = useMemo(() => {
    if (!state || restoredKeys) return new Set<string>();
    return new Set(state.winners.map((w) => w.familyKey));
  }, [state, restoredKeys]);

  // Build grouped family units for the wheel
  const participants: WheelParticipant[] = useMemo(() => {
    if (!state) return [];
    let base: EventAttendee[] = [...state.people];
    if (incluirPastores) {
      base = base.concat(state.pastors);
    }
    if (filtroEquipo >= 0) {
      base = base.filter((p) => p.grupo === filtroEquipo);
    }

    const byTag = new Map<string, EventAttendee[]>();
    const ordered: Array<{ type: 'TAG'; key: string; tag: string } | { type: 'IND'; p: EventAttendee }> = [];

    for (const p of base) {
      const tag = (p.familiaTag || '').trim();
      if (tag) {
        const k = 'TAG:' + tag.toLowerCase();
        if (!byTag.has(k)) {
          byTag.set(k, []);
          ordered.push({ type: 'TAG', key: k, tag });
        }
        byTag.get(k)!.push(p);
      } else {
        ordered.push({ type: 'IND', p });
      }
    }

    const units: WheelParticipant[] = ordered.map((entry) => {
      if (entry.type === 'TAG') {
        const members = byTag.get(entry.key)!;
        const titular =
          members.find((m) => m.esTitularFamilia) ||
          [...members].sort((a, b) => Number(b.lider) - Number(a.lider) || b.total - a.total)[0];
        const total = members.reduce((s, m) => s + (m.total || 1), 0);
        const meta = titular.esPastor ? PASTOR_META : TEAM_META[titular.grupo] || TEAM_META[0];
        return {
          key: entry.key,
          label: entry.tag,
          titular: titular.nombre,
          membersText: `${members.map((m) => m.nombre).join(' + ')} (${total} pers.)`,
          total,
          grupo: titular.grupo,
          color: meta.corto,
          colorHex: meta.hex,
          equipo: meta.nombre,
          mesa: formatMesa(titular.mesaNumero, titular.esPastor, state.config.modoPastores),
        };
      } else {
        const p = entry.p;
        const meta = p.esPastor ? PASTOR_META : TEAM_META[p.grupo] || TEAM_META[0];
        return {
          key: 'ID:' + p.id,
          label: p.nombre,
          titular: p.nombre,
          membersText: `${p.total} persona${p.total > 1 ? 's' : ''}${p.detalle && p.detalle !== 'Solo' && p.detalle !== 'Sola' ? ` · ${p.detalle}` : ''}`,
          total: p.total || 1,
          grupo: p.grupo,
          color: meta.corto,
          colorHex: meta.hex,
          equipo: meta.nombre,
          mesa: formatMesa(p.mesaNumero, p.esPastor, state.config.modoPastores),
        };
      }
    });

    return units.filter((u) => !noRepetir || !excludedKeys.has(u.key));
  }, [state, incluirPastores, filtroEquipo, noRepetir, excludedKeys]);

  // Tactile physical canvas drawing
  const drawWheel = useCallback(
    (angle: number) => {
      const canvas = wheelCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 620;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const outerR = size / 2 - 8;
      const rimThickness = 22;
      const wheelR = outerR - rimThickness;

      // 1. Subtle physical drop shadow beneath the wooden/brass bezel
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy + 4, outerR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 24, 34, 0.16)';
      ctx.fill();
      ctx.restore();

      // 2. Brushed Antique Brass Outer Bezel (layered matte metallic rings)
      const bezelGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      bezelGrad.addColorStop(0, '#DFC48C');
      bezelGrad.addColorStop(0.28, '#B88A3B');
      bezelGrad.addColorStop(0.55, '#8A6322');
      bezelGrad.addColorStop(0.82, '#C8A054');
      bezelGrad.addColorStop(1, '#6E4E19');

      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrad;
      ctx.fill();

      // Dark machined inner groove between bezel and wheel face
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR + 3, 0, Math.PI * 2);
      ctx.fillStyle = '#1E222B';
      ctx.fill();

      // 3. Wheel Slices
      const n = participants.length;
      if (n === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
        ctx.fillStyle = '#242936';
        ctx.fill();
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 18px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('No hay familias disponibles', cx, cy + 6);
        return;
      }

      const arc = (Math.PI * 2) / n;

      for (let i = 0; i < n; i++) {
        const p = participants[i];
        const startA = angle + i * arc;
        const endA = startA + arc;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelR, startA, endA);
        ctx.closePath();

        let fillColor: string;
        if (filtroEquipo >= 0) {
          fillColor = FILTERED_PALETTE[i % FILTERED_PALETTE.length];
        } else {
          const pair = HERITAGE_TEAM_SLICE[p.grupo] || HERITAGE_TEAM_SLICE[0];
          fillColor = i % 2 === 0 ? pair[0] : pair[1];
        }

        ctx.fillStyle = fillColor;
        ctx.fill();

        // Crisp ivory hair-line divider
        ctx.strokeStyle = 'rgba(246, 242, 234, 0.55)';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Slice Label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startA + arc / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FAF8F4';
        const fontSize = n > 38 ? 10 : n > 24 ? 11.5 : n > 14 ? 13 : 15;
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = 1;
        const maxChars = n > 30 ? 19 : 22;
        const txt = p.label.length > maxChars ? p.label.slice(0, maxChars - 1) + '…' : p.label;
        ctx.fillText(txt, wheelR - 18, fontSize * 0.34);
        ctx.restore();
      }

      // 4. Subtle vignette overlay for realistic depth on the wheel face
      const faceShadow = ctx.createRadialGradient(cx, cy, wheelR * 0.72, cx, cy, wheelR);
      faceShadow.addColorStop(0, 'rgba(0,0,0,0)');
      faceShadow.addColorStop(1, 'rgba(15,18,26,0.22)');
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
      ctx.fillStyle = faceShadow;
      ctx.fill();

      // 5. Physical Brass Pegs / Pins at each slice divider (rotates with wheel!)
      const pegRadius = wheelR + 10.5;
      for (let i = 0; i < n; i++) {
        const pegA = angle + i * arc;
        const px = cx + Math.cos(pegA) * pegRadius;
        const py = cy + Math.sin(pegA) * pegRadius;

        // Peg shadow
        ctx.beginPath();
        ctx.arc(px + 0.8, py + 1.2, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fill();

        // Peg head (ivory/brass rivet)
        const pegGrad = ctx.createRadialGradient(px - 1, py - 1, 0.5, px, py, 3.6);
        pegGrad.addColorStop(0, '#FFFBEB');
        pegGrad.addColorStop(0.55, '#E5C67E');
        pegGrad.addColorStop(1, '#78551B');
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = pegGrad;
        ctx.fill();
      }

      // 6. Center recessed ring around hub
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#181B23';
      ctx.fill();
      ctx.strokeStyle = '#D4B06A';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    },
    [participants, filtroEquipo]
  );

  useEffect(() => {
    drawWheel(angleRef.current);
  }, [drawWheel]);

  const getIndexAtAngle = (angle: number) => {
    const n = participants.length;
    if (n === 0) return -1;
    const arc = (Math.PI * 2) / n;
    const norm = ((-Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor(norm / arc) % n;
  };

  // Subtle ribbon paper confetti (editorial colors, not neon rainbow)
  const launchConfetti = () => {
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = ['#B91C1C', '#1D4ED8', '#B88A3B', '#15803D', '#E8DFCA', '#1E293B'];
    const pieces = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 220,
      w: 5 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      vx: (Math.random() - 0.5) * 3.2,
      vy: 2.2 + Math.random() * 3.8,
      rot: Math.random() * 360,
      vrot: (Math.random() - 0.5) * 9,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frames = 0;
    const step = () => {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (frames < 210) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    requestAnimationFrame(step);
  };

  const handleSpin = () => {
    if (isSpinning) return;
    if (participants.length === 0) {
      showToast('No quedan familias en la ruleta. Pulsa "Restaurar familias".');
      return;
    }

    ensureAudio();
    setIsSpinning(true);

    const startAngle = angleRef.current;
    const extraSpins = (6 + Math.random() * 3.5) * Math.PI * 2;
    const randomOffset = Math.random() * Math.PI * 2;
    const targetAngle = startAngle + extraSpins + randomOffset;
    const duration = 6600;
    const t0 = performance.now();
    let lastSliceIdx = -1;

    const animate = (now: number) => {
      const elapsed = now - t0;
      const t = Math.min(1, elapsed / duration);
      // Smooth physical friction deceleration (quartic ease-out)
      const ease = 1 - Math.pow(1 - t, 4);
      const curAngle = startAngle + (targetAngle - startAngle) * ease;
      angleRef.current = curAngle;

      const idx = getIndexAtAngle(curAngle);
      if (idx !== lastSliceIdx && idx >= 0) {
        lastSliceIdx = idx;
        playPegClick();
        setPointerKick(true);
        setTimeout(() => setPointerKick(false), 55);
        setLiveTicker(participants[idx].label);
      }

      drawWheel(curAngle);

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        const winIdx = getIndexAtAngle(curAngle);
        const winner = participants[winIdx];
        if (winner) {
          onWinnerSelected(winner);
        }
      }
    };

    requestAnimationFrame(animate);
  };

  const onWinnerSelected = async (winner: WheelParticipant) => {
    playWarmChime();
    launchConfetti();

    const activePrize = state?.prizes.find((p) => p.id === selectedPrizeId);
    const premioNombre = activePrize ? activePrize.nombre : 'Premio Especial';

    setActiveWinnerModal({ participant: winner, premio: premioNombre });
    setRestoredKeys(false);

    try {
      await eventoFetch('/ganadores', {
        method: 'POST',
        body: JSON.stringify({
          familyKey: winner.key,
          familia: winner.label,
          integrantes: winner.membersText,
          premio: premioNombre,
          prizeId: activePrize?.id || null,
          equipo: winner.equipo,
          color: winner.color,
          mesa: winner.mesa,
        }),
      });
      await loadState();
    } catch (e: any) {
      showToast(e.message || 'No se pudo guardar el ganador en la base de datos');
    }
  };

  const handleAddPrize = async () => {
    const txt = newPrizeName.trim();
    if (!txt) return;
    try {
      const res = await eventoFetch<{ success: boolean; data: EventPrize }>('/premios', {
        method: 'POST',
        body: JSON.stringify({ nombre: txt }),
      });
      setNewPrizeName('');
      if (res.data?.id) setSelectedPrizeId(res.data.id);
      await loadState();
    } catch (e: any) {
      showToast(e.message || 'Error al agregar premio');
    }
  };

  const handleTogglePrize = async (p: EventPrize) => {
    try {
      await eventoFetch(`/premios/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ entregado: !p.entregado }),
      });
      await loadState();
    } catch (e: any) {
      showToast(e.message || 'Error al actualizar premio');
    }
  };

  const handleDeletePrize = async (id: string) => {
    try {
      await eventoFetch(`/premios/${id}`, { method: 'DELETE' });
      await loadState();
    } catch (e: any) {
      showToast(e.message || 'Error al eliminar premio');
    }
  };

  const handleClearWinners = async () => {
    if (!confirm('¿Reiniciar el historial de ganadores y volver a habilitar todos los premios?')) return;
    try {
      await eventoFetch('/ganadores', { method: 'DELETE' });
      setRestoredKeys(false);
      await loadState();
      showToast('Sorteo reiniciado');
    } catch (e: any) {
      showToast(e.message || 'Error al reiniciar');
    }
  };

  const handleCopyWinners = () => {
    if (!state?.winners.length) return;
    const lines = ['*GANADORES DEL SORTEO · 8 DE DICIEMBRE*', ''];
    state.winners
      .slice()
      .reverse()
      .forEach((w, i) => {
        lines.push(`${i + 1}. *${w.familia}* (${w.equipo}${w.mesa ? ` · ${w.mesa}` : ''}) — ${w.premio}`);
      });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => showToast('Ganadores copiados'));
  };

  const currentPrizeObj = state?.prizes.find((p) => p.id === selectedPrizeId) || state?.prizes[0];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center text-[#181A20]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#B88A3B] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Cargando ruleta y familias desde el servidor...</p>
        </div>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">No se pudo conectar con el servidor</h2>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            onClick={loadState}
            className="px-5 py-2.5 rounded-xl bg-[#181A20] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F2EB] text-[#181A20] selection:bg-amber-200">
      <canvas
        ref={confettiCanvasRef}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-50"
      />

      {/* Top Editorial Header */}
      <header className="border-b border-stone-300/80 bg-[#FAF8F4]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="/evento"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Panel del Evento</span>
            </a>
            <div className="h-5 w-px bg-stone-300 hidden sm:block" />
            <div className="truncate">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-[#181A20] truncate">
                Sorteo Oficial de Familias · {state.config.fecha}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSoundOn((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-100 cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5 text-emerald-700" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
              <span className="hidden sm:inline">{soundOn ? 'Sonido activo' : 'Silenciado'}</span>
            </button>
            <button
              onClick={() => {
                setRestoredKeys(true);
                showToast('Todas las familias restauradas en la ruleta');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restaurar familias</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Stage: Physical Brass Wheel */}
        <section className="lg:col-span-7 xl:col-span-8 bg-[#FAF8F4] border border-stone-300/80 rounded-2xl p-5 sm:p-8 shadow-sm flex flex-col items-center">
          {/* Active Prize Tag */}
          <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-stone-200">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8A6322]">
                Premio en juego
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-[#181A20]">
                {currentPrizeObj ? currentPrizeObj.nombre : 'Sin premio seleccionado'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                Participando
              </div>
              <div className="text-base font-extrabold text-[#181A20] tabular-nums">
                {participants.length} {participants.length === 1 ? 'familia' : 'familias'}
              </div>
            </div>
          </div>

          {/* Wheel Container */}
          <div className="relative w-full max-w-[540px] aspect-square flex items-center justify-center my-1">
            {/* Mechanical Brass Pointer at 12 o'clock */}
            <div
              className={`absolute -top-3 left-1/2 z-20 origin-top transition-transform duration-75 ${
                pointerKick ? '-translate-x-1/2 -rotate-[16deg]' : '-translate-x-1/2 rotate-0'
              }`}
              style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.28))' }}
            >
              <svg width="38" height="48" viewBox="0 0 38 48">
                <defs>
                  <linearGradient id="brassPtr" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F3E2B8" />
                    <stop offset="48%" stopColor="#B88A3B" />
                    <stop offset="100%" stopColor="#6B4C18" />
                  </linearGradient>
                </defs>
                <path
                  d="M19 46 L4 11 C2.5 6.5 6 2 11 2 L27 2 C32 2 35.5 6.5 34 11 Z"
                  fill="url(#brassPtr)"
                  stroke="#181A20"
                  strokeWidth="2.2"
                />
                <circle cx="19" cy="12" r="4.2" fill="#FAF8F4" stroke="#181A20" strokeWidth="1.5" />
              </svg>
            </div>

            <canvas ref={wheelCanvasRef} className="w-full h-full block" />

            {/* Tactile Center Brass Hub Button */}
            <button
              type="button"
              disabled={isSpinning || participants.length === 0}
              onClick={handleSpin}
              className="absolute z-10 w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-full bg-[#FAF8F4] border-[4px] border-[#B88A3B] shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_2px_4px_rgba(255,255,255,0.9)] flex items-center justify-center text-xs sm:text-[13px] font-black tracking-[0.14em] text-[#181A20] hover:scale-105 active:scale-95 transition-transform cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              title="Girar la ruleta"
            >
              GIRAR
            </button>
          </div>

          {/* Live Ticker + Primary Spin Control */}
          <div className="w-full max-w-md mt-6 flex flex-col items-center gap-3">
            <div className="h-7 flex items-center justify-center">
              {liveTicker ? (
                <span className="text-sm font-bold tracking-tight text-slate-800 px-3 py-1 rounded-full bg-stone-200/70">
                  {liveTicker}
                </span>
              ) : (
                <span className="text-xs font-medium text-stone-500">
                  Cada división representa una familia completa vinculada
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isSpinning || participants.length === 0}
              onClick={handleSpin}
              className="w-full py-3.5 px-6 rounded-xl bg-[#181A20] hover:bg-[#262A34] active:scale-[0.99] text-[#FAF8F4] text-sm font-bold tracking-wide uppercase transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSpinning ? 'Girando ruleta...' : 'Iniciar giro del sorteo'}
            </button>
          </div>
        </section>

        {/* Right Controls: Prizes, Options, Winners */}
        <aside className="lg:col-span-5 xl:col-span-4 space-y-5">
          {/* Prizes Panel */}
          <div className="bg-white border border-stone-300/80 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#181A20] flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#B88A3B]" />
                <span>Premios del Evento</span>
              </h2>
              <span className="text-[11px] font-semibold text-stone-500">
                {state.prizes.filter((p) => !p.entregado).length} pendientes
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newPrizeName}
                onChange={(e) => setNewPrizeName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddPrize()}
                placeholder="Agregar nuevo premio..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-stone-300 bg-[#FAF8F4] focus:bg-white focus:outline-none focus:border-[#B88A3B]"
              />
              <button
                type="button"
                onClick={handleAddPrize}
                className="px-3 py-2 rounded-lg bg-[#B88A3B] hover:bg-[#9C732C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar</span>
              </button>
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {state.prizes.map((p) => {
                const isSelected = p.id === selectedPrizeId;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPrizeId(p.id)}
                    className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#B88A3B] bg-amber-50/70'
                        : 'border-stone-200 bg-[#FAF8F4] hover:bg-stone-100'
                    } ${p.entregado ? 'opacity-55' : ''}`}
                  >
                    <span className={`text-xs font-semibold truncate ${p.entregado ? 'line-through text-stone-500' : 'text-slate-800'}`}>
                      {p.nombre}
                    </span>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleTogglePrize(p)}
                        title={p.entregado ? 'Marcar pendiente' : 'Marcar entregado'}
                        className="p-1 rounded border border-stone-300 bg-white text-slate-600 hover:bg-stone-100 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePrize(p.id)}
                        title="Eliminar premio"
                        className="p-1 rounded border border-stone-300 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {state.prizes.length === 0 && (
                <p className="text-xs text-stone-500 py-2">No hay premios registrados.</p>
              )}
            </div>
          </div>

          {/* Rules & Team Filters */}
          <div className="bg-white border border-stone-300/80 rounded-2xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-extrabold text-[#181A20]">Reglas y Filtros</h2>

            <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
              <span>Retirar familia al ganar (no repetir)</span>
              <input
                type="checkbox"
                checked={noRepetir}
                onChange={(e) => setNoRepetir(e.target.checked)}
                className="w-4 h-4 accent-[#181A20] rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
              <span>Incluir Pastores en la ruleta</span>
              <input
                type="checkbox"
                checked={incluirPastores}
                onChange={(e) => setIncluirPastores(e.target.checked)}
                className="w-4 h-4 accent-[#181A20] rounded cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-stone-200">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
                Filtrar por equipo
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFiltroEquipo(-1)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filtroEquipo === -1
                      ? 'bg-[#181A20] text-white border-[#181A20]'
                      : 'bg-[#FAF8F4] text-slate-700 border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  Todos
                </button>
                {TEAM_META.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFiltroEquipo(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      filtroEquipo === t.id
                        ? 'bg-[#181A20] text-white border-[#181A20]'
                        : 'bg-[#FAF8F4] text-slate-700 border-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.hex }} />
                    <span>{t.corto}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Winners History */}
          <div className="bg-white border border-stone-300/80 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#181A20] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#B88A3B]" />
                <span>Ganadores ({state.winners.length})</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyWinners}
                  className="px-2.5 py-1 rounded-lg border border-stone-300 bg-[#FAF8F4] hover:bg-stone-100 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copiar</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearWinners}
                  className="px-2.5 py-1 rounded-lg border border-stone-300 bg-[#FAF8F4] hover:bg-rose-50 text-[11px] font-bold text-rose-700 cursor-pointer"
                >
                  Reiniciar
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {state.winners.map((w: EventWinner, i: number) => (
                <div
                  key={w.id}
                  className="p-3 rounded-xl border border-stone-200 bg-[#FAF8F4] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#181A20] truncate">
                      #{state.winners.length - i} · {w.familia}
                    </div>
                    <div className="text-[11px] font-semibold text-[#8A6322] mt-0.5">{w.premio}</div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {w.equipo}
                      {w.mesa ? ` · ${w.mesa}` : ''}
                    </div>
                  </div>
                  <span className="text-[10.5px] font-mono text-stone-400 shrink-0">
                    {new Date(w.ganadoEn).toLocaleTimeString('es-PE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
              {state.winners.length === 0 && (
                <p className="text-xs text-stone-500 py-2">Aún no hay ganadores registrados.</p>
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* Winner Celebration Modal (Clean Editorial Gala) */}
      {activeWinnerModal && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveWinnerModal(null)}
        >
          <div
            className="bg-[#FAF8F4] border-2 border-[#B88A3B] rounded-2xl max-w-md w-full p-7 text-center shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-amber-100 border border-[#B88A3B] text-[#8A6322] flex items-center justify-center mx-auto">
              <Trophy className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8A6322]">
                Familia Ganadora
              </div>
              <h3 className="text-2xl sm:text-3xl font-black text-[#181A20] tracking-tight">
                {activeWinnerModal.participant.label}
              </h3>
              <div className="flex items-center justify-center gap-2 pt-1">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: activeWinnerModal.participant.colorHex }}
                >
                  {activeWinnerModal.participant.equipo}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-200 text-slate-800">
                  {activeWinnerModal.participant.mesa}
                </span>
              </div>
            </div>

            <div className="py-3 px-4 rounded-xl bg-white border border-stone-200">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-stone-400">
                Premio adjudicado
              </div>
              <div className="text-base font-extrabold text-[#181A20] mt-0.5">
                {activeWinnerModal.premio}
              </div>
            </div>

            <p className="text-xs text-stone-600">{activeWinnerModal.participant.membersText}</p>

            <button
              type="button"
              onClick={() => setActiveWinnerModal(null)}
              className="w-full py-2.5 px-5 rounded-xl bg-[#181A20] hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
            >
              Continuar sorteo
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#181A20] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
};
