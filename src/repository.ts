import { openDB } from "idb";
import { type Data, migrate, newData } from "./domain.ts";
const database = () =>
  openDB("agroleite-gestao", 1, {
    upgrade(db) {
      db.createObjectStore("contas");
    },
  });

export async function loadData(scope = "local"): Promise<Data> {
  const db = await database();
  try {
    const current = await db.get("contas", scope);
    if (current) {
      if (current.version !== 3)
        throw Error("Os dados exigem uma versão mais nova.");
      for (const farm of current.farms) {
        farm.assets ??= [];
        farm.paddockEvents ??= [];
      }
      return current;
    }
    const initial =
      scope === "local"
        ? migrate(localStorage.getItem("agroleite-store"))
        : newData();
    await db.add("contas", initial, scope);
    return initial;
  } finally {
    db.close();
  }
}
export async function storeData(next: Data, scope = "local") {
  const db = await database();
  try {
    const tx = db.transaction("contas", "readwrite");
    const row = await tx.store.get(scope);
    if (row?.revision !== next.revision)
      throw Error(
        "Os dados mudaram em outra aba. Recarregue a página antes de lançar de novo.",
      );
    next.revision++;
    await tx.store.put(next, scope);
    await tx.done;
  } finally {
    db.close();
  }
}
export function download(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function backup(data: Data) {
  download(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    "agroleite-dados.json",
  );
}
export function csv(rows: (string | number)[][], file: string) {
  const text = rows
    .map((row) =>
      row
        .map((value) => {
          let s =
            typeof value === "number" ? String(value).replace(".", ",") : value;
          if (typeof value === "string" && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(";"),
    )
    .join("\r\n");
  download(
    new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }),
    file + ".csv",
  );
}
