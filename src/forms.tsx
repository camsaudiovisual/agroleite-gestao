import { assetKinds, economicCategories, maturity } from "./economics.ts";
import {
  DEFAULT_REST_DAYS,
  paddockEventKinds,
  siloQualities,
} from "./pasture.ts";
import {
  DIAGNOSIS_AFTER_SERVICE,
  DRY_OFF_BEFORE_CALVING,
  GESTATION_DAYS,
} from "./reproduction.ts";
import { CivilDate } from "./CivilDate.tsx";
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from "react";
import {
  day,
  offsetDay,
  nowLocal,
  active,
  dairy,
  animalName,
  categories,
  statusList,
  blocked,
  units,
  types,
  plusHours,
  dateBR,
  dateTime,
  brl,
  balance,
  num,
  type Animal,
} from "./domain.ts";
import { useFarm, type Modal } from "./context.ts";
import { Blank, Btn, Sheet } from "./ui.tsx";
import { titles } from "./actions.ts";
import { saveEntry } from "./commands.ts";
import { AlertTriangle, Check, FileText, Paperclip, X } from "lucide-react";
type Option = string | [string, string];
type FieldProps = {
  name: string;
  label: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  options?: Option[];
  onChange?: (v: string) => void;
  min?: string;
  max?: string;
  step?: string;
  full?: boolean;
  children?: ReactNode;
  placeholder?: string;
};
function Field({
  name,
  label,
  value,
  type = "text",
  required,
  options,
  onChange,
  min,
  max,
  step,
  full,
  children,
  placeholder,
}: FieldProps) {
  const attrs = {
    name,
    id: name,
    required,
    defaultValue: value,
    onChange: (e: { target: { value: string } }) => onChange?.(e.target.value),
  };
  return (
    <label className={"field " + (full ? "full" : "")}>
      <span>
        {label}
        {required && " *"}
      </span>
      {children ||
        (options ? (
          <select {...attrs}>
            {options.map((o) => {
              const [v, l] = typeof o === "string" ? [o, o] : o;
              return (
                <option value={v} key={v}>
                  {l}
                </option>
              );
            })}
          </select>
        ) : type === "date" || type === "datetime-local" ? (
          <CivilDate {...attrs} type={type} min={min} max={max} step={step} />
        ) : (
          <input
            {...attrs}
            placeholder={placeholder}
            type={type}
            maxLength={180}
            min={min ?? (type === "number" ? "0" : undefined)}
            max={max}
            step={step ?? (type === "number" ? "0.001" : undefined)}
            inputMode={type === "number" ? "decimal" : undefined}
          />
        ))}
    </label>
  );
}
const states =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(
    " ",
  );
function MilkFields({ initial }: { initial?: string }) {
  const { f } = useFarm(),
    cows = dairy(f);
  const [when, setWhen] = useState(nowLocal),
    [selected, choose] = useState(initial || cows[0]?.id),
    [group, setGroup] = useState(false),
    [lot, setLot] = useState("");
  const opts = cows.map((a) => [a.id, animalName(f, a.id)] as [string, string]);
  function entry(a: string, many: boolean) {
    const suffix = many ? "-" + a : "",
      block = blocked(f, a, when);
    return (
      <div key={a} className="subform full">
        {many && (
          <label className="checkline full">
            <input type="checkbox" name="batch" value={a} defaultChecked />
            {animalName(f, a)}
          </label>
        )}
        {block && (
          <div className="warning full">
            <AlertTriangle size={18} />
            Em carência. Todo o leite desta ordenha será bloqueado para venda.
          </div>
        )}
        <Field
          label="Litros produzidos"
          name={"liters" + suffix}
          type="number"
          required={!many}
          min="0.001"
        />
        {!block && (
          <>
            <Field
              label="Descarte (L)"
              name={"discard" + suffix}
              type="number"
              value={0}
            />
            <Field
              label="Consumo interno (L)"
              name={"internal" + suffix}
              type="number"
              value={0}
            />
            <Field label="Motivo do descarte" name={"reason" + suffix} />
          </>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="tabs full">
        {["Individual", "Por lote"].map((x, i) => (
          <button
            type="button"
            aria-pressed={group === !!i}
            key={x}
            onClick={() => setGroup(!!i)}
          >
            {x}
          </button>
        ))}
      </div>
      <Field
        name="time"
        label="Data e hora"
        type="datetime-local"
        value={when}
        max={nowLocal()}
        required
        onChange={setWhen}
      />
      <Field
        name="shift"
        label="Turno"
        options={["Manhã", "Tarde", "Noite"]}
        value={
          new Date().getHours() < 12
            ? "Manhã"
            : new Date().getHours() < 18
              ? "Tarde"
              : "Noite"
        }
      />
      {group ? (
        <>
          <input type="hidden" name="group" value="1" />
          <Field
            name="lot"
            label="Lote"
            options={[
              ["", "Todos os lotes"],
              ...new Set(cows.map((a) => a.lot).filter(Boolean)),
            ]}
            onChange={setLot}
            full
          />
          {cows
            .filter((a) => !lot || a.lot === lot)
            .map((a) => entry(a.id, true))}
        </>
      ) : (
        <>
          <Field
            name="animal"
            label="Vaca em lactação"
            options={opts}
            value={selected}
            onChange={choose}
            full
          />
          {selected && entry(selected, false)}
        </>
      )}
    </>
  );
}
function Treatment() {
  const [last, setLast] = useState(nowLocal),
    [hours, setHours] = useState("");
  return (
    <>
      <Field
        name="kind"
        label="Tipo de manejo"
        options={[
          "Tratamento",
          "Vacina",
          "Vermífugo",
          "Exame",
          "Procedimento",
          "Doença",
        ]}
      />
      <Field name="medicine" label="Produto ou ocorrência" required />
      <Field name="ingredient" label="Princípio ativo" />
      <Field name="dose" label="Dose e unidade" />
      <Field name="route" label="Via de aplicação" />
      <Field
        name="start"
        label="Primeira aplicação"
        type="datetime-local"
        value={nowLocal()}
        required
        max={nowLocal()}
      />
      <Field
        name="last"
        label="Última aplicação prevista"
        type="datetime-local"
        value={last}
        onChange={setLast}
        required
      />
      <p className="hint full">
        Use os prazos da bula ou prescrição veterinária a partir da última dose.
        Informe zero apenas se indicado.
      </p>
      <Field
        name="days"
        label="Carência do leite (horas)"
        type="number"
        step="1"
        max="87600"
        required
        onChange={setHours}
      />
      <Field
        name="meat"
        label="Carência da carne (horas)"
        type="number"
        step="1"
        max="87600"
        required
      />
      {hours &&
        last &&
        Number.isSafeInteger(+hours) &&
        Number(hours) >= 0 &&
        Number(hours) <= 87600 &&
        Number.isFinite(Date.parse(last)) && (
          <strong className="full">
            Liberação prevista do leite em {dateTime(plusHours(last, +hours))}
          </strong>
        )}
      <Field name="notes" label="Orientação veterinária" />
      <Field name="due" type="date" label="Próximo atendimento" />
    </>
  );
}
function AnimalFields({
  existing,
  prefillTag,
}: {
  existing?: Animal;
  prefillTag?: string;
}) {
  const { f } = useFarm(),
    [category, setCategory] = useState(existing?.category || categories[0]);
  const possible = [
    ...new Set([...categories, ...f.animals.map((a) => a.category)]),
  ];
  const relatives = (sex: string): Option[] => [
    ["", "Não informado"],
    ...f.animals
      .filter((a) => a.id !== existing?.id && a.sex === sex)
      .map((a) => [a.id, animalName(f, a.id)] as [string, string]),
  ];
  return (
    <>
      <Field
        name="tag"
        label="Brinco"
        value={existing?.tag ?? prefillTag}
        required
      />
      <Field name="name" label="Nome" value={existing?.name} />
      <Field
        name="category"
        label="Categoria"
        options={[...possible, "Outra"]}
        value={category}
        onChange={setCategory}
      />
      {category === "Outra" && (
        <Field name="other" label="Nova categoria" required />
      )}
      <Field name="breed" label="Raça" value={existing?.breed} />
      <Field
        name="sex"
        label="Sexo"
        options={["Fêmea", "Macho"]}
        value={existing?.sex}
      />
      <Field
        name="birth"
        label="Nascimento"
        type="date"
        max={day()}
        value={existing?.birth}
      />
      <Field name="lot" label="Lote" value={existing?.lot} />
      <Field name="weight" label="Peso atual (kg)" type="number" />
      <details className="full">
        <summary>Origem, genealogia e aquisição</summary>
        <div className="form">
          <Field name="origin" label="Origem" value={existing?.origin} />
          <Field name="blood" label="Grau de sangue" value={existing?.blood} />
          <Field
            name="mother"
            label="Mãe"
            options={relatives("Fêmea")}
            value={existing?.mother}
          />
          <Field
            name="father"
            label="Pai"
            options={relatives("Macho")}
            value={existing?.father}
          />
          <Field
            name="acquired"
            type="date"
            max={day()}
            label="Data de aquisição"
            value={existing?.acquired}
          />
          <Field
            name="price"
            label="Aquisição (R$)"
            type="number"
            step="0.01"
            value={existing?.price}
          />
          <Field name="photoFile" label="Foto (até 2 MB)">
            <input
              name="photoFile"
              type="file"
              accept="image/png,image/jpeg,image/webp"
            />
          </Field>
        </div>
      </details>
      {existing && (
        <Field name="notes" label="Justificativa da alteração" required full />
      )}
    </>
  );
}
function AssetFields() {
  const { f } = useFarm();
  const [kind, choose] = useState(assetKinds[0]),
    [investment, link] = useState("");
  const choices = f.finance.filter(
    (e) =>
      e.type === "Investimento" && !f.assets.some((a) => a.investment === e.id),
  );
  const purchase = choices.find((e) => e.id === investment);
  return (
    <>
      <Field
        name="kind"
        label="Tipo de bem"
        options={assetKinds}
        onChange={choose}
      />
      <Field name="name" label="Identificação do bem" required />
      {kind === "Animal produtivo" && <AnimalSelect />}
      <Field
        full
        name="investment"
        label="Investimento vinculado"
        value={investment}
        onChange={link}
        options={[
          ["", "Informar valor sem movimentar o caixa"],
          ...choices.map(
            (e) =>
              [e.id, e.description + " · " + brl(e.amount)] as [string, string],
          ),
        ]}
      />
      {purchase ? (
        <p className="hint full">
          Base de {brl(purchase.amount)}. O lançamento original será preservado.
        </p>
      ) : (
        <Field
          name="value"
          label="Valor inicial (R$)"
          type="number"
          min="0.01"
          step="0.01"
          required
        />
      )}
      <Field
        name="residual"
        label="Valor residual (R$)"
        type="number"
        step="0.01"
        required
      />
      <Field
        name="months"
        label="Vida útil (meses)"
        type="number"
        min="1"
        max="1200"
        step="1"
        required
      />
      <Field
        name="rate"
        label="Remuneração anual (%)"
        type="number"
        step="0.01"
        max="100"
        value="0"
        required
      />
      <Field
        name="date"
        label="Entrada em uso"
        type="date"
        max={day()}
        value={day()}
        required
      />
      <p className="hint full">
        A depreciação é linear. A taxa remunera o capital médio. Deixe zero se
        lançar esse custo à parte. O cadastro não gera pagamento.
      </p>
    </>
  );
}
function Payment() {
  const [pending, setPending] = useState(false);
  return (
    <>
      <Field
        name="method"
        label="Forma de pagamento"
        options={[
          "",
          "Pix",
          "Dinheiro",
          "Boleto",
          "Cartão",
          "Transferência",
          "Outra",
        ]}
      />
      <label className="checkline">
        <input
          type="checkbox"
          name="pending"
          onChange={(e) => setPending(e.target.checked)}
        />
        Pagamento pendente
      </label>
      {pending && <Field name="due" label="Vencimento" type="date" required />}
    </>
  );
}
function Movement() {
  const { f, money } = useFarm(),
    [kind, setKind] = useState(money ? "Compra" : "Consumo"),
    [item, setItem] = useState(f.stock[0].id),
    s = f.stock.find((i) => i.id === item)!;
  return (
    <>
      <Field
        name="feed"
        label="Item"
        options={f.stock.map((x) => [x.id, x.name + " · " + (x.lot || x.unit)])}
        onChange={setItem}
      />
      <Field
        name="kind"
        label="Operação"
        options={
          money
            ? ["Compra", "Consumo", "Perda", "Entrada"]
            : ["Consumo", "Perda"]
        }
        onChange={setKind}
      />
      <Field
        name="qty"
        type="number"
        label={"Quantidade (" + s.unit + ")"}
        min="0.001"
        required
      />
      <p className="hint">
        Saldo atual de {num(balance(f, s.id).quantity, 3)} {s.unit}
      </p>
      {["Compra", "Entrada"].includes(kind) && (
        <Field
          name="price"
          label={"Custo por " + s.unit + " (R$)"}
          type="number"
          step="0.0001"
          required
        />
      )}
      {kind === "Compra" && (
        <>
          <Field name="party" label="Fornecedor" />
          <Payment />
          <ReceiptUpload label="Comprovante ou nota fiscal (opcional)" />
          <p className="hint full">
            A compra entra no caixa uma vez. O custo por litro considera o
            estoque consumido.
          </p>
        </>
      )}
      {kind === "Consumo" && (
        <>
          <AnimalSelect optional />
          <Field name="lot" label="Lote de animais" />
        </>
      )}
      <Field name="notes" label="Observações" />
    </>
  );
}
function AnimalSelect({
  initial,
  optional = false,
}: {
  initial?: string;
  optional?: boolean;
}) {
  const { f } = useFarm();
  return (
    <Field
      name="animal"
      label="Animal"
      value={initial || ""}
      required={!optional}
      options={[
        ["", optional ? "Sem vínculo individual" : "Selecione o animal"],
        ...active(f).map(
          (a) => [a.id, animalName(f, a.id)] as [string, string],
        ),
      ]}
    />
  );
}
function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(Error("Não foi possível ler a imagem. Escolha outro arquivo."));
    image.src = url;
  });
}
async function readPhoto(file: File) {
  if (
    file.size > 2000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Escolha uma foto JPG, PNG ou WebP com até 2 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    for (const width of [1024, 800, 600, 400]) {
      const scale = Math.min(1, width / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const value = canvas.toDataURL("image/jpeg", 0.82);
      if (value.length <= 125000) return value;
    }
    throw Error("Não foi possível reduzir a foto. Escolha outra imagem.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function readAttachment(
  file: File,
): Promise<{ content: string; name: string }> {
  const name = file.name.slice(0, 120) || "Comprovante";
  if (file.type === "application/pdf") {
    if (file.size > 340000)
      throw Error("Envie um PDF de até 340 KB ou uma foto do comprovante.");
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(Error("Não foi possível ler o PDF."));
      reader.readAsDataURL(file);
    });
    if (content.length > 480000)
      throw Error("PDF excede o limite de armazenamento. Reduza o arquivo.");
    return { content, name };
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("Envie um comprovante em JPG, PNG, WebP ou PDF.");
  if (file.size > 5000000)
    throw Error("Escolha uma imagem de comprovante com até 5 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    for (const width of [1280, 1024, 800, 600]) {
      const scale = Math.min(1, width / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const content = canvas.toDataURL("image/jpeg", 0.8);
      if (content.length <= 220000) return { content, name };
    }
    throw Error("Não foi possível reduzir o comprovante. Tente outra foto.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
function ReceiptUpload({
  label = "Comprovante (foto ou PDF)",
  required = false,
}: {
  label?: string;
  required?: boolean;
}) {
  const [picked, setPicked] = useState<{ name: string; preview?: string } | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const preview = picked?.preview;
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [picked?.preview]);
  return (
    <div className="field full">
      <span>
        {label}
        {required && " *"}
      </span>
      <div className="upload-box">
        {picked?.preview ? (
          <img className="upload-thumb" src={picked.preview} alt="" />
        ) : picked ? (
          <FileText size={24} />
        ) : (
          <Paperclip size={20} />
        )}
        <label className="upload-label">
          <input
            ref={inputRef}
            name="receiptFile"
            type="file"
            required={required}
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) {
                setPicked(null);
                return;
              }
              if (file.type.startsWith("image/")) {
                setPicked({
                  name: file.name,
                  preview: URL.createObjectURL(file),
                });
              } else {
                setPicked({ name: file.name });
              }
            }}
          />
          <span>
            {picked ? picked.name : "Escolher foto da câmera ou PDF (até 340 KB)"}
          </span>
        </label>
        {picked && (
          <button
            type="button"
            className="icon"
            aria-label="Remover comprovante"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              setPicked(null);
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
function ReproFields({ date }: { date: string }) {
  const [kind, setKind] = useState("Cio");
  const isService = kind === "Inseminação" || kind === "Monta natural";
  const isDiag = kind === "Diagnóstico de gestação";
  const expected = isService ? offsetDay(date, GESTATION_DAYS) : "";
  const dryOff = expected ? offsetDay(expected, -DRY_OFF_BEFORE_CALVING) : "";
  const diagDate = isService ? offsetDay(date, DIAGNOSIS_AFTER_SERVICE) : "";
  return (
    <>
      <Field
        name="kind"
        label="Evento"
        value={kind}
        onChange={setKind}
        options={[
          "Cio",
          "Inseminação",
          "Monta natural",
          "Diagnóstico de gestação",
          "Parto",
          "Aborto",
          "Secagem",
          "Início de lactação",
        ]}
      />
      <Field name="notes" label="Resultado, reprodutor ou cria" />
      <Field name="due" label="Próxima avaliação ou previsão" type="date" />
      {isService && (
        <div className="repro-preview full">
          <div>
            <small>Diagnóstico (+{DIAGNOSIS_AFTER_SERVICE}d)</small>
            <strong>{dateBR(diagDate)}</strong>
          </div>
          <div>
            <small>Secagem (-{DRY_OFF_BEFORE_CALVING}d)</small>
            <strong>{dateBR(dryOff)}</strong>
          </div>
          <div>
            <small>Parto previsto ({GESTATION_DAYS}d)</small>
            <strong>{dateBR(expected)}</strong>
          </div>
        </div>
      )}
      {isDiag && (
        <p className="hint full">
          Se o diagnóstico for positivo e a previsão ficar em branco, o parto e
          a secagem serão calculados pela última cobertura.
        </p>
      )}
    </>
  );
}
function StockFields() {
  const [kind, setKind] = useState("Ingrediente");
  return (
    <>
      <Field name="name" label="Nome do item" required />
      <Field
        name="kind"
        label="Grupo"
        value={kind}
        onChange={setKind}
        options={[
          "Ingrediente",
          "Volumoso",
          "Ração",
          "Medicamento",
          "Vacina",
          "Combustível",
          "Material",
        ]}
      />
      <Field name="unit" label="Unidade" options={units} />
      <Field name="minimum" label="Estoque mínimo" type="number" />
      <Field name="qty" label="Saldo inicial" type="number" />
      <Field
        name="price"
        label="Custo unitário (R$)"
        type="number"
        step="0.0001"
      />
      <Field name="lot" label="Lote ou silo" />
      <Field name="expires" type="date" label="Validade" />
      {kind === "Volumoso" && (
        <>
          <Field
            name="location"
            label="Localização do silo"
            placeholder="Ex.: Silo Trincheira Norte"
          />
          <Field
            name="quality"
            label="Qualidade do volumoso"
            options={["", ...siloQualities]}
          />
        </>
      )}
    </>
  );
}
function PaddockEventFields({
  initialPaddock,
  initialKind,
}: {
  initialPaddock?: string;
  initialKind?: string;
}) {
  const { f } = useFarm();
  const [kind, setKind] = useState<string>(initialKind || "Entrada");
  const grazing = kind === "Entrada" || kind === "Saída";
  return (
    <>
      <Field
        name="paddock"
        label="Piquete"
        required
        value={initialPaddock || f.paddocks[0]?.id || ""}
        options={f.paddocks.map((p) => [p.id, p.name] as [string, string])}
      />
      <Field
        name="kind"
        label="Manejo"
        value={kind}
        onChange={setKind}
        options={[...paddockEventKinds]}
      />
      {grazing ? (
        <>
          <Field
            name="lot"
            label="Lote ou categoria"
            placeholder="Ex.: Lote 1 · Lactação"
          />
          <Field
            name="headCount"
            label="Quantidade de animais"
            type="number"
            step="1"
            value={kind === "Entrada" ? "" : 0}
          />
        </>
      ) : (
        <>
          <Field
            name="product"
            label="Insumo ou produto"
            placeholder="Ex.: Ureia 45%, calcário"
          />
          <Field
            name="dose"
            label="Dose ou observação técnica"
            placeholder="Ex.: 150 kg/ha"
          />
        </>
      )}
      <Field name="notes" label="Observações" full />
    </>
  );
}
export function EntryForm({ modal }: { modal: Modal }) {
  const { f, data, edit, open, close, notice, example, actor } = useFarm(),
    { kind: k, animal: a } = modal;
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [ftype, select] = useState(types[0]),
    [entryDate, setEntryDate] = useState(day);
  const existing = f.animals.find((x) => x.id === a),
    expense = f.finance.find((x) => x.id === modal.item),
    stockItem = f.stock.find((x) => x.id === modal.item);
  const isFarm = ["fazenda", "editar"].includes(k),
    profile = k === "perfil",
    first = k === "fazenda",
    itemFields = f.stock.filter(
      (s) =>
        s.unit === "kg" &&
        ["Ingrediente", "Volumoso", "Ração"].includes(s.kind),
    );
  const missing =
    (k === "leite" && !dairy(f).length) ||
    (["evento", "pesagem", "tratamento"].includes(k) && !active(f).length) ||
    (k === "piqueteManejo" && !f.paddocks.length);
  const noStock =
    (k === "movimento" && !f.stock.length) ||
    (k === "dieta" && !itemFields.length);
  const heading = titles[k];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    setError("");
    try {
      const photo = form.get("photoFile");
      if (photo instanceof File && photo.size > 0)
        form.set("photo", await readPhoto(photo));
      const receiptFile = form.get("receiptFile");
      if (receiptFile instanceof File && receiptFile.size > 0) {
        const { content, name } = await readAttachment(receiptFile);
        form.set("receipt", content);
        form.set("receiptName", name);
      }
      await edit(heading, (farm, d) => saveEntry(farm, d, modal, form, actor));
      close();
      notice(
        example
          ? "Alteração temporária no exemplo."
          : actor && !data.cloud?.privateIds.includes(f.id)
            ? "Salvo no aparelho. Envio automático."
            : "Registro salvo neste dispositivo.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Sheet title={heading}>
      {missing || noStock ? (
        <>
          <Blank>
            {noStock
              ? "Cadastre um item de estoque" +
                (k === "dieta" ? " em kg" : "") +
                " antes de continuar."
              : k === "piqueteManejo"
                ? "Cadastre um piquete antes de registrar a rotação de pastagem."
                : k === "leite"
                  ? "Cadastre uma vaca em lactação para registrar a ordenha."
                  : "Cadastre um animal ativo para continuar."}
          </Blank>
          <Btn
            className="primary wide"
            onClick={() =>
              open(
                noStock
                  ? "insumo"
                  : k === "piqueteManejo"
                    ? "piquete"
                    : "animal",
              )
            }
          >
            {noStock
              ? "Cadastrar item"
              : k === "piqueteManejo"
                ? "Novo piquete"
                : "Cadastrar animal"}
          </Btn>
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="form">
            {(profile || (first && !actor)) && (
              <Field
                name="by"
                label="Nome do produtor"
                required
                value={data.owner}
                full
              />
            )}
            {isFarm && (
              <>
                <Field
                  name="farm-name"
                  label="Nome da fazenda"
                  required
                  value={first ? "" : f.name}
                  full
                />
                <Field
                  name="city"
                  label="Município"
                  required
                  value={first ? "" : f.city}
                />
                <Field
                  name="state"
                  label="UF"
                  options={["", ...states]}
                  required
                  value={first ? "" : f.state}
                />
                <Field
                  name="area"
                  label="Área (ha)"
                  type="number"
                  value={first ? "" : f.area || ""}
                />
              </>
            )}
            {k === "piquete" && (
              <>
                <Field name="name" label="Piquete" required />
                <Field
                  name="area"
                  type="number"
                  min="0.001"
                  label="Área (ha)"
                  required
                />
                <Field name="grass" label="Pastagem" />
                <Field name="limit" label="Capacidade (UA/ha)" type="number" />
                <Field
                  name="restDays"
                  label="Descanso recomendado (dias)"
                  type="number"
                  step="1"
                  value={DEFAULT_REST_DAYS}
                />
              </>
            )}
            {k === "piqueteManejo" && (
              <PaddockEventFields
                initialPaddock={modal.item}
                initialKind={modal.tab}
              />
            )}
            {k === "silo" && stockItem && (
              <>
                <p className="hint full">
                  {stockItem.name} {stockItem.lot ? "· " + stockItem.lot : ""}
                </p>
                <Field
                  name="location"
                  label="Localização do silo"
                  value={stockItem.location || ""}
                  placeholder="Ex.: Silo Trincheira Norte"
                />
                <Field
                  name="quality"
                  label="Qualidade do volumoso"
                  value={stockItem.quality || ""}
                  options={["", ...siloQualities]}
                />
                <Field
                  name="minimum"
                  label={"Estoque mínimo (" + stockItem.unit + ")"}
                  type="number"
                  value={stockItem.minimum}
                />
              </>
            )}
            {k === "anexo" && (
              <>
                <input
                  type="hidden"
                  name="targetType"
                  value={modal.targetType || "entry"}
                />
                <ReceiptUpload required />
              </>
            )}
            {["animal", "cadastro"].includes(k) && (
              <AnimalFields existing={existing} prefillTag={modal.tag} />
            )}
            {k === "baixa" && (
              <>
                <Field
                  label="Situação"
                  name="status"
                  options={statusList.slice(1)}
                />
                <Field name="notes" label="Justificativa" required />
                <p className="hint full">
                  O histórico será mantido. O animal sairá das listas de manejo
                  e ordenha.
                </p>
              </>
            )}
            {k === "leite" && <MilkFields initial={modal.animal} />}
            {["pesagem", "tratamento", "evento", "tarefa"].includes(k) && (
              <AnimalSelect initial={a} optional={k === "tarefa"} />
            )}
            {k === "tratamento" && <Treatment />}
            {k === "pesagem" && (
              <>
                <Field
                  name="weight"
                  type="number"
                  min="0.001"
                  label="Peso (kg)"
                  required
                />
                <Field name="notes" label="Observação" />
              </>
            )}
            {k === "evento" && <ReproFields date={entryDate} />}
            {k === "tarefa" && (
              <Field name="title" label="Atividade" required />
            )}
            {k === "insumo" && <StockFields />}
            {k === "movimento" && <Movement />}
            {k === "dieta" && (
              <>
                <Field name="name" label="Nome da dieta" required />
                <Field name="group" label="Lote ou categoria" required />
                <p className="hint full">
                  Quantidade diária por animal. Só itens em kg entram nesta
                  formulação. O consumo é lançado separadamente.
                </p>
                {itemFields.map((s) => (
                  <Field
                    key={s.id}
                    name={"item-" + s.id}
                    type="number"
                    label={s.name + " " + s.lot + " (kg)"}
                  />
                ))}
              </>
            )}
            {k === "ativo" && <AssetFields />}
            {k === "encerrarAtivo" && (() => {
              const target = f.assets.find((a) => a.id === modal.item);
              const limit = target
                ? offsetDay(maturity(target.date, target.months), -1)
                : day();
              const cap = limit < day() ? limit : day();
              return (
                <>
                  <p className="hint full">
                    {target?.name} deixa de gerar custos a partir da data
                    escolhida. O histórico fica preservado.
                  </p>
                  <Field
                    name="date"
                    type="date"
                    label="Primeiro dia fora de uso"
                    required
                    min={target?.date}
                    max={cap}
                    value={cap}
                  />
                  <Field name="notes" label="Justificativa" required full />
                </>
              );
            })()}
            {k === "dinheiro" && (
              <>
                <Field
                  name="ftype"
                  label="Tipo"
                  options={types}
                  onChange={select}
                />
                <Field
                  name="value"
                  label="Valor (R$)"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                />
                <Field name="description" label="Descrição" required />
                <Field
                  name="category"
                  label="Categoria"
                  required
                  options={
                    ftype === "Custo econômico" ? economicCategories : undefined
                  }
                />
                {ftype === "Custo econômico" && (
                  <p className="hint full">
                    Custos sem desembolso. Não repita depreciação nem
                    remuneração já calculada nos bens.
                  </p>
                )}
                <Field name="center" label="Centro de custo" />
                <Field name="party" label="Cliente ou fornecedor" />
                <AnimalSelect optional />
                {ftype !== "Custo econômico" && (
                  <>
                    <Payment />
                    <ReceiptUpload label="Comprovante (opcional)" />
                  </>
                )}
              </>
            )}
            {k === "venda" && (
              <>
                <Field name="party" label="Comprador" required />
                <Field
                  name="liters"
                  label="Litros entregues"
                  type="number"
                  min="0.001"
                  required
                />
                <Field
                  name="price"
                  label="Preço por litro (R$)"
                  type="number"
                  step="0.0001"
                  required
                />
                <Payment />
                <ReceiptUpload label="Comprovante da entrega (opcional)" />
                <p className="hint full">
                  A venda também gera uma única receita no Financeiro.
                </p>
              </>
            )}
            {k === "quitar" && (
              <>
                <p className="full">
                  {expense?.description} · {brl(expense!.amount)}
                </p>
                <Field name="method" label="Forma de pagamento" />
                <ReceiptUpload label="Comprovante do pagamento (opcional)" />
              </>
            )}
            {k === "correcao" && (
              <>
                <Field
                  name="value"
                  label="Valor corrigido (R$)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={expense?.amount}
                />
                <Field name="notes" label="Justificativa" required />
              </>
            )}
            {[
              "pesagem",
              "evento",
              "tarefa",
              "dinheiro",
              "insumo",
              "movimento",
              "quitar",
              "venda",
              "dieta",
              "baixa",
              "piqueteManejo",
            ].includes(k) && (
              <Field
                name="date"
                label={k === "tarefa" ? "Data da tarefa" : "Data"}
                type="date"
                max={k === "tarefa" ? undefined : day()}
                required
                value={entryDate}
                onChange={setEntryDate}
              />
            )}
            {actor && !profile && (
              <p className="hint full">Responsável pelo registro · {actor}</p>
            )}
            {!actor && !profile && !isFarm && (
              <Field
                name="by"
                label="Responsável"
                value={data.owner}
                required
              />
            )}
          </div>
          <div className="form-footer">
            {error && (
              <p role="alert" className="warning">
                {error}
              </p>
            )}
            <div className="actions">
              <Btn onClick={close}>Cancelar</Btn>
              <Btn
                id="save"
                type="submit"
                disabled={saving}
                className="primary"
              >
                <Check size={19} />
                {saving ? "Salvando…" : "Salvar"}
              </Btn>
            </div>
          </div>
        </form>
      )}
    </Sheet>
  );
}
