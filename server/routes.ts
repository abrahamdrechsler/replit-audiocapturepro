import type { Express } from "express";
import { createServer } from "http";
import { storage } from "./storage";
import { insertRecordingSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";

export async function registerRoutes(app: Express) {
  const httpServer = createServer(app);

  app.get("/api/recordings", async (_req, res) => {
    const recordings = await storage.getRecordings();
    res.json(recordings);
  });

  app.post("/api/recordings", async (req, res) => {
    try {
      const data = insertRecordingSchema.parse(req.body);
      const recording = await storage.createRecording(data);
      res.json(recording);
    } catch (err: any) {
      res.status(400).json({ message: fromZodError(err).message });
    }
  });

  app.patch("/api/recordings/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid recording ID" });
      }

      const data = insertRecordingSchema.partial().parse(req.body);
      const recording = await storage.updateRecording(id, data);
      res.json(recording);
    } catch (err: any) {
      res.status(400).json({ message: fromZodError(err).message });
    }
  });

  app.delete("/api/recordings/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid recording ID" });
    }
    await storage.deleteRecording(id);
    res.status(204).send();
  });

  return httpServer;
}