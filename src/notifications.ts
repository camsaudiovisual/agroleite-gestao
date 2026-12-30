import { dateBR, day, offsetDay, type Farm } from "./domain.ts";
import { reproductionSummary } from "./reproduction.ts";
import { download } from "./repository.ts";

export type AlertCategory =
  | "sanidade"
  | "reproducao"
  | "financeiro"
  | "estoque"
  | "agenda";

export type AppAlert = {
  id: string;
  title: string;
  description: string;
  page: string;
  animal: string;
  category: AlertCategory;
};

export type NotifyPrefs = {
  enabled: boolean;
  sanidade: boolean;
  reproducao: boolean;
  financeiro: boolean;
  estoque: boolean;
};

const PREFS_KEY = "agroleite-notificacoes";
const SENT_KEY = "agroleite-notificados";

export const defaultNotifyPrefs: NotifyPrefs = {
  enabled: false,
  sanidade: true,
  reproducao: true,
  financeiro: true,
  estoque: true,
};

export function loadNotifyPrefs(): NotifyPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...defaultNotifyPrefs };
    const parsed = JSON.parse(raw);
    return {
      enabled: !!parsed.enabled,
      sanidade: parsed.sanidade !== false,
      reproducao: parsed.reproducao !== false,
      financeiro: parsed.financeiro !== false,
      estoque: parsed.estoque !== false,
    };
  } catch {
    return { ...defaultNotifyPrefs };
  }
}

export function saveNotifyPrefs(prefs: NotifyPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* Armazenamento indisponível. */
  }
}

export function notificationSupport() {
  const supported = typeof window !== "undefined" && "Notification" in window;
  const permission: NotificationPermission | "unsupported" = supported
    ? Notification.permission
    : "unsupported";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const standalone =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
  return {
    supported,
    permission,
    needsIosInstall: isIos && !standalone,
  };
}

export async function deliverNotification(
  title: string,
  body: string,
  page = "inicio",
  tag = "agroleite-aviso",
) {
  if (typeof window === "undefined" || !("Notification" in window))
    throw Error("Este navegador não oferece notificações no aparelho.");
  if (Notification.permission !== "granted")
    throw Error("Ative a permissão de notificações no navegador.");
  const options: NotificationOptions = {
    body,
    icon: "/icone-192.png",
    badge: "/favicon-48.png",
    tag,
    data: { page },
  };
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      /* Usa notificação direta como alternativa. */
    }
  }
  const n = new Notification(title, options);
  n.onclick = () => {
    window.focus();
    location.hash = page;
    n.close();
  };
}

export async function requestNotificationAccess(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window))
    throw Error("Este navegador não oferece notificações no aparelho.");
  const result = await Notification.requestPermission();
  const prefs = loadNotifyPrefs();
  saveNotifyPrefs({ ...prefs, enabled: result === "granted" });
  return result;
}

function categoryAllowed(cat: AlertCategory, prefs: NotifyPrefs) {
  if (cat === "agenda") return prefs.sanidade || prefs.reproducao;
  return prefs[cat];
}

export async function syncDeviceNotifications(
  list: AppAlert[],
  prefs = loadNotifyPrefs(),
  today = day(),
) {
  if (
    !prefs.enabled ||
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  )
    return 0;

  const eligible = list.filter((a) => categoryAllowed(a.category, prefs));
  if (!eligible.length) return 0;

  let sent: Record<string, string> = {};
  try {
    sent = JSON.parse(localStorage.getItem(SENT_KEY) || "{}");
  } catch {
    sent = {};
  }
  // Remove chaves de dias anteriores
  for (const k of Object.keys(sent)) if (sent[k] !== today) delete sent[k];

  const fresh = eligible.filter((a) => sent[a.id] !== today);
  if (!fresh.length) return 0;

  if (fresh.length > 3) {
    await deliverNotification(
      `AgroLeite · ${fresh.length} alertas hoje`,
      fresh
        .slice(0, 3)
        .map((a) => a.title)
        .join(" • "),
      fresh[0].page,
      "agroleite-resumo-" + today,
    );
  } else {
    for (const item of fresh) {
      await deliverNotification(
        item.title,
        item.description,
        item.page,
        "agroleite-" + item.id,
      );
    }
  }
  for (const item of fresh) sent[item.id] = today;
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {
    /* Ignora limite de armazenamento. */
  }
  return fresh.length;
}

const icsEscape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

const icsDate = (iso: string) => iso.slice(0, 10).replaceAll("-", "");

export function buildCalendarIcs(
  f: Farm,
  money: boolean,
  today = day(),
): string {
  const limit = offsetDay(today, 90);
  const events: { uid: string; date: string; summary: string; desc: string }[] =
    [];
  const repro = reproductionSummary(f, today);

  for (const c of repro.calvings) {
    if (c.expected >= today && c.expected <= limit) {
      events.push({
        uid: `parto-${c.animal}-${c.expected}@agroleite`,
        date: c.expected,
        summary: `Parto previsto · ${c.name}`,
        desc: `${c.confirmed ? "Gestação confirmada" : "Estimativa por cobertura"} na fazenda ${f.name || "AgroLeite"}.`,
      });
    }
    if (c.needsDryOff && c.dryOff >= today && c.dryOff <= limit) {
      events.push({
        uid: `secagem-${c.animal}-${c.dryOff}@agroleite`,
        date: c.dryOff,
        summary: `Secagem prevista · ${c.name}`,
        desc: `Secar 60 dias antes do parto previsto (${dateBR(c.expected)}).`,
      });
    }
  }
  for (const d of repro.diagnoses) {
    events.push({
      uid: `diag-${d.animal}-${today}@agroleite`,
      date: today,
      summary: `Diagnóstico de gestação · ${d.name}`,
      desc: `Cobertura em ${dateBR(d.serviceDate)} (${d.daysSince} dias).`,
    });
  }
  for (const t of f.tasks) {
    if (!t.done && t.date >= today && t.date <= limit) {
      events.push({
        uid: `tarefa-${t.id}@agroleite`,
        date: t.date,
        summary: t.title,
        desc: `Agenda da fazenda ${f.name || "AgroLeite"}.`,
      });
    }
  }
  if (money) {
    for (const e of f.finance) {
      if (
        !e.paid &&
        e.type !== "Custo econômico" &&
        e.due &&
        e.due >= today &&
        e.due <= limit
      ) {
        events.push({
          uid: `conta-${e.id}@agroleite`,
          date: e.due,
          summary: `${e.type === "Receita" ? "Receber" : "Pagar"} · ${e.description}`,
          desc: `Valor R$ ${e.amount.toFixed(2).replace(".", ",")} · vencimento em ${dateBR(e.due)}.`,
        });
      }
    }
  }

  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AgroLeite Gestao//Lembretes//PT-BR",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:" + icsEscape("AgroLeite · " + (f.name || "Fazenda")),
  ];
  for (const ev of events) {
    const start = icsDate(ev.date);
    const end = icsDate(offsetDay(ev.date, 1));
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + ev.uid,
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + start,
      "DTEND;VALUE=DATE:" + end,
      "SUMMARY:" + icsEscape(ev.summary),
      "DESCRIPTION:" + icsEscape(ev.desc),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT12H",
      "DESCRIPTION:" + icsEscape(ev.summary),
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function downloadCalendarIcs(f: Farm, money: boolean) {
  const ics = buildCalendarIcs(f, money);
  download(
    new Blob([ics], { type: "text/calendar;charset=utf-8" }),
    "agroleite-lembretes.ics",
  );
}
