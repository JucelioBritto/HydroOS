export type WaterCategory = 'external' | 'drinkable' | 'magnesian';

export interface WaterProfile {
  ph: number;
  label: string;
  color: string;
  category: WaterCategory;
  isDrinkable: boolean;
}

const stops: Array<[number, string]> = [
  [2.5, '#FF8A1F'],
  [5.5, '#8CE86B'],
  [7.0, '#0F7A45'],
  [8.5, '#2FB4FF'],
  [9.5, '#1565D8'],
  [11.5, '#8B3FE0'],
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function interpolateColor(a: string, b: string, t: number): string {
  const channel = (hex: string, offset: number) => parseInt(hex.slice(offset, offset + 2), 16);
  const mix = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${mix(channel(a, 1), channel(b, 1))}${mix(channel(a, 3), channel(b, 3))}${mix(channel(a, 5), channel(b, 5))}`.toUpperCase();
}

export function colorForPh(ph: number): string {
  if (!Number.isFinite(ph)) throw new Error('Informe um pH numérico.');
  const value = clamp(ph, stops[0][0], stops[stops.length - 1][0]);
  for (let i = 0; i < stops.length - 1; i += 1) {
    const [leftPh, leftColor] = stops[i];
    const [rightPh, rightColor] = stops[i + 1];
    if (value <= rightPh) return interpolateColor(leftColor, rightColor, (value - leftPh) / (rightPh - leftPh));
  }
  return stops[stops.length - 1][1];
}

export function profileForPh(ph: number): WaterProfile {
  const value = Math.round(ph * 10) / 10;
  const external = value < 7 || value > 9.5;
  return {
    ph: value,
    label: external ? 'Somente uso externo' : 'Beber',
    color: colorForPh(value),
    category: external ? 'external' : 'drinkable',
    isDrinkable: !external,
  };
}

export const MAGNESIAN_WATER: WaterProfile = {
  ph: 7,
  label: 'Água magnesiana — pela composição',
  color: '#F4F1E8',
  category: 'magnesian',
  isDrinkable: true,
};
