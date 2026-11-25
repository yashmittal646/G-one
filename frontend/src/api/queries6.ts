/** Phase 6 data: account settings, guardians, sharing, access log, emergency card, export and deletion. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call, type Schemas, tokenStore } from "./client";
import { keys } from "./queries";

export type Guardian = Schemas["GuardianOut"];
export type Share = Schemas["ShareOut"];
export type AccessEntry = Schemas["AccessEntry"];
export type EmergencyCard = Schemas["EmergencyCard"];

const pid = (id: string) => ({ path: { profile_id: id } });
const k = (id: string, name: string) => [...keys.person(id), name] as const;

// ---------------------------------------------------------------- account

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (full_name: string) => call(api.PATCH("/auth/me", { body: { full_name } })),
    onSuccess: (me) => qc.setQueryData(keys.me, me),
  });
}

export function useStartOwnProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["OwnProfileIn"]) => call(api.POST("/auth/me/profile", { body })),
    onSuccess: (me) => {
      qc.setQueryData(keys.me, me);
      qc.invalidateQueries({ queryKey: keys.profiles });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

/** Changing the password signs out every other device; this one gets a fresh token. */
export const useChangePassword = () =>
  useMutation({
    mutationFn: (body: Schemas["ChangePasswordIn"]) => call(api.POST("/auth/change-password", { body })),
    onSuccess: ({ access_token }) => tokenStore.set(access_token),
  });

export const useLogoutEverywhere = () => useMutation({ mutationFn: () => call(api.POST("/auth/logout-all")) });

export const useDeleteAccount = () =>
  useMutation({ mutationFn: (password: string) => call(api.DELETE("/auth/account", { body: { password } })) });

export const useServerInfo = () =>
  useQuery({
    queryKey: ["health"],
    queryFn: async () => (await fetch("/api/health")).json() as Promise<{ status: string; ai_provider: string; contact_email: string; operator_name: string }>,
    staleTime: Infinity,
  });

// ---------------------------------------------------------------- guardians

export const useGuardians = (id: string) =>
  useQuery({ queryKey: k(id, "guardians"), queryFn: () => call(api.GET("/profiles/{profile_id}/guardians", { params: pid(id) })) });

export function useAddGuardian(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["GuardianInviteIn"]) => call(api.POST("/profiles/{profile_id}/guardians", { params: pid(id), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "guardians") }),
  });
}

export function useRemoveGuardian(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => call(api.DELETE("/profiles/{profile_id}/guardians/{guardian_user_id}", { params: { path: { profile_id: id, guardian_user_id: userId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "guardians") }),
  });
}

// ---------------------------------------------------------------- sharing & access log (your own profile)

export const useShares = (id: string, enabled = true) =>
  useQuery({ queryKey: k(id, "shares"), queryFn: () => call(api.GET("/profiles/{profile_id}/shares", { params: pid(id) })), enabled });

export function useShare(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ShareIn"]) => call(api.POST("/profiles/{profile_id}/shares", { params: pid(id), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "shares") }),
  });
}

export function useRevokeShare(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => call(api.DELETE("/profiles/{profile_id}/shares/{grantee_user_id}", { params: { path: { profile_id: id, grantee_user_id: userId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "shares") }),
  });
}

export const useAccessLog = (id: string, enabled = true) =>
  useQuery({ queryKey: k(id, "audit"), queryFn: () => call(api.GET("/profiles/{profile_id}/audit", { params: pid(id) })), enabled });

// ---------------------------------------------------------------- emergency card

export const useEmergencyCard = (id: string) =>
  useQuery({ queryKey: k(id, "emergency"), queryFn: () => call(api.GET("/profiles/{profile_id}/emergency-card", { params: pid(id) })) });

export const useEmergencyLink = (id: string, enabled = true) =>
  useQuery({ queryKey: k(id, "emergency-link"), queryFn: () => call(api.GET("/profiles/{profile_id}/emergency-link", { params: pid(id) })), enabled });

export function useCreateEmergencyLink(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(api.POST("/profiles/{profile_id}/emergency-link", { params: pid(id) })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "emergency-link") }),
  });
}

export function useRevokeEmergencyLink(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(api.DELETE("/profiles/{profile_id}/emergency-link", { params: pid(id) })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "emergency-link") }),
  });
}

/** The public card behind a QR code: no login. */
export const usePublicEmergencyCard = (token: string) =>
  useQuery({ queryKey: ["emergency", token], queryFn: () => call(api.GET("/emergency/{token}", { params: { path: { token } } })), retry: false });

// ---------------------------------------------------------------- export & delete

/** Downloads everything about a person as a JSON file. */
export async function downloadExport(id: string, name: string) {
  const data = await call(api.GET("/profiles/{profile_id}/export", { params: pid(id) }));
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/\s+/g, "-").toLowerCase()}-health-record-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function useDeleteProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.DELETE("/profiles/{profile_id}", { params: pid(id) })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.profiles });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export const useResendVerification = () => useMutation({ mutationFn: () => call(api.POST("/auth/resend-verification")) });
