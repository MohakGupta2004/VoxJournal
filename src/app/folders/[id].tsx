import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { deleteFolder, getEntriesByFolder, getFolder, renameFolder } from '../../db';
import { deleteAudio } from '../../storage';
import { dayLabel } from '../../format';
import { Button, Empty, EntryRow, Input, styles } from '../../ui';
import { Entry, Folder } from '../../types';

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [folder, setFolder] = useState<Folder | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(false);

  const load = useCallback(async () => {
    const found = await getFolder(id);
    setFolder(found);
    if (found) setName(found.name);
    setEntries(await getEntriesByFolder(id));
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function saveName() {
    const trimmed = name.trim();
    if (trimmed === '') return;
    await renameFolder(id, trimmed);
    setRenaming(false);
    await load();
  }

  function confirmDelete() {
    Alert.alert('Delete folder', 'This deletes the folder and all its recordings.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const files = await deleteFolder(id);
          for (const file of files) deleteAudio(file);
          router.back();
        },
      },
    ]);
  }

  if (!folder) return <View style={styles.screen} />;

  const rows = [];
  let lastDay = '';
  for (const entry of entries) {
    const day = dayLabel(entry.recorded_at);
    if (day !== lastDay) {
      rows.push(<Text key={'day-' + entry.id} style={styles.section}>{day}</Text>);
      lastDay = day;
    }
    rows.push(<EntryRow key={entry.id} entry={entry} />);
  }

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.heading}>{folder.name}</Text>
      <Button label="● Record in this folder" onPress={() => router.push('/record?folderId=' + id)} />

      {entries.length === 0 && <Empty text="No entries yet. Record your first one." />}
      {rows}

      {renaming ? (
        <View style={{ marginTop: 24 }}>
          <Input value={name} onChangeText={setName} autoFocus />
          <Button label="Save name" onPress={saveName} />
        </View>
      ) : (
        <Button label="Rename folder" onPress={() => setRenaming(true)} />
      )}
      <Button label="Delete folder" danger onPress={confirmDelete} />
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
