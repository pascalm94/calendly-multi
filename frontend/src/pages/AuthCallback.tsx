import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../lib/api";
import { useAuthStore } from "../stores/authStore";
import LoadingSpinner from "../components/LoadingSpinner";

export default function AuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const exchangedRef = useRef(false);

  useEffect(() => {
    const code = searchParams.get("code");
    if (!code) {
      setError("Missing authorization code.");
      return;
    }

    if (exchangedRef.current) return;
    exchangedRef.current = true;

    authApi
      .exchange(code)
      .then(async ({ accessToken }) => {
        // Fetch the user profile with the new token
        useAuthStore.getState().setAccessToken(accessToken);
        const user = await authApi.getMe();
        setAuth(user, accessToken);
        navigate("/dashboard", { replace: true });
      })
      .catch(() => {
        setError("Authentication failed. The code may be invalid or expired.");
      });
  }, [searchParams, navigate, setAuth]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-md">
          <p className="text-red-700 mb-4">{error}</p>
          <a
            href="/login"
            className="text-sm text-red-600 underline hover:text-red-700"
          >
            Back to login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <LoadingSpinner />
      <p className="text-gray-500 text-sm">Signing you in...</p>
    </div>
  );
}
