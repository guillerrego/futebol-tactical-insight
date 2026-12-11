/**
 * EV mínimo para um palpite contar como "com valor" (pedido do usuário, 10/12/2026): 5% em vez de qualquer EV acima
 * de 0, para sobrar folga contra os erros do modelo. Vale para todas as listas de futebol e NBA com odd da casa.
 */
export const EV_MINIMO = 5;
export const temValor = (ev: number) => ev >= EV_MINIMO;
