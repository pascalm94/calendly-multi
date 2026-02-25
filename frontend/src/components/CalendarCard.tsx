import type { CalendarConnection } from "../types";

interface CalendarCardProps {
  calendar: CalendarConnection;
  onToggle: (id: string, isActive: boolean) => void;
  onDisconnect: (id: string) => void;
  isToggling?: boolean;
  isDisconnecting?: boolean;
}

export default function CalendarCard({
  calendar,
  onToggle,
  onDisconnect,
  isToggling,
  isDisconnecting,
}: CalendarCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div className="flex items-center min-w-0">
          <div
            className="h-3 w-3 rounded-full mr-3 flex-shrink-0"
            style={{ backgroundColor: calendar.color || "#3B82F6" }}
          />
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-gray-900 truncate">
              {calendar.calendarName}
            </h4>
            <p className="text-xs text-gray-500 truncate">
              {calendar.googleCalendarId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 ml-4 flex-shrink-0">
          <button
            onClick={() => onToggle(calendar.id, !calendar.isActive)}
            disabled={isToggling}
            className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
            style={{
              backgroundColor: calendar.isActive ? "#3B82F6" : "#D1D5DB",
            }}
            aria-label={calendar.isActive ? "Disable" : "Enable"}
          >
            <span
              className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out"
              style={{
                transform: calendar.isActive
                  ? "translateX(1.25rem)"
                  : "translateX(0)",
              }}
            />
          </button>

          <button
            onClick={() => onDisconnect(calendar.id)}
            disabled={isDisconnecting}
            className="text-sm text-red-500 hover:text-red-700 disabled:opacity-50"
          >
            {isDisconnecting ? "..." : "Disconnect"}
          </button>
        </div>
      </div>
    </div>
  );
}
