import { format } from "date-fns";
import { fr } from "date-fns/locale";
import type { Booking } from "../types";

interface BookingCardProps {
  booking: Booking;
  onCancel: (id: string) => void;
  isCancelling?: boolean;
}

export default function BookingCard({
  booking,
  onCancel,
  isCancelling,
}: BookingCardProps) {
  const start = new Date(booking.startTime);
  const end = new Date(booking.endTime);

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-gray-900 truncate">
            {booking.guestName}
          </h4>
          <p className="text-xs text-gray-500 truncate">{booking.guestEmail}</p>
        </div>
        {booking.status === "CONFIRMED" && (
          <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
            Confirmed
          </span>
        )}
        {booking.status === "CANCELLED" && (
          <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
            Cancelled
          </span>
        )}
      </div>

      <div className="mt-3 space-y-1">
        <div className="flex items-center text-sm text-gray-600">
          <svg
            className="mr-2 h-4 w-4 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
            />
          </svg>
          {format(start, "EEEE d MMMM yyyy", { locale: fr })}
        </div>
        <div className="flex items-center text-sm text-gray-600">
          <svg
            className="mr-2 h-4 w-4 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          {format(start, "HH:mm")} - {format(end, "HH:mm")} ({booking.duration}{" "}
          min)
        </div>
      </div>

      {booking.meetLink && (
        <a
          href={booking.meetLink}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center text-sm text-blue-600 hover:text-blue-700"
        >
          <svg
            className="mr-1.5 h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z"
            />
          </svg>
          Join Google Meet
        </a>
      )}

      {booking.notes && (
        <p className="mt-2 text-xs text-gray-500 italic">
          "{booking.notes}"
        </p>
      )}

      {booking.status === "CONFIRMED" && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <button
            onClick={() => onCancel(booking.id)}
            disabled={isCancelling}
            className="text-sm text-red-600 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isCancelling ? "Cancelling..." : "Cancel booking"}
          </button>
        </div>
      )}
    </div>
  );
}
