import { Directory, File, Paths } from 'expo-file-system';

// Only the file name is stored in SQLite, because the app folder path can change between installs.
function getAudioDir(): Directory {
  const dir = new Directory(Paths.document, 'audio');
  if (!dir.exists) dir.create();
  return dir;
}

export function getAudioFile(fileName: string): File {
  return new File(getAudioDir(), fileName);
}

// Copies the recorder's temp file into permanent storage and returns the file name.
export function saveRecording(tempUri: string, id: string): string {
  const fileName = id + '.wav';
  const tempFile = new File(tempUri);
  tempFile.copy(getAudioFile(fileName));
  return fileName;
}

export function deleteAudio(fileName: string) {
  const file = getAudioFile(fileName);
  if (file.exists) file.delete();
}

export function getStorageBytes(): number {
  const dir = getAudioDir();
  let total = 0;
  for (const item of dir.list()) {
    if (item instanceof File) total += item.size;
  }
  return total;
}
