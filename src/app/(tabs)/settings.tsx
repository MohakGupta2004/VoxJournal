import { useCallback, useState } from 'react';
import { Linking, ScrollView, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { getStorageBytes } from '../../storage';
import { downloadModel, getModelName, isModelDownloaded, runJobs } from '../../transcribe';
import { formatBytes } from '../../format';
import { Button, Card, styles } from '../../ui';

export default function Settings() {
  const [micGranted, setMicGranted] = useState(false);
  const [storage, setStorage] = useState('');
  const [hasModel, setHasModel] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      async function load() {
        const permission = await getRecordingPermissionsAsync();
        setMicGranted(permission.granted);
        setStorage(formatBytes(getStorageBytes()));
        setHasModel(isModelDownloaded());
      }
      load();
    }, [])
  );

  async function askMic() {
    const permission = await requestRecordingPermissionsAsync();
    setMicGranted(permission.granted);
    if (!permission.granted) Linking.openSettings();
  }

  async function getModel() {
    setError('');
    setDownloading(true);
    try {
      await downloadModel();
      setHasModel(true);
      runJobs();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
    setDownloading(false);
  }

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.section}>Transcription mode</Text>
      <Card>
        <Text style={styles.title}>Post-recording, on device (active)</Text>
        <Text style={styles.muted}>
          Audio is saved first, then transcribed offline by Whisper. Live transcription is not in this basic version.
        </Text>
      </Card>

      <Text style={styles.section}>Whisper model</Text>
      <Card>
        <Text style={styles.text}>{getModelName()}: {hasModel ? 'downloaded' : 'not downloaded'}</Text>
        {error !== '' && <Text style={{ color: 'red' }}>{error}</Text>}
      </Card>
      {!hasModel && (
        <Button label={downloading ? 'Downloading...' : 'Download model (about 150 MB)'} onPress={getModel} />
      )}

      <Text style={styles.section}>Audio</Text>
      <Card>
        <Text style={styles.muted}>Recorded as 16 kHz mono WAV (iOS and Android), the format Whisper needs.</Text>
      </Card>

      <Text style={styles.section}>Microphone</Text>
      <Card>
        <Text style={styles.text}>{micGranted ? 'Permission granted' : 'Permission not granted'}</Text>
      </Card>
      {!micGranted && <Button label="Allow microphone" onPress={askMic} />}

      <Text style={styles.section}>Storage</Text>
      <Card>
        <Text style={styles.text}>Audio on device: {storage}</Text>
      </Card>

      <Text style={styles.section}>Cloud backup</Text>
      <Card>
        <Text style={styles.muted}>Coming soon</Text>
      </Card>
    </ScrollView>
  );
}
