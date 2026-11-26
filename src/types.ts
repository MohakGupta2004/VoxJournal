export type Folder = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  entry_count?: number;
};

export type TranscriptionStatus = 'none' | 'pending' | 'processing' | 'completed' | 'failed';

export type Entry = {
  id: string;
  folder_id: string;
  title: string;
  audio_path: string;
  transcript: string | null;
  duration: number;
  recorded_at: string;
  transcription_mode: string;
  transcription_status: TranscriptionStatus;
  created_at: string;
  updated_at: string;
  folder_name?: string;
};

export type Job = {
  id: string;
  entry_id: string;
  status: string;
  attempts: number;
  last_error: string | null;
};
