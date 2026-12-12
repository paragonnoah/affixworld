import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";

export async function setupVite(app: Express, server: Server) {
  // Dynamic imports so vite + its config are never resolved in production bundles
  const { createServer: createViteServer } = await import("vite");

  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  // Let vite find vite.config.ts automatically (configFile: true = default)
  const vite = await createViteServer({
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // Content-hashed assets are immutable. Missing chunks must return 404, never SPA HTML.
  app.use(
    "/assets",
    express.static(path.join(distPath, "assets"), {
      maxAge: "1y",
      immutable: true,
      fallthrough: false,
    })
  );
  app.use(
    express.static(distPath, {
      index: false,
      setHeaders: (res, file) => {
        if (file.endsWith("index.html"))
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        if (file.endsWith("affix-social-share.png")) {
          res.setHeader("Cache-Control", "public, max-age=604800");
          res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        }
      },
    })
  );

  const indexPath = path.resolve(distPath, "index.html");
  const indexTemplate = fs.readFileSync(indexPath, "utf8");
  const publicHosts = new Set([
    "affixworld.com",
    "www.affixworld.com",
    "affix.world",
    "www.affix.world",
  ]);
  const htmlEscape = (value: string) =>
    value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

  // Render crawler-visible metadata with the domain and complete shared URL.
  // Client-side meta updates happen too late for WhatsApp and other link crawlers.
  app.use("*", (req, res) => {
    const host = publicHosts.has(req.hostname)
      ? req.hostname
      : "affixworld.com";
    const origin = `https://${host}`;
    const pageUrl = `${origin}${req.originalUrl}`;
    const shareImage = `${origin}/affix-social-share.png`;
    const page = indexTemplate
      .replaceAll("https://affixworld.com/affix-social-share.png", shareImage)
      .replace(
        /<link rel="canonical" href="[^"]*" \/>/,
        `<link rel="canonical" href="${htmlEscape(pageUrl)}" />`
      )
      .replace(
        /<meta property="og:url" content="[^"]*" \/>/,
        `<meta property="og:url" content="${htmlEscape(pageUrl)}" />`
      );
    res.set({
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
      "X-LiteSpeed-Cache-Control": "no-cache",
    });
    res.type("html").send(page);
  });
}
