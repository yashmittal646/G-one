import { currentLanguage } from "../lib/i18n";
/** Phase 4 data: AI assistant conversations (streamed replies) and the doctor-visit brief. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, call, type Schemas, tokenStore } from "./client";
import { keys } from "./queries";

export type Conversation = Schemas["ConversationOut"];
export type ChatMessage = Schemas["ChatMessageOut"];
export type VisitBrief = Schemas["VisitSummaryOut"];

export type Safety = { category: string; online?: boolean; helplines: string } | null;

const convKey = (id: string) => [...keys.person(id), "conversations"] as const;
const msgKey = (cid: string) => ["conversation", cid, "messages"] as const;

export const useConversations = (id: string) =>
  useQuery({ queryKey: convKey(id), queryFn: () => call(api.GET("/profiles/{profile_id}/conversations", { params: { path: { profile_id: id } } })) });

export const useMessages = (cid: string | null) =>
  useQuery({
    queryKey: msgKey(cid ?? "none"),
    queryFn: () => call(api.GET("/conversations/{conversation_id}/messages", { params: { path: { conversation_id: cid! } } })),
    enabled: !!cid,
  });

export function useStartConversation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(api.POST("/profiles/{profile_id}/conversations", { params: { path: { profile_id: id } } })),
    onSuccess: (c) => {
      qc.setQueryData<Conversation[]>(convKey(id), (old) => [c, ...(old ?? [])]);
      qc.setQueryData<ChatMessage[]>(msgKey(c.id), []);
    },
  });
}

export function useRenameConversation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ cid, title }: { cid: string; title: string }) =>
      call(api.PATCH("/conversations/{conversation_id}", { params: { path: { conversation_id: cid } }, body: { title } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: convKey(id) }),
  });
}

export function useDeleteConversation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cid: string) => call(api.DELETE("/conversations/{conversation_id}", { params: { path: { conversation_id: cid } } })),
    onSuccess: (_, cid) => {
      qc.setQueryData<Conversation[]>(convKey(id), (old) => old?.filter((c) => c.id !== cid));
      qc.removeQueries({ queryKey: msgKey(cid) });
    },
  });
}

/** Sends a message and calls `onText` with each streamed chunk. Resolves with the safety info (child chats only). */
export async function streamReply(cid: string, message: string, onText: (t: string) => void, signal?: AbortSignal): Promise<Safety> {
  let res: Response;
  try {
    res = await fetch(`/api/conversations/${cid}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenStore.get()?.token ?? ""}`, "X-Language": currentLanguage() },
      body: JSON.stringify({ message }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("Can't reach the server. Is the backend running?", 0);
  }
  if (res.status === 401) tokenStore.clear();
  if (!res.ok || !res.body) {
    const detail = await res.json().catch(() => null);
    throw new ApiError(typeof detail?.detail === "string" ? detail.detail : "The assistant couldn't answer. Please try again.", res.status);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let safety: Safety = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let cut;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const line = buffer.slice(0, cut).replace(/^data: ?/, "");
      buffer = buffer.slice(cut + 2);
      if (!line) continue;
      const ev = JSON.parse(line);
      if (ev.type === "text") onText(ev.text);
      else if (ev.type === "error") throw new ApiError(ev.message, 503);
      else if (ev.type === "done") safety = ev.safety;
    }
  }
  return safety;
}

/** After a streamed exchange, refresh the saved messages and titles. */
export function useAfterReply(id: string) {
  const qc = useQueryClient();
  return (cid: string) => Promise.all([qc.invalidateQueries({ queryKey: msgKey(cid) }), qc.invalidateQueries({ queryKey: convKey(id) })]);
}

export const useVisitBrief = (id: string) =>
  useMutation({
    mutationFn: (reason: string) => call(api.POST("/profiles/{profile_id}/visit-summary", { params: { path: { profile_id: id } }, body: { reason: reason || null } })),
  });
