# VoxJournal

Private voice journal for iOS and Android. Record an entry, and it is transcribed **on your phone** with [Whisper](https://github.com/ggerganov/whisper.cpp). No account, no cloud, no API keys.

## Features

- Record voice entries
- On-device transcription (whisper.cpp via `whisper.rn`)
- Folders to organize entries
- Search across transcripts
- Local SQLite storage

## Tech

Expo (React Native), Expo Router, expo-sqlite, expo-audio, whisper.rn, TypeScript.

## Getting started

Requires Node 20+, and Xcode (iOS) or Android Studio (Android). Native modules mean Expo Go does not work; use a dev build.

```bash
git clone https://github.com/MohakGupta2004/VoxJournal.git
cd VoxJournal
npm install
npm run ios      # or: npm run android
```

On first launch the app downloads the Whisper model (`ggml-base.bin`, ~140 MB) from Hugging Face. After that everything works offline. To trade speed for accuracy, change `MODEL_NAME` in `src/transcribe.ts`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start Metro |
| `npm run ios` / `android` | Build and run dev build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Expo lint |

## Project layout

```
src/app/        screens (Expo Router)
src/db.ts       SQLite access
src/transcribe.ts  Whisper model + job queue
src/wavRecorder.ts audio recording
```

## Privacy

Audio and transcripts stay on the device. The only network call is the one-time model download.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
