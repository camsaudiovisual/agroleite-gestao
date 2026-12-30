import { createContext, useContext } from "react";
import {
  type Data,
  type Farm,
  balance,
  dateBR,
  shortage,
  milkAllocation,
  vol,
  nowLocal,
  day,
  offsetDay,
  dateTime,
  animalName,
} from "./domain.ts";
import { reproductionSummary } from "./reproduction.ts";
import { forageSummary, pastureSummary } from "./pasture.ts";
import type { AppAlert } from "./notifications.ts";
export type Modal = {
  kind: string;
  animal?: string;
  item?: string;
  tab?: string;
  tag?: string;
  targetType?: "entry" | "delivery";
};
export type AppState = {
  data: Data;
  f: Farm;
  example: boolean;
  setExample: (v: boolean) => void;
  edit: (
    what: string,
    change: (farm: Farm, data: Data) => void,
  ) => Promise<void>;
  open: (kind: string, opts?: Omit<Modal, "kind">) => void;
  close: () => void;
  notice: (message: string) => void;
  clock: string;
  canWrite: (kind: string) => boolean;
  money: boolean;
  actor?: string;
  sync: () => Promise<void>;
};
export const Context = createContext<AppState | null>(null);
export const useFarm = () => useContext(Context)!;
export function alerts(
  f: Farm,
  clock = nowLocal(),
  money = true,
): AppAlert[] {
  const today = day();
  const health: AppAlert[] = f.health
    .filter((h) => h.first <= clock && h.until > clock)
    .map((h) => ({
      id: h.id,
      title:
        (h.animal ? animalName(f, h.animal) : h.legacyName) + " em carência",
      description: "Leite bloqueado até " + dateTime(h.until),
      page: "sanidade",
      animal: h.animal,
      category: "sanidade",
    }));
  const stock: AppAlert[] = f.stock
    .filter((i) => i.minimum > 0 && balance(f, i.id).quantity <= i.minimum)
    .map((i) => ({
      id: i.id,
      title: "Estoque baixo · " + i.name,
      description:
        "Restam " +
        balance(f, i.id).quantity.toLocaleString("pt-BR") +
        " " +
        i.unit,
      page: "nutricao",
      animal: "",
      category: "estoque",
    }));
  const forage: AppAlert[] = forageSummary(f, today)
    .filter((r) => r.status === "critico")
    .map((r) => ({
      id: "forage-" + r.item.id,
      title: "Autonomia baixa · " + r.item.name,
      description:
        (r.autonomyDays ?? 0).toLocaleString("pt-BR") +
        " dias de estoque (" +
        r.basis.toLowerCase() +
        ")",
      page: "nutricao",
      animal: "",
      category: "estoque",
    }));
  const pasture: AppAlert[] = pastureSummary(f, today)
    .items.filter((p) => p.state === "ocupado" && p.occupiedDays > 7)
    .map((p) => ({
      id: "paddock-" + p.paddock.id,
      title: "Rotação de pastagem · " + p.paddock.name,
      description:
        p.occupiedDays +
        " dias de ocupação" +
        (p.lot ? " (" + p.lot + ")" : "") +
        ". Avalie troca de piquete.",
      page: "fazendas",
      animal: "",
      category: "estoque",
    }));
  const dueLimit = offsetDay(today, 3);
  const due: AppAlert[] = (money ? f.finance : [])
    .filter(
      (e) =>
        !e.paid &&
        e.due &&
        e.due <= dueLimit &&
        e.type !== "Custo econômico",
    )
    .map((e) => ({
      id: e.id,
      title: e.description,
      description:
        e.due < today
          ? (e.type === "Receita" ? "Recebimento atrasado" : "Conta vencida") +
            " desde " +
            dateBR(e.due)
          : e.due === today
            ? e.type === "Receita"
              ? "Valor a receber hoje"
              : "Pagamento pendente hoje"
            : "Vence em " + dateBR(e.due),
      page: "financeiro",
      animal: "",
      category: "financeiro",
    }));
  const tasks: AppAlert[] = f.tasks
    .filter(
      (t) =>
        !t.done &&
        (t.date < today ||
          (t.date <= dueLimit &&
            /vacin|retorno|tratamento|verm[ií]fugo/i.test(t.title))),
    )
    .map((t) => ({
      id: t.id,
      title: t.title,
      description:
        t.date < today
          ? "Tarefa atrasada (" + dateBR(t.date) + ")"
          : t.date === today
            ? "Agendada para hoje"
            : "Agendada para " + dateBR(t.date),
      page: "agenda",
      animal: t.animal || "",
      category: /vacin|retorno|tratamento|verm[ií]fugo/i.test(t.title)
        ? "sanidade"
        : "agenda",
    }));
  const usage: AppAlert[] = f.milk
    .filter((m) => m.internal > 0 && milkAllocation(f, m).review)
    .map((m) => ({
      id: "revisar-uso-" + m.id,
      title: "Revisar uso interno de leite",
      description:
        animalName(f, m.animal) +
        " · " +
        vol(m.internal) +
        " durante carência em " +
        dateTime(m.date) +
        ". Avise o responsável.",
      page: "ordenha",
      animal: m.animal,
      category: "sanidade",
    }));
  const short = shortage(f);
  const sales: AppAlert[] = short
    ? [
        {
          id: "shortage",
          title: "Revisar entregas de leite",
          description:
            "O volume entregue em " +
            dateBR(short) +
            " excede o leite liberado. Confira os tratamentos e avise o responsável.",
          page: "vendas",
          animal: "",
          category: "sanidade",
        },
      ]
    : [];
  const expiry: AppAlert[] = f.stock
    .filter(
      (i) => i.expires && i.expires <= today && balance(f, i.id).quantity > 0,
    )
    .map((i) => ({
      id: "expires-" + i.id,
      title: i.name + " · validade",
      description: "Vencimento em " + dateBR(i.expires),
      page: "nutricao",
      animal: "",
      category: "estoque",
    }));
  const repro = reproductionSummary(f, today);
  const calvings: AppAlert[] = repro.calvings
    .filter((c) => c.expected <= offsetDay(today, 15))
    .map((c) => ({
      id: "parto-" + c.animal,
      title: "Parto previsto · " + c.name,
      description:
        (c.confirmed ? "Gestação confirmada" : "Estimativa por cobertura") +
        " para " +
        dateBR(c.expected),
      page: "reproducao",
      animal: c.animal,
      category: "reproducao",
    }));
  const dryOffs: AppAlert[] = repro.dryOffs
    .filter((c) => c.dryOff <= offsetDay(today, 7))
    .map((c) => ({
      id: "secagem-" + c.animal,
      title: "Secagem prevista · " + c.name,
      description: "Secar em " + dateBR(c.dryOff) + " (60 dias antes do parto)",
      page: "reproducao",
      animal: c.animal,
      category: "reproducao",
    }));
  const diagnoses: AppAlert[] = repro.diagnoses.map((d) => ({
    id: "diag-" + d.animal,
    title: "Diagnóstico de gestação · " + d.name,
    description:
      d.daysSince + " dias desde a cobertura em " + dateBR(d.serviceDate),
    page: "reproducao",
    animal: d.animal,
    category: "reproducao",
  }));
  return [
    ...sales,
    ...usage,
    ...health,
    ...calvings,
    ...dryOffs,
    ...diagnoses,
    ...forage,
    ...stock,
    ...expiry,
    ...pasture,
    ...due,
    ...tasks,
  ];
}
