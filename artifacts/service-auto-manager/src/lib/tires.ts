import type { Tire, TireWheel } from '@workspace/api-client-react';

/** "205/55 R16 91V" */
export function tireSize(t: Pick<Tire, 'width' | 'profile' | 'rim'> & { loadSpeed?: string | null }): string {
  return `${t.width}/${t.profile} R${t.rim}${t.loadSpeed ? ` ${t.loadSpeed}` : ''}`;
}

/** Romanian keys, translated with t(). */
export const SEASON_LABEL: Record<string, string> = {
  summer: 'Vară',
  winter: 'Iarnă',
  all_season: 'All season'
};

export const CONDITION_LABEL: Record<string, string> = {
  new: 'Nouă',
  used: 'Second-hand'
};

export const WHEEL_LABEL: Record<TireWheel['position'], string> = {
  FL: 'Față stânga',
  FR: 'Față dreapta',
  RL: 'Spate stânga',
  RR: 'Spate dreapta',
  SPARE: 'Rezervă'
};

export type TreadLevel = 'ok' | 'warn' | 'bad' | 'unknown';

/**
 * Legal minimum is 1.6 mm. Below 3 mm (summer) / 4 mm (winter) grip drops a lot
 * and the customer should be told to replace them soon.
 */
export function treadLevel(mm: number | null | undefined, season?: string | null): TreadLevel {
  if (mm == null) return 'unknown';
  if (mm < 1.6) return 'bad';
  if (mm < (season === 'winter' ? 4 : 3)) return 'warn';
  return 'ok';
}

export function minTread(wheels: TireWheel[]): number | null {
  const values = wheels.filter((w) => w.position !== 'SPARE' && w.treadMm != null).map((w) => w.treadMm as number);
  return values.length ? Math.min(...values) : null;
}

/** Parses "205/55R16", "205 55 16", "205/55 R16 91V" … into its parts. */
export function parseTireSize(text: string): { width: number; profile: number; rim: number; loadSpeed: string | null } | null {
  const m = /(\d{3})\s*[/\s-]\s*(\d{2})\s*Z?R?F?\s*[-\s]?\s*(\d{2})(?:\s+(\d{2,3}[A-Z]{1,2}))?/i.exec(text.trim());
  if (!m) return null;
  return { width: Number(m[1]), profile: Number(m[2]), rim: Number(m[3]), loadSpeed: m[4] ? m[4].toUpperCase() : null };
}

export const TIRE_BRANDS = [
  'Michelin', 'Continental', 'Bridgestone', 'Pirelli', 'Goodyear', 'Dunlop', 'Hankook', 'Nokian', 'Falken', 'Kumho',
  'Toyo', 'Yokohama', 'Vredestein', 'BFGoodrich', 'Firestone', 'Uniroyal', 'Semperit', 'Barum', 'Kleber', 'Fulda',
  'Nexen', 'Debica', 'Sava', 'Kormoran', 'Tigar', 'Riken', 'Matador', 'GT Radial', 'Laufenn', 'Linglong',
  'Nankang', 'Sailun', 'Triangle', 'Westlake', 'Hifly', 'Rotalla', 'Petlas', 'Lassa', 'General Tire', 'Cooper'
];
