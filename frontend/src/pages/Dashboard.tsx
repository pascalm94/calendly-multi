import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, isThisWeek, isThisMonth } from "date-fns";
import toast from "react-hot-toast";
import { useAuth } from "../hooks/useAuth";
import { bookingApi, authApi } from "../lib/api";
import { useAuthStore } from "../stores/authStore";
import BookingCard from "../components/BookingCard";
import EmptyState from "../components/EmptyState";
import LoadingSpinner from "../components/LoadingSpinner";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const [copied, setCopied] = useState(false);
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState("");

  const {
    data: bookings,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["bookings", "upcoming"],
    queryFn: bookingApi.listUpcoming,
  });

  const cancelMutation = useMutation({
    mutationFn: bookingApi.cancel,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success("Booking cancelled");
    },
    onError: () => {
      toast.error("Failed to cancel booking");
    },
  });

  const bookingLink = `${window.location.origin}/book/${user?.username}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(bookingLink);
      setCopied(true);
      toast.success("Link copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const usernameMutation = useMutation({
    mutationFn: authApi.updateUsername,
    onSuccess: (updated) => {
      updateUser({ username: updated.username });
      queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      setEditingUsername(false);
      toast.success("Link updated!");
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || "Failed to update username";
      toast.error(msg);
    },
  });

  const handleStartEdit = () => {
    setUsernameInput(user?.username || "");
    setEditingUsername(true);
  };

  const handleSaveUsername = () => {
    const trimmed = usernameInput.trim();
    if (trimmed && trimmed !== user?.username) {
      usernameMutation.mutate(trimmed);
    } else {
      setEditingUsername(false);
    }
  };

  const confirmedBookings =
    bookings?.filter((b) => b.status === "CONFIRMED") || [];
  const thisWeekCount = confirmedBookings.filter((b) =>
    isThisWeek(new Date(b.startTime))
  ).length;
  const thisMonthCount = confirmedBookings.filter((b) =>
    isThisMonth(new Date(b.startTime))
  ).length;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.name?.split(" ")[0]}
        </h1>
        <p className="text-gray-500 mt-1">
          {format(new Date(), "EEEE, MMMM d yyyy")}
        </p>
      </div>

      {/* Booking link */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-blue-700">Your public booking page</p>
          {!editingUsername && (
            <button
              onClick={handleStartEdit}
              className="text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
              </svg>
              Customize
            </button>
          )}
        </div>

        {editingUsername ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500 whitespace-nowrap">
              {window.location.origin}/book/
            </span>
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSaveUsername(); if (e.key === "Escape") setEditingUsername(false); }}
              autoFocus
              className="flex-1 text-sm bg-white rounded-lg px-3 py-2 text-gray-700 border border-blue-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-0"
              placeholder="your-username"
            />
            <button
              onClick={handleSaveUsername}
              disabled={usernameMutation.isPending}
              className="flex-shrink-0 px-3 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
            >
              {usernameMutation.isPending ? <LoadingSpinner size="sm" /> : "Save"}
            </button>
            <button
              onClick={() => setEditingUsername(false)}
              className="flex-shrink-0 px-3 py-2 text-gray-500 text-sm rounded-lg hover:bg-blue-100 transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm bg-white rounded-lg px-3 py-2 text-gray-700 border border-blue-200 truncate">
              {bookingLink}
            </code>
            <button
              onClick={handleCopyLink}
              className="flex-shrink-0 px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">This week</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {thisWeekCount}
          </p>
          <p className="text-xs text-gray-400 mt-1">bookings</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">This month</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {thisMonthCount}
          </p>
          <p className="text-xs text-gray-400 mt-1">bookings</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Total upcoming</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {confirmedBookings.length}
          </p>
          <p className="text-xs text-gray-400 mt-1">confirmed</p>
        </div>
      </div>

      {/* Upcoming bookings */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Upcoming bookings
        </h2>

        {isLoading && <LoadingSpinner className="py-12" />}

        {isError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
            <p className="text-red-700 mb-3">Failed to load bookings</p>
            <button
              onClick={() => refetch()}
              className="text-sm text-red-600 underline hover:text-red-700"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && confirmedBookings.length === 0 && (
          <EmptyState
            title="No upcoming bookings"
            description="Share your booking link to get your first meeting scheduled."
          />
        )}

        {!isLoading && confirmedBookings.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {confirmedBookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                onCancel={(id) => cancelMutation.mutate(id)}
                isCancelling={
                  cancelMutation.isPending &&
                  cancelMutation.variables === booking.id
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
