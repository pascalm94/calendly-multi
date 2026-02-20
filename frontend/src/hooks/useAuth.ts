import { useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useAuthStore } from "../stores/authStore";
import { authApi } from "../lib/api";
import type { ApiResponse } from "../types";

export function useAuth() {
  const { user, isAuthenticated, isLoading, setAuth, clearAuth, setLoading } =
    useAuthStore();
  const navigate = useNavigate();
  const refreshAttemptedRef = useRef(false);

  // On mount, if user is persisted but accessToken is null, try to refresh
  useEffect(() => {
    const state = useAuthStore.getState();
    if (state.user && !state.accessToken && !refreshAttemptedRef.current) {
      refreshAttemptedRef.current = true;
      axios
        .post<ApiResponse<{ accessToken: string }>>(
          "/api/auth/refresh",
          {},
          { withCredentials: true }
        )
        .then(({ data }) => {
          useAuthStore.getState().setAccessToken(data.data.accessToken);
        })
        .catch(() => {
          clearAuth();
        });
    }
  }, [clearAuth]);

  const { data, isError } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: authApi.getMe,
    retry: false,
    enabled: !isAuthenticated,
  });

  useEffect(() => {
    if (data) {
      setAuth(data, useAuthStore.getState().accessToken || "");
    } else if (isError) {
      setLoading(false);
    }
  }, [data, isError, setAuth, setLoading]);

  const login = useCallback(() => {
    window.location.href = "/api/auth/google";
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuth();
      navigate("/login");
    }
  }, [clearAuth, navigate]);

  return { user, isAuthenticated, isLoading, login, logout };
}
