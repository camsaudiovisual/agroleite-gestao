import assert from "node:assert/strict";
import test from "node:test";
import { demo } from "../src/demo.ts";
import { questions, choices, answer } from "../src/assistant.ts";
import { day, offsetDay, brl, vol } from "../src/domain.ts";
const today = day(),
  yesterday = offsetDay(today, -1);
test("O assistente usa o intervalo e as médias dos dias de ordenha", () => {
  const f = demo().farms[0],
    ask = (i, start = today, end = today) =>
      answer(f, start, end, true, questions[i]);
  const best = ask(0).facts;
  assert.match(best[0].name, /Canela/);
  assert.equal(best[0].value, vol(31.2) + "/dia");
  assert.match(ask(1).facts[0].name, /Jasmim/);
  assert.match(ask(0, yesterday, yesterday).facts[0].name, /Jasmim/);
  assert.equal(ask(2).facts[0].value, "270 kg");
  assert.equal(ask(2, yesterday, yesterday).facts[0].value, "350 kg");
  assert.equal(ask(3).facts[0].value, brl(25.6));
  assert.equal(ask(4).facts[0].value, brl(201.1 / 59.6));
  assert.equal(ask(5).facts.at(-1).value, brl(464.5));
  assert.equal(
    answer(f, today, today, true, "CUSTO POR LITRO?").facts[0].value,
    ask(4).facts[0].value,
  );
});
test("Sem permissão, base suficiente ou pergunta reconhecida, a consulta não inventa valores", () => {
  const f = demo().farms[0];
  assert.equal(choices(false).length, 3);
  for (const q of questions.slice(3)) {
    const result = answer(f, today, today, false, q);
    assert.equal(result.facts.length, 0);
    assert.match(result.note, /perfil/);
  }
  assert.match(
    answer(f, today, today, true, "Qual remédio para mastite?").note,
    /veterinário/,
  );
  assert.equal(
    answer(f, today, today, true, "Qual o custo por litro de outra fazenda?")
      .facts.length,
    0,
  );
  f.milk = [];
  assert.match(
    answer(f, today, today, true, questions[0]).note,
    /insuficientes/,
  );
  assert.match(
    answer(f, today, today, true, questions[4]).note,
    /insuficientes/,
  );
  assert.equal(answer(f, today, yesterday, true, questions[3]).facts.length, 0);
});
