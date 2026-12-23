import { describe, expect, it } from 'vitest';
import { colorForPh, profileForPh } from '../src/domain/water';
import { parseLabelText } from '../src/domain/label-parser';
import { annualSummary, monthlyComparison, monthlyTotals, recordsToCsv, totalBreakdown, summarizePeriod, ConsumptionRecord } from '../src/domain/reports';
import { canPublish, scoreTrackQuiz, validateRegistrationConsent, QuizQuestion } from '../src/domain/quiz';
import { enqueueUnique } from '../src/domain/offline-sync';
import { canOpenAdmin, extractYouTubeId, watermarkText } from '../src/domain/learning';
const record = (id: string, date: string, volumeMl: number, waterType = 'Água', source: 'manual' | 'label' = 'manual', isExample = false): ConsumptionRecord => ({ id, timestamp: date, volumeMl, waterType, source, isExample });

describe('cores e classificação do pH', () => {
  it('mantém as cores de referência exatas e interpola o degradê', () => {
    expect(colorForPh(2.5)).toBe('#FF8A1F'); expect(colorForPh(5.5)).toBe('#8CE86B');
    expect(colorForPh(7)).toBe('#0F7A45'); expect(colorForPh(8.5)).toBe('#2FB4FF');
    expect(colorForPh(9.5)).toBe('#1565D8'); expect(colorForPh(11.5)).toBe('#8B3FE0');
    expect(colorForPh(8)).not.toBe(colorForPh(8.5));
  });
  it.each([2.5, 5.5, 11.5])('classifica pH %s como somente uso externo', (ph) => expect(profileForPh(ph).label).toBe('Somente uso externo'));
  it('mantém o valor numérico no modelo de perfil junto da cor', () => expect(profileForPh(8.5)).toMatchObject({ ph: 8.5, color: '#2FB4FF', isDrinkable: true }));
});

describe('leitura determinística de rótulos', () => {
  it('lê vírgula decimal e campos rotulados em português', () => {
    expect(parseLabelText('pH: 7,4\nCálcio: 12,5 mg/L\nMagnésio: 4,2\nData: 12/03/2025')).toMatchObject({ ph: 7.4, calciumMgL: 12.5, magnesiumMgL: 4.2, date: '12/03/2025' });
  });
  it('não converte ponto decimal em multiplicador e rejeita pH fora da escala', () => { expect(parseLabelText('pH 7.4').ph).toBe(7.4); expect(parseLabelText('pH 74').ph).toBeNull(); });
  it('deixa campos ausentes ilegíveis como null, sem estimar', () => {
    const result = parseLabelText('pH: ilegível\nSódio: —');
    expect(result.ph).toBeNull(); expect(result.sodiumMgL).toBeNull(); expect(result.nitrateMgL).toBeNull();
  });
});

describe('relatórios e exportação', () => {
  const records = [record('1', '2026-01-02T10:00:00Z', 500, 'A; mineral', 'manual'), record('2', '2026-02-02T10:00:00Z', 750, 'Água "leve"', 'label')];
  it('retorna 12 meses e melhor mês no relatório anual', () => { const result = annualSummary(records, 2026); expect(result.months).toHaveLength(12); expect(result.bestMonth).toMatchObject({ month: 2, liters: .75 }); });
  it('compara o mês corrente com o anterior, inclusive mudança de ano', () => expect(monthlyComparison(records, 2026, 2)).toMatchObject({ currentMl: 750, previousMl: 500, deltaMl: 250, deltaPercent: 50 }));
  it('agrega total por tipo e origem', () => expect(totalBreakdown(records)).toMatchObject({ totalMl: 1250, bySource: { manual: 500, label: 750 } }));
  it('inclui BOM UTF-8 e escapa aspas, vírgulas e quebras em CSV', () => { const csv = recordsToCsv(records); expect(csv.charCodeAt(0)).toBe(0xFEFF); expect(csv).toContain('"A; mineral"'); expect(csv).toContain('"Água ""leve"""'); });
  it('gera doze meses mesmo sem dados', () => expect(monthlyTotals([], 2026)).toHaveLength(12));
  it('resume registros por dia, semana (segunda a domingo), mês e ano', () => {
    const anchor = new Date(2026, 2, 4, 12);
    const values = [
      record('before', new Date(2026, 2, 1, 23).toISOString(), 100),
      record('monday', new Date(2026, 2, 2, 9).toISOString(), 200, 'Fonte A'),
      record('today', new Date(2026, 2, 4, 10).toISOString(), 300, 'Fonte B', 'label', true),
      record('sunday', new Date(2026, 2, 8, 23).toISOString(), 400),
      record('after', new Date(2026, 3, 1, 0).toISOString(), 500),
    ];
    expect(summarizePeriod(values, 'day', anchor)).toMatchObject({ totalMl: 300, recordCount: 1, includesExamples: true });
    expect(summarizePeriod(values, 'week', anchor)).toMatchObject({ totalMl: 900, recordCount: 3, includesExamples: true });
    expect(summarizePeriod(values, 'month', anchor).totalMl).toBe(1000);
    expect(summarizePeriod(values, 'year', anchor).totalMl).toBe(1500);
  });
});

describe('quiz, autorização e conteúdo', () => {
  const questions = Array.from({ length: 10 }, (_, i): QuizQuestion => ({ id: String(i), trackId: 'base', mode: 'trilha', prompt: 'Exemplo', options: ['A', 'B'], correctOption: 0, explanation: 'Exemplo de rascunho', isExample: true, status: 'rascunho' }));
  it('aprova exatamente em 70% e rejeita abaixo do corte', () => { expect(scoreTrackQuiz(Array(7).fill(0), questions).passed).toBe(true); expect(scoreTrackQuiz([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], questions).passed).toBe(false); });
  it('exige dez perguntas e consentimentos essenciais separados', () => { expect(() => scoreTrackQuiz([], questions.slice(0, 9))).toThrow(); expect(validateRegistrationConsent({ termsOfUse: false, age18: false, consumptionPrivacy: true, locationPrivacy: false, marketing: false }).valid).toBe(false); });
  it('não permite publicar sem revisão e exige admin com MFA AAL2', () => { expect(canPublish({ status: 'publicado', reviewed_by: null, reviewed_at: null })).toBe(false); expect(canOpenAdmin('admin', 'aal1')).toBe(false); expect(canOpenAdmin('admin', 'aal2')).toBe(true); });
});

describe('sincronização e aprendizagem', () => {
  it('deduplica fila por UUID e valida URLs padrão, curtas e não listadas do YouTube', () => { const item = { id: 'uuid-1' }; expect(enqueueUnique([item], item)).toHaveLength(1); expect(extractYouTubeId('https://youtu.be/abcdefghijk')).toBe('abcdefghijk'); expect(extractYouTubeId('https://www.youtube.com/watch?v=abcdefghijk')).toBe('abcdefghijk'); expect(extractYouTubeId('https://youtube.com/embed/abcdefghijk')).toBe('abcdefghijk'); expect(extractYouTubeId('https://evil.test/abcdefghijk')).toBeNull(); });
  it('mascara identificador em texto de marca d’água', () => expect(watermarkText('jucelio@example.com', new Date('2026-01-01T12:00:00Z'))).toContain('j***@example.com'));
});
