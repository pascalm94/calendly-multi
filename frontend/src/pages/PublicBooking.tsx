import { useState, useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  format,
  addMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  isSameMonth,
  isSameDay,
  isToday,
  isBefore,
  startOfDay,
} from "date-fns";
import clsx from "clsx";
import toast from "react-hot-toast";
import { availabilityApi, bookingApi } from "../lib/api";
import TimeSlotPicker from "../components/TimeSlotPicker";
import LoadingSpinner from "../components/LoadingSpinner";
import type { TimeSlot, Booking } from "../types";

const TIMEZONE_OPTIONS = [
  "Europe/Paris",
  "Europe/London",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
];

export default function PublicBooking() {
  const { username } = useParams<{ username: string }>();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );
  const [step, setStep] = useState<"select" | "form" | "confirmed">("select");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(
    null
  );

  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

  const {
    data: slots,
    isLoading: slotsLoading,
    isError: slotsError,
  } = useQuery({
    queryKey: ["slots", username, dateStr],
    queryFn: () => availabilityApi.getSlots(username!, dateStr),
    enabled: !!selectedDate && !!username,
  });

  const bookMutation = useMutation({
    mutationFn: bookingApi.create,
    onSuccess: (data) => {
      setConfirmedBooking(data);
      setStep("confirmed");
      toast.success("Meeting booked!");
    },
    onError: () => {
      toast.error("Failed to book meeting. Please try again.");
    },
  });

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const days: Date[] = [];
    let day = calStart;
    while (day <= calEnd) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [currentMonth]);

  const handleDateSelect = (date: Date) => {
    if (isBefore(date, startOfDay(new Date()))) return;
    setSelectedDate(date);
    setSelectedSlot(null);
  };

  const handleSlotSelect = (slot: TimeSlot) => {
    setSelectedSlot(slot);
  };

  const handleContinue = () => {
    if (selectedSlot) {
      setStep("form");
    }
  };

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !username) return;

    bookMutation.mutate({
      username,
      guestName,
      guestEmail,
      startTime: selectedSlot.start,
      duration: 30,
      notes: notes || undefined,
      timezone,
    });
  };

  const handleBack = () => {
    setStep("select");
  };

  if (step === "confirmed" && confirmedBooking) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
            <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-green-100 text-green-600 mb-4">
              <svg
                className="h-8 w-8"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">
              Meeting confirmed!
            </h2>
            <p className="text-gray-500 mb-6">
              A confirmation email has been sent to {confirmedBooking.guestEmail}
            </p>
            <div className="bg-gray-50 rounded-xl p-4 text-left space-y-2 mb-6">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Date</span>
                <span className="font-medium text-gray-900">
                  {format(new Date(confirmedBooking.startTime), "EEEE, MMMM d yyyy")}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Time</span>
                <span className="font-medium text-gray-900">
                  {format(new Date(confirmedBooking.startTime), "HH:mm")} -{" "}
                  {format(new Date(confirmedBooking.endTime), "HH:mm")}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Duration</span>
                <span className="font-medium text-gray-900">
                  {confirmedBooking.duration} min
                </span>
              </div>
            </div>
            {confirmedBooking.meetLink && (
              <a
                href={confirmedBooking.meetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
              >
                <svg
                  className="h-4 w-4"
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
          </div>
        </div>
      </div>
    );
  }

  if (step === "form") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-lg p-8">
            <button
              onClick={handleBack}
              className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 mb-4"
            >
              <svg
                className="h-4 w-4 mr-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
                />
              </svg>
              Back
            </button>

            <h2 className="text-xl font-bold text-gray-900 mb-1">
              Your details
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              {selectedDate && format(selectedDate, "EEEE, MMMM d")} at{" "}
              {selectedSlot &&
                new Date(selectedSlot.start).toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: timezone,
                })}
            </p>

            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="john@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                  placeholder="Anything you'd like to discuss..."
                />
              </div>
              <button
                type="submit"
                disabled={bookMutation.isPending}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
              >
                {bookMutation.isPending && <LoadingSpinner size="sm" />}
                {bookMutation.isPending ? "Booking..." : "Confirm booking"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-3xl">
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          {/* Header */}
          <div className="bg-blue-500 px-6 py-5 text-white">
            <h1 className="text-xl font-bold">Book a meeting</h1>
            <p className="text-blue-100 text-sm mt-1">
              Schedule a 30-minute meeting with{" "}
              <span className="font-semibold text-white">{username}</span>
            </p>
          </div>

          <div className="p-6">
            {/* Timezone */}
            <div className="mb-6">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                Your timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Calendar */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold text-gray-900">
                    {format(currentMonth, "MMMM yyyy")}
                  </h2>
                  <div className="flex gap-1">
                    <button
                      onClick={() =>
                        setCurrentMonth((m) => addMonths(m, -1))
                      }
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15.75 19.5 8.25 12l7.5-7.5"
                        />
                      </svg>
                    </button>
                    <button
                      onClick={() =>
                        setCurrentMonth((m) => addMonths(m, 1))
                      }
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m8.25 4.5 7.5 7.5-7.5 7.5"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                    <div
                      key={d}
                      className="py-1.5 text-xs font-medium text-gray-500"
                    >
                      {d}
                    </div>
                  ))}
                  {calendarDays.map((day) => {
                    const inMonth = isSameMonth(day, currentMonth);
                    const isPast = isBefore(day, startOfDay(new Date()));
                    const selected =
                      selectedDate && isSameDay(day, selectedDate);
                    const today = isToday(day);

                    return (
                      <button
                        key={day.toISOString()}
                        onClick={() => handleDateSelect(day)}
                        disabled={!inMonth || isPast}
                        className={clsx(
                          "py-2 text-sm rounded-lg transition-colors",
                          !inMonth && "invisible",
                          inMonth && isPast && "text-gray-300 cursor-not-allowed",
                          inMonth &&
                            !isPast &&
                            !selected &&
                            "text-gray-700 hover:bg-blue-50",
                          selected && "bg-blue-500 text-white font-semibold",
                          today && !selected && "font-semibold text-blue-600"
                        )}
                      >
                        {format(day, "d")}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Slots */}
              <div>
                <h2 className="font-semibold text-gray-900 mb-3">
                  {selectedDate
                    ? format(selectedDate, "EEEE, MMMM d")
                    : "Select a date"}
                </h2>

                {!selectedDate && (
                  <p className="text-sm text-gray-400 py-8 text-center">
                    Pick a date on the calendar to see available times.
                  </p>
                )}

                {selectedDate && slotsLoading && (
                  <LoadingSpinner className="py-8" />
                )}

                {selectedDate && slotsError && (
                  <div className="bg-red-50 rounded-lg p-4 text-center">
                    <p className="text-sm text-red-600">
                      Failed to load available times.
                    </p>
                  </div>
                )}

                {selectedDate && !slotsLoading && !slotsError && slots && (
                  <>
                    <TimeSlotPicker
                      slots={slots}
                      selectedSlot={selectedSlot}
                      onSelect={handleSlotSelect}
                    />
                    {selectedSlot && (
                      <button
                        onClick={handleContinue}
                        className="w-full mt-4 px-4 py-2.5 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
                      >
                        Continue
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
