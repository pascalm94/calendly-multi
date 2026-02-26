import { useState, useMemo, useEffect } from "react";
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
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
  const monthStr = format(currentMonth, "yyyy-MM");

  const { data: publicInfo, isError: userNotFound } = useQuery({
    queryKey: ["availability-days", username],
    queryFn: () => availabilityApi.getPublicDays(username!),
    enabled: !!username,
    retry: false,
  });

  const availableDays = publicInfo?.days;
  const meetingDuration = publicInfo?.meetingDuration ?? 30;
  const hostName = publicInfo?.name ?? username;
  const hostAvatarUrl = publicInfo?.avatarUrl ?? "/portrait.png";

  const { data: fullDatesData } = useQuery({
    queryKey: ["month-full", username, monthStr],
    queryFn: () => availabilityApi.getMonthFullDates(username!, monthStr),
    enabled: !!username,
  });

  const [localFullDates, setLocalFullDates] = useState<Set<string>>(new Set());

  useEffect(() => {
    setLocalFullDates(new Set());
  }, [monthStr]);

  const {
    data: slots,
    isLoading: slotsLoading,
    isError: slotsError,
  } = useQuery({
    queryKey: ["slots", username, dateStr],
    queryFn: () => availabilityApi.getSlots(username!, dateStr),
    enabled: !!selectedDate && !!username,
  });

  useEffect(() => {
    if (dateStr && slots !== undefined && slots.length === 0) {
      setLocalFullDates((prev) => {
        if (prev.has(dateStr)) return prev;
        const next = new Set(prev);
        next.add(dateStr);
        return next;
      });
    }
  }, [slots, dateStr]);

  const fullDates = new Set([...(fullDatesData ?? []), ...localFullDates]);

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
    if (selectedSlot) setStep("form");
  };

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !username) return;
    bookMutation.mutate({
      username,
      guestName,
      guestEmail,
      startTime: selectedSlot.start,
      duration: meetingDuration,
      notes: notes || undefined,
      timezone,
    });
  };

  const handleBack = () => setStep("select");

  // ── Page: user not found ───────────────────────────────────────────────────
  if (userNotFound) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-slate-200 text-slate-400 mb-6">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Page introuvable</h1>
          <p className="text-slate-500">
            L'utilisateur <span className="font-semibold text-slate-700">@{username}</span> n'existe pas ou n'a pas de page de réservation.
          </p>
        </div>
      </div>
    );
  }

  // ── Page: confirmed ────────────────────────────────────────────────────────
  if (step === "confirmed" && confirmedBooking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-md border border-slate-100 p-8 text-center">
            <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-emerald-100 text-emerald-600 mb-5">
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-1">You're confirmed!</h2>
            <p className="text-slate-500 text-sm mb-6">
              A confirmation email has been sent to <span className="font-medium text-slate-700">{confirmedBooking.guestEmail}</span>
            </p>

            <div className="bg-slate-50 rounded-xl p-4 text-left space-y-3 mb-6 border border-slate-100">
              <div className="flex items-center gap-3 text-sm">
                <svg className="h-4 w-4 text-slate-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
                </svg>
                <span className="text-slate-500">Date</span>
                <span className="ml-auto font-medium text-slate-900">
                  {format(new Date(confirmedBooking.startTime), "EEEE, MMMM d yyyy")}
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <svg className="h-4 w-4 text-slate-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
                <span className="text-slate-500">Time</span>
                <span className="ml-auto font-medium text-slate-900">
                  {format(new Date(confirmedBooking.startTime), "HH:mm")} – {format(new Date(confirmedBooking.endTime), "HH:mm")}
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <svg className="h-4 w-4 text-slate-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
                <span className="text-slate-500">Duration</span>
                <span className="ml-auto font-medium text-slate-900">{confirmedBooking.duration} min</span>
              </div>
            </div>

            {confirmedBooking.meetLink && (
              <a
                href={confirmedBooking.meetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" />
                </svg>
                Join Google Meet
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Page: form ─────────────────────────────────────────────────────────────
  if (step === "form") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Header */}
          <div className="text-center mb-6">
            <img src={hostAvatarUrl} alt={hostName} className="h-16 w-16 rounded-full object-cover mx-auto mb-3 ring-4 ring-white shadow-md" />
            <h1 className="text-xl font-bold text-slate-900">Book a Meeting</h1>
            <p className="text-sm text-slate-500 mt-0.5">with <span className="font-medium text-indigo-600">{hostName}</span></p>
          </div>

          <div className="bg-white rounded-2xl shadow-md border border-slate-100 p-6">
            {/* Selected slot summary */}
            <div className="flex items-center gap-3 bg-indigo-50 rounded-xl p-3 mb-5">
              <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center flex-shrink-0">
                <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-indigo-900">
                  {selectedDate && format(selectedDate, "EEEE, MMMM d")}
                </p>
                <p className="text-xs text-indigo-600">
                  {selectedSlot && new Date(selectedSlot.start).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: timezone,
                  })}
                  {" · "}{meetingDuration} min
                </p>
              </div>
              <button
                onClick={handleBack}
                className="ml-auto text-xs text-indigo-500 hover:text-indigo-700 font-medium"
              >
                Change
              </button>
            </div>

            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                  placeholder="Your full name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Notes <span className="text-slate-400 font-normal">(optional)</span></label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition resize-none"
                  placeholder="What would you like to discuss?"
                />
              </div>
              <button
                type="submit"
                disabled={bookMutation.isPending}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 shadow-sm"
              >
                {bookMutation.isPending && <LoadingSpinner size="sm" />}
                {bookMutation.isPending ? "Confirming…" : "Confirm booking"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ── Page: select (main) ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      {/* Header */}
      <div className="text-center mb-8">
        <img
          src={hostAvatarUrl}
          alt={hostName}
          className="h-20 w-20 rounded-full object-cover mx-auto mb-4 ring-4 ring-white shadow-lg"
        />
        <p className="text-sm text-slate-500 mb-1">{hostName}'s Booking Page</p>
        <h1 className="text-3xl font-bold text-slate-900">Book a Meeting</h1>
        <p className="text-slate-500 mt-1">with <span className="font-medium text-indigo-600">{hostName}</span></p>
      </div>

      {/* Main card */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-md border border-slate-100 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">

          {/* Col 1 — Meeting info */}
          <div className="p-6 lg:p-8">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">Meeting details</h2>
            <p className="text-sm text-slate-600 mb-6">
              A {meetingDuration}-minute meeting with {hostName}.
            </p>

            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                  <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Duration</p>
                  <p className="text-sm font-semibold text-slate-800">{meetingDuration}m</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                  <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Videoconference</p>
                  <p className="text-sm font-semibold text-slate-800">Google Meet</p>
                </div>
              </div>

              {/* Timezone selector */}
              <div className="flex items-start gap-3 pt-2 border-t border-slate-100">
                <div className="h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418" />
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-xs text-slate-400 mb-1">Timezone</p>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full text-sm text-slate-700 border border-slate-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Col 2 — Calendar */}
          <div className="p-6 lg:p-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-800">
                {format(currentMonth, "MMMM yyyy")}
              </h2>
              <div className="flex gap-1">
                <button
                  onClick={() => setCurrentMonth((m) => addMonths(m, -1))}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                  </svg>
                </button>
                <button
                  onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
              </div>
            </div>

            <p className="text-xs font-medium text-slate-400 mb-2">Select a day</p>

            <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <div key={i} className="py-1 text-xs font-medium text-slate-400">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {calendarDays.map((day) => {
                const inMonth = isSameMonth(day, currentMonth);
                const isPast = isBefore(day, startOfDay(new Date()));
                const selected = selectedDate && isSameDay(day, selectedDate);
                const today = isToday(day);
                const dayOfWeek = day.getDay();
                const dayStr = format(day, "yyyy-MM-dd");
                const isUnavailable =
                  (availableDays !== undefined && !availableDays.includes(dayOfWeek)) ||
                  fullDates.has(dayStr);

                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => handleDateSelect(day)}
                    disabled={!inMonth || isPast || isUnavailable}
                    className={clsx(
                      "h-8 w-full text-sm rounded-lg transition-all font-medium",
                      !inMonth && "invisible",
                      inMonth && (isPast || isUnavailable) && "text-slate-200 cursor-not-allowed",
                      inMonth && !isPast && !isUnavailable && !selected && "text-slate-700 hover:bg-indigo-50 hover:text-indigo-600",
                      selected && "bg-indigo-600 text-white shadow-sm",
                      today && !selected && !isUnavailable && "text-indigo-600 font-bold"
                    )}
                  >
                    {format(day, "d")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Col 3 — Time slots */}
          <div className="p-6 lg:p-8">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Select a time</h2>
            {timezone && (
              <p className="text-xs text-slate-400 mb-4">({timezone})</p>
            )}

            {!selectedDate && (
              <p className="text-sm text-slate-400 text-center py-12">
                ← Pick a date first
              </p>
            )}

            {selectedDate && slotsLoading && (
              <div className="flex justify-center py-12">
                <LoadingSpinner />
              </div>
            )}

            {selectedDate && slotsError && (
              <div className="bg-red-50 rounded-xl p-4 text-center">
                <p className="text-sm text-red-600">Failed to load times.</p>
              </div>
            )}

            {selectedDate && !slotsLoading && !slotsError && slots && (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {slots.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">No slots available.</p>
                ) : (
                  slots.map((slot) => {
                    const time = new Date(slot.start).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: timezone,
                    });
                    const isSelected = selectedSlot?.start === slot.start;
                    return (
                      <button
                        key={slot.start}
                        onClick={() => handleSlotSelect(slot)}
                        className={clsx(
                          "w-full text-sm py-2.5 px-4 rounded-xl border transition-all font-medium text-left",
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                            : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50"
                        )}
                      >
                        {time}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {selectedSlot && (
              <button
                onClick={handleContinue}
                className="w-full mt-4 px-4 py-3 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
              >
                Continue →
              </button>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
