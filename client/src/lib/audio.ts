export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async getDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(device => device.kind === 'audioinput');
      return audioInputs;
    } catch (error) {
      console.error('Error enumerating devices:', error);
      throw error;
    }
  }

  async requestPermissionAndGetDevices(): Promise<MediaDeviceInfo[]> {
    try {
      // Explicitly request microphone permission
      await navigator.mediaDevices.getUserMedia({ audio: true });
      return this.getDevices();
    } catch (error) {
      console.error('Error requesting microphone permission:', error);
      throw error;
    }
  }

  async startRecording(deviceId?: string, format: 'wav' | 'mp3' = 'wav'): Promise<void> {
    try {
      // Request permission and get stream
      const constraints: MediaStreamConstraints = {
        audio: deviceId ? { deviceId: { exact: deviceId } } : true
      };

      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      // Determine MIME type based on format and browser support
      let mimeType = 'audio/wav';
      if (format === 'mp3') {
        if (MediaRecorder.isTypeSupported('audio/mpeg')) {
          mimeType = 'audio/mpeg';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
        } else if (MediaRecorder.isTypeSupported('audio/webm; codecs=opus')) {
          mimeType = 'audio/webm; codecs=opus';
        }
      }
      
      this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        this.audioChunks.push(event.data);
      };

      this.mediaRecorder.start();
    } catch (error) {
      console.error('Error starting recording:', error);
      throw error;
    }
  }

  stopRecording(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('No active recording'));
        return;
      }

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder!.mimeType });
        this.stream?.getTracks().forEach(track => track.stop());
        resolve(audioBlob);
      };

      this.mediaRecorder.stop();
    });
  }

  async blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        resolve(base64.split(',')[1]);
      };
      reader.readAsDataURL(blob);
    });
  }

  async convertToMp4(audioBlob: Blob): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        // Check for supported MIME types
        const supportedTypes = [
          'video/webm',
          'video/webm; codecs=vp8,opus',
          'video/webm; codecs=vp9,opus',
          'video/mp4'
        ];

        const supportedType = supportedTypes.find(type => MediaRecorder.isTypeSupported(type));
        
        if (!supportedType) {
          reject(new Error('No supported video format found for this browser'));
          return;
        }

        // Create a simple audio element to play the audio
        const audio = document.createElement('audio');
        const audioUrl = URL.createObjectURL(audioBlob);
        audio.src = audioUrl;
        audio.muted = true; // Start muted to avoid permission issues
        
        audio.onloadedmetadata = () => {
          const duration = audio.duration;
          
          // Create a canvas for the video component
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d')!;
          canvas.width = 320;
          canvas.height = 240;
          
          // Create a simple animated background
          let frame = 0;
          const animate = () => {
            // Clear canvas
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // Add animated elements
            ctx.fillStyle = '#4ade80';
            ctx.font = '20px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('Audio Recording', canvas.width / 2, canvas.height / 2 - 20);
            
            // Add a simple waveform visualization
            ctx.fillStyle = '#3b82f6';
            const barWidth = 4;
            const numBars = Math.floor(canvas.width / (barWidth + 2));
            for (let i = 0; i < numBars; i++) {
              const height = Math.sin(frame * 0.1 + i * 0.3) * 20 + 30;
              ctx.fillRect(i * (barWidth + 2) + 20, canvas.height / 2 + 10, barWidth, height);
            }
            
            frame++;
          };
          
          // Start animation
          const animationInterval = setInterval(animate, 100);
          animate(); // Draw first frame
          
          const videoStream = canvas.captureStream(10); // 10 FPS
          
          // Create audio stream from the audio element
          const audioContext = new AudioContext();
          const source = audioContext.createMediaElementSource(audio);
          const destination = audioContext.createMediaStreamDestination();
          source.connect(destination);
          source.connect(audioContext.destination); // Also connect to speakers (but muted)
          
          // Combine streams
          const combinedStream = new MediaStream([
            ...videoStream.getVideoTracks(),
            ...destination.stream.getAudioTracks()
          ]);
          
          // Create MediaRecorder with supported format
          const mediaRecorder = new MediaRecorder(combinedStream, {
            mimeType: supportedType
          });
          
          const chunks: Blob[] = [];
          
          mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
              chunks.push(event.data);
            }
          };
          
          mediaRecorder.onstop = () => {
            clearInterval(animationInterval);
            URL.revokeObjectURL(audioUrl);
            videoStream.getTracks().forEach(track => track.stop());
            audioContext.close();
            
            // Determine the correct MIME type for the final blob
            const finalMimeType = supportedType.includes('mp4') ? 'video/mp4' : 'video/webm';
            const videoBlob = new Blob(chunks, { type: finalMimeType });
            resolve(videoBlob);
          };
          
          mediaRecorder.onerror = () => {
            clearInterval(animationInterval);
            URL.revokeObjectURL(audioUrl);
            videoStream.getTracks().forEach(track => track.stop());
            audioContext.close();
            reject(new Error('MediaRecorder error occurred'));
          };
          
          // Start recording
          mediaRecorder.start(100);
          audio.play().catch(() => {
            // Audio play might fail, but that's okay for our purposes
          });
          
          // Stop after audio duration
          setTimeout(() => {
            try {
              mediaRecorder.stop();
              audio.pause();
            } catch (stopError) {
              console.warn('Error stopping recording:', stopError);
            }
          }, (duration + 1) * 1000);
        };
        
        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          reject(new Error('Failed to load audio file'));
        };
        
      } catch (error) {
        reject(new Error('Conversion setup failed: ' + (error instanceof Error ? error.message : 'Unknown error')));
      }
    });
  }
}

export const audioRecorder = new AudioRecorder();