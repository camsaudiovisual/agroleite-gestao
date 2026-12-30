import { assetKinds, maturity } from "./economics.ts";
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
import {
  meta as recordMeta,
  validDate,
  units,
  day,
  offsetDay,
  nowLocal,
  id as generateId,
  plusHours,
  round,
  move,
  checkAnimal,
  emptyFarm,
  statusList,
  shortage,
  types,
  validateMilk,
  available,
  blocked,
  sum,
  balance,
  type Data,
  type Farm,
  type Animal,
  type Money,
} from "./domain.ts";
import type { Modal } from "./context.ts";
export const titles: Record<string, string> = {
  fazenda: "Cadastrar fazenda",
  editar: "Editar fazenda",
  piquete: "Novo piquete",
  piqueteManejo: "Manejo de piquete",
  silo: "Atualizar silo",
  anexo: "Anexar comprovante",
  animal: "Cadastrar animal",
  cadastro: "Atualizar cadastro",
  pesagem: "Nova pesagem",
  evento: "Evento reprodutivo",
  tratamento: "Manejo sanitário",
  leite: "Registrar ordenha",
  tarefa: "Agendar tarefa",
  concluir: "Alterar situação da tarefa",
  insumo: "Cadastrar item",
  movimento: "Movimentar estoque",
  dinheiro: "Lançamento financeiro",
  ativo: "Cadastrar bem",
  encerrarAtivo: "Encerrar apropriação",
  venda: "Venda de leite",
  dieta: "Nova dieta",
  perfil: "Meu perfil",
  baixa: "Alterar situação",
  quitar: "Confirmar pagamento",
  correcao: "Corrigir lançamento",
};
export function readForm(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? "").trim();
  function n(key: string, positive = false, digits = 3) {
    const s = get(key).replace(",", ".");
    const x = Number(s);
    if (
      (s !== "" && !/^\d+(?:\.\d+)?$/.test(s)) ||
      !Number.isFinite(x) ||
      x < 0 ||
      x > 1e10 ||
      x !== round(x, digits) ||
      (positive && !x)
    )
      throw Error(
        "Confira os valores. Use até " +
          digits +
          " casas decimais e quantidades positivas.",
      );
    return x;
  }
  return { get, n };
}
export function submitEntry(
  f: Farm,
  data: Data,
  modal: Modal,
  form: FormData,
  origin?: { key: string; farmId: string; at: string },
) {
  let sequence = 0;
  const id = () => (origin ? origin.key + "." + ++sequence : generateId());
  const meta = (by: string, date: string) => ({
    ...recordMeta(by, date),
    id: id(),
    at: origin?.at || new Date().toISOString(),
  });
  const { get, n } = readForm(form),
    k = modal.kind;
  const date = get("date") || day(),
    by = get("by") || data.owner;
  for (const field of ["date", "birth", "due", "expires", "acquired"])
    if (get(field) && !validDate(get(field)))
      throw Error("Informe uma data válida.");
  for (const field of ["start", "last", "time"])
    if (get(field) && !validDate(get(field), true))
      throw Error("Informe data e hora válidas.");
  const base = meta(by, date),
    animal = get("animal") || modal.animal || "";
  if (!["tarefa", "perfil", "fazenda", "editar"].includes(k) && date > day())
    throw Error("A data não pode estar no futuro.");
  if (k === "animal" && animal)
    throw Error("O cadastro de um novo animal não pode alterar outro animal.");
  if (animal && !f.animals.some((a) => a.id === animal && a.status === "Ativo"))
    throw Error("Confira o animal e a propriedade selecionada.");
  if (
    ["baixa", "cadastro", "evento", "pesagem", "tratamento"].includes(k) &&
    !animal
  )
    throw Error("Selecione um animal.");
  const requireField = (key: string) => {
    const v = get(key);
    if (!v) throw Error("Preencha todos os campos obrigatórios.");
    return v;
  };
  const receiptData = () => {
    const content = get("receipt");
    if (!content) return null;
    if (
      content.length > 480000 ||
      !/^data:(?:image\/(?:webp|jpeg|png)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/.test(
        content,
      )
    )
      throw Error("Comprovante inválido. Envie JPG, PNG, WebP ou PDF.");
    const name = get("receiptName").slice(0, 120) || "Comprovante";
    return { receipt: content, receiptName: name };
  };
  function finance(
    type: string,
    category: string,
    description: string,
    amount: number,
    ref = "",
    attachReceipt = true,
  ) {
    if (
      !types.includes(type) ||
      !Number.isFinite(amount) ||
      amount > 1e10 ||
      amount < 0.01 ||
      !description.trim()
    )
      throw Error("Confira o tipo, o valor e a descrição.");
    if (ref && f.finance.some((e) => e.ref === ref))
      throw Error("Este registro já foi contabilizado.");
    const rec = attachReceipt ? receiptData() : null;
    const entry: Money = {
      ...meta(by, date),
      type,
      category,
      description,
      amount: round(amount),
      ref,
      party: get("party"),
      center: get("center"),
      method: get("method"),
      due: get("due") || date,
      paid: type === "Custo econômico" || get("pending") ? "" : date,
      animal,
      ...(rec || {}),
    };
    f.finance.push(entry);
  }
  switch (k) {
    case "perfil":
      data.owner = requireField("by");
      break;
    case "editar":
    case "fazenda": {
      const isNew = k === "fazenda" && !!f.name,
        target = isNew ? emptyFarm() : f;
      if (origin && isNew) target.id = origin.farmId;
      target.name = requireField("farm-name");
      target.city = requireField("city");
      target.state = requireField("state");
      if (
        !"AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO"
          .split(" ")
          .includes(target.state)
      )
        throw Error("Selecione uma UF válida.");
      target.area = n("area");
      if (get("by")) data.owner = get("by");
      if (isNew) {
        data.farms.push(target);
        data.active = target.id;
      }
      break;
    }
    case "piquete":
      f.paddocks.push({
        ...base,
        name: requireField("name"),
        area: n("area", true),
        grass: get("grass"),
        limit: n("limit"),
        restDays: get("restDays")
          ? n("restDays", false, 0)
          : DEFAULT_REST_DAYS,
      });
      break;
    case "piqueteManejo": {
      const paddockId = get("paddock") || modal.item || "";
      if (!f.paddocks.some((p) => p.id === paddockId))
        throw Error("Selecione um piquete cadastrado.");
      const kind = requireField("kind");
      if (!(paddockEventKinds as readonly string[]).includes(kind))
        throw Error("Tipo de manejo de pastagem inválido.");
      const headCount = n("headCount", false, 0);
      if (kind === "Entrada" && !get("lot") && !headCount)
        throw Error("Informe o lote ou a quantidade de animais na entrada.");
      f.paddockEvents ??= [];
      f.paddockEvents.push({
        ...base,
        paddock: paddockId,
        kind,
        lot: get("lot"),
        headCount,
        product: get("product"),
        dose: get("dose"),
        notes: get("notes"),
      });
      break;
    }
    case "silo": {
      const item = f.stock.find((s) => s.id === (modal.item || get("item")));
      if (!item) throw Error("Item de estoque não encontrado.");
      const quality = get("quality");
      if (quality && !(siloQualities as readonly string[]).includes(quality))
        throw Error("Qualidade inválida para o silo.");
      item.location = get("location");
      item.quality = quality;
      if (get("minimum") !== "") item.minimum = n("minimum");
      break;
    }
    case "anexo": {
      const rec = receiptData();
      if (!rec) throw Error("Selecione um comprovante para anexar.");
      const targetType = get("targetType") || "entry";
      const targetId = modal.item || get("item");
      if (targetType === "delivery") {
        const sale = f.sales.find((s) => s.id === targetId);
        if (!sale) throw Error("Entrega de leite não encontrada.");
        sale.receipt = rec.receipt;
        sale.receiptName = rec.receiptName;
      } else if (targetType === "entry") {
        const entry = f.finance.find((e) => e.id === targetId);
        if (!entry) throw Error("Lançamento financeiro não encontrado.");
        entry.receipt = rec.receipt;
        entry.receiptName = rec.receiptName;
      } else throw Error("Destino do comprovante inválido.");
      break;
    }
    case "animal":
    case "cadastro": {
      const previous = f.animals.find((x) => x.id === animal);
      const a: Animal = {
        ...base,
        ...previous,
        tag: requireField("tag"),
        name: get("name"),
        breed: get("breed"),
        sex: get("sex"),
        birth: get("birth"),
        lot: get("lot"),
        category:
          get("category") === "Outra" ? requireField("other") : get("category"),
        origin: get("origin"),
        acquired: get("acquired"),
        price: n("price", false, 2),
        status: "Ativo",
        blood: get("blood"),
        mother: get("mother"),
        father: get("father"),
        photo: get("photo") || previous?.photo,
      };
      if (
        a.acquired &&
        (a.acquired > day() || (a.birth && a.acquired < a.birth))
      )
        throw Error("Confira a data de aquisição e o nascimento.");
      checkAnimal(f, a);
      if (previous) {
        f.events.push({
          ...base,
          animal,
          kind: "Alteração cadastral",
          notes:
            requireField("notes") +
            " · Antes: " +
            [
              previous.tag,
              previous.name,
              previous.category,
              previous.breed,
              previous.lot,
            ].join(" / "),
        });
        Object.assign(previous, a);
      } else f.animals.push(a);
      if (n("weight"))
        f.events.push({
          ...meta(by, date),
          kind: "Pesagem",
          animal: a.id,
          notes: "",
          weight: n("weight", true),
        });
      break;
    }
    case "baixa": {
      const a = f.animals.find((a) => a.id === animal)!;
      const status = requireField("status"),
        notes = requireField("notes");
      if (!statusList.slice(1).includes(status))
        throw Error("Situação inválida.");
      const linked = f.assets.find((v) => v.animal === animal);
      if (linked) {
        if (date < linked.date)
          throw Error("A saída antecede a entrada em uso do bem.");
        if (
          date < maturity(linked.date, linked.months) &&
          (!linked.retired || date < linked.retired)
        ) {
          linked.retired = date;
          linked.reason = notes;
        }
      }
      a.status = status;
      f.events.push({
        ...base,
        animal,
        kind: a.status,
        notes,
      });
      break;
    }
    case "pesagem":
    case "evento": {
      const kind = k === "pesagem" ? "Pesagem" : requireField("kind");
      if (
        k === "evento" &&
        ![
          "Cio",
          "Inseminação",
          "Monta natural",
          "Diagnóstico de gestação",
          "Parto",
          "Aborto",
          "Secagem",
          "Início de lactação",
        ].includes(kind)
      )
        throw Error("Evento reprodutivo inválido.");
      const due = get("due"),
        notes = get("notes");
      let expectedCalving = "";
      if (kind === "Diagnóstico de gestação" && !/negativ|vazi/i.test(notes)) {
        if (due) expectedCalving = due;
        else {
          const prior = f.events
            .filter((e) => e.animal === animal && e.date <= date)
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date));
          const lastEnd = prior
            .slice()
            .reverse()
            .find((e) => e.kind === "Parto" || e.kind === "Aborto")?.date;
          const lastService = prior
            .slice()
            .reverse()
            .find(
              (e) =>
                (e.kind === "Inseminação" || e.kind === "Monta natural") &&
                (!lastEnd || e.date > lastEnd),
            );
          if (lastService)
            expectedCalving = offsetDay(lastService.date, GESTATION_DAYS);
        }
      }
      f.events.push({
        ...base,
        animal,
        kind,
        weight: k === "pesagem" ? n("weight", true) : undefined,
        notes,
        due: due || expectedCalving,
      });
      if (expectedCalving && expectedCalving >= date) {
        f.tasks.push({
          ...meta(by, expectedCalving),
          title: "Previsão de parto",
          animal,
          done: false,
        });
        const dryOff = offsetDay(expectedCalving, -DRY_OFF_BEFORE_CALVING);
        if (dryOff >= date)
          f.tasks.push({
            ...meta(by, dryOff),
            title: "Secagem prevista",
            animal,
            done: false,
          });
      } else if (due)
        f.tasks.push({
          ...meta(by, due),
          title: "Acompanhar " + kind.toLowerCase(),
          animal,
          done: false,
        });
      else if (kind === "Inseminação" || kind === "Monta natural")
        f.tasks.push({
          ...meta(by, offsetDay(date, DIAGNOSIS_AFTER_SERVICE)),
          title: "Diagnóstico de gestação",
          animal,
          done: false,
        });
      if (kind === "Secagem" || kind === "Início de lactação") {
        const a = f.animals.find((a) => a.id === animal)!;
        if (a.sex !== "Fêmea") throw Error("Selecione uma fêmea.");
        if (
          a.category === "Bezerra" ||
          (kind === "Secagem" && a.category !== "Vaca em lactação")
        )
          throw Error(
            "A categoria do animal não permite essa mudança de lactação.",
          );
        a.category = kind === "Secagem" ? "Vaca seca" : "Vaca em lactação";
      }
      break;
    }
    case "tratamento": {
      if (
        ![
          "Tratamento",
          "Vacina",
          "Vermífugo",
          "Exame",
          "Procedimento",
          "Doença",
        ].includes(get("kind"))
      )
        throw Error("Tipo de manejo inválido.");
      const first = requireField("start"),
        last = requireField("last");
      if (
        !Number.isFinite(Date.parse(first)) ||
        last < first ||
        first > nowLocal()
      )
        throw Error("Confira a primeira e a última aplicação.");
      if (!get("days") || !get("meat"))
        throw Error(
          "Informe as carências da prescrição em horas. Use 0 somente quando indicado.",
        );
      const until = plusHours(last, n("days")),
        meatUntil = plusHours(last, n("meat"));
      f.health.push({
        ...meta(by, first),
        first,
        last,
        animal,
        kind: get("kind"),
        drug: requireField("medicine"),
        ingredient: get("ingredient"),
        dose: get("dose"),
        route: get("route"),
        notes: get("notes"),
        until,
        meatUntil,
      });
      if (get("due"))
        f.tasks.push({
          ...meta(by, get("due")),
          title: "Retorno · " + get("medicine"),
          animal,
          done: false,
        });
      break;
    }
    case "leite": {
      const batch = id(),
        all = form.getAll("batch").map(String),
        list = all.length ? all : [animal];
      if (!list[0] || (get("group") && !all.length))
        throw Error("Escolha uma vaca ou informe os volumes por animal.");
      for (const a of list) {
        const suffix = all.length ? "-" + a : "",
          at = requireField("time"),
          liters = n("liters" + suffix, true);
        const withheld = blocked(f, a, at);
        const m = {
          ...meta(by, at),
          animal: a,
          shift: get("shift"),
          liters,
          discard: withheld ? liters : n("discard" + suffix),
          reason: withheld ? "Carência sanitária" : get("reason" + suffix),
          internal: withheld ? 0 : n("internal" + suffix),
          batch,
        };
        validateMilk(f, m);
        f.milk.push(m);
      }
      break;
    }
    case "concluir": {
      const task = f.tasks.find((x) => x.id === modal.item);
      if (!task || !["0", "1"].includes(get("done")))
        throw Error("Tarefa inválida.");
      task.done = get("done") === "1";
      break;
    }
    case "tarefa":
      f.tasks.push({
        ...base,
        title: requireField("title"),
        done: false,
        animal,
      });
      break;
    case "insumo": {
      if (
        !units.includes(get("unit")) ||
        ![
          "Ingrediente",
          "Volumoso",
          "Ração",
          "Medicamento",
          "Vacina",
          "Combustível",
          "Material",
        ].includes(get("kind"))
      )
        throw Error("Confira o grupo e a unidade do estoque.");
      const quality = get("quality");
      if (quality && !(siloQualities as readonly string[]).includes(quality))
        throw Error("Qualidade inválida para o volumoso.");
      const item = {
        ...base,
        name: requireField("name"),
        kind: get("kind"),
        unit: get("unit"),
        minimum: n("minimum"),
        expires: get("expires"),
        lot: get("lot"),
        location: get("location"),
        quality,
      };
      if (
        f.stock.some(
          (s) =>
            s.name.toLowerCase() === item.name.toLowerCase() &&
            s.lot === item.lot,
        )
      )
        throw Error("Item e lote já cadastrados. Use Movimentar estoque.");
      f.stock.push(item);
      if (n("qty"))
        move(f, {
          ...meta(by, date),
          item: item.id,
          kind: "Saldo inicial",
          qty: n("qty", true),
          price: n("price", false, 4),
          lot: "",
          animal: "",
          notes: "",
        });
      break;
    }
    case "movimento": {
      const item = f.stock.find((s) => s.id === get("feed"))!,
        kind = get("kind"),
        qty = n("qty", true),
        input = kind === "Compra" || kind === "Entrada";
      if (!["Compra", "Consumo", "Perda", "Entrada"].includes(kind))
        throw Error("Operação inválida.");
      if (!item) throw Error("Selecione o item de estoque.");
      if (kind === "Consumo" && item.expires && item.expires < date)
        throw Error("Lote vencido. Verifique a validade.");
      const m = {
        ...base,
        item: item.id,
        qty: input ? qty : -qty,
        price: n("price", kind === "Compra", 4),
        kind,
        animal,
        lot: get("lot"),
        notes: get("notes"),
      };
      move(f, m);
      if (kind === "Compra")
        finance(
          "Despesa",
          item.kind,
          "Compra · " + item.name,
          qty * m.price,
          "estoque:" + m.id,
        );
      break;
    }
    case "dieta": {
      const items = f.stock
        .filter((s) => get("item-" + s.id))
        .map((s) => {
          if (
            s.unit !== "kg" ||
            !["Ingrediente", "Ração", "Volumoso"].includes(s.kind)
          )
            throw Error("Use ingredientes em kg nesta formulação.");
          return {
            item: s.id,
            quantity: n("item-" + s.id, true),
            unitCost: balance(f, s.id, date).price,
          };
        });
      if (!items.length) throw Error("Informe ao menos um ingrediente em kg.");
      f.diets.push({
        ...base,
        name: requireField("name"),
        group: requireField("group"),
        items,
      });
      break;
    }
    case "venda": {
      const liters = n("liters", true),
        price = n("price", true, 4),
        customer = requireField("party");
      const toDate =
        sum(
          f.milk.filter((m) => m.date.slice(0, 10) <= date),
          (m) => available(f, m),
        ) -
        sum(
          f.sales.filter((s) => s.date <= date),
          (s) => s.liters,
        );
      if (shortage(f))
        throw Error(
          "O histórico contém entrega acima do volume liberado. Revise as entregas e os tratamentos antes de prosseguir.",
        );
      if (liters > round(toDate, 3) || f.sales.some((s) => s.date > date))
        throw Error(
          "Confira a data e o saldo de leite disponível até a entrega.",
        );
      const rec = receiptData();
      f.sales.push({ ...base, customer, liters, price, ...(rec || {}) });
      finance(
        "Receita",
        "Leite",
        "Venda de leite · " + customer,
        liters * price,
        "venda:" + base.id,
        false,
      );
      break;
    }
    case "ativo": {
      const kind = requireField("kind"),
        name = requireField("name");
      const months = n("months", true, 0),
        residual = n("residual", false, 2),
        rate = n("rate", false, 2);
      const investment = get("investment");
      const purchase = f.finance.find(
        (e) => e.id === investment && e.type === "Investimento",
      );
      if (
        investment &&
        (!purchase ||
          purchase.date > date ||
          f.assets.some((a) => a.investment === investment))
      )
        throw Error(
          "Selecione um investimento anterior ou igual à entrada em uso e ainda não vinculado.",
        );
      const acquisition = purchase?.amount ?? n("value", true, 2);
      if (
        !assetKinds.includes(kind) ||
        months > 1200 ||
        rate > 100 ||
        residual > acquisition
      )
        throw Error(
          "Confira o tipo, a vida útil, o valor residual e a taxa anual.",
        );
      if (
        (kind === "Animal produtivo") !== !!animal ||
        (animal && f.assets.some((a) => a.animal === animal))
      )
        throw Error("Vincule uma única vez o animal produtivo.");
      if (animal) {
        const cow = f.animals.find((a) => a.id === animal)!;
        if (
          (cow.birth && date < cow.birth) ||
          (cow.acquired && date < cow.acquired)
        )
          throw Error(
            "A entrada em uso antecede o nascimento ou a aquisição do animal.",
          );
      }
      if (purchase?.animal && purchase.animal !== animal)
        throw Error("O investimento pertence a outro animal.");
      f.assets.push({
        ...base,
        kind,
        name,
        animal,
        months,
        acquisition,
        residual,
        rate,
        investment,
        retired: "",
        reason: "",
      });
      break;
    }
    case "encerrarAtivo": {
      const asset = f.assets.find((a) => a.id === modal.item);
      if (
        !asset ||
        asset.retired ||
        date < asset.date ||
        date >= maturity(asset.date, asset.months)
      )
        throw Error("Confira o bem e a data de encerramento.");
      const reason = requireField("notes");
      asset.reason = reason;
      asset.retired = date;
      break;
    }
    case "dinheiro":
      finance(
        get("ftype"),
        requireField("category"),
        requireField("description"),
        n("value", true, 2),
      );
      break;
    case "quitar": {
      const e = f.finance.find((x) => x.id === modal.item);
      if (!e || e.paid || e.type === "Custo econômico" || date < e.date)
        throw Error("Confira a data do pagamento e a situação da conta.");
      e.paid = date;
      e.method = get("method");
      const rec = receiptData();
      if (rec) {
        e.receipt = rec.receipt;
        e.receiptName = rec.receiptName;
      }
      break;
    }
    case "correcao": {
      const e = f.finance.find((x) => x.id === modal.item);
      if (!e || e.ref) throw Error("Corrija a operação de origem.");
      if (f.assets.some((a) => a.investment === e.id))
        throw Error(
          "Valor vinculado a um bem. Preserve a base de depreciação.",
        );
      const before = e.amount;
      e.amount = n("value", true, 2);
      f.audit.push({
        id: id(),
        at: base.at,
        by: base.by,
        text:
          e.description +
          " · " +
          before +
          " para " +
          e.amount +
          " · " +
          requireField("notes"),
      });
      break;
    }
    default:
      throw Error("Ação indisponível.");
  }
}
