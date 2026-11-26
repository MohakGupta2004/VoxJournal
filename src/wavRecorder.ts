import AudioStream from '@fugood/react-native-audio-pcm-stream';
import { Buffer } from 'buffer';
import { File, Paths } from 'expo-file-system';

// Records raw 16 kHz mono 16-bit audio on both iOS and Android and writes a WAV file,
// because Whisper needs WAV and Android cannot record WAV through expo-audio.
const SAMPLE_RATE = 16000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;
const HEADER_SIZE = 44;
const MAX_SAMPLE = 32768;

function makeHeader(dataSize: number): Uint8Array {
  const header = new Uint8Array(HEADER_SIZE);
  const view = new DataView(header.buffer);

  header.set(Buffer.from('RIFF'), 0);
  view.setUint32(4, 36 + dataSize, true);
  header.set(Buffer.from('WAVE'), 8);
  header.set(Buffer.from('fmt '), 12);
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, BYTES_PER_SECOND, true);
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  header.set(Buffer.from('data'), 36);
  view.setUint32(40, dataSize, true);
  return header;
}

// Returns loudness from 0 to 1 for one chunk of 16-bit samples.
function getLevel(chunk: Buffer): number {
  const sampleCount = Math.floor(chunk.length / 2);
  if (sampleCount === 0) return 0;

  let sum = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = chunk.readInt16LE(i * 2) / MAX_SAMPLE;
    sum += sample * sample;
  }
  const rms = Math.sqrt(sum / sampleCount);
  return Math.min(1, rms * 4);
}

export class WavRecorder {
  private chunks: Buffer[] = [];
  private byteCount = 0;
  private isPaused = false;
  private onLevel: (level: number) => void;

  constructor(onLevel: (level: number) => void) {
    this.onLevel = onLevel;
  }

  start() {
    this.chunks = [];
    this.byteCount = 0;
    this.isPaused = false;

    AudioStream.init({
      sampleRate: SAMPLE_RATE,
      channels: 1,
      bitsPerSample: 16,
      audioSource: 6,
      bufferSize: 4096,
      wavFile: '',
    });
    AudioStream.on('data', base64 => {
      if (this.isPaused) return;
      const chunk = Buffer.from(base64, 'base64');
      this.chunks.push(chunk);
      this.byteCount += chunk.length;
      this.onLevel(getLevel(chunk));
    });
    AudioStream.start();
  }

  pause() {
    this.isPaused = true;
  }

  resume() {
    this.isPaused = false;
  }

  getSeconds(): number {
    return this.byteCount / BYTES_PER_SECOND;
  }

  // Stops the microphone and writes the WAV file. Returns its uri and the duration.
  async stop(): Promise<{ uri: string; seconds: number }> {
    await AudioStream.stop();
    if (this.byteCount === 0) throw new Error('No audio was recorded');

    const file = new File(Paths.cache, 'recording-' + Date.now() + '.wav');
    const body = Buffer.concat(this.chunks);
    const wav = new Uint8Array(HEADER_SIZE + body.length);
    wav.set(makeHeader(body.length), 0);
    wav.set(body, HEADER_SIZE);
    file.create();
    file.write(wav);

    const seconds = this.getSeconds();
    this.chunks = [];
    return { uri: file.uri, seconds };
  }
}
