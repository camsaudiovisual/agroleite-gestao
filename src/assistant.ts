import {
  animalName,
  balance,
  brl,
  day,
  dateBR,
  inPeriod,
  normalized,
  num,
  round,
  sum,
  validDate,
  vol,
  type Farm,
} from "./domain.ts";
import { economics } from "./economics.ts";
export const questions = [
  "Quais vacas produzem mais?",
  "Quais estão abaixo da média?",
  "Qual o estoque de silagem?",
  "Qual o custo alimentar?",
  "Qual o custo por litro?",
  "Qual o resultado financeiro do mês?",
] as const;
export const choices = (money: boolean) =>
  questions.slice(0, money ? questions.length : 3);
const insufficient = "Dados insuficientes para esta consulta.";
type Fact = { name: string; value: string; detail?: string };
export type Answer = { title: string; note: string; facts: Fact[] };
const info = (note: string): Answer => ({
  title: "Consulta da fazenda",
  note,
  facts: [],
});
const simplify = (s: string) =>
  normalized(s)
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const alternatives = [
  [
    "vacas que mais produzem",
    "qual vaca produz mais",
    "quais vacas produziram mais",
    "ranking de producao",
    "producao por vaca",
    "producao de leite",
  ],
  [
    "quais vacas estao abaixo da media",
    "vacas abaixo da media",
    "abaixo da media",
  ],
  [
    "estoque de silagem",
    "quanto tenho de silagem",
    "quanto de silagem tenho",
    "qual e o estoque de silagem",
  ],
  [
    "custo alimentar",
    "quanto gastei com alimentacao",
    "qual e o custo alimentar",
    "custo alimentar por litro",
  ],
  [
    "custo por litro",
    "qual e o custo por litro",
    "custo do leite",
    "quanto custa produzir um litro de leite",
    "qual o custo por litro de leite",
  ],
  [
    "resultado financeiro",
    "qual o resultado financeiro",
    "qual foi o resultado financeiro",
    "saldo de caixa",
    "resultado do mes",
    "resultado financeiro do mes",
  ],
];
export function answer(
  f: Farm,
  start: string,
  end: string,
  money: boolean,
  text: string,
): Answer {
  const q = simplify(text);
  if (!validDate(start) || !validDate(end) || start > end || end > day())
    return info("Escolha um período válido até hoje.");
  if (
    /\b(veterinari[a-z]*|diagnostico|antibiotico|remedio|tratamento|medicamento|doenca|dose|vacina|mastite|prescricao|carencia)\b/.test(
      q,
    )
  )
    return info(
      "Para avaliar a saúde do animal ou definir um tratamento, consulte o médico-veterinário.",
    );
  const kind = questions.findIndex(
    (s, i) => simplify(s) === q || alternatives[i].includes(q),
  );
  if (kind < 0)
    return info(
      "Escolha uma das perguntas disponíveis. Só consigo consultar os dados cadastrados na fazenda selecionada.",
    );
  if (!money && kind >= 3)
    return info("Seu perfil não permite consultar valores financeiros.");
  if (!f.name) return info("Cadastre uma fazenda para consultar os registros.");
  if (kind === 0 || kind === 1) {
    const animals = new Set(f.animals.map((a) => a.id)),
      groups = new Map<string, { liters: number; days: Set<string> }>();
    for (const m of f.milk) {
      if (
        !inPeriod(m.date, start, end) ||
        !animals.has(m.animal) ||
        m.legacyAvailable !== undefined
      )
        continue;
      const group = groups.get(m.animal) ?? {
        liters: 0,
        days: new Set<string>(),
      };
      group.liters += m.liters;
      group.days.add(m.date.slice(0, 10));
      groups.set(m.animal, group);
    }
    if (groups.size < (kind === 0 ? 1 : 2))
      return info(
        insufficient +
          (kind === 1
            ? " Registre ordenhas de pelo menos duas vacas."
            : " Registre uma ordenha individual."),
      );
    const rows = Array.from(groups, ([id, values]) => ({
      id,
      liters: round(values.liters, 3),
      daily: round(values.liters / values.days.size, 6),
      days: values.days.size,
    }));
    const mean = round(sum(rows, (x) => x.daily) / rows.length, 6);
    const filtered = rows
      .filter((v) => kind === 0 || v.daily < mean)
      .sort((a, b) => (kind === 0 ? b.daily - a.daily : a.daily - b.daily));
    return {
      title: kind === 0 ? "Produção média por vaca" : "Vacas abaixo da média",
      note:
        "Média de " +
        vol(mean) +
        " por dia registrado entre " +
        rows.length +
        (rows.length === 1 ? " vaca identificada." : " vacas identificadas.") +
        " Considera a produção bruta dos dias com ordenha de cada animal." +
        (filtered.length ? "" : " Nenhuma ficou abaixo da média."),
      facts: filtered.map((r) => ({
        name: animalName(f, r.id),
        detail:
          vol(r.liters) + " em " + r.days + (r.days === 1 ? " dia" : " dias"),
        value: vol(r.daily) + "/dia",
      })),
    };
  }
  if (kind === 2) {
    const items = f.stock.filter(
      (s) =>
        normalized(s.name).includes("silagem") &&
        s.date <= end &&
        f.moves.some((m) => m.item === s.id && m.date <= end),
    );
    if (!items.length)
      return info(insufficient + " Registre a silagem e suas movimentações.");
    return {
      title: "Saldo de silagem em " + dateBR(end),
      note: "Todas as entradas e saídas até a data final, separadas por item, lote e unidade.",
      facts: items.map((s) => ({
        name: s.name,
        detail: s.lot,
        value: num(balance(f, s.id, end).quantity, 3) + " " + s.unit,
      })),
    };
  }
  const t = economics(f, start, end);
  if (kind === 3) {
    if (!t.feedCost)
      return info(
        insufficient + " Registre o consumo de alimentos com custo de estoque.",
      );
    const facts = [{ name: "Custo das saídas", value: brl(t.feedCost) }];
    if (t.feedingPerLiter !== null)
      facts.push({
        name: "Por litro produzido",
        value: brl(t.feedingPerLiter),
      });
    return {
      title: "Custo alimentar",
      note:
        "Consumo e perdas de ingredientes, rações e volumosos ao custo médio." +
        (t.liters
          ? " Produção de " + vol(t.liters) + "."
          : " Sem produção para dividir por litro."),
      facts,
    };
  }
  if (kind === 4) {
    if (!t.totalPerLiter)
      return info(insufficient + " Informe produção e custos no período.");
    const facts = [
      { name: "Custo total por litro", value: brl(t.totalPerLiter) },
    ];
    if (t.cost !== null)
      facts.push({
        name: "Custo operacional efetivo por litro",
        value: brl(t.cost),
      });
    return {
      title: "Custo do leite",
      note:
        brl(t.total) +
        " de custos cadastrados divididos por " +
        vol(t.liters) +
        " produzidos, incluindo descarte. Consulte a composição em Financeiro.",
      facts,
    };
  }
  if (
    !t.hasData ||
    !(
      t.total ||
      t.revenue ||
      t.investment ||
      f.finance.some((e) => e.paid && inPeriod(e.paid, start, end))
    )
  )
    return info(insufficient + " Registre receitas, pagamentos ou custos.");
  return {
    title: "Resultado financeiro",
    note: "Caixa por liquidação. Resultado econômico por competência, considerando apenas os custos registrados.",
    facts: [
      { name: "Receita bruta", value: brl(t.revenue) },
      { name: "Custo total", value: brl(t.total) },
      { name: "Resultado econômico", value: brl(t.profit) },
      { name: "Saldo de caixa no período", value: brl(t.cash) },
    ],
  };
}
