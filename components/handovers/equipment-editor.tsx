"use client";

import { Plus, Trash2 } from "lucide-react";

import { TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { newEquipment, type updateHandover } from "@/lib/db/handovers";
import type { InstalledEquipment } from "@/types/models";

export function EquipmentEditor({
  equipment,
  canAdd,
  update,
}: {
  equipment: InstalledEquipment[];
  /** Solar equipment comes from the quote; other trades list only what they want on record. */
  canAdd: boolean;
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
    <>
      <ul className="space-y-4">
        {equipment.map((e) => (
          <li key={e.id} className="space-y-4 rounded-2xl border bg-card p-4">
            <TextField
              label="Installed item"
              value={e.description}
              onChange={(description) => change(e.id, () => ({ description }))}
            />
            <TextField
              label="Supplier"
              hint={canAdd ? undefined : "e.g. your Alaba or Wuse distributor"}
              value={e.supplier_name}
              onChange={(supplier_name) => change(e.id, () => ({ supplier_name }))}
            />
            {e.serial_numbers.map((serial, index) => (
              <TextField
                key={index}
                label={e.serial_numbers.length > 1 ? `Serial number ${index + 1}` : "Serial number"}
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
              {canAdd && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  aria-label={`Remove ${e.description || "item"}`}
                  onClick={() =>
                    update((h) => ({ equipment: h.equipment.filter((other) => other.id !== e.id) }))
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
              )}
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
      {canAdd && (
        <Button
          type="button"
          variant="outline"
          className={equipment.length > 0 ? "mt-4 w-full" : "w-full"}
          onClick={() => {
            const item = newEquipment();
            update((h) => ({ equipment: [...h.equipment, item] }));
          }}
        >
          <Plus aria-hidden /> Add installed item
        </Button>
      )}
    </>
  );
}
