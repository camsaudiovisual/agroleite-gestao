import {
  animalName,
  day,
  offsetDay,
  round,
  type Farm,
} from "./domain.ts";

export const GESTATION_DAYS = 283;
export const DRY_OFF_BEFORE_CALVING = 60;
export const DIAGNOSIS_AFTER_SERVICE = 30;
const MAX_DIAGNOSIS_WINDOW = 120;

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(to.slice(0, 10) + "T00:00:00Z") -
      Date.parse(from.slice(0, 10) + "T00:00:00Z")) /
      86400000,
  );

export type ExpectedCalving = {
  animal: string;
  name: string;
  expected: string;
  dryOff: string;
  confirmed: boolean;
  sourceDate: string;
  needsDryOff: boolean;
};

export type PendingDiagnosis = {
  animal: string;
  name: string;
  serviceDate: string;
  daysSince: number;
};

export type CowReproduction = {
  animal: string;
  calvingIntervals: number[];
  averageInterval: number | null;
  servicePeriods: number[];
  averageService: number | null;
  expectedCalving: ExpectedCalving | null;
  pendingDiagnosis: PendingDiagnosis | null;
};

export function cowReproduction(
  f: Farm,
  animalId: string,
  today = day(),
): CowReproduction {
  const cow = f.animals.find((a) => a.id === animalId);
  const events = f.events
    .filter((e) => e.animal === animalId)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));

  const calvings = events.filter((e) => e.kind === "Parto");
  const calvingIntervals: number[] = [];
  for (let i = 1; i < calvings.length; i++) {
    const gap = daysBetween(calvings[i - 1].date, calvings[i].date);
    if (gap > 0) calvingIntervals.push(gap);
  }

  const isService = (k: string) => k === "Inseminação" || k === "Monta natural";
  const servicePeriods: number[] = [];
  for (let i = 0; i < calvings.length; i++) {
    const calvingDate = calvings[i].date;
    const nextCalving = calvings[i + 1]?.date;
    if (nextCalving) {
      // Último serviço efetivo antes do parto seguinte (200 a 320 dias antes), ou o primeiro serviço do ciclo
      const cycleServices = events.filter(
        (e) =>
          isService(e.kind) && e.date > calvingDate && e.date < nextCalving,
      );
      const effective =
        cycleServices
          .slice()
          .reverse()
          .find((s) => {
            const gest = daysBetween(s.date, nextCalving);
            return gest >= 200 && gest <= 320;
          }) ?? cycleServices[0];
      if (effective) {
        const ps = daysBetween(calvingDate, effective.date);
        if (ps > 0) servicePeriods.push(ps);
      }
    } else {
      // Ciclo aberto: se houver diagnóstico de gestação positivo após o parto, usa o serviço imediatamente anterior
      const diag = events
        .slice()
        .reverse()
        .find(
          (e) =>
            e.kind === "Diagnóstico de gestação" &&
            e.date > calvingDate &&
            !/negativ|vazi/i.test(e.notes),
        );
      if (diag) {
        const svc = events
          .slice()
          .reverse()
          .find(
            (e) =>
              isService(e.kind) && e.date > calvingDate && e.date <= diag.date,
          );
        if (svc) {
          const ps = daysBetween(calvingDate, svc.date);
          if (ps > 0) servicePeriods.push(ps);
        }
      }
    }
  }

  let expectedCalving: ExpectedCalving | null = null;
  let pendingDiagnosis: PendingDiagnosis | null = null;

  if (cow && cow.status === "Ativo" && cow.sex === "Fêmea") {
    const lastEnd = events
      .slice()
      .reverse()
      .find((e) => e.kind === "Parto" || e.kind === "Aborto")?.date;
    const afterEnd = events.filter((e) => !lastEnd || e.date > lastEnd);
    const lastService = afterEnd
      .slice()
      .reverse()
      .find((e) => isService(e.kind));
    const lastDiag = afterEnd
      .slice()
      .reverse()
      .find(
        (e) =>
          e.kind === "Diagnóstico de gestação" &&
          (!lastService || e.date >= lastService.date),
      );
    const negative = !!lastDiag && /negativ|vazi/i.test(lastDiag.notes);

    if (lastDiag && !negative) {
      const expected =
        lastDiag.due ||
        (lastService ? offsetDay(lastService.date, GESTATION_DAYS) : "");
      if (expected && daysBetween(today, expected) >= -30) {
        const dryOff = offsetDay(expected, -DRY_OFF_BEFORE_CALVING);
        expectedCalving = {
          animal: cow.id,
          name: animalName(f, cow.id),
          expected,
          dryOff,
          confirmed: true,
          sourceDate: lastService?.date || lastDiag.date,
          needsDryOff: cow.category === "Vaca em lactação",
        };
      }
    } else if (lastService && !lastDiag) {
      const since = daysBetween(lastService.date, today);
      if (since >= DIAGNOSIS_AFTER_SERVICE && since <= MAX_DIAGNOSIS_WINDOW) {
        pendingDiagnosis = {
          animal: cow.id,
          name: animalName(f, cow.id),
          serviceDate: lastService.date,
          daysSince: since,
        };
      }
      const expected =
        lastService.due || offsetDay(lastService.date, GESTATION_DAYS);
      if (daysBetween(today, expected) >= -15 && since <= GESTATION_DAYS + 15) {
        const dryOff = offsetDay(expected, -DRY_OFF_BEFORE_CALVING);
        expectedCalving = {
          animal: cow.id,
          name: animalName(f, cow.id),
          expected,
          dryOff,
          confirmed: false,
          sourceDate: lastService.date,
          needsDryOff: cow.category === "Vaca em lactação",
        };
      }
    }
  }

  const avg = (arr: number[]) =>
    arr.length ? round(arr.reduce((a, b) => a + b, 0) / arr.length, 1) : null;

  return {
    animal: animalId,
    calvingIntervals,
    averageInterval: avg(calvingIntervals),
    servicePeriods,
    averageService: avg(servicePeriods),
    expectedCalving,
    pendingDiagnosis,
  };
}

export function reproductionSummary(f: Farm, today = day()) {
  const intervals: number[] = [];
  const services: number[] = [];
  const calvings: ExpectedCalving[] = [];
  const diagnoses: PendingDiagnosis[] = [];

  for (const a of f.animals) {
    if (a.sex !== "Fêmea") continue;
    const stats = cowReproduction(f, a.id, today);
    intervals.push(...stats.calvingIntervals);
    services.push(...stats.servicePeriods);
    if (stats.expectedCalving) calvings.push(stats.expectedCalving);
    if (stats.pendingDiagnosis) diagnoses.push(stats.pendingDiagnosis);
  }

  calvings.sort((a, b) => a.expected.localeCompare(b.expected));
  diagnoses.sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));

  const dryOffs = calvings
    .filter((c) => c.needsDryOff)
    .sort((a, b) => a.dryOff.localeCompare(b.dryOff));

  const avg = (arr: number[]) =>
    arr.length ? round(arr.reduce((a, b) => a + b, 0) / arr.length, 1) : null;

  return {
    averageInterval: avg(intervals),
    intervalCount: intervals.length,
    averageService: avg(services),
    serviceCount: services.length,
    calvings,
    dryOffs,
    diagnoses,
  };
}
