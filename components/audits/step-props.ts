import type { updateAudit } from "@/lib/db/audits";
import type { LoadItem } from "@/lib/solarMath";

export interface StepProps {
  items: LoadItem[];
  update: (change: Parameters<typeof updateAudit>[1]) => void;
}
