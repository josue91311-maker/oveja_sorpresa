import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import {
  INITIAL_EVENT_PEOPLE,
  INITIAL_EVENT_PASTORS,
  INITIAL_NOT_ATTENDING,
  INITIAL_EVENT_PRIZES,
  TEAM_METADATA,
} from '../../data/eventoSeedData';

export const publicEventoRouter = Router();

const CONFIG_ID = 'evento-8dic';

function getTeamMeta(grupo: number, esPastor: boolean) {
  if (grupo >= 0 && grupo <= 3) return TEAM_METADATA[grupo];
  if (esPastor || grupo === 4) return TEAM_METADATA[4];
  return TEAM_METADATA[0];
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function appendActivity(texto: string, colorDot = '#1d4ed8') {
  try {
    const cfg = await prisma.eventConfig.findUnique({ where: { id: CONFIG_ID } });
    const list = parseJsonSafe<Array<{ texto: string; hora: string; colorDot: string }>>(
      cfg?.actividadJson,
      []
    );
    const hora = new Date().toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Lima',
    });
    list.unshift({ texto, hora, colorDot });
    if (list.length > 30) list.length = 30;
    await prisma.eventConfig.update({
      where: { id: CONFIG_ID },
      data: { actividadJson: JSON.stringify(list) },
    });
  } catch {
    // Non-blocking activity log
  }
}

interface TableUnit {
  key: string;
  tag: string;
  grupo: number;
  members: Array<{
    id: string;
    total: number;
    grupo: number;
    esPastor: boolean;
    familiaTag: string;
    mesaNumero: number | null;
    separadoDeVinculo: boolean;
  }>;
  total: number;
}

function buildTableUnits(
  attendees: Array<{
    id: string;
    total: number;
    grupo: number;
    esPastor: boolean;
    familiaTag: string;
    mesaNumero: number | null;
    separadoDeVinculo: boolean;
  }>,
  modoPastores: string,
  agruparVinculos: boolean
): TableUnit[] {
  const byTag = new Map<string, TableUnit>();
  const units: TableUnit[] = [];

  for (const p of attendees) {
    if (p.esPastor && modoPastores !== 'MEZCLAR') continue;
    const colorGroup = p.grupo >= 0 && p.grupo <= 3 ? p.grupo : p.esPastor ? 4 : 0;
    const tag = (p.familiaTag || '').trim();
    if (agruparVinculos && tag && !p.separadoDeVinculo) {
      const k = 'TAG:' + tag.toLowerCase();
      if (!byTag.has(k)) {
        const u: TableUnit = { key: k, tag, grupo: colorGroup, members: [], total: 0 };
        byTag.set(k, u);
        units.push(u);
      }
      const u = byTag.get(k)!;
      u.members.push(p);
      u.total += p.total || 1;
    } else {
      units.push({
        key: 'ID:' + p.id,
        tag: '',
        grupo: colorGroup,
        members: [p],
        total: p.total || 1,
      });
    }
  }
  return units;
}

async function assignBalancedTables(
  numMesas: number,
  modoPastores: string,
  agruparVinculos: boolean,
  aleatorio = false,
  onlyMissing = false,
  combinarColores = false
) {
  const all = await prisma.eventAttendee.findMany({
    orderBy: [{ legacyId: 'asc' }, { nombre: 'asc' }],
  });

  const n = Math.max(1, Math.min(40, numMesas || 10));
  const units = buildTableUnits(all, modoPastores, agruparVinculos);
  const sums = Array(n).fill(0);
  const colorPeople: number[][] = Array.from({ length: n }, () => [0, 0, 0, 0, 0]);
  const colorUnits: number[][] = Array.from({ length: n }, () => [0, 0, 0, 0, 0]);
  const updates: Array<{ id: string; mesaNumero: number | null }> = [];

  // Handle pastors if not mixed
  if (modoPastores === 'MESA_PASTORAL') {
    for (const p of all) {
      if (p.esPastor && p.mesaNumero !== 0) {
        updates.push({ id: p.id, mesaNumero: 0 });
      }
    }
  } else if (modoPastores === 'EXCLUIR') {
    for (const p of all) {
      if (p.esPastor && p.mesaNumero !== null) {
        updates.push({ id: p.id, mesaNumero: null });
      }
    }
  }

  let toAssign: TableUnit[] = [];
  if (onlyMissing) {
    for (const u of units) {
      const existingMesa = u.members[0]?.mesaNumero;
      if (typeof existingMesa === 'number' && existingMesa >= 1 && existingMesa <= n) {
        sums[existingMesa - 1] += u.total;
        colorPeople[existingMesa - 1][u.grupo] += u.total;
        colorUnits[existingMesa - 1][u.grupo] += 1;
        // Ensure all members in the linked unit share the exact same mesa
        for (const m of u.members) {
          if (m.mesaNumero !== existingMesa) {
            updates.push({ id: m.id, mesaNumero: existingMesa });
          }
        }
      } else {
        toAssign.push(u);
      }
    }
    toAssign.sort((a, b) => b.total - a.total);
  } else {
    toAssign = [...units];
    if (aleatorio) {
      for (let i = toAssign.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [toAssign[i], toAssign[j]] = [toAssign[j], toAssign[i]];
      }
      toAssign.sort((a, b) => (b.total >= 4 || a.total >= 4 ? b.total - a.total : 0));
    } else {
      toAssign.sort((a, b) => b.total - a.total);
    }
  }

  if (combinarColores && !onlyMissing) {
    // Group tables by team color (0=Rojo, 1=Azul, 2=Amarillo, 3=Verde)
    const teamUnitsByColor: TableUnit[][] = [[], [], [], []];
    const pastorUnits: TableUnit[] = [];

    for (const u of toAssign) {
      if (u.grupo >= 0 && u.grupo <= 3) {
        teamUnitsByColor[u.grupo].push(u);
      } else {
        pastorUnits.push(u);
      }
    }

    const activeColors = [0, 1, 2, 3].filter((c) => teamUnitsByColor[c].length > 0);
    const colorTotals = activeColors.map((c) => ({
      color: c,
      people: teamUnitsByColor[c].reduce((s, u) => s + u.total, 0),
    }));

    // Assign contiguous table indices to each color
    const colorTableIndices = new Map<number, number[]>();

    if (activeColors.length > 0 && n >= activeColors.length) {
      const alloc = new Map<number, number>();
      for (const ct of colorTotals) alloc.set(ct.color, 1);
      let remaining = n - activeColors.length;

      while (remaining > 0) {
        let bestColor = colorTotals[0].color;
        let bestAvg = -1;
        for (const ct of colorTotals) {
          const avg = ct.people / (alloc.get(ct.color) || 1);
          if (avg > bestAvg) {
            bestAvg = avg;
            bestColor = ct.color;
          }
        }
        alloc.set(bestColor, (alloc.get(bestColor) || 1) + 1);
        remaining--;
      }

      let cursor = 0;
      for (const c of activeColors) {
        const count = alloc.get(c) || 1;
        const indices: number[] = [];
        for (let k = 0; k < count && cursor < n; k++) {
          indices.push(cursor++);
        }
        colorTableIndices.set(c, indices);
      }
    } else if (activeColors.length > 0) {
      // Fewer tables than colors: pack whole colors into the n tables
      const bucketSums = Array(n).fill(0);
      const sortedColors = [...colorTotals].sort((a, b) => b.people - a.people);
      for (const ct of sortedColors) {
        let minB = 0;
        for (let i = 1; i < n; i++) {
          if (bucketSums[i] < bucketSums[minB]) minB = i;
        }
        bucketSums[minB] += ct.people;
        colorTableIndices.set(ct.color, [minB]);
      }
    }

    // Balance each color's units across its own dedicated tables
    for (const c of activeColors) {
      const indices = colorTableIndices.get(c) || [0];
      const unitsForColor = [...teamUnitsByColor[c]];
      if (aleatorio) {
        for (let i = unitsForColor.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [unitsForColor[i], unitsForColor[j]] = [unitsForColor[j], unitsForColor[i]];
        }
        unitsForColor.sort((a, b) => (b.total >= 4 || a.total >= 4 ? b.total - a.total : 0));
      } else {
        unitsForColor.sort((a, b) => b.total - a.total);
      }

      for (const u of unitsForColor) {
        let bestIdx = indices[0];
        for (const idx of indices) {
          if (sums[idx] < sums[bestIdx]) bestIdx = idx;
        }
        const mesaNum = bestIdx + 1;
        sums[bestIdx] += u.total;
        colorPeople[bestIdx][u.grupo] += u.total;
        colorUnits[bestIdx][u.grupo] += 1;
        for (const m of u.members) {
          updates.push({ id: m.id, mesaNumero: mesaNum });
        }
      }
    }

    // Place pastors (if MEZCLAR) into tables with fewest total chairs
    pastorUnits.sort((a, b) => b.total - a.total);
    for (const u of pastorUnits) {
      let bestIdx = 0;
      for (let i = 1; i < n; i++) {
        if (sums[i] < sums[bestIdx]) bestIdx = i;
      }
      const mesaNum = bestIdx + 1;
      sums[bestIdx] += u.total;
      colorPeople[bestIdx][u.grupo] += u.total;
      colorUnits[bestIdx][u.grupo] += 1;
      for (const m of u.members) {
        updates.push({ id: m.id, mesaNumero: mesaNum });
      }
    }
  } else {
    for (const u of toAssign) {
      let bestIdx = 0;
      if (combinarColores && u.grupo >= 0 && u.grupo <= 3) {
        // onlyMissing=true: prefer a table that already has this color (with fewest chairs)
        const sameColorTables: number[] = [];
        for (let i = 0; i < n; i++) {
          if (colorUnits[i][u.grupo] > 0) sameColorTables.push(i);
        }
        const candidates = sameColorTables.length > 0 ? sameColorTables : Array.from({ length: n }, (_, i) => i);
        bestIdx = candidates[0];
        for (const idx of candidates) {
          if (sums[idx] < sums[bestIdx]) bestIdx = idx;
        }
      } else {
        for (let i = 1; i < n; i++) {
          if (sums[i] < sums[bestIdx]) bestIdx = i;
        }
      }
      const mesaNum = bestIdx + 1;
      sums[bestIdx] += u.total;
      colorPeople[bestIdx][u.grupo] += u.total;
      colorUnits[bestIdx][u.grupo] += 1;
      for (const m of u.members) {
        updates.push({ id: m.id, mesaNumero: mesaNum });
      }
    }
  }

  if (updates.length > 0) {
    await prisma.$transaction(
      updates.map((u) =>
        prisma.eventAttendee.update({
          where: { id: u.id },
          data: { mesaNumero: u.mesaNumero },
        })
      )
    );
  }
}

async function ensureEventSeeded() {
  let config = await prisma.eventConfig.findUnique({ where: { id: CONFIG_ID } });
  if (!config) {
    config = await prisma.eventConfig.create({
      data: {
        id: CONFIG_ID,
        titulo: '8 de Diciembre · Competencia de Equipos',
        subtitulo: 'Organización de equipos, mesas, vínculos familiares y sorteo en vivo',
        fecha: '8 de Diciembre',
        numMesas: 10,
        modoPastores: 'MEZCLAR',
        agruparVinculos: true,
        noAsistenJson: JSON.stringify(INITIAL_NOT_ATTENDING),
        actividadJson: JSON.stringify([]),
      },
    });
  }

  const count = await prisma.eventAttendee.count();
  if (count === 0) {
    const allSeed = [...INITIAL_EVENT_PEOPLE, ...INITIAL_EVENT_PASTORS];
    await prisma.eventAttendee.createMany({
      data: allSeed.map((item) => ({
        legacyId: item.legacyId,
        nombre: item.nombre,
        total: item.total,
        nombrados: item.nombrados,
        detalle: item.detalle,
        lider: item.lider,
        grupo: item.grupo,
        esPastor: item.esPastor,
        familiaTag: item.familiaTag,
        esTitularFamilia: !!item.esTitularFamilia,
        separadoDeVinculo: false,
      })),
    });
    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, false);
  }

  const prizeCount = await prisma.eventPrize.count();
  if (prizeCount === 0) {
    await prisma.eventPrize.createMany({
      data: INITIAL_EVENT_PRIZES.map((p) => ({
        nombre: p.nombre,
        orden: p.orden,
        entregado: false,
      })),
    });
  }

  return config;
}

function selectFamilyTitular<T extends { esTitularFamilia: boolean; lider: boolean; total: number; nombre: string }>(
  members: T[]
): T {
  const explicit = members.find((m) => m.esTitularFamilia);
  if (explicit) return explicit;
  const sorted = [...members].sort(
    (a, b) => Number(b.lider) - Number(a.lider) || b.total - a.total || a.nombre.localeCompare(b.nombre)
  );
  return sorted[0];
}

interface CompanionItem {
  nombre: string;
  parentesco?: string;
  nota?: string;
}

function sanitizeCompanions(raw: any): CompanionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({
      nombre: String(item?.nombre || '').trim(),
      parentesco: String(item?.parentesco || '').trim(),
      nota: String(item?.nota || '').trim(),
    }))
    .filter((c) => c.nombre.length > 0 || c.parentesco.length > 0);
}

function deriveCompanionsFromDetalle(detalle: string, total: number): CompanionItem[] {
  const expected = Math.max(0, (total || 1) - 1);
  if (expected === 0) return [];
  const raw = (detalle || '').trim();
  if (!raw || /^(solo|sola)/i.test(raw)) return [];

  // Strip parenthetical "+N no esp." note from named list
  const cleaned = raw.replace(/\(\s*\+\d+[^)]*\)/gi, '').replace(/\+\d+[^,]*/gi, '').trim();
  const parts = cleaned
    .split(/,| y /i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/^(solo|sola|acompañante|no esp\.?)$/i.test(s));

  const items: CompanionItem[] = parts.map((p) => ({
    nombre: p,
    parentesco: '',
    nota: '',
  }));

  while (items.length < expected) {
    items.push({ nombre: 'Acompañante por confirmar', parentesco: '', nota: '' });
  }
  return items.slice(0, expected);
}

function getAttendeeCompanions(attendee: {
  acompanantesJson?: string | null;
  detalle: string;
  total: number;
}): CompanionItem[] {
  const parsed = parseJsonSafe<CompanionItem[]>(attendee.acompanantesJson, []);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return sanitizeCompanions(parsed);
  }
  return deriveCompanionsFromDetalle(attendee.detalle, attendee.total);
}

function buildDetalleFromCompanions(
  companions: CompanionItem[],
  total: number,
  fallbackDetalle: string
): string {
  if (companions.length === 0) {
    return fallbackDetalle || (total <= 1 ? 'Solo' : `+${total - 1} acompañantes`);
  }
  const labels = companions.map((c) =>
    c.nombre && c.parentesco
      ? `${c.nombre} (${c.parentesco})`
      : c.nombre || c.parentesco
  );
  const faltantes = Math.max(0, total - 1 - companions.length);
  return faltantes > 0
    ? `${labels.join(', ')} (+${faltantes} no esp.)`
    : labels.join(', ');
}

function formatMesaLabel(mesaNumero: number | null, esPastor: boolean, modoPastores: string): string {
  if (esPastor && modoPastores === 'MESA_PASTORAL') return 'Mesa Pastoral';
  if (esPastor && modoPastores === 'EXCLUIR') return 'Sin asignar';
  if (typeof mesaNumero === 'number' && mesaNumero === 0) return 'Mesa Pastoral';
  if (typeof mesaNumero === 'number' && mesaNumero > 0) return `Mesa ${mesaNumero}`;
  return 'Sin asignar';
}

// ═══════════════════════════════════════════════════════════
// 1. GET /api/evento/estado  — Estado completo del evento
// ═══════════════════════════════════════════════════════════
publicEventoRouter.get('/estado', async (_req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const [allAttendees, prizes, winners] = await Promise.all([
      prisma.eventAttendee.findMany({ orderBy: [{ legacyId: 'asc' }, { nombre: 'asc' }] }),
      prisma.eventPrize.findMany({ orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }] }),
      prisma.eventWinner.findMany({ orderBy: { ganadoEn: 'desc' } }),
    ]);

    const enriched = allAttendees.map((a) => ({
      ...a,
      acompanantesLista: sanitizeCompanions(parseJsonSafe<CompanionItem[]>(a.acompanantesJson, [])),
    }));

    const people = enriched.filter((a) => !a.esPastor);
    const pastors = enriched.filter((a) => a.esPastor);

    res.json({
      success: true,
      data: {
        config: {
          ...config,
          noAsisten: parseJsonSafe<string[]>(config.noAsistenJson, INITIAL_NOT_ATTENDING),
          actividad: parseJsonSafe<Array<{ texto: string; hora: string; colorDot: string }>>(
            config.actividadJson,
            []
          ),
        },
        people,
        pastors,
        prizes,
        winners,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// 2. GET /api/evento/asistentes  (y /asistentes.json)
//    API JSON estructurada con familias agrupadas, titular,
//    agrupado (boolean), acompañantes, descripción, color y mesa
// ═══════════════════════════════════════════════════════════
async function handleAsistentesJson(req: Request, res: Response) {
  try {
    const config = await ensureEventSeeded();
    const incluirPastores = req.query.incluirPastores !== 'false';
    const filtroColor = typeof req.query.color === 'string' ? req.query.color.trim().toLowerCase() : '';
    const filtroMesa = typeof req.query.mesa === 'string' ? parseInt(req.query.mesa, 10) : NaN;
    const filtroAgrupado =
      req.query.agrupado === 'true' ? true : req.query.agrupado === 'false' ? false : null;

    const all = await prisma.eventAttendee.findMany({
      orderBy: [{ legacyId: 'asc' }, { nombre: 'asc' }],
    });

    const filteredSource = incluirPastores ? all : all.filter((a) => !a.esPastor);

    // Group by familiaTag
    const byTag = new Map<string, typeof filteredSource>();
    const orderedKeys: Array<{ type: 'TAG'; key: string; tag: string } | { type: 'IND'; item: (typeof filteredSource)[number] }> = [];

    for (const person of filteredSource) {
      const tag = (person.familiaTag || '').trim();
      if (tag) {
        const k = tag.toLowerCase();
        if (!byTag.has(k)) {
          byTag.set(k, []);
          orderedKeys.push({ type: 'TAG', key: k, tag });
        }
        byTag.get(k)!.push(person);
      } else {
        orderedKeys.push({ type: 'IND', item: person });
      }
    }

    let asistentes = orderedKeys.map((entry) => {
      if (entry.type === 'TAG') {
        const members = byTag.get(entry.key)!;
        const titular = selectFamilyTitular(members);
        const totalPersonas = members.reduce((s, m) => s + (m.total || 1), 0);
        const acompanantes = Math.max(0, totalPersonas - 1);
        const team = getTeamMeta(titular.grupo, titular.esPastor);

        const mesasUnicas = Array.from(
          new Set(members.map((m) => formatMesaLabel(m.mesaNumero, m.esPastor, config.modoPastores)))
        );
        const mesaStr = mesasUnicas.join(' / ');
        const mesaNum = titular.mesaNumero ?? null;

        const descripcionPartes = members.map((m) => {
          const det = (m.detalle || '').trim();
          return det && det.toLowerCase() !== 'solo' && det.toLowerCase() !== 'sola'
            ? `${m.nombre} (${det})`
            : m.nombre;
        });

        const acompanantesDetalle = members.flatMap((m) =>
          getAttendeeCompanions(m).map((c) => ({
            nombre: c.nombre,
            parentesco: c.parentesco || '',
            nota: c.nota || '',
            acompanaA: m.nombre,
          }))
        );

        return {
          id: `FAM-${entry.key.replace(/\s+/g, '-')}`,
          nombre: titular.nombre,
          titular: titular.nombre,
          numeroPersonasTotal: totalPersonas,
          acompanantes,
          descripcion: `Familia vinculada (${members.length} registros): ${descripcionPartes.join(' + ')}`,
          familia: entry.tag,
          agrupado: true,
          esLider: members.some((m) => m.lider),
          esPastor: members.some((m) => m.esPastor),
          color: team.color,
          colorHex: team.colorHex,
          equipo: team.nombre,
          mesa: mesaStr,
          mesaNumero: mesaNum,
          acompanantesDetalle,
          integrantes: members.map((m) => ({
            id: m.id,
            legacyId: m.legacyId,
            nombre: m.nombre,
            personas: m.total,
            acompanantes: Math.max(0, m.total - 1),
            descripcion: m.detalle,
            acompanantesDetalle: getAttendeeCompanions(m),
            esTitular: m.id === titular.id,
            esLider: m.lider,
            mesa: formatMesaLabel(m.mesaNumero, m.esPastor, config.modoPastores),
            mesaNumero: m.mesaNumero,
          })),
        };
      } else {
        const p = entry.item;
        const team = getTeamMeta(p.grupo, p.esPastor);
        const mesaStr = formatMesaLabel(p.mesaNumero, p.esPastor, config.modoPastores);
        const acompanantesDetalle = getAttendeeCompanions(p).map((c) => ({
          nombre: c.nombre,
          parentesco: c.parentesco || '',
          nota: c.nota || '',
          acompanaA: p.nombre,
        }));

        return {
          id: `IND-${p.legacyId ?? p.id}`,
          nombre: p.nombre,
          titular: p.nombre,
          numeroPersonasTotal: p.total,
          acompanantes: Math.max(0, p.total - 1),
          descripcion: p.detalle || (p.total === 1 ? 'Solo' : `+${p.total - 1} acompañantes`),
          familia: p.nombre,
          agrupado: false,
          esLider: p.lider,
          esPastor: p.esPastor,
          color: team.color,
          colorHex: team.colorHex,
          equipo: team.nombre,
          mesa: mesaStr,
          mesaNumero: p.mesaNumero ?? null,
          acompanantesDetalle,
          integrantes: [
            {
              id: p.id,
              legacyId: p.legacyId,
              nombre: p.nombre,
              personas: p.total,
              acompanantes: Math.max(0, p.total - 1),
              descripcion: p.detalle,
              acompanantesDetalle: getAttendeeCompanions(p),
              esTitular: true,
              esLider: p.lider,
              mesa: mesaStr,
              mesaNumero: p.mesaNumero,
            },
          ],
        };
      }
    });

    // Apply optional query filters
    if (filtroColor) {
      asistentes = asistentes.filter((a) => a.color.toLowerCase() === filtroColor);
    }
    if (!Number.isNaN(filtroMesa)) {
      asistentes = asistentes.filter((a) => a.mesaNumero === filtroMesa);
    }
    if (filtroAgrupado !== null) {
      asistentes = asistentes.filter((a) => a.agrupado === filtroAgrupado);
    }

    const totalPersonas = asistentes.reduce((s, a) => s + a.numeroPersonasTotal, 0);
    const totalAgrupados = asistentes.filter((a) => a.agrupado).length;
    const totalIndividuales = asistentes.filter((a) => !a.agrupado).length;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({
      evento: config.titulo,
      fecha: config.fecha,
      generadoEn: new Date().toISOString(),
      configuracionMesas: {
        numMesas: config.numMesas,
        modoPastores: config.modoPastores,
        agruparVinculos: config.agruparVinculos,
      },
      totales: {
        registrosFamilias: asistentes.length,
        familiasAgrupadas: totalAgrupados,
        registrosIndividuales: totalIndividuales,
        personasTotales: totalPersonas,
      },
      asistentes,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

publicEventoRouter.get('/asistentes', handleAsistentesJson);
publicEventoRouter.get('/asistentes.json', handleAsistentesJson);

// ═══════════════════════════════════════════════════════════
// 3. CRUD PERSONAS / PASTORES
// ═══════════════════════════════════════════════════════════
publicEventoRouter.post('/personas', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const { nombre, total, nombrados, detalle, lider, grupo, esPastor, familiaTag, acompanantesLista } = req.body;
    if (!nombre || !String(nombre).trim()) {
      res.status(400).json({ success: false, message: 'El nombre es obligatorio' });
      return;
    }

    const cleanCompanions = sanitizeCompanions(acompanantesLista);
    const totalNum = Math.max(1, parseInt(total, 10) || 1, cleanCompanions.length + 1);
    const nomNum =
      cleanCompanions.length > 0
        ? Math.min(totalNum - 1, cleanCompanions.length)
        : Math.min(totalNum - 1, Math.max(0, parseInt(nombrados, 10) || 0));
    const isPast = !!esPastor;
    const grp = isPast ? 4 : Math.max(0, Math.min(3, parseInt(grupo, 10) || 0));
    const cleanTag = String(familiaTag || '').trim();
    const finalDetalle =
      cleanCompanions.length > 0
        ? buildDetalleFromCompanions(cleanCompanions, totalNum, String(detalle || '').trim())
        : String(detalle || '').trim() || (totalNum === 1 ? 'Solo' : `+${totalNum - 1} acompañantes`);

    const created = await prisma.eventAttendee.create({
      data: {
        nombre: String(nombre).trim(),
        total: totalNum,
        nombrados: nomNum,
        detalle: finalDetalle,
        acompanantesJson: cleanCompanions.length > 0 ? JSON.stringify(cleanCompanions) : null,
        lider: isPast ? false : !!lider,
        grupo: grp,
        esPastor: isPast,
        familiaTag: cleanTag,
        esTitularFamilia: false,
      },
    });

    // If linked to an existing family, inherit its team & mesa
    if (cleanTag && !isPast) {
      const peers = await prisma.eventAttendee.findMany({
        where: { esPastor: false },
      });
      const existingPeer = peers.find(
        (p) => p.id !== created.id && p.familiaTag.trim().toLowerCase() === cleanTag.toLowerCase()
      );
      if (existingPeer) {
        await prisma.eventAttendee.update({
          where: { id: created.id },
          data: { grupo: existingPeer.grupo, mesaNumero: existingPeer.mesaNumero },
        });
      }
    }

    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
    const meta = getTeamMeta(grp, isPast);
    await appendActivity(`Agregado: ${created.nombre} (${meta.nombre})`, meta.colorHex);

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.put('/personas/:id', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const { id } = req.params;
    const existing = await prisma.eventAttendee.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Integrante no encontrado' });
      return;
    }

    const { nombre, total, nombrados, detalle, lider, grupo, familiaTag, acompanantesLista } = req.body;
    const hasCompanionsPayload = acompanantesLista !== undefined;
    const cleanCompanions = hasCompanionsPayload ? sanitizeCompanions(acompanantesLista) : null;
    const totalNum = Math.max(
      1,
      parseInt(total ?? existing.total, 10) || 1,
      cleanCompanions ? cleanCompanions.length + 1 : 1
    );
    const nomNum =
      cleanCompanions && cleanCompanions.length > 0
        ? Math.min(totalNum - 1, cleanCompanions.length)
        : Math.min(totalNum - 1, Math.max(0, parseInt(nombrados ?? existing.nombrados, 10) || 0));
    const grp = existing.esPastor
      ? Math.max(0, Math.min(4, parseInt(grupo ?? existing.grupo, 10) ?? 4))
      : Math.max(0, Math.min(3, parseInt(grupo ?? existing.grupo, 10) || 0));
    const cleanTag = familiaTag !== undefined ? String(familiaTag).trim() : existing.familiaTag;
    const rawDetalle = detalle !== undefined ? String(detalle).trim() : existing.detalle;
    const finalDetalle =
      cleanCompanions && cleanCompanions.length > 0
        ? buildDetalleFromCompanions(cleanCompanions, totalNum, rawDetalle)
        : rawDetalle;

    const updated = await prisma.eventAttendee.update({
      where: { id },
      data: {
        nombre: nombre !== undefined ? String(nombre).trim() : existing.nombre,
        total: totalNum,
        nombrados: nomNum,
        detalle: finalDetalle,
        ...(hasCompanionsPayload
          ? { acompanantesJson: cleanCompanions && cleanCompanions.length > 0 ? JSON.stringify(cleanCompanions) : null }
          : {}),
        lider: existing.esPastor ? false : lider !== undefined ? !!lider : existing.lider,
        grupo: grp,
        familiaTag: cleanTag,
      },
    });

    // Sync team for linked family members
    if (cleanTag && !existing.esPastor) {
      const allNonPastors = await prisma.eventAttendee.findMany({ where: { esPastor: false } });
      const linked = allNonPastors.filter(
        (p) => p.familiaTag.trim().toLowerCase() === cleanTag.toLowerCase()
      );
      if (linked.length > 1) {
        await prisma.$transaction(
          linked.map((p) =>
            prisma.eventAttendee.update({
              where: { id: p.id },
              data: { grupo: grp },
            })
          )
        );
      }
    }

    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
    const meta = getTeamMeta(grp, existing.esPastor);
    await appendActivity(`Editado: ${updated.nombre}`, meta.colorHex);

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.delete('/personas/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.eventAttendee.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Integrante no encontrado' });
      return;
    }
    await prisma.eventAttendee.delete({ where: { id } });
    await appendActivity(`Quitado: ${existing.nombre}`, '#dc2626');
    res.json({ success: true, message: 'Eliminado correctamente' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Marcar como "No va a ir": saca de equipos, mesas, vínculos, ruleta y API JSON, y guarda en lista "No Asisten"
publicEventoRouter.post('/personas/:id/no-asiste', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const { id } = req.params;
    const existing = await prisma.eventAttendee.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Integrante no encontrado' });
      return;
    }

    const oldTag = (existing.familiaTag || '').trim();

    // 1. Eliminar de EventAttendee (sale de equipos, mesas, vínculos, ruleta y API JSON)
    await prisma.eventAttendee.delete({ where: { id } });

    // 2. Si pertenecía a un vínculo familiar, limpiar si queda 1 solo o reasignar titular
    if (oldTag) {
      const remaining = await prisma.eventAttendee.findMany({ where: { esPastor: existing.esPastor } });
      const sameTag = remaining.filter(
        (p) => p.familiaTag.trim().toLowerCase() === oldTag.toLowerCase()
      );
      if (sameTag.length === 1) {
        await prisma.eventAttendee.update({
          where: { id: sameTag[0].id },
          data: { familiaTag: '', esTitularFamilia: false, separadoDeVinculo: false },
        });
      } else if (sameTag.length > 1 && existing.esTitularFamilia) {
        const nextTitular = selectFamilyTitular(sameTag);
        await prisma.eventAttendee.update({
          where: { id: nextTitular.id },
          data: { esTitularFamilia: true },
        });
      }
    }

    // 3. Agregar a la lista de "No Asisten" en EventConfig (sin duplicados)
    const noAsisten = parseJsonSafe<string[]>(config.noAsistenJson, INITIAL_NOT_ATTENDING);
    const alreadyExists = noAsisten.some(
      (n) => n.trim().toLowerCase() === existing.nombre.trim().toLowerCase()
    );
    if (!alreadyExists) {
      noAsisten.unshift(existing.nombre);
      await prisma.eventConfig.update({
        where: { id: CONFIG_ID },
        data: { noAsistenJson: JSON.stringify(noAsisten) },
      });
    }

    await appendActivity(`No va a ir: ${existing.nombre} (movido a No Asisten)`, '#64748b');
    res.json({ success: true, message: `${existing.nombre} movido a la lista de No Asisten` });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Quitar un nombre de la lista de "No Asisten" (opcionalmente devolverlo al evento)
publicEventoRouter.post('/no-asisten/quitar', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const nombre = String(req.body?.nombre || '').trim();
    const restaurar = !!req.body?.restaurar;
    if (!nombre) {
      res.status(400).json({ success: false, message: 'Nombre requerido' });
      return;
    }

    const noAsisten = parseJsonSafe<string[]>(config.noAsistenJson, INITIAL_NOT_ATTENDING);
    const updatedList = noAsisten.filter(
      (n) => n.trim().toLowerCase() !== nombre.toLowerCase()
    );
    await prisma.eventConfig.update({
      where: { id: CONFIG_ID },
      data: { noAsistenJson: JSON.stringify(updatedList) },
    });

    if (restaurar) {
      await prisma.eventAttendee.create({
        data: {
          nombre,
          total: 1,
          nombrados: 0,
          detalle: 'Solo',
          lider: false,
          grupo: 0,
          esPastor: false,
          familiaTag: '',
          esTitularFamilia: false,
        },
      });
      await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
      await appendActivity(`Restaurado desde No Asisten: ${nombre}`, '#16a34a');
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// 4. EQUIPOS: MOVER Y REBALANCEAR / SORTEAR
// ═══════════════════════════════════════════════════════════
publicEventoRouter.post('/equipos/mover', async (req: Request, res: Response) => {
  try {
    const { id, grupo } = req.body;
    const person = await prisma.eventAttendee.findUnique({ where: { id } });
    if (!person) {
      res.status(404).json({ success: false, message: 'Integrante no encontrado' });
      return;
    }

    const parsedGrupo = parseInt(grupo, 10);
    const maxGrupo = person.esPastor ? 4 : 3;
    const nuevoGrupo = Number.isNaN(parsedGrupo) ? (person.esPastor ? 4 : 0) : Math.max(0, Math.min(maxGrupo, parsedGrupo));

    const tag = person.familiaTag.trim();
    const meta = getTeamMeta(nuevoGrupo, person.esPastor);
    if (tag && !person.esPastor) {
      const all = await prisma.eventAttendee.findMany({ where: { esPastor: false } });
      const linked = all.filter((p) => p.familiaTag.trim().toLowerCase() === tag.toLowerCase());
      await prisma.$transaction(
        linked.map((p) =>
          prisma.eventAttendee.update({ where: { id: p.id }, data: { grupo: nuevoGrupo } })
        )
      );
      await appendActivity(`Familia ${tag} movida a ${meta.nombre}`, meta.colorHex);
    } else {
      await prisma.eventAttendee.update({ where: { id }, data: { grupo: nuevoGrupo } });
      await appendActivity(`${person.nombre} movido a ${meta.nombre}`, meta.colorHex);
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/equipos/rebalancear', async (req: Request, res: Response) => {
  try {
    const aleatorio = !!req.body?.aleatorio;
    const incluirPastores = !!req.body?.incluirPastores;
    const quitarPastoresDeColores = !!req.body?.quitarPastoresDeColores;

    if (quitarPastoresDeColores) {
      await prisma.eventAttendee.updateMany({
        where: { esPastor: true },
        data: { grupo: 4 },
      });
      await appendActivity('Pastores retirados de los grupos de colores', '#7c3aed');
      res.json({ success: true });
      return;
    }

    const people = await prisma.eventAttendee.findMany({
      where: incluirPastores ? {} : { esPastor: false },
    });

    const byTag = new Map<string, { members: typeof people; total: number; hasLider: boolean; isPastor: boolean }>();
    const blocks: Array<{ members: typeof people; total: number; hasLider: boolean; isPastor: boolean }> = [];

    for (const p of people) {
      const tag = p.familiaTag.trim();
      if (tag && !p.esPastor) {
        const k = tag.toLowerCase();
        if (!byTag.has(k)) {
          const b = { members: [] as typeof people, total: 0, hasLider: false, isPastor: false };
          byTag.set(k, b);
          blocks.push(b);
        }
        const b = byTag.get(k)!;
        b.members.push(p);
        b.total += p.total;
        if (p.lider) b.hasLider = true;
      } else {
        blocks.push({ members: [p], total: p.total, hasLider: p.lider, isPastor: p.esPastor });
      }
    }

    const shuffle = <T,>(arr: T[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const pastorBlocks = aleatorio
      ? shuffle(blocks.filter((b) => b.isPastor))
      : blocks.filter((b) => b.isPastor).sort((a, b) => b.total - a.total);
    const liderBlocks = aleatorio
      ? shuffle(blocks.filter((b) => !b.isPastor && b.hasLider))
      : blocks.filter((b) => !b.isPastor && b.hasLider).sort((a, b) => b.total - a.total);
    const otherBlocks = aleatorio
      ? shuffle(blocks.filter((b) => !b.isPastor && !b.hasLider)).sort((a, b) => b.total - a.total)
      : blocks.filter((b) => !b.isPastor && !b.hasLider).sort((a, b) => b.total - a.total);

    const sums = [0, 0, 0, 0];
    const updates: Array<{ id: string; grupo: number }> = [];

    // Spread pastors evenly across the 4 colors first when included
    pastorBlocks.forEach((b, idx) => {
      const target = idx < 4 ? idx : sums.indexOf(Math.min(...sums));
      b.members.forEach((m) => updates.push({ id: m.id, grupo: target }));
      sums[target] += b.total;
    });

    liderBlocks.forEach((b, idx) => {
      const target = idx < 4 ? idx : sums.indexOf(Math.min(...sums));
      b.members.forEach((m) => updates.push({ id: m.id, grupo: target }));
      sums[target] += b.total;
    });

    for (const b of otherBlocks) {
      let minIdx = 0;
      for (let i = 1; i < 4; i++) if (sums[i] < sums[minIdx]) minIdx = i;
      b.members.forEach((m) => updates.push({ id: m.id, grupo: minIdx }));
      sums[minIdx] += b.total;
    }

    await prisma.$transaction(
      updates.map((u) => prisma.eventAttendee.update({ where: { id: u.id }, data: { grupo: u.grupo } }))
    );

    await appendActivity(
      aleatorio
        ? `Sorteo de equipos completado${incluirPastores ? ' (incluyendo pastores)' : ''}`
        : `Equipos rebalanceados equitativamente${incluirPastores ? ' (incluyendo pastores)' : ''}`,
      aleatorio ? '#d97706' : '#16a34a'
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// 5. VÍNCULOS FAMILIARES
// ═══════════════════════════════════════════════════════════
publicEventoRouter.post('/vinculos', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const { tag, memberIds, titularId } = req.body;
    const cleanTag = String(tag || '').trim();
    if (!cleanTag || !Array.isArray(memberIds) || memberIds.length < 2) {
      res.status(400).json({ success: false, message: 'Ingresa nombre de familia y selecciona al menos 2 integrantes' });
      return;
    }

    const all = await prisma.eventAttendee.findMany({ where: { esPastor: false } });
    const selected = all.filter((p) => memberIds.includes(p.id));
    if (selected.length < 2) {
      res.status(400).json({ success: false, message: 'Integrantes inválidos' });
      return;
    }

    const chosenTitular =
      selected.find((p) => p.id === titularId) || selectFamilyTitular(selected);
    const targetGroup = chosenTitular.grupo;
    const targetMesa = chosenTitular.mesaNumero;

    const tx: any[] = [];
    // Clear old members who had this tag but were unselected
    for (const p of all) {
      if (p.familiaTag.trim().toLowerCase() === cleanTag.toLowerCase() && !memberIds.includes(p.id)) {
        tx.push(
          prisma.eventAttendee.update({
            where: { id: p.id },
            data: { familiaTag: '', esTitularFamilia: false, separadoDeVinculo: false },
          })
        );
      }
    }
    // Assign tag, group, mesa, titular
    for (const p of selected) {
      tx.push(
        prisma.eventAttendee.update({
          where: { id: p.id },
          data: {
            familiaTag: cleanTag,
            grupo: targetGroup,
            mesaNumero: targetMesa,
            esTitularFamilia: p.id === chosenTitular.id,
            separadoDeVinculo: false,
          },
        })
      );
    }

    await prisma.$transaction(tx);
    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
    await appendActivity(`Vínculo familiar "${cleanTag}" guardado (${selected.length} integrantes)`, '#4f46e5');

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/vinculos/quitar-miembro', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const { id } = req.body;
    const person = await prisma.eventAttendee.findUnique({ where: { id } });
    if (!person) {
      res.status(404).json({ success: false, message: 'Integrante no encontrado' });
      return;
    }
    await prisma.eventAttendee.update({
      where: { id },
      data: { familiaTag: '', esTitularFamilia: false, separadoDeVinculo: false },
    });
    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.delete('/vinculos/:tag', async (req: Request, res: Response) => {
  try {
    const config = await ensureEventSeeded();
    const tagLower = decodeURIComponent(req.params.tag).trim().toLowerCase();
    const all = await prisma.eventAttendee.findMany();
    const matched = all.filter((p) => p.familiaTag.trim().toLowerCase() === tagLower);
    if (matched.length > 0) {
      await prisma.$transaction(
        matched.map((p) =>
          prisma.eventAttendee.update({
            where: { id: p.id },
            data: { familiaTag: '', esTitularFamilia: false, separadoDeVinculo: false },
          })
        )
      );
    }
    await assignBalancedTables(config.numMesas, config.modoPastores, config.agruparVinculos, false, true);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// 6. MESAS: CONFIGURAR, REPARTIR, MOVER, INTERCAMBIAR
// ═══════════════════════════════════════════════════════════
publicEventoRouter.post('/mesas/config', async (req: Request, res: Response) => {
  try {
    const cfg = await ensureEventSeeded();
    const numMesas =
      req.body.numMesas !== undefined
        ? Math.max(1, Math.min(40, parseInt(req.body.numMesas, 10) || 10))
        : cfg.numMesas;
    const modoPastores = req.body.modoPastores || cfg.modoPastores;
    const agruparVinculos =
      req.body.agruparVinculos !== undefined ? !!req.body.agruparVinculos : cfg.agruparVinculos;

    await prisma.eventConfig.update({
      where: { id: CONFIG_ID },
      data: { numMesas, modoPastores, agruparVinculos },
    });

    if (req.body.agruparVinculos === true) {
      await prisma.eventAttendee.updateMany({ data: { separadoDeVinculo: false } });
    }

    const combinarColores = !!req.body?.combinarColores;
    const shouldRebalance =
      req.body.numMesas !== undefined || req.body.modoPastores !== undefined;
    await assignBalancedTables(
      numMesas,
      modoPastores,
      agruparVinculos,
      false,
      !shouldRebalance,
      combinarColores
    );

    if (req.body.numMesas !== undefined) {
      await appendActivity(
        combinarColores
          ? `Configurado a ${numMesas} mesas combinando colores`
          : `Configurado a ${numMesas} mesas`,
        '#2563eb'
      );
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/mesas/repartir', async (req: Request, res: Response) => {
  try {
    const cfg = await ensureEventSeeded();
    const aleatorio = !!req.body?.aleatorio;
    const combinarColores = !!req.body?.combinarColores;
    await assignBalancedTables(
      cfg.numMesas,
      cfg.modoPastores,
      cfg.agruparVinculos,
      aleatorio,
      false,
      combinarColores
    );
    await appendActivity(
      aleatorio
        ? `Familias mezcladas${combinarColores ? ' combinando colores' : ''} en ${cfg.numMesas} mesas`
        : `Mesas balanceadas${combinarColores ? ' combinando colores' : ''} (${cfg.numMesas} mesas)`,
      combinarColores ? '#7c3aed' : '#d97706'
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/mesas/mover', async (req: Request, res: Response) => {
  try {
    const { memberIds, mesaNumero, separar, reunir, familiaTag } = req.body;
    const dest = parseInt(mesaNumero, 10);

    if (reunir && Array.isArray(memberIds) && memberIds.length === 1 && familiaTag) {
      const peers = await prisma.eventAttendee.findMany();
      const targetPeer = peers.find(
        (p) =>
          p.id !== memberIds[0] &&
          !p.separadoDeVinculo &&
          p.familiaTag.trim().toLowerCase() === String(familiaTag).trim().toLowerCase()
      );
      await prisma.eventAttendee.update({
        where: { id: memberIds[0] },
        data: {
          separadoDeVinculo: false,
          mesaNumero: targetPeer?.mesaNumero ?? dest,
        },
      });
      res.json({ success: true });
      return;
    }

    if (!Array.isArray(memberIds) || memberIds.length === 0 || Number.isNaN(dest)) {
      res.status(400).json({ success: false, message: 'Datos de mesa inválidos' });
      return;
    }

    await prisma.$transaction(
      memberIds.map((id: string) =>
        prisma.eventAttendee.update({
          where: { id },
          data: {
            mesaNumero: dest,
            ...(separar ? { separadoDeVinculo: true } : {}),
          },
        })
      )
    );

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/mesas/intercambiar', async (req: Request, res: Response) => {
  try {
    const { memberIdsA, mesaA, memberIdsB, mesaB } = req.body;
    if (!Array.isArray(memberIdsA) || !Array.isArray(memberIdsB)) {
      res.status(400).json({ success: false, message: 'Datos de intercambio inválidos' });
      return;
    }
    await prisma.$transaction([
      ...memberIdsA.map((id: string) =>
        prisma.eventAttendee.update({ where: { id }, data: { mesaNumero: parseInt(mesaB, 10) } })
      ),
      ...memberIdsB.map((id: string) =>
        prisma.eventAttendee.update({ where: { id }, data: { mesaNumero: parseInt(mesaA, 10) } })
      ),
    ]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// 7. RULETA: PREMIOS Y GANADORES
// ═══════════════════════════════════════════════════════════
publicEventoRouter.post('/premios', async (req: Request, res: Response) => {
  try {
    const nombre = String(req.body?.nombre || '').trim();
    if (!nombre) {
      res.status(400).json({ success: false, message: 'Nombre de premio requerido' });
      return;
    }
    const count = await prisma.eventPrize.count();
    const prize = await prisma.eventPrize.create({
      data: { nombre, entregado: false, orden: count + 1 },
    });
    res.status(201).json({ success: true, data: prize });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.patch('/premios/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data: any = {};
    if (req.body.entregado !== undefined) data.entregado = !!req.body.entregado;
    if (req.body.nombre !== undefined) data.nombre = String(req.body.nombre).trim();
    const prize = await prisma.eventPrize.update({ where: { id }, data });
    res.json({ success: true, data: prize });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.delete('/premios/:id', async (req: Request, res: Response) => {
  try {
    await prisma.eventPrize.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.post('/ganadores', async (req: Request, res: Response) => {
  try {
    const { familyKey, familia, integrantes, premio, prizeId, equipo, color, mesa } = req.body;
    const winner = await prisma.eventWinner.create({
      data: {
        familyKey: String(familyKey || ''),
        familia: String(familia || 'Familia'),
        integrantes: String(integrantes || ''),
        premio: String(premio || 'Premio Especial'),
        equipo: String(equipo || 'Equipo'),
        color: String(color || 'Rojo'),
        mesa: mesa ? String(mesa) : null,
      },
    });
    if (prizeId) {
      await prisma.eventPrize.update({ where: { id: prizeId }, data: { entregado: true } }).catch(() => {});
    }
    await appendActivity(`Ganador del sorteo: ${winner.familia} (${winner.premio})`, '#b45309');
    res.status(201).json({ success: true, data: winner });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

publicEventoRouter.delete('/ganadores', async (_req: Request, res: Response) => {
  try {
    await prisma.eventWinner.deleteMany();
    await prisma.eventPrize.updateMany({ data: { entregado: false } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});
