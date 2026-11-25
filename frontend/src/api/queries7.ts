/** Reminders, devices, two-step login, email change, invitations and help. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call, type Schemas } from "./client";
import { keys } from "./queries";

const K = { reminders: ["reminders"], sessions: ["sessions"], invites: ["invites"] } as const;

function useAct<T, R>(fn: (v: T) => Promise<R>, ...refresh: (readonly unknown[])[]) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => refresh.forEach((queryKey) => qc.invalidateQueries({ queryKey })) });
}

export const useReminders = () => useQuery({ queryKey: K.reminders, queryFn: () => call(api.GET("/reminders")) });
export const useSetReminders = () => useAct((email: boolean) => call(api.PUT("/reminders", { body: { email } })), K.reminders);
export const useAddPush = () => useAct((body: Schemas["PushSubscriptionIn"]) => call(api.POST("/reminders/push", { body })), K.reminders);
export const useRemovePush = () => useAct((endpoint: string) => call(api.POST("/reminders/push/remove", { body: { endpoint } })), K.reminders);
export const useTestPush = () => useAct((_: void) => call(api.POST("/reminders/test")) as Promise<{ sent: number }>);

export const useSessions = () => useQuery({ queryKey: K.sessions, queryFn: () => call(api.GET("/auth/sessions")) });
export const useEndSession = () =>
  useAct((id: string) => call(api.DELETE("/auth/sessions/{session_id}", { params: { path: { session_id: id } } })), K.sessions);

export const useTwoStepStart = () => useAct((password: string) => call(api.POST("/auth/two-step/start", { body: { password } })));
export const useTwoStepEnable = () => useAct((code: string) => call(api.POST("/auth/two-step/enable", { body: { code } })), keys.me);
export const useTwoStepDisable = () => useAct((body: Schemas["TwoStepOffIn"]) => call(api.POST("/auth/two-step/disable", { body })), keys.me);

export const useChangeEmail = () => useAct((body: Schemas["ChangeEmailIn"]) => call(api.POST("/auth/change-email", { body })) as Promise<{ changed: boolean }>, keys.me);

export const useInvites = () => useQuery({ queryKey: K.invites, queryFn: () => call(api.GET("/invites")) });
export const useAnswerInvite = () =>
  useAct(
    ({ id, accept }: { id: string; accept: boolean }) => {
      const params = { path: { invite_id: id } };
      return accept ? call(api.POST("/invites/{invite_id}/accept", { params })) : call(api.POST("/invites/{invite_id}/decline", { params }));
    },
    K.invites, keys.profiles, keys.dashboard,
  );

export const useSupport = () => useAct((body: Schemas["SupportIn"]) => call(api.POST("/support", { body })));
