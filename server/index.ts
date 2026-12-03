import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { seedDatabase } from "./seed";
import { runAutoSync } from "./services/social-tracker";
import { initializeRssFeeds, aggregateAllNews, saveArticlesToDatabase, getClientRelevanceContext, rescoreRecentArticles } from "./services/news-aggregation";
import { syncHouseDirectoryToDb, getDirectoryStats } from "./services/house-directory-service";
import { resumeInterruptedSync } from "./services/legistorm-service";
import { db } from "./db";
import { clients, platformModules } from "@shared/schema";
import { eq } from "drizzle-orm";

const app = express();
const httpServer = createServer(app);

// Trust nginx reverse proxy so secure cookies work over HTTPS
app.set("trust proxy", 1);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let errorMessage: string | undefined;

  // Log the route, status and time only. Response bodies hold firm data
  // (client notes, emails, answers), which must never land in hosting logs;
  // for failures, keep just the short `message` we send back.
  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    if (res.statusCode >= 400 && bodyJson && typeof bodyJson.message === "string") {
      errorMessage = bodyJson.message.slice(0, 200);
    }
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (errorMessage) logLine += ` :: ${errorMessage}`;
      log(logLine);
    }
  });

  next();
});

(async () => {
  // Preflight: log which AI providers are actually configured so key
  // misconfiguration shows up in the deploy log, not as user-facing 500s.
  const { logAiProviderStatus } = await import("./services/ai-providers");
  logAiProviderStatus();
  import("./services/weather-watch").then((m) => m.logWeatherStatus()).catch(() => {});

  await registerRoutes(httpServer, app);

  // Seed database with sample data
  try {
    await seedDatabase();
  } catch (error) {
    console.error("Error seeding database:", error);
  }

  // Ensure platform modules exist (idempotent - runs every startup)
  try {
    const requiredModules = [
      { key: "sports", name: "Sports Intelligence", description: "Research and track professional and college sports teams, franchises, and key contacts for partnership development.", category: "intelligence", icon: "Trophy" },
      { key: "marketing_intelligence", name: "Marketing Intelligence", description: "Comprehensive marketing ROI analysis, channel performance tracking, and SI-powered GTM recommendations", category: "analytics", icon: "BarChart3" },
      { key: "legistorm", name: "LegiStorm Directory", description: "Access the full LegiStorm Congressional Staff Directory with 17,900+ staffers, position histories, and career research.", category: "directory", icon: "BookOpen" },
    ];
    for (const mod of requiredModules) {
      const [existing] = await db.select().from(platformModules).where(eq(platformModules.key, mod.key));
      if (!existing) {
        await db.insert(platformModules).values(mod);
        console.log(`Created platform module: ${mod.name}`);
      }
    }

    // Auto-enable all modules for all clients
    const { clientModules } = await import("@shared/schema");
    const { and } = await import("drizzle-orm");
    const allClients = await db.select().from(clients);
    const allModules = await db.select().from(platformModules);
    for (const client of allClients) {
      for (const mod of allModules) {
        const [existing] = await db.select().from(clientModules)
          .where(and(eq(clientModules.clientId, client.id), eq(clientModules.moduleId, mod.id)));
        if (!existing) {
          await db.insert(clientModules).values({ clientId: client.id, moduleId: mod.id, enabled: true });
          console.log(`Enabled module "${mod.name}" for ${client.name}`);
        }
      }
    }
  } catch (error) {
    console.error("Error initializing platform modules:", error);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",

    },
    () => {
      log(`serving on port ${port}`);
      
      // Start auto-sync scheduler - runs every 5 minutes to check for due syncs
      setInterval(async () => {
        try {
          await runAutoSync();
        } catch (error) {
          console.error("Auto-sync scheduler error:", error);
        }
      }, 5 * 60 * 1000); // Check every 5 minutes
      
      log("Auto-sync scheduler started");

      // Help center: add the starter articles once, if none exist yet.
      import("./services/help-docs")
        .then(({ ensureHelpDocs }) => ensureHelpDocs())
        .then((n) => n > 0 && log(`Help center: added ${n} starter articles`))
        .catch((err) => console.error("Help center seed error:", err));

      // Government press release sync — every 6 hours, production only
      if (process.env.NODE_ENV === "production") {
        const SIX_HOURS = 6 * 60 * 60 * 1000;
        const runPressSync = async () => {
          try {
            log("Running government press release sync...");
            const { syncAllSources, ensureDefaultSources } = await import("./services/government-press-service");
            const added = await ensureDefaultSources();
            if (added > 0) log(`Government press: registered ${added} new source(s)`);
            const results = await syncAllSources();
            const inserted = results.reduce((s, r) => s + r.releasesInserted, 0);
            const updated = results.reduce((s, r) => s + r.releasesUpdated, 0);
            log(`Government press sync complete: ${inserted} inserted, ${updated} updated across ${results.length} sources`);
          } catch (err: any) {
            console.error("Government press sync error:", err);
          }
        };
        // First run 2 minutes after boot so new sources fill in right after a deploy.
        setTimeout(runPressSync, 2 * 60 * 1000);
        setInterval(runPressSync, SIX_HOURS);
        log("Government press sync scheduled (2 min after boot, then every 6 hours)");

        // Rank each firm's Today brief shortly after boot (after news/press
        // have had a moment), so nobody waits on the first visit after a deploy.
        setTimeout(async () => {
          try {
            const { warmBriefs } = await import("./services/morning-brief-service");
            await warmBriefs();
          } catch (err) {
            console.error("Morning brief warm-up error:", err);
          }
        }, 3 * 60 * 1000);

        // Bill tracking alerts — detect changes on tracked bills and email
        // ALERT_EMAIL. Every 6 hours, first run 5 minutes after boot.
        const runBillAlerts = async () => {
          try {
            const { syncTrackedBillsAndAlert } = await import("./services/bill-alert-service");
            await syncTrackedBillsAndAlert();
          } catch (err) {
            console.error("Bill alert sync error:", err);
          }
        };
        setTimeout(runBillAlerts, 5 * 60 * 1000);
        setInterval(runBillAlerts, SIX_HOURS);
        log("Bill alert sync scheduled (every 6 hours)");

        // Congressional staff directory (LegiStorm) — weekly refresh at night
        // U.S. Eastern; logs under [legistorm]. Render only.
        import("./services/legistorm-scheduler")
          .then(({ startLegistormScheduler }) => startLegistormScheduler())
          .catch((err) => console.error("[legistorm] scheduler failed to start:", err));

        // AI Affairs — weekly LegiScan AI-bill search + Congress.gov sponsors;
        // logs under [ai-affairs]. Render only.
        import("./services/ai-affairs")
          .then(({ startAiPolicyScheduler }) => startAiPolicyScheduler())
          .catch((err) => console.error("[ai-affairs] scheduler failed to start:", err));
      }

      // Auto-sync House directory if cache is empty
      setTimeout(async () => {
        try {
          const stats = await getDirectoryStats();
          if (stats.totalEmployees === 0) {
            log("House directory cache is empty, syncing from directory.house.gov...");
            const result = await syncHouseDirectoryToDb();
            log(`House directory sync complete: ${result.synced} employees synced, ${result.errors} errors`);
          } else {
            log(`House directory cache has ${stats.totalEmployees} employees (last synced: ${stats.lastSynced})`);
          }
        } catch (error) {
          console.error("House directory auto-sync error:", error);
        }
      }, 5000);

      // Auto-resume interrupted LegiStorm syncs or start sync if database is incomplete
      setTimeout(async () => {
        try {
          const resumed = await resumeInterruptedSync();
          if (resumed) {
            log("LegiStorm sync auto-resumed on startup");
          }
        } catch (error) {
          console.error("LegiStorm auto-resume error:", error);
        }
      }, 8000);

      // Initialize RSS feeds and run initial news aggregation
      setTimeout(async () => {
        try {
          log("Initializing News Intelligence System...");
          await initializeRssFeeds();
          
          // Fetch news for all clients
          const allClients = await db.select().from(clients);
          if (allClients.length > 0) {
            const articles = await aggregateAllNews(168); // Last 7 days
            
            for (const client of allClients) {
              const context = await getClientRelevanceContext(client.id);
              const saved = await saveArticlesToDatabase(client.id, articles, context);
              // Keep the last two weeks scored against the firm's current
              // profile (profiles and scoring rules change between deploys).
              const rescored = await rescoreRecentArticles(client.id, context);
              log(`News aggregation: ${saved} articles saved, ${rescored} rescored for client ${client.name}`);
            }
          }
          
          log("News Intelligence System initialized");
        } catch (error) {
          console.error("News initialization error:", error);
        }
      }, 10000); // Wait 10 seconds after startup
      
      // Schedule hourly news aggregation
      setInterval(async () => {
        try {
          log("Running scheduled news aggregation...");
          const allClients = await db.select().from(clients);
          if (allClients.length > 0) {
            const articles = await aggregateAllNews(24); // Last 24 hours
            
            for (const client of allClients) {
              const context = await getClientRelevanceContext(client.id);
              await saveArticlesToDatabase(client.id, articles, context);
            }
          }
          log("Scheduled news aggregation complete");
        } catch (error) {
          console.error("Scheduled news aggregation error:", error);
        }
      }, 60 * 60 * 1000); // Every hour
    },
  );
})();
