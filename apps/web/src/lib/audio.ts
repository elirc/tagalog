import { loadRecordedRefs } from "./content";
import { audioUrl } from "./api";

/**
 * Play a clip by audio ref. Resolves false when the clip is missing or
 * playback fails, so exercises that *depend* on audio (listen) can surface
 * an "audio unavailable" state instead of being silently unanswerable.
 * Decorative callers can ignore the result (AUD-02 fills gaps later).
 *
 * While a recording is missing, falls back to browser TTS speaking `text`
 * with a Filipino voice when the device has one. Recorded clips always win
 * once they exist.
 *
 * The spoken text now comes from the caller — a unit chunk carries the text
 * for exactly its own refs (PERF-01), so nothing here needs a course-wide
 * map. The only shared fetch left is the (currently tiny) list of refs that
 * actually have a recording, which lets an unrecorded ref go straight to TTS
 * instead of waiting on a 404 first.
 */
export async function playAudio(ref: string | undefined, text?: string | null): Promise<boolean> {
  const spoken = text ?? undefined;
  if (!ref) return spoken ? speak(spoken) : false;

  let recorded: ReadonlySet<string>;
  try {
    recorded = await loadRecordedRefs();
  } catch {
    return spoken ? speak(spoken) : false; // offline: TTS if we can
  }

  if (!recorded.has(ref)) return spoken ? speak(spoken) : false;

  const el = new Audio(audioUrl(`audio/${ref}.mp3`));
  return el.play().then(
    () => true,
    () => (spoken ? speak(spoken) : false), // autoplay blocked or file unreadable
  );
}

// Chrome populates the voice list asynchronously: the first getVoices() call
// after page load often returns [] and only fires voiceschanged later. Asking
// once at module load (and again on the event) means the first real tap
// already sees a Filipino voice when the device has one.
let voices: SpeechSynthesisVoice[] = [];
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  const refresh = () => {
    voices = speechSynthesis.getVoices();
  };
  refresh();
  speechSynthesis.addEventListener?.("voiceschanged", refresh);
}

function pickVoice(): SpeechSynthesisVoice | null {
  // "fil"/"tl" voices exist on most phones; desktop coverage varies
  if (voices.length === 0) voices = speechSynthesis.getVoices();
  return voices.find((v) => /^(fil|tl)\b|-PH/i.test(v.lang)) ?? null;
}

function speak(text: string): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "fil-PH";
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.rate = 0.85; // learners need slower-than-native speech
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.cancel(); // don't stack utterances from rapid taps
    speechSynthesis.speak(u);
  });
}
