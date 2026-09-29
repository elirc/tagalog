import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system";
import * as Speech from "expo-speech";
import { audioUrl } from "./api";
import { loadRecordedRefs } from "./content";

// expo-av is deprecated in favor of expo-audio; swap this module when
// upgrading past SDK 53 — the rest of the app only calls playAudio/cacheAudio.

const audioDir = `${FileSystem.documentDirectory}audio/`;

/** The compiler names every clip `audio/<ref>.mp3` (see compile.ts). */
function fileFor(ref: string): string {
  return `audio/${ref}.mp3`;
}

function localPath(file: string): string {
  return audioDir + file.split("/").pop()!;
}

/**
 * Play a clip by audio ref: local cache first, then network. Silent on failure.
 *
 * While a recording is missing, falls back to device TTS speaking `text`.
 * Recorded clips always win (AUD-01). The spoken text now comes from the
 * caller — a unit chunk carries the text for exactly its own refs (PERF-01),
 * so nothing here needs a course-wide map. The only shared fetch left is the
 * (currently tiny) list of refs that have a recording, which lets an
 * unrecorded ref go straight to TTS instead of waiting on a 404 first.
 */
export async function playAudio(ref: string | undefined, text?: string | null): Promise<void> {
  if (!ref) return speak(text);

  let recorded: ReadonlySet<string>;
  try {
    recorded = await loadRecordedRefs();
  } catch {
    return speak(text); // offline and never fetched: TTS if we can
  }
  if (!recorded.has(ref)) return speak(text);

  try {
    const file = fileFor(ref);
    const local = localPath(file);
    const info = await FileSystem.getInfoAsync(local);
    const uri = info.exists ? local : audioUrl(file);
    const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) void sound.unloadAsync();
    });
  } catch {
    // clip not downloaded yet or no network — non-fatal (AUD-02)
    speak(text);
  }
}

/** Speak Tagalog text with the device voice; no-op when we have no text. */
function speak(text: string | null | undefined): void {
  if (!text) return;
  Speech.stop(); // don't stack utterances from rapid taps
  Speech.speak(text, { language: "fil-PH", rate: 0.85 }); // learners need slower speech
}

/**
 * Pull the given clips to device storage so their lessons play offline.
 *
 * This used to download every clip in the course up front (OFF-01). There is
 * no course-wide audio map any more, and there would be far too many clips to
 * fetch at once, so callers pass the refs of the units they are prefetching.
 */
export async function cacheAudio(refs: readonly string[]): Promise<void> {
  if (refs.length === 0) return;
  const recorded = await loadRecordedRefs().catch(() => new Set<string>());
  await FileSystem.makeDirectoryAsync(audioDir, { intermediates: true }).catch(() => {});
  for (const ref of refs) {
    if (!recorded.has(ref)) continue; // unrecorded refs are spoken, not downloaded
    const local = localPath(fileFor(ref));
    const info = await FileSystem.getInfoAsync(local).catch(() => null);
    if (info?.exists) continue;
    await FileSystem.downloadAsync(audioUrl(fileFor(ref)), local).catch(() => {});
  }
}
