import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions";
import { Button } from "@/components/ui/button";
import { Play, Pause, Save } from "lucide-react";
import { Recording } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { storage } from "@/lib/storage";

interface WaveformProps {
  recording: Recording;
}

export function Waveform({ recording }: WaveformProps) {
  const waveformRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const wavesurfer = useRef<WaveSurfer>();
  const [isPlaying, setIsPlaying] = useState(false);
  const [region, setRegion] = useState<any>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!waveformRef.current) return;

    // Create RegionsPlugin instance
    const regionsPlugin = RegionsPlugin.create();

    // Create WaveSurfer instance with the plugin
    wavesurfer.current = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: 'var(--primary)',
      progressColor: 'var(--primary-foreground)',
      cursorColor: 'hsl(var(--destructive))', // Red cursor line
      cursorWidth: 2, // Thinner line
      dragToSeek: true,
      barWidth: 2,
      barRadius: 3,
      height: 100,
      normalize: true,
      plugins: [regionsPlugin]
    });

    // Convert base64 to Blob
    const binaryString = atob(recording.blob);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);

    // Load the audio file
    wavesurfer.current.load(url);

    // Create a default region covering the middle 50% of the audio
    wavesurfer.current.on('ready', () => {
      const duration = wavesurfer.current!.getDuration();
      const startTime = duration * 0.25;
      const endTime = duration * 0.75;

      // Use the regions plugin to add a region
      const newRegion = regionsPlugin.addRegion({
        start: startTime,
        end: endTime,
        color: 'rgba(var(--primary) / 0.2)',
        drag: true,
        resize: true,
      });

      setRegion(newRegion);
    });

    // Update cursor position during playback and seeking
    wavesurfer.current.on('timeupdate', (currentTime) => {
      if (cursorRef.current) {
        const progress = currentTime / wavesurfer.current!.getDuration();
        cursorRef.current.style.left = `${progress * 100}%`;
      }
    });

    // Add dragging functionality to cursor
    if (cursorRef.current) {
      let isDragging = false;

      cursorRef.current.addEventListener('mousedown', (e) => {
        isDragging = true;
        cursorRef.current!.style.cursor = 'grabbing';
        e.preventDefault();
      });

      document.addEventListener('mousemove', (e) => {
        if (!isDragging || !waveformRef.current || !wavesurfer.current) return;

        const rect = waveformRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
        const progress = x / rect.width;
        const time = progress * wavesurfer.current.getDuration();

        // Only seek within region bounds if a region exists
        if (region) {
          const boundedTime = Math.max(region.start, Math.min(region.end, time));
          wavesurfer.current.setTime(boundedTime);
        } else {
          wavesurfer.current.setTime(time);
        }
      });

      document.addEventListener('mouseup', () => {
        if (isDragging && cursorRef.current) {
          isDragging = false;
          cursorRef.current.style.cursor = 'grab';
        }
      });
    }

    wavesurfer.current.on('play', () => setIsPlaying(true));
    wavesurfer.current.on('pause', () => setIsPlaying(false));
    wavesurfer.current.on('error', (err) => console.error('WaveSurfer error:', err));

    // Handle seeking
    wavesurfer.current.on('seeking', (time) => {
      if (region && (time < region.start || time > region.end)) {
        // If cursor is dragged outside region, move it to region boundary
        wavesurfer.current?.setTime(
          time < region.start ? region.start : region.end
        );
      }
    });

    // Cleanup
    return () => {
      if (wavesurfer.current) {
        URL.revokeObjectURL(url);
        wavesurfer.current.destroy();
      }
      // Clean up event listeners
      document.removeEventListener('mousemove', () => {});
      document.removeEventListener('mouseup', () => {});
    };
  }, [recording]);

  const togglePlayback = () => {
    if (!wavesurfer.current || !region) return;

    if (isPlaying) {
      wavesurfer.current.pause();
    } else {
      // Play only the selected region
      wavesurfer.current.setTime(region.start);
      wavesurfer.current.play();

      // Set up a listener to pause when we reach the region end
      const checkPosition = setInterval(() => {
        if (wavesurfer.current?.getCurrentTime() >= region.end) {
          wavesurfer.current.pause();
          clearInterval(checkPosition);
        }
      }, 10);
    }
  };

  // Function to encode AudioBuffer to WAV
  const encodeWAV = (audioBuffer: AudioBuffer): Uint8Array => {
    const numOfChan = audioBuffer.numberOfChannels;
    const length = audioBuffer.length * numOfChan * 2;
    const buffer = new ArrayBuffer(44 + length);
    const view = new DataView(buffer);
    let sample = 0;
    let offset = 0;
    let pos = 0;
    const channels = []; // Added channels array

    // write WAVE header
    setUint32(0x46464952);                         // "RIFF"
    setUint32(36 + length);                        // file length - 8
    setUint32(0x45564157);                         // "WAVE"
    setUint32(0x20746d66);                         // "fmt " chunk
    setUint32(16);                                 // length = 16
    setUint16(1);                                  // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(audioBuffer.sampleRate);
    setUint32(audioBuffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2);                      // block-align
    setUint16(16);                                 // 16-bit
    setUint32(0x61746164);                         // "data" - chunk
    setUint32(length);                             // chunk length

    // write interleaved data
    for (let i = 0; i < numOfChan; i++) {
      channels.push(audioBuffer.getChannelData(i));
    }

    while (pos < length) {
      for (let i = 0; i < numOfChan; i++) {
        sample = Math.max(-1, Math.min(1, channels[i][offset]));
        sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
        view.setInt16(pos, sample, true);
        pos += 2;
      }
      offset++;
    }

    function setUint16(data: number) {
      view.setUint16(pos, data, true);
      pos += 2;
    }

    function setUint32(data: number) {
      view.setUint32(pos, data, true);
      pos += 4;
    }

    return new Uint8Array(buffer);
  };

  const handleTrim = async () => {
    if (!region || !wavesurfer.current) return;

    try {
      const start = region.start;
      const end = region.end;
      const duration = end - start;

      // Create a new trimmed audio blob
      const audioContext = new AudioContext();
      const binaryString = atob(recording.blob);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const audioBuffer = await audioContext.decodeAudioData(bytes.buffer);
      const trimmedBuffer = audioContext.createBuffer(
        audioBuffer.numberOfChannels,
        Math.floor(duration * audioBuffer.sampleRate),
        audioBuffer.sampleRate
      );

      // Copy the selected portion
      for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
        const channelData = audioBuffer.getChannelData(channel);
        const trimmedData = trimmedBuffer.getChannelData(channel);
        const startSample = Math.floor(start * audioBuffer.sampleRate);
        for (let i = 0; i < trimmedData.length; i++) {
          trimmedData[i] = channelData[startSample + i];
        }
      }

      // Encode the trimmed buffer to WAV
      const wavData = encodeWAV(trimmedBuffer);
      const wavBlob = new Blob([wavData], { type: 'audio/wav' });

      // Convert blob to base64
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          resolve(base64.split(',')[1]);
        };
        reader.readAsDataURL(wavBlob);
      });

      // Update the recording in IndexedDB
      await storage.updateRecording(recording.id, {
        duration: Math.round(duration),
        blob: base64
      });

      queryClient.invalidateQueries({ queryKey: ['recordings'] });

      toast({
        title: "Success",
        description: "Recording saved successfully",
      });
    } catch (err) {
      console.error('Error saving audio:', err);
      toast({
        title: "Error",
        description: "Failed to save recording",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <div ref={waveformRef} />
        <div
          ref={cursorRef}
          className="absolute bottom-[-30px] w-8 h-8 bg-destructive rounded-full transform -translate-x-1/2 cursor-grab hover:scale-110 transition-transform"
          style={{
            left: 0,
            boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
          }}
        />
      </div>
      <div className="flex gap-2 mt-8">
        <Button onClick={togglePlayback}>
          {isPlaying ? (
            <Pause className="mr-2 h-4 w-4" />
          ) : (
            <Play className="mr-2 h-4 w-4" />
          )}
          {isPlaying ? 'Pause' : 'Play'}
        </Button>
        <Button onClick={handleTrim} variant="secondary">
          <Save className="mr-2 h-4 w-4" />
          Save
        </Button>
      </div>
    </div>
  );
}