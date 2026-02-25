import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import clsx from "clsx";
import { availabilityApi } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../stores/authStore";
import LoadingSpinner from "../components/LoadingSpinner";
import type { AvailabilityRule } from "../types";

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DURATIONS = [15, 30, 45, 60];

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

interface DayConfig {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

const DEFAULT_DAYS: DayConfig[] = DAYS.map((_, i) => ({
  dayOfWeek: i,
  startTime: "09:00",
  endTime: "17:00",
  isActive: i >= 1 && i <= 5,
}));

export default function Availability() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const updateUser = useAuthStore((s) => s.updateUser);
  const [days, setDays] = useState<DayConfig[]>(DEFAULT_DAYS);
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );
  const [duration, setDuration] = useState(30);
  const [hasChanges, setHasChanges] = useState(false);

  // Initialise la durée depuis le profil utilisateur
  useEffect(() => {
    if (user?.meetingDuration) {
      setDuration(user.meetingDuration);
    }
  }, [user?.meetingDuration]);

  const {
    data: rules,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["availability"],
    queryFn: availabilityApi.get,
  });

  useEffect(() => {
    if (rules && rules.length > 0) {
      const mapped = DEFAULT_DAYS.map((def) => {
        const rule = rules.find(
          (r: AvailabilityRule) => r.dayOfWeek === def.dayOfWeek
        );
        if (rule) {
          return {
            dayOfWeek: rule.dayOfWeek,
            startTime: rule.startTime,
            endTime: rule.endTime,
            isActive: rule.isActive,
          };
        }
        return def;
      });
      setDays(mapped);
      setHasChanges(false);
    }
  }, [rules]);

  const saveMutation = useMutation({
    mutationFn: ({ rules, dur }: { rules: Omit<AvailabilityRule, "id" | "userId">[]; dur: number }) =>
      availabilityApi.save(rules, dur),
    onSuccess: (_, { dur }) => {
      updateUser({ meetingDuration: dur });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast.success("Availability saved");
      setHasChanges(false);
    },
    onError: () => {
      toast.error("Failed to save availability");
    },
  });

  const updateDay = (index: number, updates: Partial<DayConfig>) => {
    setDays((prev) =>
      prev.map((d, i) => (i === index ? { ...d, ...updates } : d))
    );
    setHasChanges(true);
  };

  const handleSave = () => {
    saveMutation.mutate({ rules: days, dur: duration });
  };

  if (isLoading) {
    return <LoadingSpinner className="py-24" size="lg" />;
  }

  if (isError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
        <p className="text-red-700 mb-3">Failed to load availability</p>
        <button
          onClick={() => refetch()}
          className="text-sm text-red-600 underline hover:text-red-700"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Availability</h1>
          <p className="text-gray-500 mt-1">
            Set your weekly schedule. Guests can only book during these hours.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={!hasChanges || saveMutation.isPending}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saveMutation.isPending && <LoadingSpinner size="sm" />}
          Save
        </button>
      </div>

      {/* Settings row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Timezone
          </label>
          <select
            value={timezone}
            onChange={(e) => {
              setTimezone(e.target.value);
              setHasChanges(true);
            }}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Default meeting duration
          </label>
          <div className="flex gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                onClick={() => {
                  setDuration(d);
                  setHasChanges(true);
                }}
                className={clsx(
                  "flex-1 py-2 px-3 text-sm rounded-lg border font-medium transition-colors",
                  d === duration
                    ? "bg-blue-500 text-white border-blue-500"
                    : "bg-white text-gray-600 border-gray-200 hover:border-blue-300"
                )}
              >
                {d}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly schedule */}
      <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
        {days.map((day, index) => (
          <div
            key={day.dayOfWeek}
            className={clsx(
              "flex items-center gap-4 px-4 py-3 transition-colors",
              !day.isActive && "bg-gray-50"
            )}
          >
            <button
              onClick={() => updateDay(index, { isActive: !day.isActive })}
              className={clsx(
                "relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200",
                day.isActive ? "bg-blue-500" : "bg-gray-300"
              )}
            >
              <span
                className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200"
                style={{
                  transform: day.isActive
                    ? "translateX(1.25rem)"
                    : "translateX(0)",
                }}
              />
            </button>

            <span
              className={clsx(
                "w-24 text-sm font-medium",
                day.isActive ? "text-gray-900" : "text-gray-400"
              )}
            >
              {DAYS[day.dayOfWeek]}
            </span>

            {day.isActive ? (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={day.startTime}
                  onChange={(e) =>
                    updateDay(index, { startTime: e.target.value })
                  }
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <span className="text-gray-400 text-sm">to</span>
                <input
                  type="time"
                  value={day.endTime}
                  onChange={(e) =>
                    updateDay(index, { endTime: e.target.value })
                  }
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            ) : (
              <span className="text-sm text-gray-400">Unavailable</span>
            )}
          </div>
        ))}
      </div>

      {/* Visual preview */}
      <div className="mt-6 bg-white border border-gray-200 rounded-xl p-4">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Preview</h3>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => (
            <div key={day.dayOfWeek} className="text-center">
              <p className="text-xs font-medium text-gray-500 mb-1">
                {DAYS[day.dayOfWeek].slice(0, 3)}
              </p>
              {day.isActive ? (
                <div className="bg-blue-100 rounded-lg py-2 px-1">
                  <p className="text-xs font-medium text-blue-700">
                    {day.startTime}
                  </p>
                  <div className="h-px bg-blue-300 my-1" />
                  <p className="text-xs font-medium text-blue-700">
                    {day.endTime}
                  </p>
                </div>
              ) : (
                <div className="bg-gray-100 rounded-lg py-2 px-1">
                  <p className="text-xs text-gray-400">Off</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
