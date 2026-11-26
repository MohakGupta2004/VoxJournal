import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { createEntry, createJob, getFolders, newId } from '../db';
import { saveRecording } from '../storage';
import { runJobs } from '../transcribe';
import { WavRecorder } from '../wavRecorder';
import { defaultTitle, formatTime } from '../format';
import { Button, Empty, styles } from '../ui';
import { Folder } from '../types';
import { colors } from '../theme';

type Phase = 'idle' | 'recording' | 'paused' | 'saving';

const BAR_COUNT = 40;

function Waveform({ levels }: { levels: number[] }) {
  return (
    <View style={{ height: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
      {levels.map((level, index) => (
        <View key={index} style={{ width: 4, height: 4 + level * 70, borderRadius: 2, backgroundColor: colors.accent }} />
      ))}
    </View>
  );
}

export default function Record() {
  const router = useRouter();
  const params = useLocalSearchParams<{ folderId?: string }>();
  const recorderRef = useRef<WavRecorder | null>(null);

  const [folders, setFolders] = useState<Folder[]>([]);
  const [folderId, setFolderId] = useState(params.folderId || '');
  const [phase, setPhase] = useState<Phase>('idle');
  const [levels, setLevels] = useState<number[]>(new Array(BAR_COUNT).fill(0));
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadFolders() {
      const list = await getFolders();
      setFolders(list);
      if (!folderId && list.length > 0) setFolderId(list[0].id);
    }
    loadFolders();
  }, []);

  // Stop the microphone if the screen closes while recording.
  useEffect(() => {
    return () => {
      recorderRef.current?.stop().catch(() => {});
    };
  }, []);

  function onLevel(level: number) {
    setLevels(old => [...old.slice(1), level]);
    if (recorderRef.current) setSeconds(recorderRef.current.getSeconds());
  }

  async function start() {
    setError('');
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setError('Microphone permission is needed to record. Allow it in Settings.');
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const recorder = new WavRecorder(onLevel);
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setPhase('recording');
    } catch (e) {
      setError('Could not start recording: ' + (e instanceof Error ? e.message : 'unknown error'));
    }
  }

  function pauseOrResume() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (phase === 'recording') {
      recorder.pause();
      setPhase('paused');
    } else {
      recorder.resume();
      setPhase('recording');
    }
  }

  async function stopAndSave() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    setPhase('saving');
    try {
      const result = await recorder.stop();
      recorderRef.current = null;
      await setAudioModeAsync({ allowsRecording: false });

      const fileName = saveRecording(result.uri, newId());
      const entryId = await createEntry(folderId, defaultTitle(new Date()), fileName, result.seconds);
      await createJob(entryId);
      runJobs();
      router.replace('/entries/' + entryId);
    } catch (e) {
      setError('Save failed: ' + (e instanceof Error ? e.message : 'unknown error'));
      setPhase('idle');
    }
  }

  const isActive = phase === 'recording' || phase === 'paused';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ alignItems: 'center', paddingTop: 20 }}>
      {folders.length === 0 && <Empty text="Create a folder on the Home screen first." />}

      {folders.length > 0 && (
        <View style={{ alignSelf: 'stretch' }}>
          <Text style={styles.section}>Folder</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {folders.map(folder => (
              <Pressable
                key={folder.id}
                disabled={isActive}
                onPress={() => setFolderId(folder.id)}
                style={{
                  paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1,
                  borderColor: folder.id === folderId ? colors.accent : colors.border,
                }}
              >
                <Text style={{ color: folder.id === folderId ? colors.accent : colors.text }}>{folder.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <Text style={{ color: colors.text, fontSize: 56, fontWeight: '200', marginTop: 40 }}>
        {formatTime(seconds)}
      </Text>
      <Text style={styles.muted}>
        {phase === 'idle' && 'Ready'}
        {phase === 'recording' && 'Recording'}
        {phase === 'paused' && 'Paused'}
        {phase === 'saving' && 'Saving...'}
      </Text>

      <View style={{ marginVertical: 30 }}>
        <Waveform levels={levels} />
      </View>

      {error !== '' && <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text>}

      {phase === 'idle' && folders.length > 0 && (
        <Pressable
          onPress={start}
          style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#000' }}>RECORD</Text>
        </Pressable>
      )}

      {isActive && (
        <View style={{ alignSelf: 'stretch' }}>
          <Button label={phase === 'recording' ? 'Pause' : 'Resume'} onPress={pauseOrResume} />
          <Button label="Stop and save" onPress={stopAndSave} />
        </View>
      )}
    </ScrollView>
  );
}
