import { pgTable, text, serial, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const recordings = pgTable("recordings", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  duration: integer("duration").notNull(),
  blob: text("blob").notNull(), // Base64 encoded audio data
  format: text("format").notNull().default("wav"), // Audio format: wav, mp3, etc.
});

export const insertRecordingSchema = createInsertSchema(recordings).pick({
  name: true,
  duration: true,
  blob: true,
  format: true,
});

export type InsertRecording = z.infer<typeof insertRecordingSchema>;
export type Recording = typeof recordings.$inferSelect;
