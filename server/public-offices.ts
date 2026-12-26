import type { Express, Request, RequestHandler } from "express";
export function registerPublicOffices(
  app: Express,
  isAuthenticated: RequestHandler,
  getClientId: (req: Request) => Promise<string | null>,
) {
  app.get("/api/public-offices", isAuthenticated, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await getClientId(req)))
        return res.status(403).json({ message: "Workspace required" });
      const { q = "", chamber = "" } = req.query;
      const page = Number(req.query.page ?? 0);
      if (
        typeof q !== "string" ||
        q.length > 100 ||
        typeof chamber !== "string" ||
        !["", "House", "Senate"].includes(chamber) ||
        !Number.isSafeInteger(page) ||
        page < 0 ||
        page > 10000
      ) {
        return res.status(400).json({ message: "Invalid directory search" });
      }
      const { publicDirectory } = await import("./services/office-directory");
      res.json(await publicDirectory(q, chamber, page));
    } catch {
      res.status(503).json({ message: "Official directories unavailable" });
    }
  });
}
