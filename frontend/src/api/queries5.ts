/** Phase 5 data: the child window - buddy & language, lessons, English words, mood, periods, privacy, kid mode. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call, type Schemas } from "./client";
import { keys, useRefreshPerson } from "./queries";

export type Module = Schemas["ModuleOut"];
export type English = Schemas["EnglishOut"];
export type WordCard = Schemas["WordCard"];
export type MoodSummary = Schemas["MoodSummary"];
export type CycleInsights = Schemas["CycleInsights"];

const pid = (id: string) => ({ path: { profile_id: id } });
const k = (id: string, name: string) => [...keys.person(id), name] as const;

// ---------------------------------------------------------------- preferences

export function useSetPreferences(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (body: Schemas["PreferencesIn"]) => call(api.PATCH("/profiles/{profile_id}/preferences", { params: pid(id), body })),
    onSuccess: () => refresh(id),
  });
}

// ---------------------------------------------------------------- lessons

export const useModules = (id: string) =>
  useQuery({ queryKey: k(id, "modules"), queryFn: () => call(api.GET("/profiles/{profile_id}/modules", { params: pid(id) })) as Promise<Module[]> });

export function useSaveProgress(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ moduleId, status, score }: { moduleId: string; status: "started" | "completed"; score?: number }) =>
      call(api.POST("/profiles/{profile_id}/modules/{module_id}/progress", { params: { path: { profile_id: id, module_id: moduleId } }, body: { status, score } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "modules") }),
  });
}

// ---------------------------------------------------------------- English

export const useEnglish = (id: string) =>
  useQuery({ queryKey: k(id, "english"), queryFn: () => call(api.GET("/profiles/{profile_id}/english", { params: pid(id) })) });

export function useLearnWord(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (word: string) => call(api.POST("/profiles/{profile_id}/english/learned", { params: pid(id), body: { word } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "english") }),
  });
}

// ---------------------------------------------------------------- mood & periods & privacy

export const useMood = (id: string) =>
  useQuery({ queryKey: k(id, "mood"), queryFn: () => call(api.GET("/profiles/{profile_id}/mood", { params: pid(id) })) });

export function useLogMood(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["MoodIn"]) => call(api.PUT("/profiles/{profile_id}/mood", { params: pid(id), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "mood") }),
  });
}

export const useCycle = (id: string, enabled = true) =>
  useQuery({ queryKey: k(id, "cycle"), queryFn: () => call(api.GET("/profiles/{profile_id}/cycle", { params: pid(id) })), enabled });

export function useLogPeriod(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["CycleIn"]) => call(api.POST("/profiles/{profile_id}/cycle", { params: pid(id), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "cycle") }),
  });
}

export function useEndPeriod(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ entryId, body }: { entryId: string; body: Schemas["CycleIn"] }) =>
      call(api.PUT("/profiles/{profile_id}/cycle/{entry_id}", { params: { path: { profile_id: id, entry_id: entryId } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: k(id, "cycle") }),
  });
}

export const usePrivacy = (id: string) =>
  useQuery({ queryKey: k(id, "privacy"), queryFn: () => call(api.GET("/profiles/{profile_id}/privacy", { params: pid(id) })) });

export function useSetPrivacy(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["PrivacyIn"]) => call(api.PATCH("/profiles/{profile_id}/privacy", { params: pid(id), body })),
    onSuccess: (data) => qc.setQueryData(k(id, "privacy"), data),
  });
}

// ---------------------------------------------------------------- kid mode & own login

/** Guardian hands the device to an under-14 child. */
export const useStartKidMode = (id: string) =>
  useMutation({ mutationFn: () => call(api.POST("/profiles/{profile_id}/child-session", { params: pid(id) })) });

/** The grown-up who started kid mode types their password to get back. */
export const useExitKidMode = () =>
  useMutation({ mutationFn: (password: string) => call(api.POST("/auth/exit-kid-mode", { body: { password } })) });

/** One-time code so a 14+ child can create their own private login. */
export const useClaimCode = (id: string) =>
  useMutation({ mutationFn: () => call(api.POST("/profiles/{profile_id}/claim-code", { params: pid(id) })) });
