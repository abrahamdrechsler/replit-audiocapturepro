import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Recording } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Download, Trash2, Package, Video } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { storage } from "@/lib/storage";
import { audioRecorder } from "@/lib/audio";
import { useToast } from "@/hooks/use-toast";
import JSZip from "jszip";

interface RecordingListProps {
  onSelect: (recording: Recording) => void;
  selectedId?: number;
}

export function RecordingList({ onSelect, selectedId }: RecordingListProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [convertingIds, setConvertingIds] = useState<Set<number>>(new Set());
  const { toast } = useToast();

  // Initialize IndexedDB when component mounts
  useEffect(() => {
    storage.init();
  }, []);

  const { data: recordings } = useQuery<Recording[]>({
    queryKey: ['recordings'],
    queryFn: () => storage.getRecordings()
  });

  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return storage.deleteRecording(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recordings'] });
    }
  });

  const renameMutation = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      return storage.updateRecording(id, { name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recordings'] });
      setEditingId(null);
      setEditingName("");
    }
  });

  const downloadRecording = (recording: Recording, downloadFormat?: 'video') => {
    if (downloadFormat === 'video') {
      downloadAsMp4(recording);
    } else {
      // Download in the original format
      const binaryString = atob(recording.blob);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      const format = recording.format || 'wav';
      const mimeType = format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
      const blob = new Blob([bytes], { type: mimeType });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${recording.name}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const downloadAsMp4 = async (recording: Recording) => {
    try {
      setConvertingIds(prev => new Set(prev).add(recording.id));
      
      toast({
        title: "Converting to Video",
        description: "Please wait while we convert your audio to video format..."
      });

      // Convert base64 back to blob with proper data
      const binaryString = atob(recording.blob);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const wavBlob = new Blob([bytes], { type: 'audio/wav' });
      
      // Convert to video format (MP4 or WebM depending on browser support)
      const videoBlob = await audioRecorder.convertToMp4(wavBlob);
      
      // Determine file extension based on the blob type
      const fileExtension = videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
      
      // Download the video file
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${recording.name}.${fileExtension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Video Downloaded",
        description: `Your recording has been converted and downloaded as ${fileExtension.toUpperCase()}`
      });
    } catch (error) {
      console.error('Error converting to video:', error);
      toast({
        title: "Conversion Failed",
        description: (error instanceof Error ? error.message : "Could not convert audio to video format. Please try again."),
        variant: "destructive"
      });
    } finally {
      setConvertingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(recording.id);
        return newSet;
      });
    }
  };

  const downloadAllRecordings = async () => {
    if (!recordings || recordings.length === 0) return;

    const zip = new JSZip();

    recordings.forEach((recording) => {
      const audioData = atob(recording.blob);
      const format = recording.format || 'wav';
      zip.file(`${recording.name}.${format}`, audioData, { binary: true });
    });

    const content = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recordings-${new Date().toISOString().split('T')[0]}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDoubleClick = (recording: Recording) => {
    setEditingId(recording.id);
    setEditingName(recording.name);
  };

  const handleNameSubmit = (id: number) => {
    if (editingName.trim()) {
      renameMutation.mutate({ id, name: editingName.trim() });
    } else {
      setEditingId(null);
      setEditingName("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, id: number) => {
    if (e.key === 'Enter') {
      handleNameSubmit(id);
    } else if (e.key === 'Escape') {
      setEditingId(null);
      setEditingName("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recordings</h2>
        {recordings && recordings.length > 0 && (
          <Button 
            variant="outline" 
            size="sm" 
            onClick={downloadAllRecordings}
            className="gap-2"
          >
            <Package className="h-4 w-4" />
            Download All
          </Button>
        )}
      </div>
      <ScrollArea className="h-[500px]">
        <div className="space-y-2">
          {recordings?.map((recording) => (
            <div
              key={recording.id}
              className={`p-3 rounded-lg flex items-center justify-between ${
                selectedId === recording.id ? 'bg-accent' : 'hover:bg-accent/50'
              }`}
            >
              {editingId === recording.id ? (
                <Input
                  className="flex-1 mx-2"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={() => handleNameSubmit(recording.id)}
                  onKeyDown={(e) => handleKeyDown(e, recording.id)}
                  autoFocus
                />
              ) : (
                <button
                  className="flex-1 text-left px-3 py-1 hover:text-primary"
                  onClick={() => onSelect(recording)}
                  onDoubleClick={() => handleDoubleClick(recording)}
                >
                  {recording.name}
                </button>
              )}
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={convertingIds.has(recording.id)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={() => downloadRecording(recording)}>
                      <Download className="mr-2 h-4 w-4" />
                      Download as {(recording.format || 'WAV').toUpperCase()}
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => downloadRecording(recording, 'video')}
                      disabled={convertingIds.has(recording.id)}
                    >
                      <Video className="mr-2 h-4 w-4" />
                      {convertingIds.has(recording.id) ? 'Converting...' : 'Download as Video'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteMutation.mutate(recording.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}