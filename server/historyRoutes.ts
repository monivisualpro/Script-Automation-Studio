import { HISTORY_LIMITS,
  listHistory, getHistory, saveHistory, renameHistory, duplicateHistory, deleteHistory, clearHistory, HistoryError,
} from "./historyStore.ts";

type Handler = (req: any, res: any) => any;
interface AppLike {
  get(path: string, handler: Handler): unknown;
  post(path: string, handler: Handler): unknown;
}

export function registerHistoryRoutes(app: AppLike, deps: { getDir: () => string; logError: (label: string, err: unknown) => void }): void {
  const fail = (res: any, err: unknown) => {
    if (err instanceof HistoryError) return res.status(err.status).json({ error: err.message });
    deps.logError("History error:", err);
    return res.status(500).json({ error: (err as Error)?.message || "History error." });
  };
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  app.get("/api/history", (_req, res) => {
    try {
      res.json({ dir: deps.getDir(), items: listHistory(deps.getDir()), max: HISTORY_LIMITS.maxItems });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/get", (req, res) => {
    try {
      res.json({ item: getHistory(deps.getDir(), str(req.body?.id)) });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/save", (req, res) => {
    try {
      const saved = saveHistory(deps.getDir(), {
        id: str(req.body?.id) || undefined,
        type: req.body?.type,
        title: str(req.body?.title),
        data: req.body?.data,
      });
      res.json({ saved });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/rename", (req, res) => {
    try {
      renameHistory(deps.getDir(), str(req.body?.id), str(req.body?.title));
      res.json({ items: listHistory(deps.getDir()) });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/duplicate", (req, res) => {
    try {
      const saved = duplicateHistory(deps.getDir(), str(req.body?.id));
      res.json({ saved, items: listHistory(deps.getDir()) });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/delete", (req, res) => {
    try {
      deleteHistory(deps.getDir(), str(req.body?.id));
      res.json({ items: listHistory(deps.getDir()) });
    } catch (e) {
      fail(res, e);
    }
  });
  app.post("/api/history/clear", (_req, res) => {
    try {
      const removed = clearHistory(deps.getDir());
      res.json({ removed, items: [] });
    } catch (e) {
      fail(res, e);
    }
  });
}
