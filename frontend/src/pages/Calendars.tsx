import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { calendarApi } from "../lib/api";
import CalendarCard from "../components/CalendarCard";
import EmptyState from "../components/EmptyState";
import LoadingSpinner from "../components/LoadingSpinner";

const MAX_CALENDARS = 3;

export default function Calendars() {
  const queryClient = useQueryClient();

  const {
    data: calendars,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["calendars"],
    queryFn: calendarApi.list,
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const googleCals = await calendarApi.listGoogle();
      const existingIds = new Set((calendars || []).map((c) => c.googleCalendarId));
      const toAdd = googleCals.filter((gc) => gc.id && !existingIds.has(gc.id));
      let added = 0;
      for (const cal of toAdd) {
        if ((calendars?.length || 0) + added >= MAX_CALENDARS) break;
        await calendarApi.add(
          cal.id!,
          cal.summary || "My Calendar",
          cal.backgroundColor || undefined
        );
        added++;
      }
      return added;
    },
    onSuccess: (added) => {
      queryClient.invalidateQueries({ queryKey: ["calendars"] });
      toast.success(added > 0 ? `${added} calendar(s) added` : "Calendars already up to date");
    },
    onError: () => {
      toast.error("Failed to sync calendars");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      calendarApi.toggle(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendars"] });
    },
    onError: () => {
      toast.error("Failed to update calendar");
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: calendarApi.disconnect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendars"] });
      toast.success("Calendar disconnected");
    },
    onError: () => {
      toast.error("Failed to disconnect calendar");
    },
  });

  const calendarCount = calendars?.length || 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Calendars</h1>
          <p className="text-gray-500 mt-1">
            Connect your Google Calendars so busy slots are taken into account.
          </p>
        </div>
        {calendarCount < MAX_CALENDARS && (
          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="flex-shrink-0 inline-flex items-center gap-2 px-4 py-2.5 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
          >
            {syncMutation.isPending ? (
              <LoadingSpinner size="sm" />
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            )}
            Sync Calendars
          </button>
        )}
      </div>

      {calendarCount >= MAX_CALENDARS && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <p className="text-sm text-amber-700">
            You have reached the maximum of {MAX_CALENDARS} connected calendars.
            Disconnect one to add another.
          </p>
        </div>
      )}

      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
        <p className="text-sm text-gray-600">
          Connected calendars are checked for conflicts when guests book a
          meeting. Active calendars contribute to your busy/free time
          calculation.
        </p>
      </div>

      {isLoading && <LoadingSpinner className="py-12" />}

      {isError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="text-red-700 mb-3">Failed to load calendars</p>
          <button
            onClick={() => refetch()}
            className="text-sm text-red-600 underline hover:text-red-700"
          >
            Try again
          </button>
        </div>
      )}

      {!isLoading && !isError && calendarCount === 0 && (
        <EmptyState
          title="No calendars connected"
          description="Sync your Google Calendars to get started."
          action={{
            label: "Sync Calendars",
            onClick: () => syncMutation.mutate(),
          }}
        />
      )}

      {!isLoading && calendars && calendars.length > 0 && (
        <div className="space-y-3">
          {calendars.map((cal) => (
            <CalendarCard
              key={cal.id}
              calendar={cal}
              onToggle={(id, isActive) =>
                toggleMutation.mutate({ id, isActive })
              }
              onDisconnect={(id) => disconnectMutation.mutate(id)}
              isToggling={toggleMutation.isPending}
              isDisconnecting={
                disconnectMutation.isPending &&
                disconnectMutation.variables === cal.id
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
