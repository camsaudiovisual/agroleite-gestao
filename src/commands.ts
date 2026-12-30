import { submitEntry, titles } from "./actions.ts";
import { day, emptyFarm, id, type Data, type Farm } from "./domain.ts";
import type { Modal } from "./context.ts";

export const roleNames = {
  owner: "Proprietário",
  admin: "Administrador",
  manager: "Gerente",
  employee: "Funcionário",
  consultant: "Consultor",
};
export type Role = keyof typeof roleNames;
export type Access = {
  id: string;
  role: Role;
  version: number;
  readonly: boolean;
  plan: string;
  name: string;
};
export type Command = {
  key: string;
  farmId: string;
  base: number;
  kind: string;
  item?: string;
  animal?: string;
  fields: [string, string][];
};
export type Cloud = {
  access: Record<string, Access>;
  pending: Command[];
  privateIds: string[];
  conflicts: Record<string, string>;
  invitations: Invitation[];
  lastSync?: string;
  detached?: Command[];
  reloadFrom?: Record<string, number>;
};
export type Invitation = {
  id: string;
  name: string;
  role: Role;
  expires: number;
};
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const financialAccess = (role: Role) =>
  ["owner", "admin", "manager"].includes(role);
export const canManage = (role: Role) => role === "owner" || role === "admin";
export function mayWrite(
  access: Access | undefined,
  kind: string,
  form: FormData,
) {
  if (!access || access.readonly || access.role === "consultant") return false;
  if (kind === "editar") return canManage(access.role);
  if (access.role === "employee")
    return (
      [
        "tarefa",
        "concluir",
        "leite",
        "tratamento",
        "evento",
        "pesagem",
        "piqueteManejo",
      ].includes(kind) ||
      (kind === "movimento" &&
        ["Consumo", "Perda"].includes(String(form.get("kind"))))
    );
  return financialAccess(access.role);
}
export function initialize(data: Data) {
  data.cloud ??= {
    access: {},
    pending: [],
    conflicts: {},
    invitations: [],
    privateIds: data.farms.filter((f) => !!f.name).map((f) => f.id),
  };
  return data.cloud;
}
export function parseCommand(input: Record<string, unknown>): Command {
  const c = input as Command;
  const invalid = () => {
    throw Error("Confira os campos do lançamento e atualize o aplicativo.");
  };
  if (
    typeof c.key !== "string" ||
    !uuid.test(c.key) ||
    typeof c.farmId !== "string" ||
    !uuid.test(c.farmId) ||
    !Number.isSafeInteger(c.base) ||
    c.base < 0 ||
    typeof c.kind !== "string" ||
    !Object.hasOwn(titles, c.kind) ||
    c.kind === "perfil" ||
    (c.kind === "fazenda") !== (c.base === 0) ||
    !Array.isArray(c.fields) ||
    c.fields.length > 5000
  )
    invalid();
  for (const value of [c.item, c.animal])
    if (value !== undefined && (typeof value !== "string" || value.length > 70))
      invalid();
  const seen = new Set<string>();
  for (const pair of c.fields) {
    if (!Array.isArray(pair) || pair.length !== 2) invalid();
    const [k, v] = pair;
    if (
      typeof k !== "string" ||
      !/^[a-zA-Z][a-zA-Z0-9._-]{0,95}$/.test(k) ||
      typeof v !== "string" ||
      v.includes("\0") ||
      (k !== "batch" && seen.has(k))
    )
      invalid();
    seen.add(k);
    if (k === "photo") {
      if (
        !["animal", "cadastro"].includes(c.kind) ||
        v.length > 500000 ||
        !/^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v)
      )
        invalid();
    } else if (k === "receipt") {
      if (
        !["dinheiro", "venda", "movimento", "quitar", "anexo"].includes(
          c.kind,
        ) ||
        v.length > 480000 ||
        !/^data:(?:image\/(?:webp|jpeg|png)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/.test(
          v,
        )
      )
        invalid();
    } else if (v.length > (k === "notes" ? 1600 : 280)) invalid();
  }
  if (!seen.has("date")) invalid();
  return {
    key: c.key,
    farmId: c.farmId,
    base: c.base,
    kind: c.kind,
    item: c.item,
    animal: c.animal,
    fields: c.fields,
  };
}
export function commandForm(c: Command) {
  const form = new FormData();
  for (const [key, value] of c.fields) form.append(key, value);
  return form;
}
export function applyCommand(
  f: Farm,
  data: Data,
  command: Command,
  actor: string,
  at = new Date().toISOString(),
) {
  const form = commandForm(command);
  if (f.id !== command.farmId || !!f.name === (command.kind === "fazenda"))
    throw Error("Confira a propriedade selecionada.");
  if (!actor) throw Error("Identifique o responsável pela alteração.");
  form.set("by", actor);
  submitEntry(f, data, command, form, { ...command, at });
  f.audit.push({ id: command.key, at, by: actor, text: titles[command.kind] });
}
export function saveEntry(
  farm: Farm,
  data: Data,
  modal: Modal,
  form: FormData,
  actor?: string,
) {
  const cloud = data.cloud;
  if (
    !cloud ||
    modal.kind === "perfil" ||
    (modal.kind !== "fazenda" && cloud.privateIds.includes(farm.id))
  ) {
    submitEntry(farm, data, modal, form);
    const f = data.farms.find((x) => x.id === data.active)!;
    f.audit.push({
      id: id(),
      at: new Date().toISOString(),
      by: data.owner || "Dispositivo local",
      text: titles[modal.kind],
    });
    return;
  }
  const fresh = modal.kind === "fazenda";
  const target = fresh && farm.name ? emptyFarm() : farm;
  const access = cloud.access[target.id];
  if (!fresh && !mayWrite(access, modal.kind, form))
    throw Error("Seu acesso a esta fazenda não permite essa alteração.");
  if (cloud.conflicts[target.id])
    throw Error(
      "Abra a sincronização e resolva a pendência antes de lançar novos dados.",
    );
  if (!form.get("date")) form.set("date", day());
  const fields = [...form.entries()].filter(
    (e): e is [string, string] => typeof e[1] === "string" && e[0] !== "by",
  );
  const base =
    (access?.version || 0) +
    cloud.pending.filter((c) => c.farmId === target.id).length;
  const c = parseCommand({
    key: id(),
    farmId: target.id,
    base,
    kind: modal.kind,
    item: modal.item,
    animal: modal.animal,
    fields,
  });
  if (fresh && target !== farm) data.farms.push(target);
  data.active = target.id;
  applyCommand(target, data, c, actor || data.owner);
  if (fresh)
    cloud.access[target.id] = {
      id: target.id,
      role: "owner",
      plan: "",
      version: 0,
      readonly: false,
      name: target.name,
    };
  cloud.pending.push(c);
  return c;
}
