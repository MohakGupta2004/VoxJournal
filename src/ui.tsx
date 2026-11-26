import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors } from './theme';
import { Entry } from './types';
import { formatTime } from './format';

export function Button({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={[styles.buttonText, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

export function Input(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, props.style]} />;
}

export function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const STATUS_TEXT: Record<string, string> = {
  none: 'Not transcribed',
  pending: 'Waiting to transcribe',
  processing: 'Transcribing...',
  completed: 'Transcribed',
  failed: 'Transcription failed',
};

export function statusText(status: string): string {
  return STATUS_TEXT[status] || status;
}

export function EntryRow({ entry }: { entry: Entry }) {
  const router = useRouter();
  const subtitle = (entry.folder_name ? entry.folder_name + ' · ' : '') +
    formatTime(entry.duration) + ' · ' + statusText(entry.transcription_status);
  return (
    <Pressable style={styles.card} onPress={() => router.push('/entries/' + entry.id)}>
      <Text style={styles.title}>{entry.title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  heading: { color: colors.text, fontSize: 28, fontWeight: '700', marginBottom: 12 },
  section: { color: colors.muted, fontSize: 13, marginTop: 16, marginBottom: 8, textTransform: 'uppercase' },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  card: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: 12, padding: 14, marginBottom: 8,
  },
  button: {
    borderColor: colors.border, borderWidth: 1, borderRadius: 10,
    paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', marginTop: 8,
  },
  buttonText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  input: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: 10, color: colors.text, padding: 12, fontSize: 15,
  },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40, fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
