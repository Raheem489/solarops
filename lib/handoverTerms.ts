import { formatNumber } from "@/lib/currency";
import type { Handover } from "@/types/models";

/** The overload protection clause and warranty terms shown to the client before signing. */
export function handoverTerms(
  handover: Pick<Handover, "approved_loads" | "workmanship_warranty_months">,
): string[] {
  const watts = handover.approved_loads.reduce((sum, i) => sum + i.running_watts * i.quantity, 0);
  const months = handover.workmanship_warranty_months;
  return [
    `This system was designed only for the approved appliances listed, which use ${formatNumber(
      watts,
      0,
    )} W when all are running.`,
    "Plugging in unapproved heavy loads, such as pressing irons, electric cookers or extra air conditioners, voids the workmanship warranty.",
    `The workmanship warranty lasts ${months} month${months === 1 ? "" : "s"} from the date of signing. Equipment is covered separately by its manufacturer or supplier.`,
  ];
}
