import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import {
  deleteEntry, getEntry, getFolders, getJobByEntry, moveEntry, renameEntry, resetFailedJob, saveTranscript,
} from '../../db';
import { deleteAudio, getAudioFile } from '../../storage';
import { isModelDownloaded, runJobs } from '../../transcribe';
import { formatTime } from '../../format';
import { Button, Input, statusText, styles } from '../../ui';
import { Entry, Folder } from '../../types';
import { colors } from '../../theme';

const BAR_WIDTH_PADDING = 32;

function Player({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const [barWidth, setBarWidth] = useState(1);

  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish]);

  function togglePlay() {
    if (status.playing) player.pause();
    else player.play();
  }

  const progress = status.duration > 0 ? status.currentTime / status.duration : 0;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable onPress={togglePlay} style={{ paddingRight: 16 }}>
          <Text style={{ color: colors.accent, fontSize: 18, fontWeight: '700' }}>
            {status.playing ? '❚❚ Pause' : '▶ Play'}
          </Text>
        </Pressable>
        <Text style={styles.muted}>
          {formatTime(status.currentTime)} / {formatTime(status.duration)}
        </Text>
      </View>
      <Pressable
        onLayout={event => setBarWidth(event.nativeEvent.layout.width)}
        onPress={event => player.seekTo((event.nativeEvent.locationX / barWidth) * status.duration)}
        style={{ height: 24, justifyContent: 'center', marginTop: 8 }}
      >
        <View style={{ height: 4, backgroundColor: colors.border, borderRadius: 2 }}>
          <View style={{ height: 4, width: progress * (barWidth || BAR_WIDTH_PADDING), backgroundColor: colors.accent, borderRadius: 2 }} />
        </View>
      </Pressable>
    </View>
  );
}

export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [title, setTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [jobError, setJobError] = useState('');
  const [showMove, setShowMove] = useState(false);

  const load = useCallback(async () => {
    const found = await getEntry(id);
    setEntry(found);
    if (!found) return;
    setTitle(found.title);
    setTranscript(found.transcript || '');
    setFolders(await getFolders());
    const job = await getJobByEntry(id);
    setJobError(job && job.last_error ? job.last_error : '');
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // While a job is waiting or running, check the database every 2 seconds.
  useEffect(() => {
    if (!entry) return;
    if (entry.transcription_status !== 'pending' && entry.transcription_status !== 'processing') return;
    const timer = setInterval(async () => {
      const found = await getEntry(id);
      if (!found) return;
      if (found.transcription_status !== entry.transcription_status) await load();
    }, 2000);
    return () => clearInterval(timer);
  }, [entry?.transcription_status]);

  async function saveTitle() {
    const trimmed = title.trim();
    if (trimmed === '' || !entry) return;
    await renameEntry(id, trimmed);
  }

  async function saveText() {
    await saveTranscript(id, transcript);
    Alert.alert('Saved', 'Transcript saved.');
  }

  async function retry() {
    await resetFailedJob(id);
    runJobs();
    await load();
  }

  async function moveTo(folderId: string) {
    await moveEntry(id, folderId);
    setShowMove(false);
    await load();
  }

  function confirmDelete() {
    Alert.alert('Delete entry', 'The recording and transcript will be deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!entry) return;
          await deleteEntry(id);
          deleteAudio(entry.audio_path);
          router.back();
        },
      },
    ]);
  }

  if (!entry) return <View style={styles.screen} />;

  const audioFile = getAudioFile(entry.audio_path);
  const canRetry = entry.transcription_status === 'failed' || entry.transcription_status === 'none';

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <Input value={title} onChangeText={setTitle} onEndEditing={saveTitle} />
      <Text style={styles.muted}>
        {entry.folder_name} · {new Date(entry.recorded_at).toLocaleString()}
      </Text>

      <View style={{ height: 12 }} />
      {audioFile.exists ? <Player uri={audioFile.uri} /> : <Text style={{ color: colors.danger }}>Audio file is missing.</Text>}

      <Text style={styles.section}>Transcript · {statusText(entry.transcription_status)}</Text>
      {jobError !== '' && entry.transcription_status === 'failed' && (
        <Text style={{ color: colors.danger, marginBottom: 8 }}>{jobError}</Text>
      )}
      {!isModelDownloaded() && entry.transcription_status !== 'completed' && (
        <Text style={styles.muted}>Whisper model not downloaded. Download it in Settings.</Text>
      )}
      <Input
        value={transcript}
        onChangeText={setTranscript}
        multiline
        placeholder="No transcript yet. You can also type one."
        style={{ minHeight: 160, textAlignVertical: 'top' }}
      />
      <Button label="Save transcript" onPress={saveText} />
      {canRetry && isModelDownloaded() && (
        <Button label={entry.transcription_status === 'failed' ? 'Retry transcription' : 'Transcribe'} onPress={retry} />
      )}

      <Button label="Move to another folder" onPress={() => setShowMove(!showMove)} />
      {showMove &&
        folders
          .filter(folder => folder.id !== entry.folder_id)
          .map(folder => <Button key={folder.id} label={folder.name} onPress={() => moveTo(folder.id)} />)}

      <Button label="Delete entry" danger onPress={confirmDelete} />
      <View style={{ height: 60 }} />
    </ScrollView>
  );
}
