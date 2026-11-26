import { Directory, File, Paths } from 'expo-file-system';
import { initWhisper, WhisperContext } from 'whisper.rn/index';
import {
  getEntry, getRunnableJobs, setEntryStatus, saveTranscript, updateJob,
} from './db';
import { getAudioFile } from './storage';

// Whisper model runs fully on the phone. Change the name to ggml-small.bin for better accuracy.
const MODEL_NAME = 'ggml-base.bin';
const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/' + MODEL_NAME;

function getModelFile(): File {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) dir.create();
  return new File(dir, MODEL_NAME);
}

export function isModelDownloaded(): boolean {
  return getModelFile().exists;
}

export function getModelName(): string {
  return MODEL_NAME;
}

// Downloads to a temp file first, so a killed download never leaves a broken model.
export async function downloadModel(): Promise<void> {
  const model = getModelFile();
  if (model.exists) return;

  const temp = new File(model.parentDirectory, MODEL_NAME + '.tmp');
  await File.downloadFileAsync(MODEL_URL, temp, { idempotent: true });
  temp.move(model);
}

let context: WhisperContext | null = null;

async function getContext(): Promise<WhisperContext> {
  if (context) return context;
  context = await initWhisper({ filePath: getModelFile().uri });
  return context;
}

async function transcribeFile(fileName: string): Promise<string> {
  const whisper = await getContext();
  const file = getAudioFile(fileName);
  const { promise } = whisper.transcribe(file.uri, { language: 'auto' });
  const result = await promise;
  return result.result.trim();
}

let isRunning = false;

// Runs pending jobs one by one. Safe to call many times, only one run happens at once.
// Without the model, jobs stay pending until the model is downloaded.
export async function runJobs(): Promise<void> {
  if (isRunning) return;
  if (!isModelDownloaded()) return;
  isRunning = true;

  try {
    const jobs = await getRunnableJobs();
    for (const job of jobs) {
      const entry = await getEntry(job.entry_id);
      if (!entry) continue;

      await updateJob(job.id, 'processing', job.attempts + 1, null);
      await setEntryStatus(entry.id, 'processing');

      try {
        const text = await transcribeFile(entry.audio_path);
        await saveTranscript(entry.id, text);
        await updateJob(job.id, 'completed', job.attempts + 1, null);
        await setEntryStatus(entry.id, 'completed');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        await updateJob(job.id, 'failed', job.attempts + 1, message);
        await setEntryStatus(entry.id, 'failed');
      }
    }
  } finally {
    isRunning = false;
  }
}
