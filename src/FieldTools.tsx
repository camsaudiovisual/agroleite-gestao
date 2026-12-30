import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarPlus,
  Camera,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Paperclip,
  Printer,
  QrCode,
  Search,
} from "lucide-react";
import { animalName, dateBR, normalized } from "./domain.ts";
import { alerts, useFarm, type Modal } from "./context.ts";
import { Btn, Sheet } from "./ui.tsx";
import {
  animalQrPayload,
  parseScannedAnimalCode,
  qrSvgDataUrl,
  qrSvgMarkup,
} from "./qrcode.ts";
import {
  deliverNotification,
  downloadCalendarIcs,
  loadNotifyPrefs,
  notificationSupport,
  requestNotificationAccess,
  saveNotifyPrefs,
  type NotifyPrefs,
} from "./notifications.ts";
import { download } from "./repository.ts";

export function ReceiptSheet({ modal }: { modal: Modal }) {
  const { f, open, canWrite } = useFarm();
  const isDelivery = modal.targetType === "delivery";
  const sale = isDelivery
    ? f.sales.find((s) => s.id === modal.item)
    : undefined;
  const entry = !isDelivery
    ? f.finance.find((e) => e.id === modal.item)
    : undefined;
  const linkedSale =
    entry && entry.ref.startsWith("venda:")
      ? f.sales.find((s) => s.id === entry.ref.slice(6))
      : undefined;
  const receipt = sale?.receipt || entry?.receipt || linkedSale?.receipt || "";
  const receiptName =
    sale?.receiptName ||
    entry?.receiptName ||
    linkedSale?.receiptName ||
    "Comprovante";
  const subtitle = sale
    ? `${sale.customer} · ${dateBR(sale.date)}`
    : entry
      ? `${entry.description} · ${dateBR(entry.date)}`
      : "";
  const isPdf = receipt.startsWith("data:application/pdf");
  const replaceTarget: { item?: string; targetType: "entry" | "delivery" } =
    linkedSale && !entry?.receipt
      ? { item: linkedSale.id, targetType: "delivery" }
      : { item: modal.item, targetType: isDelivery ? "delivery" : "entry" };

  function saveFile() {
    if (!receipt) return;
    const ext = isPdf ? ".pdf" : receipt.includes("image/png") ? ".png" : ".jpg";
    const safeName = receiptName.includes(".") ? receiptName : receiptName + ext;
    fetch(receipt)
      .then((r) => r.blob())
      .then((blob) => download(blob, safeName));
  }

  function openPdf() {
    if (!receipt) return;
    fetch(receipt)
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener");
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      });
  }

  return (
    <Sheet title="Comprovante">
      {subtitle && <p className="hint">{subtitle}</p>}
      {receipt ? (
        isPdf ? (
          <div className="receipt-pdf">
            <div className="receipt-pdf-head">
              <FileText size={28} />
              <div>
                <strong>{receiptName}</strong>
                <small>Documento PDF anexado ao registro.</small>
              </div>
            </div>
            <iframe
              className="receipt-frame"
              src={receipt}
              title={receiptName}
            />
          </div>
        ) : (
          <img
            className="receipt-media"
            src={receipt}
            alt={"Comprovante: " + receiptName}
          />
        )
      ) : (
        <p className="empty">Nenhum comprovante anexado a este lançamento.</p>
      )}
      <div className="actions" style={{ marginTop: 18 }}>
        {receipt && isPdf && (
          <Btn className="primary" onClick={openPdf}>
            <ExternalLink size={18} />
            Abrir PDF
          </Btn>
        )}
        {receipt && (
          <Btn className={isPdf ? "" : "primary"} onClick={saveFile}>
            <Download size={18} />
            Baixar comprovante
          </Btn>
        )}
        {canWrite("anexo") && (
          <Btn onClick={() => open("anexo", replaceTarget)}>
            <Paperclip size={18} />
            {receipt ? "Substituir" : "Anexar comprovante"}
          </Btn>
        )}
      </div>
    </Sheet>
  );
}

type BarcodeDetectorLike = {
  detect(source: ImageBitmapSource): Promise<{ rawValue?: string }[]>;
};

export function QrScannerSheet() {
  const { f, open, canWrite, notice } = useFarm();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraState, setCameraState] = useState<
    "starting" | "active" | "error"
  >("starting");
  const [cameraError, setCameraError] = useState("");
  const [manual, setManual] = useState("");
  const [notFoundTag, setNotFoundTag] = useState("");

  function handleCode(raw: string) {
    const tag = parseScannedAnimalCode(raw);
    if (!tag) return;
    const target = normalized(tag);
    const match = f.animals.find(
      (a) =>
        normalized(a.tag) === target ||
        normalized(a.id) === target ||
        (a.name && normalized(a.name) === target),
    );
    if (match) {
      notice("Animal localizado: " + animalName(f, match.id));
      open("ficha", { animal: match.id });
    } else {
      setNotFoundTag(tag);
      setManual(tag);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState("error");
        setCameraError(
          "Câmera indisponível neste navegador. Use o campo abaixo para digitar ou usar leitor USB.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCameraState("active");

        const win = window as unknown as {
          BarcodeDetector?: new (opts: {
            formats: string[];
          }) => BarcodeDetectorLike;
        };
        const detector = win.BarcodeDetector
          ? new win.BarcodeDetector({
              formats: [
                "qr_code",
                "code_128",
                "code_39",
                "ean_13",
                "ean_8",
                "codabar",
                "itf",
              ],
            })
          : null;
        const jsQrMod = detector ? null : await import("jsqr");
        const jsQR = jsQrMod?.default;

        const scan = async () => {
          if (cancelled || !videoRef.current) return;
          const v = videoRef.current;
          if (v.readyState >= 2 && v.videoWidth > 0) {
            try {
              if (detector) {
                const found = await detector.detect(v);
                const code = found[0]?.rawValue;
                if (code) {
                  handleCode(code);
                  return;
                }
              } else if (jsQR && canvasRef.current) {
                const canvas = canvasRef.current;
                const scale = Math.min(1, 480 / v.videoWidth);
                canvas.width = Math.round(v.videoWidth * scale);
                canvas.height = Math.round(v.videoHeight * scale);
                const ctx = canvas.getContext("2d", {
                  willReadFrequently: true,
                });
                if (ctx) {
                  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                  const img = ctx.getImageData(
                    0,
                    0,
                    canvas.width,
                    canvas.height,
                  );
                  const result = jsQR(img.data, img.width, img.height, {
                    inversionAttempts: "dontInvert",
                  });
                  if (result?.data) {
                    handleCode(result.data);
                    return;
                  }
                }
              }
            } catch {
              /* Continua tentando nos próximos quadros. */
            }
          }
          timer = window.setTimeout(scan, 260);
        };
        timer = window.setTimeout(scan, 350);
      } catch {
        if (!cancelled) {
          setCameraState("error");
          setCameraError(
            "Permita o acesso à câmera ou informe o código do brinco abaixo.",
          );
        }
      }
    }

    start();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <Sheet title="Ler QR Code ou código de barras">
      <div className="stack">
        <div className="scanner-frame">
          <video ref={videoRef} playsInline muted />
          <canvas ref={canvasRef} hidden />
          {cameraState === "active" ? (
            <div className="scanner-reticle" aria-hidden />
          ) : (
            <div className="scanner-status" role="status" aria-live="polite">
              <Camera size={26} />
              <span>
                {cameraState === "starting"
                  ? "Abrindo câmera…"
                  : cameraError}
              </span>
            </div>
          )}
        </div>
        <form
          className="scanner-manual"
          onSubmit={(e) => {
            e.preventDefault();
            handleCode(manual);
          }}
        >
          <label className="field full">
            <span>Código do brinco ou leitor USB</span>
            <div className="search-row">
              <input
                type="text"
                placeholder="Ex.: 0421 ou leia com scanner"
                value={manual}
                onChange={(e) => {
                  setManual(e.target.value);
                  setNotFoundTag("");
                }}
              />
              <Btn type="submit" className="primary compact">
                <Search size={18} />
                Buscar
              </Btn>
            </div>
          </label>
        </form>
        {notFoundTag && (
          <div className="stack">
            <p className="warning">
              Nenhum animal encontrado com o código “{notFoundTag}”.
            </p>
            {canWrite("animal") && (
              <Btn
                className="primary wide"
                onClick={() => open("animal", { tag: notFoundTag })}
              >
                <QrCode size={18} />
                Cadastrar animal com brinco {notFoundTag}
              </Btn>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function AnimalQrSheet({ modal }: { modal: Modal }) {
  const { f } = useFarm();
  const animal = f.animals.find((a) => a.id === modal.animal);
  if (!animal) return null;
  const payload = animalQrPayload(animal.tag);
  const src = qrSvgDataUrl(payload);

  function downloadSvg() {
    const svg = qrSvgMarkup(payload);
    download(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      "etiqueta-brinco-" + animal!.tag.replace(/[^a-zA-Z0-9_-]/g, "") + ".svg",
    );
  }

  return (
    <Sheet title="Etiqueta QR do animal">
      <div className="qr-card" id="qr-print-area">
        <img
          src={src}
          alt={"QR Code do brinco " + animal.tag}
          width={204}
          height={204}
        />
        <strong className="qr-tag">Brinco {animal.tag}</strong>
        {animal.name && <span className="qr-name">{animal.name}</span>}
        <small className="qr-meta">
          {[animal.category, animal.breed, f.name].filter(Boolean).join(" · ")}
        </small>
      </div>
      <p className="hint" style={{ marginTop: 12 }}>
        Escaneie esta etiqueta na tela de Rebanho para abrir a ficha do animal
        instantaneamente.
      </p>
      <div className="actions" style={{ marginTop: 16 }}>
        <Btn className="primary" onClick={downloadSvg}>
          <Download size={18} />
          Baixar etiqueta
        </Btn>
        <Btn onClick={() => window.print()}>
          <Printer size={18} />
          Imprimir
        </Btn>
      </div>
    </Sheet>
  );
}

export function NotificationSettings({
  collapsible = false,
}: {
  collapsible?: boolean;
}) {
  const { f, clock, money, notice } = useFarm();
  const [prefs, setPrefs] = useState<NotifyPrefs>(loadNotifyPrefs);
  const [support, setSupport] = useState(notificationSupport);

  const activeNow = prefs.enabled && support.permission === "granted";
  const statusLabel = !support.supported
    ? "Indisponível"
    : support.permission === "denied"
      ? "Bloqueadas"
      : activeNow
        ? "Ativas"
        : "Pausadas";
  const statusClass =
    statusLabel === "Ativas"
      ? "badge"
      : statusLabel === "Bloqueadas"
        ? "badge danger"
        : "badge muted";

  function update(patch: Partial<NotifyPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveNotifyPrefs(next);
  }

  async function toggleMaster() {
    if (activeNow) {
      update({ enabled: false });
      notice("Notificações pausadas neste aparelho.");
      return;
    }
    try {
      const perm = await requestNotificationAccess();
      setSupport(notificationSupport());
      if (perm === "granted") {
        setPrefs(loadNotifyPrefs());
        notice("Notificações ativadas neste aparelho.");
      } else if (perm === "denied") {
        notice("Permissão negada nas configurações do navegador.");
      }
    } catch (e) {
      notice((e as Error).message);
    }
  }

  async function sendTest() {
    try {
      if (Notification.permission !== "granted") {
        const perm = await requestNotificationAccess();
        setSupport(notificationSupport());
        if (perm !== "granted") {
          notice("Libere as notificações no navegador para testar.");
          return;
        }
        setPrefs(loadNotifyPrefs());
      }
      const list = alerts(f, clock, money);
      const first = list[0];
      await deliverNotification(
        first ? first.title : "AgroLeite · Lembretes ativos",
        first
          ? first.description
          : "Você receberá avisos de vacinas, tratamentos, partos, secagem e contas a vencer.",
        first?.page || "inicio",
        "agroleite-teste",
      );
      notice("Notificação de teste enviada.");
    } catch (e) {
      notice((e as Error).message);
    }
  }

  const body = (
    <div className="notify-content">
      {support.needsIosInstall && (
        <p className="hint">
          No iPhone, adicione o AgroLeite à Tela de Início para receber avisos
          no aparelho.
        </p>
      )}
      {support.permission === "denied" && (
        <p className="hint">
          As notificações estão bloqueadas no navegador. Libere nas
          configurações do site ou exporte os lembretes para o calendário.
        </p>
      )}
      <div className="actions notify-actions">
        <Btn
          className={
            activeNow
              ? "compact notify-master"
              : "primary compact notify-master"
          }
          disabled={!support.supported || support.permission === "denied"}
          onClick={toggleMaster}
        >
          {activeNow ? <BellOff size={17} /> : <Bell size={17} />}
          {activeNow ? "Pausar avisos" : "Ativar neste aparelho"}
        </Btn>
        <Btn
          className="compact"
          disabled={!support.supported || support.permission === "denied"}
          onClick={sendTest}
        >
          Enviar teste
        </Btn>
        <Btn
          className="compact"
          onClick={() => {
            downloadCalendarIcs(f, money);
            notice("Arquivo de lembretes salvo para o calendário.");
          }}
        >
          <CalendarPlus size={17} />
          Calendário (.ics)
        </Btn>
      </div>
      <div className="notify-categories">
        {(
          [
            ["sanidade", "Vacinas, tratamentos e carência"],
            ["reproducao", "Partos previstos, secagem e diagnóstico"],
            ["financeiro", "Contas a vencer e pagamentos"],
            ["estoque", "Silagem, estoque mínimo e pastagens"],
          ] as const
        )
          .filter(([key]) => money || key !== "financeiro")
          .map(([key, label]) => (
            <label key={key} className="line notify-option">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => update({ [key]: e.target.checked })}
              />
              <span className="title">
                <strong>{label}</strong>
              </span>
            </label>
          ))}
      </div>
    </div>
  );

  if (collapsible) {
    return (
      <details className="notify-bar">
        <summary>
          <span className="with-icon">
            <Bell size={18} />
            Notificações no aparelho
          </span>
          <span className="notify-summary-end">
            <span className={statusClass}>{statusLabel}</span>
            <ChevronDown size={18} className="notify-chevron" />
          </span>
        </summary>
        {body}
      </details>
    );
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Notificações no celular</h2>
        <span className={statusClass}>{statusLabel}</span>
      </div>
      <p className="hint" style={{ marginBottom: 12 }}>
        Receba lembretes de vacinas, tratamentos, partos, secagem e contas a
        vencer neste aparelho ou importe no calendário do celular.
      </p>
      {body}
    </section>
  );
}
