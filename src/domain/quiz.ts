export type QuizMode = 'trilha' | 'cores' | 'rotulo' | 'mito_fato';
export interface QuizQuestion { id: string; trackId: string; mode: QuizMode; prompt: string; options: string[]; correctOption: number; explanation: string; evidenceLevel?: 'Estabelecida' | 'Em estudo' | 'Sem comprovação' | 'Sem comprovação de efeito residual'; isExample: boolean; status: 'rascunho' | 'em_revisao' | 'publicado' }
export interface RegistrationConsent { termsOfUse: boolean; age18: boolean; consumptionPrivacy: boolean; locationPrivacy: boolean; marketing: boolean }

export function scoreTrackQuiz(answers: number[], questions: QuizQuestion[]) {
  if (questions.length !== 10) throw new Error('A avaliação da trilha deve ter exatamente 10 perguntas.');
  const correct = questions.reduce((count, question, index) => count + (answers[index] === question.correctOption ? 1 : 0), 0);
  const percent = Math.round(correct / questions.length * 100);
  return { correct, total: questions.length, percent, passed: percent >= 70 };
}

export function validateRegistrationConsent(consent: RegistrationConsent) {
  const errors: string[] = [];
  if (!consent.termsOfUse) errors.push('É necessário aceitar os Termos de Uso educativos.');
  if (!consent.age18) errors.push('É necessário confirmar que você tem 18 anos ou mais.');
  return { valid: errors.length === 0, errors };
}

export function canPublish(item: { status: string; reviewed_by?: string | null; reviewed_at?: string | null }) {
  return item.status !== 'publicado' || Boolean(item.reviewed_by && item.reviewed_at);
}
