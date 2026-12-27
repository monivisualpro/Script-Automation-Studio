/** HTTP routes for the Skills library (upload, list, enable/disable, delete). Kept separate so they can be run in tests. */
import fs from "fs";
import {
  scanSkills,
  installSkillUpload,
  installSkillFiles,
  importSkillFromDirectory,
  removeSkill,
  setSkillEnabled,
  SkillError,
  type SkillInfo,
} from "./skillsLibrary.ts";

type Handler = (req: any, res: any) => any;
interface AppLike {
  get(path: string, handler: Handler): unknown;
  post(path: string, handler: Handler): unknown;
}

export interface SkillsRoutesDeps {
  getSkillsDir: () => string;
  getLinkedFolders: () => string[];
  /** Opens the system folder dialog; resolves to null when the user cancels. */
  pickFolder: (title: string) => Promise<string | null>;
  logError: (label: string, err: unknown) => void;
}

export function registerSkillsRoutes(app: AppLike, deps: SkillsRoutesDeps): { listSkills: () => SkillInfo[] } {
  const listSkills = (): SkillInfo[] => {
    try {
      fs.mkdirSync(deps.getSkillsDir(), { recursive: true });
    } catch {
      // reading still works if the folder already exists
    }
    return scanSkills({ dir: deps.getSkillsDir(), linkedFolders: deps.getLinkedFolders() });
  };

  const skillsResponse = (extra: Record<string, unknown> = {}) => ({
    dir: deps.getSkillsDir(),
    skills: listSkills().map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      source: s.source,
      enabled: s.enabled,
      files: s.files.length,
      fileList: s.files.slice(0, 60),
      sizeBytes: s.sizeBytes,
      location: s.dir,
      warnings: s.warnings,
    })),
    ...extra,
  });

  const fail = (res: any, err: unknown) => {
    if (err instanceof SkillError) return res.status(err.status).json({ error: err.message, ...skillsResponse() });
    deps.logError("Skills library error:", err);
    return res.status(500).json({ error: (err as Error)?.message || "Skills library error." });
  };

  app.get("/api/skills/library", (_req, res) => {
    try {
      res.json(skillsResponse());
    } catch (err) {
      fail(res, err);
    }
  });

  // Upload: { fileName, dataBase64 } for a .zip / .skill / SKILL.md, or { files: [{ path, dataBase64 }] } for a picked folder.
  app.post("/api/skills/upload", (req, res) => {
    try {
      const overwrite = req.body?.overwrite === true;
      const dir = deps.getSkillsDir();
      fs.mkdirSync(dir, { recursive: true });
      const decode = (v: unknown): Buffer => {
        if (typeof v !== "string") throw new SkillError("Missing file data.");
        return Buffer.from(v, "base64");
      };
      let installed;
      if (Array.isArray(req.body?.files)) {
        if (req.body.files.length > 400) throw new SkillError("Too many files (limit 400).");
        const files = req.body.files.map((f: any) => ({ path: String(f?.path ?? ""), data: decode(f?.dataBase64) }));
        const hint = typeof req.body?.folderName === "string" ? req.body.folderName : "";
        installed = installSkillFiles(files, { dir, overwrite, fallbackName: hint });
      } else {
        const fileName = typeof req.body?.fileName === "string" ? req.body.fileName : "skill.zip";
        installed = installSkillUpload(fileName, decode(req.body?.dataBase64), { dir, overwrite });
      }
      res.json(skillsResponse({ installed }));
    } catch (err) {
      fail(res, err);
    }
  });

  // Import a skill folder that already exists on disk (paste its path, or leave empty to open the folder dialog).
  let pickerOpen = false;
  app.post("/api/skills/import-folder", async (req, res) => {
    if (pickerOpen) return res.status(409).json({ error: "A folder dialog is already open." });
    pickerOpen = true;
    try {
      let chosen = typeof req.body?.directoryPath === "string" ? req.body.directoryPath.trim() : "";
      if (!chosen) {
        const picked = await deps.pickFolder("Select a skill folder (it contains SKILL.md) or a folder of skills");
        if (!picked) return res.json(skillsResponse({ cancelled: true }));
        chosen = picked;
      }
      const dir = deps.getSkillsDir();
      fs.mkdirSync(dir, { recursive: true });
      const installed = importSkillFromDirectory(chosen, { dir, overwrite: req.body?.overwrite === true });
      res.json(skillsResponse({ installed }));
    } catch (err) {
      fail(res, err);
    } finally {
      pickerOpen = false;
    }
  });

  app.post("/api/skills/toggle", (req, res) => {
    try {
      const id = typeof req.body?.id === "string" ? req.body.id : "";
      if (!id || !listSkills().some((s) => s.id === id)) throw new SkillError("Skill not found.", 404);
      setSkillEnabled(id, req.body?.enabled !== false, { dir: deps.getSkillsDir() });
      res.json(skillsResponse());
    } catch (err) {
      fail(res, err);
    }
  });

  app.post("/api/skills/remove", (req, res) => {
    try {
      removeSkill(typeof req.body?.id === "string" ? req.body.id : "", { dir: deps.getSkillsDir() });
      res.json(skillsResponse());
    } catch (err) {
      fail(res, err);
    }
  });

  return { listSkills };
}
