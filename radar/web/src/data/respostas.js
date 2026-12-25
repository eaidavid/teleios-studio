// Resposta sugerida para cada intenção, tirada das mensagens do plano. Sem IA e sem promessa inventada.
import { modelo, preencher } from './comercial.js';

export function respostaPronta(intencao, lead, texto = '') {
  if (intencao === 'interessado') return preencher(/quanto|pre[cç]o|valor|custa|proposta|or[cç]amento/i.test(texto) ? modelo('preco').texto : lead.presente && !lead.presenteEnviado ? modelo('presente').texto : lead.presenteEnviado ? modelo('preco').texto : modelo('respondeu').texto, lead);
  if (intencao === 'ligacao') return 'Claro! Qual o melhor horário pra eu te ligar?';
  if (intencao === 'duvida') return preencher(modelo('respondeu').texto, lead);
  if (intencao === 'neutro') return preencher(modelo(lead.presente && lead.presenteEnviado ? 'pensar' : 'respondeu').texto, lead);
  return '';
}
