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
  dateTime,
  animalName,
} from "./domain.ts";
export type Modal = {
  kind: string;
  animal?: string;
  item?: string;
  tab?: string;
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
export function alerts(f: Farm, clock = nowLocal(), money = true) {
  const health = f.health
    .filter((h) => h.first <= clock && h.until > clock)
    .map((h) => ({
      id: h.id,
      title:
        (h.animal ? animalName(f, h.animal) : h.legacyName) + " em carência",
      description: "Leite bloqueado até " + dateTime(h.until),
      page: "sanidade",
      animal: h.animal,
    }));
  const stock = f.stock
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
    }));
  const due = (money ? f.finance : [])
    .filter(
      (e) => !e.paid && e.due && e.due <= day() && e.type !== "Custo econômico",
    )
    .map((e) => ({
      id: e.id,
      title: e.description,
      description:
        e.type === "Receita" ? "Valor a receber" : "Pagamento pendente",
      page: "financeiro",
      animal: "",
    }));
  const tasks = f.tasks
    .filter((t) => !t.done && t.date < day())
    .map((t) => ({
      id: t.id,
      title: t.title,
      description: "Tarefa atrasada",
      page: "agenda",
      animal: "",
    }));
  const usage = f.milk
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
    }));
  const short = shortage(f);
  const sales = short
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
        },
      ]
    : [];
  const expiry = f.stock
    .filter(
      (i) => i.expires && i.expires <= day() && balance(f, i.id).quantity > 0,
    )
    .map((i) => ({
      id: "expires-" + i.id,
      title: i.name + " · validade",
      description: "Vencimento em " + dateBR(i.expires),
      page: "nutricao",
      animal: "",
    }));
  return [...sales, ...usage, ...health, ...stock, ...expiry, ...due, ...tasks];
}
