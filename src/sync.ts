import { ApiError, endpoint, type User } from "./api.ts";
import {
  applyCommand,
  initialize,
  type Access,
  type Invitation,
  mayWrite,
  commandForm,
} from "./commands.ts";
import { emptyFarm, type Data, type Farm } from "./domain.ts";
export type Snapshot = { farm: Farm; access: Access; since: number };
type Manifest = { farms: Access[]; invitations: Invitation[] };
export function mergeFarm(local: Farm | undefined, remote: Snapshot) {
  if (!local || !remote.since) return remote.farm;
  const merged = remote.farm;
  merged.paddockEvents ??= [];
  for (const key of Object.keys(merged) as (keyof Farm)[]) {
    const records = merged[key];
    const prior = local[key];
    if (!Array.isArray(records) || !Array.isArray(prior)) continue;
    const map = new Map<string, { id: string }>();
    for (const row of prior) map.set(row.id, row);
    for (const row of records) {
      const old = map.get(row.id);
      if (key === "animals" && old && "photo" in old && !("photo" in row))
        map.set(row.id, { ...row, photo: old.photo } as typeof row);
      else if (
        (key === "finance" || key === "sales") &&
        old &&
        "receipt" in old &&
        !("receipt" in row)
      )
        map.set(row.id, {
          ...row,
          receipt: old.receipt,
          receiptName: (old as { receiptName?: string }).receiptName,
        } as typeof row);
      else map.set(row.id, row);
    }
    (merged[key] as unknown[]) = [...map.values()];
  }
  return merged;
}
function normalize(data: Data) {
  const named = data.farms.filter((f) => f.name);
  if (named.length) data.farms = named;
  if (!data.farms.length) data.farms.push(emptyFarm());
  if (!data.farms.some((f) => f.id === data.active))
    data.active = data.farms[0].id;
}
export async function synchronize(
  source: Data,
  send: typeof endpoint = endpoint,
) {
  const data = structuredClone(source);
  const cloud = initialize(data);
  const index = await send<Manifest>("fazendas");
  const remote = new Map(index.farms.map((f) => [f.id, f]));
  let changed =
    JSON.stringify(index.invitations) !== JSON.stringify(cloud.invitations);
  cloud.invitations = index.invitations;
  for (const [id, access] of Object.entries(cloud.access)) {
    const a = remote.get(id);
    if (
      a?.role === access.role ||
      (!a && cloud.pending.some((c) => c.farmId === id && c.kind === "fazenda"))
    )
      continue;
    // Revogação ou mudança de perfil invalida a cópia inteira, inclusive campos financeiros.
    const detached = cloud.pending.filter((c) => c.farmId === id);
    if (detached.length) (cloud.detached ??= []).push(...detached);
    cloud.pending = cloud.pending.filter((c) => c.farmId !== id);
    data.farms = data.farms.filter((f) => f.id !== id);
    delete cloud.access[id];
    if (cloud.reloadFrom) delete cloud.reloadFrom[id];
    delete cloud.conflicts[id];
    changed = true;
  }
  const touched = new Set<string>();
  const creating = new Set(
    cloud.pending.filter((c) => c.kind === "fazenda").map((c) => c.farmId),
  );
  // Cada titular tem uma única organização. Ignorar assinaturas das fazendas de terceiros.
  let owner = index.farms.find((a) => a.role === "owner");
  const paused = new Set<string>();
  function pause(id: string, access: Access | undefined) {
    if (!access?.readonly) return false;
    const local = cloud.access[id];
    if (local && (local.readonly !== true || local.plan !== access.plan)) {
      local.readonly = true;
      local.plan = access.plan;
      changed = true;
    }
    paused.add(id);
    return true;
  }
  for (const c of [...cloud.pending]) {
    if (cloud.conflicts[c.farmId] || paused.has(c.farmId)) continue;
    if (
      pause(
        c.farmId,
        remote.get(c.farmId) ?? (creating.has(c.farmId) ? owner : undefined),
      )
    )
      continue;
    try {
      const result = await send<{ key: string; version: number }>(
        "sincronizar",
        c,
      );
      if (result.key !== c.key || result.version !== c.base + 1)
        throw Error("O servidor não confirmou a versão do lançamento.");
      cloud.pending = cloud.pending.filter((p) => p.key !== c.key);
      (cloud.reloadFrom ??= {})[c.farmId] ??= cloud.access[c.farmId].version;
      cloud.access[c.farmId].version = result.version;
      touched.add(c.farmId);
      changed = true;
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        ![403, 409, 422, 413].includes(error.status) ||
        error.message.includes("outra aba")
      )
        throw error;
      if (error.status === 403) {
        // A assinatura pode vencer entre o manifesto e a gravação.
        const latest = await send<Manifest>("fazendas");
        owner = latest.farms.find((a) => a.role === "owner");
        const access = latest.farms.find((a) => a.id === c.farmId);
        if (
          access?.role === cloud.access[c.farmId]?.role &&
          pause(c.farmId, access)
        )
          continue;
        if (!access && creating.has(c.farmId) && pause(c.farmId, owner))
          continue;
      }
      cloud.conflicts[c.farmId] = error.message;
      changed = true;
    }
  }
  for (const id of new Set([...remote.keys(), ...touched])) {
    if (paused.has(id)) continue;
    const old = cloud.access[id];
    const head = remote.get(id);
    if (cloud.pending.some((c) => c.farmId === id)) {
      if (old && head && old.readonly !== head.readonly) {
        old.readonly = head.readonly;
        changed = true;
      }
      continue;
    }
    const i = data.farms.findIndex((f) => f.id === id);
    if (
      old &&
      head &&
      head.version === old.version &&
      i >= 0 &&
      cloud.reloadFrom?.[id] === undefined
    ) {
      if (old.readonly !== head.readonly || old.plan !== head.plan) {
        cloud.access[id] = head;
        changed = true;
      }
      continue;
    }
    const since = old && i >= 0 ? (cloud.reloadFrom?.[id] ?? old.version) : 0;
    const snapshot = await send<Snapshot>("fazendas/" + id + "?desde=" + since);
    if (
      snapshot.access.id !== id ||
      snapshot.farm.id !== id ||
      snapshot.since !== since ||
      snapshot.access.role !== (head?.role || old?.role)
    )
      throw Error("O acesso mudou. Sincronize novamente.");
    const farm = mergeFarm(data.farms[i], snapshot);
    if (i === -1) data.farms.push(farm);
    else data.farms[i] = farm;
    cloud.access[id] = snapshot.access;
    if (cloud.reloadFrom) delete cloud.reloadFrom[id];
    delete cloud.conflicts[id];
    changed = true;
  }
  normalize(data);
  if (changed || !cloud.lastSync) cloud.lastSync = new Date().toISOString();
  return changed || !source.cloud?.lastSync ? data : source;
}
export function resolveConflict(
  source: Data,
  farmId: string,
  snapshot: Snapshot | null,
  reapply: boolean,
  actor: string,
) {
  const data = structuredClone(source);
  const cloud = initialize(data);
  if (!cloud.conflicts[farmId]) throw Error("Essa pendência já foi resolvida.");
  const list = cloud.pending.filter((c) => c.farmId === farmId);
  const first = list[0];
  if (
    !first ||
    (snapshot &&
      (snapshot.farm.id !== farmId ||
        snapshot.access.id !== farmId ||
        snapshot.since !== 0)) ||
    (!snapshot && first.kind !== "fazenda")
  )
    throw Error("Atualize a versão da fazenda e tente novamente.");
  const farm = structuredClone(
    snapshot?.farm || { ...emptyFarm(), id: farmId },
  );
  if (reapply) {
    for (const [i, c] of list.entries()) {
      if (
        c.kind !== "fazenda" &&
        !mayWrite(
          snapshot?.access || cloud.access[farmId],
          c.kind,
          commandForm(c),
        )
      )
        throw Error("O perfil atual não permite esse lançamento.");
      c.base = (snapshot?.access.version || 0) + i;
      applyCommand(farm, data, c, actor);
    }
  } else {
    (cloud.detached ??= []).push(...list);
    cloud.pending = cloud.pending.filter((c) => c.farmId !== farmId);
  }
  const index = data.farms.findIndex((f) => f.id === farmId);
  if (index === -1)
    throw Error("Essa fazenda não está mais disponível neste dispositivo.");
  if (snapshot) cloud.access[farmId] = snapshot.access;
  if (farm.name) data.farms[index] = farm;
  else {
    data.farms.splice(index, 1);
    delete cloud.access[farmId];
  }
  delete cloud.conflicts[farmId];
  normalize(data);
  return data;
}
const offlineKey = "agroleite-offline";
export function offlineUser(): User | null {
  try {
    const cached = JSON.parse(
      sessionStorage.getItem(offlineKey) ||
        localStorage.getItem(offlineKey) ||
        "null",
    );
    return cached?.id === localStorage.getItem("agroleite-sessao") &&
      cached?.expira_em * 1000 > Date.now()
      ? cached
      : null;
  } catch {
    return null;
  }
}
export function rememberUser(
  user: User,
  persist = !!localStorage.getItem(offlineKey),
) {
  sessionStorage.setItem(offlineKey, JSON.stringify(user));
  if (persist) localStorage.setItem(offlineKey, JSON.stringify(user));
  else localStorage.removeItem(offlineKey);
}
export const actorName = (user: User) => user.nome || user.email.split("@")[0];
