import { economics, costHistory } from "./economics.ts";
import { cowReproduction, reproductionSummary } from "./reproduction.ts";
import {
  animalName,
  available,
  balance,
  milkAllocation,
  dateBR,
  dateTime,
  day,
  inPeriod,
  round,
  statusList,
  sum,
  validDate,
  type Farm,
  type RecordMeta,
} from "./domain.ts";

export const reports = {
  producao: "Produção de leite",
  rebanho: "Rebanho",
  ficha: "Ficha individual",
  sanidade: "Sanidade",
  reproducao: "Reprodução",
  alimentacao: "Alimentação",
  volumosos: "Volumosos",
  estoque: "Estoque",
  financeiro: "Financeiro",
  custos: "Custos",
  vendas: "Vendas de leite",
} as const;
export type ReportKind = keyof typeof reports;
export type ReportFilter = {
  kind: ReportKind;
  start: string;
  end: string;
  category?: string;
  animal?: string;
  center?: string;
};
export type Cell = string | number;
export type Section = { name: string; headers: string[]; rows: Cell[][] };
export type Report = {
  farm: string;
  title: string;
  period: string;
  filters: string;
  filename: string;
  notes: string[];
  sections: Section[];
};

export const financialReport = (kind: ReportKind) =>
  ["financeiro", "custos", "vendas"].includes(kind);
export const byAnimal = (kind: ReportKind) =>
  [
    "rebanho",
    "ficha",
    "producao",
    "sanidade",
    "reproducao",
    "alimentacao",
    "financeiro",
  ].includes(kind);
const ordered = <T extends RecordMeta>(rows: T[]) =>
  rows
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
const stamp = (date: string) =>
  date.length > 10 ? dateTime(date) : dateBR(date);
const value = (amount: number | null) =>
  amount === null ? "Sem base" : round(amount, 4);
export function makeReport(
  f: Farm,
  filter: ReportFilter,
  money: boolean,
  example = false,
): Report {
  const { kind, start, end, category, animal, center } = filter;
  if (!Object.hasOwn(reports, kind) || (!money && financialReport(kind)))
    throw Error("Relatório indisponível para este perfil.");
  if (!f.name) throw Error("Cadastre uma fazenda para gerar relatórios.");
  if (!validDate(start) || !validDate(end) || start > end || end > day())
    throw Error("Confira as datas do relatório.");
  if (
    ((animal || category) && !byAnimal(kind)) ||
    (center && kind !== "financeiro")
  )
    throw Error("Selecione filtros compatíveis com o relatório.");
  if (kind === "ficha" && !animal)
    throw Error("Selecione o animal para a ficha.");
  const herd = f.animals.filter(
    (a) =>
      (!animal || a.id === animal) && (!category || category === a.category),
  );
  if (animal && !herd.length)
    throw Error("Confira o animal e a categoria selecionados.");
  const selected = new Set(herd.map((a) => a.id));
  const within = (r: RecordMeta) => inPeriod(r.date, start, end);
  const linked = (r: RecordMeta & { animal?: string }) =>
    within(r) && (!(animal || category) || selected.has(r.animal || ""));
  const names = new Map(
    f.animals.map((a) => [a.id, [a.name, a.tag].filter(Boolean).join(" · ")]),
  );
  const label = (id?: string) =>
    id ? names.get(id) || "Sem identificação" : "";
  const sections: Section[] = [];
  const notes: string[] = [];
  const add = (name: string, headers: string[], rows: Cell[][]) => {
    if (rows.length) sections.push({ name, headers, rows });
  };
  const individual = kind === "ficha";
  const stock = new Map(f.stock.map((i) => [i.id, i]));
  if (individual || kind === "rebanho") {
    const rows = ordered(
      herd.filter((a) => individual || !a.date || a.date <= end),
    );
    notes.push(
      "Identificação e situação atuais. O período limita os eventos e as entradas no rebanho até a data final.",
    );
    add(
      "Identificação",
      [
        "Brinco",
        "Nome",
        "Sexo",
        "Raça",
        "Categoria atual",
        "Situação",
        "Nascimento",
        "Lote",
        "Cadastro",
      ],
      rows.map((a) => [
        a.tag,
        a.name,
        a.sex,
        a.breed,
        a.category,
        a.status,
        dateBR(a.birth),
        a.lot,
        dateBR(a.date),
      ]),
    );
    add(
      "Origem e genealogia",
      [
        "Animal",
        "Origem",
        "Grau de sangue",
        "Mãe",
        "Pai",
        "Aquisição",
        ...(money ? ["Valor (R$)"] : []),
        "Responsável",
      ],
      rows.map((a) => [
        label(a.id),
        a.origin,
        a.blood || "",
        label(a.mother),
        label(a.father),
        dateBR(a.acquired || ""),
        ...(money ? [a.price ?? ""] : []),
        a.by,
      ]),
    );
    add(
      "Pesagens e movimentações",
      ["Data", "Animal", "Evento", "Peso (kg)", "Observação", "Responsável"],
      ordered(
        f.events.filter(
          (e) =>
            linked(e) &&
            (e.kind === "Pesagem" ||
              statusList.includes(e.kind) ||
              e.kind === "Alteração cadastral"),
        ),
      ).map((e) => [
        dateBR(e.date),
        label(e.animal),
        e.kind,
        e.weight ?? "",
        e.notes,
        e.by,
      ]),
    );
  }
  if (individual || kind === "producao") {
    const milk = ordered(f.milk.filter(linked));
    const rows = milk.map((m) => {
      const {
        legacy,
        held,
        review,
        internal,
        discard,
        available: released,
      } = milkAllocation(f, m);
      const warning = legacy
        ? "Sem rastreio"
        : review
          ? "Carência sanitária · revisar uso interno"
          : held
            ? "Carência sanitária"
            : "";
      return [
        stamp(m.date),
        label(m.animal) || "Sem vínculo",
        m.shift,
        m.liters,
        legacy ? "" : discard,
        legacy ? "" : internal,
        released,
        [...new Set([warning, m.reason].filter(Boolean))].join(" · "),
        m.by,
      ];
    });
    if (milk.length) {
      const groups = new Map<string, typeof milk>();
      for (const m of milk) {
        if (!groups.has(m.animal)) groups.set(m.animal, []);
        groups.get(m.animal)!.push(m);
      }
      add(
        "Produção por animal",
        [
          "Animal",
          "Ordenhas",
          "Produzido (L)",
          "Comercializável (L)",
          "Média por dia registrado (L)",
        ],
        [...groups]
          .map(([id, list]) => {
            const liters = sum(list, (m) => m.liters);
            return [
              label(id) || "Sem vínculo",
              list.length,
              liters,
              sum(list, (m) => available(f, m)),
              round(
                liters / new Set(list.map((m) => m.date.slice(0, 10))).size,
                3,
              ),
            ];
          })
          .sort((a, b) => Number(b[2]) - Number(a[2])),
      );
      notes.push(
        "O volume comercializável é anterior às entregas. Exclui descarte, consumo interno, leite em carência e registros sem rastreio.",
      );
    }
    add(
      "Ordenhas",
      [
        "Data e hora",
        "Animal",
        "Turno",
        "Produzido (L)",
        "Descarte ou bloqueio (L)",
        "Consumo interno (L)",
        "Comercializável (L)",
        "Motivo",
        "Responsável",
      ],
      rows,
    );
  }
  if (individual || kind === "sanidade") {
    const treatments = ordered(f.health.filter(linked));
    add(
      "Manejo sanitário",
      [
        "Início",
        "Animal",
        "Manejo",
        "Produto ou ocorrência",
        "Princípio ativo",
        "Dose",
        "Via",
        "Responsável",
      ],
      treatments.map((h) => [
        stamp(h.first),
        label(h.animal) || h.legacyName || "",
        h.kind,
        h.drug,
        h.ingredient,
        h.dose,
        h.route,
        h.by,
      ]),
    );
    add(
      "Carências",
      [
        "Animal",
        "Produto ou ocorrência",
        "Última aplicação",
        "Liberação do leite",
        "Liberação da carne",
        "Orientação registrada",
      ],
      treatments.map((h) => [
        label(h.animal) || h.legacyName || "",
        h.drug,
        stamp(h.last),
        stamp(h.until),
        stamp(h.meatUntil),
        h.notes,
      ]),
    );
    if (treatments.length)
      notes.push(
        "Manejos pela data de início. Prazos conforme o registro da fazenda, em horário de Brasília.",
      );
  }
  if (individual || kind === "reproducao") {
    if (individual && animal) {
      const r = cowReproduction(f, animal, end);
      if (
        r.averageInterval !== null ||
        r.averageService !== null ||
        r.expectedCalving ||
        r.pendingDiagnosis
      )
        add(
          "Indicadores reprodutivos",
          ["Indicador", "Valor"],
          [
            ...(r.averageInterval !== null
              ? [["Intervalo entre partos médio (dias)", r.averageInterval]]
              : []),
            ...(r.averageService !== null
              ? [["Período de serviço médio (dias)", r.averageService]]
              : []),
            ...(r.expectedCalving
              ? [
                  [
                    "Previsão de parto (" +
                      (r.expectedCalving.confirmed ? "confirmada" : "estimada") +
                      ")",
                    dateBR(r.expectedCalving.expected),
                  ],
                  ...(r.expectedCalving.needsDryOff
                    ? [["Secagem prevista", dateBR(r.expectedCalving.dryOff)]]
                    : []),
                ]
              : []),
            ...(r.pendingDiagnosis
              ? [
                  [
                    "Diagnóstico de gestação pendente",
                    r.pendingDiagnosis.daysSince + " dias",
                  ],
                ]
              : []),
          ],
        );
    } else if (kind === "reproducao") {
      const r = reproductionSummary(f, end);
      if (
        r.averageInterval !== null ||
        r.averageService !== null ||
        r.calvings.length ||
        r.diagnoses.length
      ) {
        add(
          "Indicadores reprodutivos",
          ["Indicador", "Valor", "Base"],
          [
            [
              "Intervalo entre partos médio (dias)",
              value(r.averageInterval),
              r.intervalCount + " intervalos",
            ],
            [
              "Período de serviço médio (dias)",
              value(r.averageService),
              r.serviceCount + " ciclos",
            ],
            ["Partos previstos", r.calvings.length, "Gestação de 283 dias"],
            ["Secagens previstas", r.dryOffs.length, "60 dias antes do parto"],
            [
              "Diagnósticos pendentes",
              r.diagnoses.length,
              "30+ dias após cobertura",
            ],
          ],
        );
      }
    }
    add(
      "Reprodução",
      [
        "Data",
        "Animal",
        "Evento",
        "Acompanhamento",
        "Observação",
        "Responsável",
      ],
      ordered(
        f.events.filter(
          (e) =>
            linked(e) &&
            !["Pesagem", "Alteração cadastral", ...statusList].includes(e.kind),
        ),
      ).map((e) => [
        dateBR(e.date),
        label(e.animal),
        e.kind,
        dateBR(e.due || ""),
        e.notes,
        e.by,
      ]),
    );
  }
  if (
    individual ||
    kind === "alimentacao" ||
    kind === "estoque" ||
    kind === "volumosos"
  ) {
    const feed = individual || kind === "alimentacao";
    const matches = (id: string) => {
      const type = stock.get(id)?.kind || "";
      return kind === "volumosos"
        ? type === "Volumoso"
        : !feed || ["Ingrediente", "Volumoso", "Ração"].includes(type);
    };
    if (!feed) {
      const items = f.stock.filter((i) => matches(i.id) && i.date <= end);
      add(
        "Saldos",
        [
          "Item",
          "Lote",
          "Unidade",
          "Saldo anterior",
          "Entradas",
          "Saídas",
          "Saldo final",
          "Validade",
          ...(money ? ["Custo médio (R$)"] : []),
        ],
        items.map((i) => {
          const movements = f.moves.filter((m) => m.item === i.id && within(m));
          const closing = balance(f, i.id, end);
          const inputs = sum(
              movements.filter((m) => m.qty > 0),
              (m) => m.qty,
            ),
            outputs = sum(
              movements.filter((m) => m.qty < 0),
              (m) => -m.qty,
            );
          return [
            i.name,
            i.lot,
            i.unit,
            round(closing.quantity - inputs + outputs, 3),
            inputs,
            outputs,
            closing.quantity,
            dateBR(i.expires),
            ...(money ? [round(closing.price, 4)] : []),
          ];
        }),
      );
    }
    add(
      feed ? "Consumo e perdas" : "Movimentações",
      [
        "Data",
        "Item",
        "Operação",
        "Quantidade",
        "Unidade",
        "Animal",
        "Lote de destino",
        ...(money ? ["Preço unitário (R$)"] : []),
        "Responsável",
      ],
      ordered(
        f.moves.filter(
          (m) => linked(m) && matches(m.item) && (!feed || m.qty < 0),
        ),
      ).map((m) => [
        dateBR(m.date),
        stock.get(m.item)?.name || "",
        m.kind,
        feed ? -m.qty : m.qty,
        stock.get(m.item)?.unit || "",
        label(m.animal),
        m.lot,
        ...(money ? [round(m.price, 4)] : []),
        m.by,
      ]),
    );
    if (kind === "alimentacao" && !animal && !category) {
      add(
        "Dietas",
        [
          "Início",
          "Dieta",
          "Grupo",
          "Ingrediente",
          "kg por animal por dia",
          ...(money ? ["Custo por kg (R$)", "Custo diário (R$)"] : []),
        ],
        ordered(f.diets.filter(within)).flatMap((d) =>
          d.items.map((i) => [
            dateBR(d.date),
            d.name,
            d.group,
            stock.get(i.item)?.name || "",
            i.quantity,
            ...(money
              ? [round(i.unitCost, 4), round(i.quantity * i.unitCost)]
              : []),
          ]),
        ),
      );
      notes.push(
        "Dietas iniciadas no período. As saídas de estoque representam o consumo e as perdas lançados.",
      );
    }
  }
  if (kind === "financeiro") {
    const entries = f.finance.filter(
      (m) =>
        (!center || center === m.center) &&
        (!(animal || category) || selected.has(m.animal || "")),
    );
    const financial = ordered(entries.filter(within));
    add(
      "Lançamentos",
      [
        "Data",
        "Tipo",
        "Categoria",
        "Descrição",
        "Centro de custo",
        "Animal",
        "Valor (R$)",
        "Vencimento",
        "Liquidação",
        "Responsável",
      ],
      financial.map((m) => [
        dateBR(m.date),
        m.type,
        m.category,
        m.description,
        m.center,
        label(m.animal),
        m.amount,
        dateBR(m.due),
        m.type === "Custo econômico"
          ? "Sem desembolso"
          : m.paid
            ? dateBR(m.paid)
            : "Pendente",
        m.by,
      ]),
    );
    add(
      "Fluxo de caixa",
      [
        "Liquidação",
        "Descrição",
        "Cliente ou fornecedor",
        "Método",
        "Centro de custo",
        "Entrada (R$)",
        "Saída (R$)",
      ],
      entries
        .filter(
          (m) =>
            m.type !== "Custo econômico" &&
            m.paid &&
            inPeriod(m.paid, start, end),
        )
        .sort((a, b) => a.paid.localeCompare(b.paid))
        .map((m) => [
          dateBR(m.paid),
          m.description,
          m.party,
          m.method,
          m.center,
          m.type === "Receita" ? m.amount : 0,
          m.type !== "Receita" ? m.amount : 0,
        ]),
    );
    notes.push(
      "Lançamentos pela data de competência. O caixa usa a data de liquidação e pode incluir lançamentos anteriores.",
    );
  }
  if (kind === "vendas")
    add(
      "Entregas",
      [
        "Data",
        "Comprador",
        "Litros",
        "Preço por litro (R$)",
        "Total (R$)",
        "Responsável",
      ],
      ordered(f.sales.filter(within)).map((s) => [
        dateBR(s.date),
        s.customer,
        s.liters,
        s.price,
        round(s.price * s.liters),
        s.by,
      ]),
    );
  const summary = kind === "custos" ? economics(f, start, end) : null;
  if (summary?.hasData) {
    const t = summary;
    notes.push(
      "Apuração gerencial pelos registros disponíveis. Componentes sem lançamentos ficam fora do cálculo. Investimentos afetam o caixa na liquidação.",
    );
    add(
      "Bens em uso",
      [
        "Bem",
        "Tipo",
        "Entrada em uso",
        "Encerramento",
        "Dias",
        "Base (R$)",
        "Residual (R$)",
        "Vida (meses)",
        "Taxa anual (%)",
        "Depreciação (R$)",
        "Capital (R$)",
      ],
      t.assets.map(({ asset: a, days, depreciation, factor }) => [
        a.name,
        a.kind,
        dateBR(a.date),
        a.retired ? dateBR(a.retired) + " · " + a.reason : "—",
        days,
        a.acquisition,
        a.residual,
        a.months,
        a.rate,
        depreciation,
        factor,
      ]),
    );
    add(
      "Participação no COE",
      ["Grupo", "Custo (R$)", "Participação (%)"],
      t.breakdown.map((g) => [g.name, g.cost, value(g.share)]),
    );
    add(
      "Resumo de custos",
      ["Indicador", "Valor", "Unidade", "Critério"],
      [
        [
          "Receita bruta",
          t.revenue,
          "R$",
          "Receitas do período por competência",
        ],
        [
          "Saídas de estoque",
          round(t.stockCost),
          "R$",
          "Quantidade consumida ou perdida ao custo médio",
        ],
        [
          "Custo operacional efetivo",
          t.expense,
          "R$",
          "Despesas sem compras de estoque, mais as saídas",
        ],
        [
          "Margem bruta",
          round(t.revenue - t.expense),
          "R$",
          "Receita bruta menos custo operacional efetivo",
        ],
        [
          "Depreciação",
          t.depreciation,
          "R$",
          "Valor inicial menos residual, proporcional aos dias em uso na vida útil",
        ],
        [
          "Mão de obra familiar",
          t.family,
          "R$",
          "Custo econômico informado para o trabalho familiar",
        ],
        [
          "Custo operacional total",
          t.cot,
          "R$",
          "COE mais depreciação e mão de obra familiar",
        ],
        ["Margem líquida operacional", t.net, "R$", "Receita bruta menos COT"],
        [
          "Remuneração do capital nos bens",
          t.factor,
          "R$",
          "Capital médio vezes taxa anual e dias em uso sobre 365",
        ],
        [
          "Outros custos econômicos",
          t.other,
          "R$",
          "Custos sem desembolso, exceto mão de obra familiar",
        ],
        [
          "Custo total",
          t.total,
          "R$",
          "COT mais remuneração dos bens e outros custos econômicos",
        ],
        [
          "Resultado econômico",
          t.profit,
          "R$",
          "Receita bruta menos custo total",
        ],
        [
          "Custo total por litro",
          value(t.totalPerLiter),
          "R$/L",
          "Custo total dividido pela produção registrada",
        ],
        [
          "Preço mínimo",
          value(t.minimum),
          "R$/L",
          "Custo total dividido pelos litros comercializáveis, sem outras receitas",
        ],
        [
          "Ponto de equilíbrio",
          value(t.breakEven),
          "L",
          "Custo total dividido pelo preço médio ponderado das entregas, com custos constantes",
        ],
        ["Produção", t.liters, "L", "Litros produzidos, incluindo descarte"],
        [
          "Custo operacional por litro",
          value(t.cost),
          "R$/L",
          "Custo operacional efetivo dividido pelos litros produzidos",
        ],
        [
          "Alimentação por litro",
          value(t.liters && t.feedCost ? t.feedCost / t.liters : null),
          "R$/L",
          "Custo de saídas alimentares dividido pelos litros produzidos",
        ],
        [
          "Investimentos",
          t.investment,
          "R$",
          "Lançados à parte, sem débito integral no custo operacional",
        ],
        ["Custos econômicos", t.economic, "R$", "Lançamentos sem desembolso"],
        [
          "Fluxo de caixa",
          round(t.cash),
          "R$",
          "Recebimentos menos pagamentos, incluindo investimentos pagos",
        ],
      ],
    );
    for (const annual of [false, true]) {
      const history = costHistory(f, start, end, annual);
      if (history.length > 1)
        add(
          annual ? "Evolução anual" : "Evolução mensal",
          [
            "De",
            "Até",
            "Produção (L)",
            "Receita (R$)",
            "COE (R$)",
            "COT (R$)",
            "Total (R$)",
            "Resultado (R$)",
            "Caixa (R$)",
            "Custo total (R$/L)",
          ],
          history.map((t) => [
            dateBR(t.from),
            dateBR(t.until),
            t.liters,
            t.revenue,
            t.coe,
            t.cot,
            t.total,
            t.profit,
            t.cash,
            value(t.unit),
          ]),
        );
    }
  }
  const filters = [
    example ? "Dados de exemplo" : "",
    category && "Categoria atual · " + category,
    animal && "Animal · " + animalName(f, animal),
    center && "Centro de custo · " + center,
  ]
    .filter(Boolean)
    .join(" · ");
  if ((category || animal) && kind !== "rebanho")
    notes.push(
      "Inclui somente registros vinculados aos animais selecionados. Nenhum valor coletivo foi rateado.",
    );
  return {
    title: reports[kind],
    farm: f.name,
    period: dateBR(start) + " a " + dateBR(end),
    filters,
    filename: "AgroLeite-" + kind + "-" + start + "-" + end,
    notes,
    sections,
  };
}
