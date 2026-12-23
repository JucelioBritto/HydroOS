export interface ParsedLabel {
  ph: number | null; calciumMgL: number | null; magnesiumMgL: number | null; sodiumMgL: number | null;
  potassiumMgL: number | null; bicarbonateMgL: number | null; fluorideMgL: number | null;
  nitrateMgL: number | null; evaporationResidueMgL: number | null; source: string | null;
  classification: string | null; date: string | null;
}
const emptyLabel = (): ParsedLabel => ({ ph: null, calciumMgL: null, magnesiumMgL: null, sodiumMgL: null, potassiumMgL: null, bicarbonateMgL: null, fluorideMgL: null, nitrateMgL: null, evaporationResidueMgL: null, source: null, classification: null, date: null });
function findNumber(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern);
  if (!match?.[1]) return null;
  const raw = match[1];
  const value = Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
function findText(text: string, pattern: RegExp): string | null { const value = text.match(pattern)?.[1]?.trim(); return value || null; }
export function parseLabelText(text: string): ParsedLabel {
  const normalized = text.replace(/\r/g, '\n');
  return {
    ph: (() => { const value = findNumber(normalized, /\bpH\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i); return value !== null && value <= 14 ? value : null; })(),
    calciumMgL: findNumber(normalized, /\b(?:c[aá]lcio|calcium)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    magnesiumMgL: findNumber(normalized, /\b(?:magn[eé]sio|magnesium)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    sodiumMgL: findNumber(normalized, /\b(?:s[oó]dio|sodium)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    potassiumMgL: findNumber(normalized, /\b(?:pot[aá]ssio|potassium)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    bicarbonateMgL: findNumber(normalized, /\b(?:bicarbonato|bicarbonate)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    fluorideMgL: findNumber(normalized, /\b(?:fluoreto|fluoride)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    nitrateMgL: findNumber(normalized, /\b(?:nitrato|nitrate)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    evaporationResidueMgL: findNumber(normalized, /\b(?:res[ií]duo\s+(?:de\s+)?evapora[cç][aã]o|res[ií]duo\s+seco)\s*[:=]?\s*([0-9]+(?:[,.][0-9]+)?)/i),
    source: findText(normalized, /\bfonte\s*[:=]\s*([^\n]+)/i),
    classification: findText(normalized, /\bclassifica[cç][aã]o\s*[:=]\s*([^\n]+)/i),
    date: findText(normalized, /\b(?:data|validade)\s*[:=]?\s*(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/i),
  };
}
export { emptyLabel };
