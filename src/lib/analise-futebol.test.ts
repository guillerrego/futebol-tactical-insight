import { describe, expect, it } from "vitest";
import { oportunidadesElegiveis, oportunidadesDaIA, oddNaFaixaDaIA, contextoDaAnalise, perfilNoMando, validarOportunidades, serializarContexto } from "./analise-futebol";
import { resumoUltimos } from "./ultimos";

describe("oportunidades da análise", () => {
  it("reutiliza a mesma análise quando o armazenamento reordena os dados", () => {
    expect(serializarContexto({ casa: { gols: 2, jogos: 7 }, fora: 1 })).toBe(serializarContexto({ fora: 1, casa: { jogos: 7, gols: 2 } }));
    expect(serializarContexto({ gols: 2 })).not.toBe(serializarContexto({ gols: 3 }));
  });
  it("mantém outros mercados a partir de 75%", () => {
    expect(oportunidadesElegiveis({ mercados: [{ nome: "A ou empate", prob: 75 }, { nome: "Vitória B", prob: 74 }] })).toEqual([{ nome: "A ou empate", prob: 75 }]);
  });
  it("exige 85% e cálculo com desfalques para gols principais", () => {
    expect(oportunidadesElegiveis({ principais: [{ nome: "Menos de 4.5 gols", prob: 85 }, { nome: "A marca", prob: 84 }], mercados: [{ nome: "Mais de 0.5 gols", prob: 99 }, { nome: "B marca", prob: 90 }] })).toEqual([{ nome: "Menos de 4.5 gols", prob: 85 }]);
  });
  it("não deixa a IA acrescentar mercados não aprovados", () => {
    const r = validarOportunidades({ resumo: "", mando: "", perfilCasa: "", perfilFora: "", desfalques: "", riscos: [], oportunidades: [{ nome: "Vitória B", motivo: "" }, { nome: "A ou empate", motivo: "" }] }, [{ nome: "A ou empate", prob: 75 }]);
    expect(r.oportunidades.map((m) => m.nome)).toEqual(["A ou empate"]);
  });
});

describe("mando de campo", () => {
  const u = resumoUltimos([
    { data: "2026-11-20", casa_id: 1, casa: "A", fora_id: 2, fora: "B", gols_casa: 3, gols_fora: 1 },
    { data: "2026-11-18", casa_id: 2, casa: "B", fora_id: 1, fora: "A", gols_casa: 4, gols_fora: 0 },
    { data: "2026-11-25", casa_id: 1, casa: "A", fora_id: 2, fora: "B", gols_casa: 7, gols_fora: 0 },
  ], 1);
  it("separa o desempenho em casa do desempenho fora e exclui o próprio jogo", () => {
    expect(perfilNoMando(u, true, "2026-11-25T20:00:00Z")).toMatchObject({ amostra: 1, golsFeitos: 3, golsSofridos: 1 });
    expect(perfilNoMando(u, false, "2026-11-25T20:00:00Z")).toMatchObject({ amostra: 1, golsFeitos: 0, golsSofridos: 4 });
  });
  it("não transforma falta de histórico em média zero", () => {
    expect(perfilNoMando(undefined, true, "2026-11-25T20:00:00Z")).toMatchObject({ amostra: 0, golsFeitos: null, golsSofridos: null });
  });
});

describe("faixa da odd calculada para a IA", () => {
  it("inclui o limite inferior 1,15, mas não admite uma odd menor por arredondamento", () => {
    expect(oddNaFaixaDaIA(100 / 1.15)).toBe(true);
    expect(oddNaFaixaDaIA(100 / 1.149)).toBe(false);
  });
  it("inclui o limite superior 1,65, mas rejeita odds maiores", () => {
    expect(oddNaFaixaDaIA(100 / 1.65)).toBe(true);
    expect(oddNaFaixaDaIA(100 / 1.651)).toBe(false);
  });
  it("mantém o mínimo de 75% mesmo quando uma probabilidade menor tem odd na faixa", () => {
    expect(oportunidadesDaIA({ mercados: [
      { nome: "Ambos marcam: sim", prob: 74 },
      { nome: "A ou empate", prob: 75 },
      { nome: "Vitória A", prob: 77 },
      { nome: "B ou empate", prob: 78 },
    ] })).toEqual([{ nome: "B ou empate", prob: 78 }, { nome: "Vitória A", prob: 77 }, { nome: "A ou empate", prob: 75 }]);
  });
  it("mantém o mínimo de 85% para gols principais, que só cabem até a odd 1,15", () => {
    expect(oportunidadesDaIA({ mercados: [{ nome: "Mais de 2.5 gols", prob: 76 }], principais: [
      { nome: "Menos de 4.5 gols", prob: 85 }, { nome: "A marca", prob: 77 },
    ] })).toEqual([{ nome: "Menos de 4.5 gols", prob: 85 }]);
  });
  it("filtra antes de limitar e não muda os mercados públicos", () => {
    const jogo = { mercados: [99, 98, 97, 96, 95, 76].map((prob) => ({ nome: `Dupla chance ${prob}`, prob })) };
    expect(oportunidadesElegiveis(jogo).map((m) => m.prob)).toEqual([99, 98, 97, 96, 95]);
    expect(oportunidadesDaIA(jogo)).toEqual([{ nome: "Dupla chance 76", prob: 76 }]);
  });
  it("envia só mercados compatíveis à IA e rejeita nomes fora da faixa na resposta", () => {
    const mercados = [{ nome: "A ou empate", prob: 90 }, { nome: "Vitória A", prob: 76 }];
    const contexto = contextoDaAnalise({ casa: "A", fora: "B", hora: "2026-11-26T20:00:00Z", status: "NS", mercados });
    expect(contexto.oportunidades).toEqual([{ nome: "Vitória A", prob: 76 }]);
    const resposta = validarOportunidades({ resumo: "", mando: "", perfilCasa: "", perfilFora: "", desfalques: "", riscos: [], oportunidades: mercados.map((m) => ({ nome: m.nome, motivo: "" })) }, mercados);
    expect(resposta.oportunidades.map((m) => m.nome)).toEqual(["Vitória A"]);
  });
  it("rejeita probabilidades inválidas", () => {
    for (const prob of [0, -1, NaN, Infinity, 101]) expect(oddNaFaixaDaIA(prob)).toBe(false);
  });
});