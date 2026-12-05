export interface CompanionItem {
  nombre: string;
  parentesco?: string;
  nota?: string;
}

export interface EventAttendee {
  id: string;
  legacyId?: number | null;
  nombre: string;
  total: number;
  nombrados: number;
  detalle: string;
  acompanantesLista?: CompanionItem[];
  lider: boolean;
  grupo: number; // 0=Rojo, 1=Azul, 2=Amarillo, 3=Verde, 4=Pastores
  esPastor: boolean;
  familiaTag: string;
  esTitularFamilia: boolean;
  mesaNumero: number | null;
  separadoDeVinculo: boolean;
}

export interface EventActivity {
  texto: string;
  hora: string;
  colorDot: string;
}

export interface EventConfig {
  id: string;
  titulo: string;
  subtitulo: string;
  fecha: string;
  numMesas: number;
  modoPastores: 'MEZCLAR' | 'MESA_PASTORAL' | 'EXCLUIR';
  agruparVinculos: boolean;
  noAsisten: string[];
  actividad: EventActivity[];
}

export interface EventPrize {
  id: string;
  nombre: string;
  entregado: boolean;
  orden: number;
}

export interface EventWinner {
  id: string;
  familyKey: string;
  familia: string;
  integrantes: string;
  premio: string;
  equipo: string;
  color: string;
  mesa: string | null;
  ganadoEn: string;
}

export interface EventState {
  config: EventConfig;
  people: EventAttendee[];
  pastors: EventAttendee[];
  prizes: EventPrize[];
  winners: EventWinner[];
}

export interface AsistenteJsonItem {
  id: string;
  nombre: string;
  titular: string;
  numeroPersonasTotal: number;
  acompanantes: number;
  descripcion: string;
  familia: string;
  agrupado: boolean;
  esLider: boolean;
  esPastor: boolean;
  color: string;
  colorHex: string;
  equipo: string;
  mesa: string;
  mesaNumero: number | null;
  acompanantesDetalle: Array<CompanionItem & { acompanaA: string }>;
  integrantes: Array<{
    id: string;
    legacyId?: number | null;
    nombre: string;
    personas: number;
    acompanantes: number;
    descripcion: string;
    acompanantesDetalle: CompanionItem[];
    esTitular: boolean;
    esLider: boolean;
    mesa: string;
    mesaNumero: number | null;
  }>;
}

export interface AsistentesJsonResponse {
  evento: string;
  fecha: string;
  generadoEn: string;
  configuracionMesas: {
    numMesas: number;
    modoPastores: string;
    agruparVinculos: boolean;
  };
  totales: {
    registrosFamilias: number;
    familiasAgrupadas: number;
    registrosIndividuales: number;
    personasTotales: number;
  };
  asistentes: AsistenteJsonItem[];
}

export const TEAM_META = [
  {
    id: 0,
    nombre: 'Equipo Rojo',
    corto: 'Rojo',
    hex: '#dc2626',
    softBg: '#fef2f2',
    softBorder: '#fecaca',
    text: '#991b1b',
  },
  {
    id: 1,
    nombre: 'Equipo Azul',
    corto: 'Azul',
    hex: '#2563eb',
    softBg: '#eff6ff',
    softBorder: '#bfdbfe',
    text: '#1e40af',
  },
  {
    id: 2,
    nombre: 'Equipo Amarillo',
    corto: 'Amarillo',
    hex: '#d97706',
    softBg: '#fffbeb',
    softBorder: '#fde68a',
    text: '#92400e',
  },
  {
    id: 3,
    nombre: 'Equipo Verde',
    corto: 'Verde',
    hex: '#16a34a',
    softBg: '#f0fdf4',
    softBorder: '#bbf7d0',
    text: '#166534',
  },
] as const;

export const PASTOR_META = {
  id: 4,
  nombre: 'Pastores',
  corto: 'Pastores',
  hex: '#7c3aed',
  softBg: '#f5f3ff',
  softBorder: '#ddd6fe',
  text: '#5b21b6',
};

const API_BASE = ((import.meta.env.PUBLIC_API_URL as string) || '/api').replace(/\/$/, '');

export function getAsistentesJsonUrl(params?: Record<string, string>): string {
  const base = `${API_BASE}/evento/asistentes`;
  if (!params) return base;
  const qs = new URLSearchParams(params).toString();
  return qs ? `${base}?${qs}` : base;
}

export async function eventoFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}/evento${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || 'Error al comunicarse con el servidor');
  }
  return data;
}
