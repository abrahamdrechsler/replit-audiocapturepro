import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Recorder } from "@/components/recorder";
import { RecordingList } from "@/components/recording-list";
import { Waveform } from "@/components/waveform";
import { Recording } from "@shared/schema";

export default function Home() {
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="container mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 md:col-span-1">
          <RecordingList 
            onSelect={setSelectedRecording}
            selectedId={selectedRecording?.id}
          />
        </Card>
        
        <Card className="p-4 md:col-span-2">
          <div className="space-y-4">
            <Recorder />
            {selectedRecording && (
              <Waveform 
                recording={selectedRecording}
              />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
