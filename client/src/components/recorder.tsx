import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mic, Square } from "lucide-react";
import { audioRecorder } from "@/lib/audio";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { storage } from "@/lib/storage";

export function Recorder() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>();
  const [isRecording, setIsRecording] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [recordingFormat, setRecordingFormat] = useState<'wav' | 'mp3'>('wav');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: { blob: string, duration: number, format: string }) => {
      return storage.createRecording({
        name: `Sound-recording-${Date.now()}`,
        ...data
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recordings'] });
      toast({
        title: "Recording saved",
        description: "Your recording has been saved successfully"
      });
    },
    onError: (error) => {
      console.error('Error saving recording:', error);
      toast({
        title: "Error",
        description: "Could not save recording. Please try again.",
        variant: "destructive"
      });
    }
  });

  const initializeDevices = async () => {
    try {
      const audioDevices = await audioRecorder.requestPermissionAndGetDevices();

      if (audioDevices.length === 0) {
        toast({
          title: "No microphones found",
          description: "Please connect a microphone to your device.",
          variant: "destructive"
        });
        return false;
      }

      setDevices(audioDevices);

      // Select the default device or first available device
      const defaultDevice = audioDevices.find(d => d.deviceId === 'default') || audioDevices[0];
      if (defaultDevice) {
        setSelectedDevice(defaultDevice.deviceId);
      }

      setIsInitialized(true);
      return true;
    } catch (err) {
      console.error('Error accessing audio devices:', err);
      toast({
        title: "Microphone Access Error",
        description: "Please allow microphone access in your browser settings.",
        variant: "destructive"
      });
      return false;
    }
  };

  const startRecording = async () => {
    try {
      // Initialize devices if not already done
      if (!isInitialized) {
        const success = await initializeDevices();
        if (!success) return;
      }

      if (!selectedDevice) {
        toast({
          title: "No microphone selected",
          description: "Please select a microphone before recording.",
          variant: "destructive"
        });
        return;
      }

      await audioRecorder.startRecording(selectedDevice, recordingFormat);
      setIsRecording(true);
    } catch (err) {
      toast({
        title: "Error",
        description: "Could not start recording. Please check your microphone permissions.",
        variant: "destructive"
      });
    }
  };

  const stopRecording = async () => {
    try {
      const blob = await audioRecorder.stopRecording();
      const base64 = await audioRecorder.blobToBase64(blob);
      const duration = Math.round(blob.size / (44100 * 2)); // Approximate duration

      mutation.mutate({ blob: base64, duration, format: recordingFormat });
      setIsRecording(false);
    } catch (err) {
      toast({
        title: "Error",
        description: "Could not save recording",
        variant: "destructive"
      });
    }
  };

  const handleDeviceSelect = async (deviceId: string) => {
    setSelectedDevice(deviceId);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        {isInitialized && (
          <Select value={selectedDevice} onValueChange={handleDeviceSelect}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Select microphone" />
            </SelectTrigger>
            <SelectContent>
              {devices.map((device) => (
                <SelectItem 
                  key={device.deviceId} 
                  value={device.deviceId}
                >
                  {device.label || `Microphone ${device.deviceId.slice(0, 4)}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select value={recordingFormat} onValueChange={(value: 'wav' | 'mp3') => setRecordingFormat(value)}>
          <SelectTrigger className="w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="wav">WAV</SelectItem>
            <SelectItem value="mp3">MP3</SelectItem>
          </SelectContent>
        </Select>

        {!isRecording ? (
          <Button onClick={startRecording}>
            <Mic className="mr-2 h-4 w-4" />
            {isInitialized ? 'Start Recording' : 'Allow Microphone Access'}
          </Button>
        ) : (
          <Button onClick={stopRecording} variant="destructive">
            <Square className="mr-2 h-4 w-4" />
            Stop Recording
          </Button>
        )}
      </div>
    </div>
  );
}