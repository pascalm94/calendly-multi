import clsx from "clsx";
import type { TimeSlot } from "../types";

interface TimeSlotPickerProps {
  slots: TimeSlot[];
  selectedSlot: TimeSlot | null;
  onSelect: (slot: TimeSlot) => void;
}

export default function TimeSlotPicker({
  slots,
  selectedSlot,
  onSelect,
}: TimeSlotPickerProps) {
  if (slots.length === 0) {
    return (
      <p className="text-sm text-gray-500 text-center py-4">
        No available slots for this date.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto">
      {slots.map((slot) => {
        const time = new Date(slot.start).toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
        });
        const isSelected =
          selectedSlot?.start === slot.start && selectedSlot?.end === slot.end;
        return (
          <button
            key={slot.start}
            onClick={() => onSelect(slot)}
            className={clsx(
              "py-2 px-3 text-sm rounded-lg border transition-colors font-medium",
              isSelected
                ? "bg-blue-500 text-white border-blue-500"
                : "bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50"
            )}
          >
            {time}
          </button>
        );
      })}
    </div>
  );
}
