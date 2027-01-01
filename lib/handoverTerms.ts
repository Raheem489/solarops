import { formatNumber } from "@/lib/currency";
import type { Handover } from "@/types/models";

/** The terms shown to the client before signing. */
export function handoverTerms(
  handover: Pick<Handover, "job_type" | "approved_loads" | "workmanship_warranty_months">,
): string[] {
  return handover.job_type === "solar" ? solarTerms(handover) : generalTerms(handover);
}

function generalTerms({
  workmanship_warranty_months: months,
}: Pick<Handover, "workmanship_warranty_months">): string[] {
  return [
    "The work described has been completed, and I have inspected it.",
    ...(months > 0
      ? [
          `The workmanship warranty lasts ${duration(months)} from the date of signing and covers faults caused by the way the work was done.`,
          "It does not cover misuse, normal wear, or changes and repairs made by anyone else.",
        ]
      : ["No workmanship warranty is included."]),
    "Materials and equipment are covered only by any warranty from their manufacturer or supplier.",
  ];
}

/** Includes the overload protection clause. */
function solarTerms(
  handover: Pick<Handover, "approved_loads" | "workmanship_warranty_months">,
): string[] {
  const watts = handover.approved_loads.reduce((sum, i) => sum + i.running_watts * i.quantity, 0);
  return [
    `This system was designed only for the approved appliances listed, which use ${formatNumber(
      watts,
      0,
    )} W when all are running.`,
    "Plugging in unapproved heavy loads, such as pressing irons, electric cookers or extra air conditioners, voids the workmanship warranty.",
    `The workmanship warranty lasts ${duration(handover.workmanship_warranty_months)} from the date of signing. Equipment is covered separately by its manufacturer or supplier.`,
  ];
}

function duration(months: number): string {
  return `${months} month${months === 1 ? "" : "s"}`;
}
