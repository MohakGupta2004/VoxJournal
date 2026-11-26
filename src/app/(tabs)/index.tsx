import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { createFolder, getFolders, getRecentEntries } from '../../db';
import { Button, Card, Empty, EntryRow, Input, styles } from '../../ui';
import { Entry, Folder } from '../../types';
import { colors } from '../../theme';

export default function Home() {
  const router = useRouter();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [recent, setRecent] = useState<Entry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [newName, setNewName] = useState('');
  const [showInput, setShowInput] = useState(false);

  const load = useCallback(async () => {
    setFolders(await getFolders());
    setRecent(await getRecentEntries(10));
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function addFolder() {
    const name = newName.trim();
    if (name === '') return;
    await createFolder(name);
    setNewName('');
    setShowInput(false);
    await load();
  }

  if (!loaded) return <View style={styles.screen} />;

  const createBox = (
    <View>
      <Input placeholder="Folder name" value={newName} onChangeText={setNewName} autoFocus />
      <Button label="Create" onPress={addFolder} />
    </View>
  );

  if (folders.length === 0) {
    return (
      <View style={styles.screen}>
        <Text style={styles.heading}>Welcome</Text>
        <Empty text={'Your journal is empty.\nCreate your first journal folder, then record your thoughts by voice.'} />
        <View style={{ marginTop: 24 }}>
          {showInput ? createBox : <Button label="Create first journal" onPress={() => setShowInput(true)} />}
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen}>
      <Pressable
        onPress={() => router.push('/record')}
        style={{ backgroundColor: colors.accent, borderRadius: 14, padding: 18, alignItems: 'center' }}
      >
        <Text style={{ color: '#000', fontSize: 18, fontWeight: '700' }}>● Quick record</Text>
      </Pressable>

      <Text style={styles.section}>Folders</Text>
      {folders.map(folder => (
        <Pressable key={folder.id} onPress={() => router.push('/folders/' + folder.id)}>
          <Card>
            <Text style={styles.title}>{folder.name}</Text>
            <Text style={styles.muted}>{folder.entry_count} entries</Text>
          </Card>
        </Pressable>
      ))}
      {showInput ? createBox : <Button label="+ New folder" onPress={() => setShowInput(true)} />}

      <Text style={styles.section}>Recent entries</Text>
      {recent.length === 0 && <Empty text="No entries yet. Tap Quick record." />}
      {recent.map(entry => (
        <EntryRow key={entry.id} entry={entry} />
      ))}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
