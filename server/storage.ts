import { recordings, type Recording, type InsertRecording } from "@shared/schema";

export interface IStorage {
  getRecordings(): Promise<Recording[]>;
  createRecording(recording: InsertRecording): Promise<Recording>;
  updateRecording(id: number, recording: Partial<InsertRecording>): Promise<Recording>;
  deleteRecording(id: number): Promise<void>;
}

export class MemStorage implements IStorage {
  private recordings: Map<number, Recording>;
  private currentId: number;

  constructor() {
    this.recordings = new Map();
    this.currentId = 1;
  }

  async getRecordings(): Promise<Recording[]> {
    return Array.from(this.recordings.values());
  }

  async createRecording(recording: InsertRecording): Promise<Recording> {
    const id = this.currentId++;
    const newRecording: Recording = { ...recording, id };
    this.recordings.set(id, newRecording);
    return newRecording;
  }

  async updateRecording(id: number, recording: Partial<InsertRecording>): Promise<Recording> {
    const existingRecording = this.recordings.get(id);
    if (!existingRecording) {
      throw new Error('Recording not found');
    }

    const updatedRecording = {
      ...existingRecording,
      ...recording
    };
    this.recordings.set(id, updatedRecording);
    return updatedRecording;
  }

  async deleteRecording(id: number): Promise<void> {
    this.recordings.delete(id);
  }
}

export const storage = new MemStorage();