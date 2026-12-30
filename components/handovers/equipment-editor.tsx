"use client";

import { Plus } from "lucide-react";

import { TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import type { updateHandover } from "@/lib/db/handovers";
import type { InstalledEquipment } from "@/types/models";

export function EquipmentEditor({
  equipment,
  update,
}: {
  equipment: InstalledEquipment[];
  update: (change: Parameters<typeof updateHandover>[1]) => void;
}) {
  function change(
    id: string,
    changes: (current: InstalledEquipment) => Partial<InstalledEquipment>,
  ) {
    update((handover) => ({
      equipment: handover.equipment.map((e) => (e.id === id ? { ...e, ...changes(e) } : e)),
    }));
  }

  return (
    <ul className="space-y-4">
      {equipment.map((e) => (
        <li key={e.id} className="space-y-4 rounded-lg border p-4">
          <TextField
            label="Installed item"
            value={e.description}
            onChange={(description) => change(e.id, () => ({ description }))}
          />
          <TextField
            label="Supplier"
            hint="e.g. your Alaba or Wuse distributor"
            value={e.supplier_name}
            onChange={(supplier_name) => change(e.id, () => ({ supplier_name }))}
          />
          {e.serial_numbers.map((serial, index) => (
            <TextField
              key={index}
              label={
                e.serial_numbers.length > 1 ? `Serial number ${index + 1}` : "Serial number"
              }
              value={serial}
              onChange={(value) =>
                change(e.id, (current) => ({
                  serial_numbers: current.serial_numbers.map((s, i) => (i === index ? value : s)),
                }))
              }
            />
          ))}
          <div className="flex flex-wrap gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                change(e.id, (current) => ({ serial_numbers: [...current.serial_numbers, ""] }))
              }
            >
              <Plus aria-hidden /> Add unit
            </Button>
            {e.serial_numbers.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  change(e.id, (current) => ({
                    serial_numbers: current.serial_numbers.slice(0, -1),
                  }))
                }
              >
                Remove last unit
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
