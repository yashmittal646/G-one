/** Phase 5 data: the child window - buddy & language, lessons, English words, mood, periods, privacy, kid mode. */
import { type QueryClient, type QueryKey, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call, type Schemas } from "./client";
import { keys, useRefreshPerson } from "./queries";

export type Module = Schemas["ModuleOut"];
export type English = Schemas["EnglishOut"];
export type WordCard = Schemas["WordCard"];
export type MoodSummary = Schemas["MoodSummary"];
export type CycleInsights = Schemas["CycleInsights"];

const pid = (id: string) => ({ path: { profile_id: id } });
const k = (id: string, name: string) => [...keys.person(id), name] as const;

/** Show a change on screen at once and save in the background (the server is ~0.7 s away); undo if the save fails. */
export function optimistic<V, T>(qc: QueryClient, key: QueryKey, apply: (old: T, v: V) => T) {
  const mutationKey = ["save", ...key];
  return {
    mutationKey,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<T>(key);
      if (before !== undefined) qc.setQueryData<T>(key, apply(before, v));
      return { before };
    },
    onError: (_e: unknown, _v: V, ctx?: { before?: T }) => {
      if (ctx?.before !== undefined) qc.setQueryData(key, ctx.before);
    },
    // Refresh from the server once the last pending save of this kind is done (an earlier one finishing
    // first would otherwise flash an older value).
    onSettled: () => {
      if (qc.isMutating({ mutationKey }) <= 1) qc.invalidateQueries({ queryKey: key });
    },
  };
}

// ---------------------------------------------------------------- preferences

export function useSetPreferences(id: string) {
  const qc = useQueryClient();
  const refresh = useRefreshPerson();
  const o = optimistic<Schemas["PreferencesIn"], Schemas["ProfileOut"]>(qc, [...keys.person(id), "profile"], (old, body) => ({
    ...old,
    ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null && v !== undefined)),
  }));
  return useMutation({
    mutationFn: (body: Schemas["PreferencesIn"]) => call(api.PATCH("/profiles/{profile_id}/preferences", { params: pid(id), body })),
    scope: { id: `prefs-${id}` },
    onMutate: o.onMutate,
    onError: o.onError,
    onSuccess: (p) => qc.setQueryData([...keys.person(id), "profile"], p),
    // A new language or interests change words and lessons too.
    onSettled: () => refresh(id),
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
    ...optimistic<{ moduleId: string; status: string }, Module[]>(qc, k(id, "modules"), (old, v) =>
      old.map((m) => (m.id === v.moduleId && m.status !== "completed" ? { ...m, status: v.status } : m))),
  });
}

// ---------------------------------------------------------------- English

export const useEnglish = (id: string) =>
  useQuery({ queryKey: k(id, "english"), queryFn: () => call(api.GET("/profiles/{profile_id}/english", { params: pid(id) })) });

export function useLearnWord(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (word: string) => call(api.POST("/profiles/{profile_id}/english/learned", { params: pid(id), body: { word } })),
    ...optimistic<string, English>(qc, k(id, "english"), (old, word) => {
      if (old.learned.some((l) => l.word === word)) return old;
      const card = old.today.word === word ? old.today : old.glossary.find((g) => g.word === word);
      if (!card) return old;
      const today = new Date().toISOString().slice(0, 10);
      const firstToday = !old.learned.some((l) => l.learned_on === today);
      return { ...old, today_learned: old.today_learned || word === old.today.word, streak: old.streak + (firstToday ? 1 : 0), learned: [{ ...card, learned_on: today }, ...old.learned] };
    }),
  });
}

// ---------------------------------------------------------------- mood & periods & privacy

export const useMood = (id: string) =>
  useQuery({ queryKey: k(id, "mood"), queryFn: () => call(api.GET("/profiles/{profile_id}/mood", { params: pid(id) })) });

export function useLogMood(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["MoodIn"]) => call(api.PUT("/profiles/{profile_id}/mood", { params: pid(id), body })),
    scope: { id: `mood-${id}` }, // quick taps save in order, so the last face tapped is the one kept
    ...optimistic<Schemas["MoodIn"], MoodSummary>(qc, k(id, "mood"), (old, body) => ({
      ...old,
      entries: [...old.entries.filter((e) => e.logged_on !== body.logged_on), { id: "pending", ...body, tags: body.tags ?? [] } as MoodSummary["entries"][number]],
    })),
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
    scope: { id: `privacy-${id}` },
    ...optimistic<Schemas["PrivacyIn"], Schemas["PrivacyOut"]>(qc, k(id, "privacy"), (old, body) => ({ ...old, ...body } as Schemas["PrivacyOut"])),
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
