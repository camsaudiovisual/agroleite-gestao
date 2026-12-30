import { assetKinds, economicCategories, maturity } from "./economics.ts";
import { CivilDate } from "./CivilDate.tsx";
import { useState, type ReactNode, type FormEvent } from "react";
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
  dateTime,
  brl,
  balance,
  num,
  vol,
  type Animal,
} from "./domain.ts";
import { useFarm, type Modal } from "./context.ts";
import { Blank, Btn, Line, Sheet } from "./ui.tsx";
import { titles } from "./actions.ts";
import { saveEntry } from "./commands.ts";
import { AlertTriangle, Check } from "lucide-react";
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
function AnimalFields({ existing }: { existing?: Animal }) {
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
      <Field name="tag" label="Brinco" value={existing?.tag} required />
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
async function readPhoto(file: File) {
  if (
    file.size > 2000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Escolha uma foto JPG, PNG ou WebP com até 2 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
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
export function EntryForm({ modal }: { modal: Modal }) {
  const { f, data, edit, open, close, notice, example, actor } = useFarm(),
    { kind: k, animal: a } = modal;
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [ftype, select] = useState(types[0]);
  const existing = f.animals.find((x) => x.id === a),
    expense = f.finance.find((x) => x.id === modal.item);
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
    (["evento", "pesagem", "tratamento"].includes(k) && !active(f).length);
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
              : k === "leite"
                ? "Cadastre uma vaca em lactação para registrar a ordenha."
                : "Cadastre um animal ativo para continuar."}
          </Blank>
          <Btn
            className="primary wide"
            onClick={() => open(noStock ? "insumo" : "animal")}
          >
            {noStock ? "Cadastrar item" : "Cadastrar animal"}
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
              </>
            )}
            {["animal", "cadastro"].includes(k) && (
              <AnimalFields existing={existing} />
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
            {k === "evento" && (
              <>
                <Field
                  name="kind"
                  label="Evento"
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
                <Field
                  name="due"
                  label="Próxima avaliação ou previsão"
                  type="date"
                />
              </>
            )}
            {k === "tarefa" && (
              <Field name="title" label="Atividade" required />
            )}
            {k === "insumo" && (
              <>
                <Field name="name" label="Nome do item" required />
                <Field
                  name="kind"
                  label="Grupo"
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
              </>
            )}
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
                {ftype !== "Custo econômico" && <Payment />}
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
            ].includes(k) && (
              <Field
                name="date"
                label={k === "tarefa" ? "Data da tarefa" : "Data"}
                type="date"
                max={k === "tarefa" ? undefined : day()}
                required
                value={day()}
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
