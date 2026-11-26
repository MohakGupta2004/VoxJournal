import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { searchEntries } from '../../db';
import { Empty, EntryRow, Input, styles } from '../../ui';
import { Entry } from '../../types';

export default function Search() {
  const [text, setText] = useState('');
  const [results, setResults] = useState<Entry[]>([]);

  useEffect(() => {
    async function run() {
      const query = text.trim();
      if (query === '') {
        setResults([]);
        return;
      }
      setResults(await searchEntries(query));
    }
    run();
  }, [text]);

  return (
    <View style={styles.screen}>
      <Input placeholder="Search folders, titles, transcripts" value={text} onChangeText={setText} />
      <ScrollView style={{ marginTop: 12 }} keyboardShouldPersistTaps="handled">
        {text.trim() !== '' && results.length === 0 && <Empty text="No matches." />}
        {results.map(entry => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ScrollView>
    </View>
  );
}
