import { day, offsetDay, meta, newData } from "./domain.ts";
export function demo() {
  const data = newData(),
    f = data.farms[0];
  data.owner = "Exemplo";
  const today = day(),
    yesterday = offsetDay(today, -1),
    past = offsetDay(today, -12),
    booking = (date = today) => meta("Exemplo", date);
  f.name = "Fazenda Boa Esperança";
  f.area = 28;
  f.city = "Arapoti";
  f.state = "PR";
  const tag = ["0421", "0387", "0514", "0298"];
  f.animals = ["Jasmim", "Canela", "Estrela", "Morena"].map((name, i) => ({
    ...booking(past),
    name,
    tag: tag[i],
    category: ["Vaca em lactação", "Vaca em lactação", "Novilha", "Vaca seca"][
      i
    ],
    breed: ["Girolando", "Holandesa", "Girolando", "Jersey"][i],
    sex: "Fêmea",
    birth: "",
    origin: "Nascida na propriedade",
    lot: i < 2 ? "Lote 1" : "",
    status: "Ativo",
  }));
  for (let i = 0; i < 7; i++) {
    const date = offsetDay(today, i - 6);
    const batch = booking().id;
    for (let j = 0; j < 2; j++)
      f.milk.push({
        ...booking(date + "T06:00"),
        shift: "Manhã",
        animal: f.animals[j].id,
        liters: [
          [20.5, 18.5, 23, 19.5, 21.7, 28, 28.4],
          [19, 24, 20, 23, 26, 23.8, 31.2],
        ][j][i],
        discard: 0,
        internal: 0,
        reason: "",
        batch,
      });
  }
  const until = offsetDay(today, 2) + "T18:00";
  f.health.push({
    ...booking(yesterday),
    animal: f.animals[3].id,
    kind: "Tratamento",
    drug: "Tratamento de exemplo",
    ingredient: "",
    dose: "",
    route: "",
    first: yesterday + "T08:00",
    last: yesterday + "T18:00",
    until,
    meatUntil: "",
    notes: "Prazo fictício para demonstração.",
  });
  f.tasks.push(
    {
      ...booking(),
      title: "Pesar a novilha Estrela",
      animal: f.animals[2].id,
      done: false,
    },
    {
      ...booking(offsetDay(today, 1)),
      title: "Conferir o silo de milho",
      animal: "",
      done: false,
    },
  );
  const feed = {
    ...booking(past),
    kind: "Volumoso",
    name: "Silagem de milho",
    unit: "kg",
    minimum: 280,
    lot: "Silo 1",
    location: "Silo Trincheira Norte",
    quality: "Boa",
    expires: "",
  };
  f.stock.push(feed);
  f.moves.push(
    {
      ...booking(past),
      item: feed.id,
      kind: "Saldo inicial",
      price: 0.32,
      qty: 350,
      animal: "",
      notes: "",
      lot: "",
    },
    {
      ...booking(),
      item: feed.id,
      kind: "Consumo",
      price: 0.32,
      qty: -80,
      animal: "",
      notes: "",
      lot: "Lote 1",
    },
  );
  f.diets.push({
    ...booking(past),
    name: "Lactação Alta",
    group: "Lote 1",
    items: [{ item: feed.id, quantity: 28, unitCost: 0.32 }],
  });
  const p1 = {
    ...booking(past),
    name: "Piquete 1 · Baixada",
    area: 2.5,
    grass: "Mombaça",
    limit: 4,
    restDays: 28,
  };
  const p2 = {
    ...booking(past),
    name: "Piquete 2 · Morro",
    area: 3.0,
    grass: "Tifton 85",
    limit: 4.5,
    restDays: 25,
  };
  f.paddocks.push(p1, p2);
  f.paddockEvents.push(
    {
      ...booking(offsetDay(today, -3)),
      paddock: p1.id,
      kind: "Entrada",
      lot: "Lote 1",
      headCount: 12,
      product: "",
      dose: "",
      notes: "Pastejo rotacionado",
    },
    {
      ...booking(offsetDay(today, -12)),
      paddock: p2.id,
      kind: "Saída",
      lot: "Lote 1",
      headCount: 12,
      product: "",
      dose: "",
      notes: "",
    },
    {
      ...booking(offsetDay(today, -10)),
      paddock: p2.id,
      kind: "Adubação",
      lot: "",
      headCount: 0,
      product: "Ureia 45%",
      dose: "120 kg/ha",
      notes: "Cobertura pós-pastejo",
    },
  );
  f.events.push(
    {
      ...booking(offsetDay(today, -35)),
      animal: f.animals[0].id,
      kind: "Inseminação",
      notes: "Touro Holandês #14",
      due: "",
    },
    {
      ...booking(offsetDay(today, -225)),
      animal: f.animals[1].id,
      kind: "Inseminação",
      notes: "Touro Girolando #09",
      due: "",
    },
    {
      ...booking(offsetDay(today, -180)),
      animal: f.animals[1].id,
      kind: "Diagnóstico de gestação",
      notes: "Positivo",
      due: offsetDay(today, 58),
    },
  );
  for (const [type, description, amount] of [
    ["Despesa", "Energia elétrica", 175.5],
    ["Receita", "Leite entregue à cooperativa", 640],
  ] as const)
    f.finance.push({
      ...booking(),
      type,
      description,
      category: type === "Despesa" ? "Energia" : "Leite",
      amount,
      due: today,
      paid: today,
      party: "",
      method: "",
      ref: "",
      center: "",
    });
  return data;
}
