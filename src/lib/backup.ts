/** Backup and restore of chats, projects, skills, prompts and preferences. API keys are never included. */
export const BACKUP_KEYS = [
  "sas_desktop_chat_sessions_v1", "sas_desktop_chat_projects_v1", "sas_skills_agents_v1", "sas_active_agent_id_v1",
  "saved-prompts", "sas_memory", "script_automation_app_theme", "script_automation_target_audience", "script_automation_topic_niche",
];
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function makeBackup(store: Store, now = new Date()): string {
  const data: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    const value = store.getItem(key);
    if (value !== null) data[key] = value;
  }
  return JSON.stringify({ app: "script-automation-studio", version: 1, createdAt: now.toISOString(), data });
}

const asList = (raw: string | null): any[] | null => {
  try {
    const v = JSON.parse(raw ?? "");
    return Array.isArray(v) && v.every((x) => x && typeof x.id === "string") ? v : null;
  } catch {
    return null;
  }
};

/** Lists are merged by id (the newer copy wins), so restoring never deletes anything you have now. */
export function restoreBackup(store: Store, text: string): number {
  let file: any;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("This is not a backup file.");
  }
  if (file?.app !== "script-automation-studio" || file.version !== 1 || !file.data) throw new Error("This is not a backup file from this app.");
  const next: [string, string][] = [];
  for (const key of BACKUP_KEYS) {
    const value = file.data[key];
    if (typeof value !== "string") continue;
    const current = asList(store.getItem(key));
    const incoming = asList(value);
    if (current && incoming) {
      const byId = new Map(current.map((x) => [x.id, x]));
      for (const item of incoming) {
        const mine = byId.get(item.id);
        if (!mine || (item.updatedAt || 0) > (mine.updatedAt || 0)) byId.set(item.id, item);
      }
      next.push([key, JSON.stringify([...byId.values()])]);
    } else if (!current) next.push([key, value]);
  }
  const before = next.map(([key]) => [key, store.getItem(key)] as const);
  try {
    for (const [key, value] of next) store.setItem(key, value);
  } catch {
    for (const [key, value] of before) value === null ? store.removeItem(key) : store.setItem(key, value);
    throw new Error("Not enough storage space, so nothing was changed.");
  }
  return next.length;
}
