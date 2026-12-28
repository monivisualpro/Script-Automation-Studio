/** "Edit & resend": a copy of the chat up to (not including) one message. The original chat is left as it is. */
export function branchBefore<M extends { id: string }, S extends { id: string; title: string; messages: M[]; updatedAt: number }>(
  session: S,
  messageId: string,
  newId: string,
  now: number
): S | null {
  const at = session.messages.findIndex((m) => m.id === messageId);
  if (at < 0) return null;
  return { ...session, id: newId, title: `${session.title.replace(/ \(edited\)$/, "")} (edited)`, messages: session.messages.slice(0, at), updatedAt: now };
}
