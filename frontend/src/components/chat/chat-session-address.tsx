"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useConversations } from "@/hooks/use-conversations";

type SessionReader = Pick<
  ReturnType<typeof useConversations>,
  "fetchConversations" | "selectConversation" | "currentConversationId"
>;

/** The route owns deep links even when its navigation is collapsed. */
export function useChatSessionAddress(
  enabled: boolean,
  { fetchConversations, selectConversation, currentConversationId }: SessionReader,
) {
  const id = useSearchParams().get("id");
  const lastId = useRef(id);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetchConversations(controller.signal);
    return () => controller.abort();
  }, [enabled, fetchConversations]);
  useEffect(() => {
    if (!enabled || lastId.current === id) return;
    lastId.current = id;
    if (id && id !== currentConversationId) void selectConversation(id);
  }, [enabled, id, selectConversation, currentConversationId]);
}

export function ChatSessionAddress() {
  useChatSessionAddress(true, useConversations());
  return null;
}
