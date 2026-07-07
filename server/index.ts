import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, log } from "./vite";
import path from "path";

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: false }));

// Improved logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }
      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  // Error handling middleware
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    console.error(`Error: ${err.message}`);
    res.status(status).json({ message });
  });

  // In production, serve static files from the dist/public directory
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(process.cwd(), 'dist/public');
    console.log(`Serving static files from: ${distPath}`);
    app.use(express.static(distPath));

    // For client-side routing, serve index.html for all non-API routes
    app.get('*', (_req, res, next) => {
      if (_req.path.startsWith('/api')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    await setupVite(app, server);
  }

  const port = 5000; // Use port 5000 for Replit
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Starting server on port: ${port}`);

  server.listen(port, '0.0.0.0', () => {
    log(`Server running on port ${port}`);
  });
})();