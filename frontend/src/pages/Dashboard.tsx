import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, isThisWeek, isThisMonth } from "date-fns";
import toast from "react-hot-toast";
import { useAuth } from "../hooks/useAuth";
import { bookingApi } from "../lib/api";
import BookingCard from "../components/BookingCard";
import EmptyState from "../components/EmptyState";
import LoadingSpinner from "../components/LoadingSpinner";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);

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
        <p className="text-sm font-medium text-blue-700 mb-2">
          Your public booking page
        </p>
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
