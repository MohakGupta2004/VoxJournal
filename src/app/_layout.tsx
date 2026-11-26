import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme';
import { runJobs } from '../transcribe';

export default function RootLayout() {
  useEffect(() => {
    // Picks up jobs left over from the last app run.
    runJobs();
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="folders/[id]" options={{ title: 'Folder' }} />
        <Stack.Screen name="entries/[id]" options={{ title: 'Entry' }} />
        <Stack.Screen name="record" options={{ title: 'Record', presentation: 'modal' }} />
      </Stack>
    </>
  );
}
