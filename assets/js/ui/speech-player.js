// Browser boundary for reading card text aloud (Web Speech API). No store/app imports; the caller
// passes the platform objects so the logic is testable with a fake synth.
const VOICE_WAIT_MS = 1500;
const SILENT_ERRORS = new Set(['interrupted', 'canceled']);
const baseLang = (lang) => String(lang).toLowerCase().replace('_', '-').split('-')[0];
const sameLang = (voice, lang) =>
  String(voice.lang).toLowerCase().replace('_', '-') === String(lang).toLowerCase();

// Exact language first, then the base language ("en"); a localService voice beats a remote one.
export function pickVoice(voices, lang) {
  const base = baseLang(lang);
  const rank = (voice) => {
    const tier = sameLang(voice, lang) ? 0 : baseLang(voice.lang) === base ? 1 : null;
    return tier === null ? null : (voice.localService ? 0 : 2) + tier;
  };
  let best = null;
  for (const voice of voices) {
    const score = rank(voice);
    if (score !== null && (best === null || score < best.score)) best = { voice, score };
  }
  return best && { voice: best.voice, local: !!best.voice.localService };
}

export function createSpeechPlayer({ synth, Utterance, onChange, onIssue }) {
  let token = 0,
    currentId = null,
    remoteWarned = false;

  const setCurrent = (id) => {
    if (currentId === id) return;
    currentId = id;
    onChange(id);
  };

  // Resolves the installed voices; an empty list waits for one `voiceschanged`, bounded by VOICE_WAIT_MS.
  function loadVoices() {
    const now = synth.getVoices();
    if (now.length) return Promise.resolve(now);
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        synth.removeEventListener?.('voiceschanged', done);
        resolve(synth.getVoices());
      };
      const timer = setTimeout(done, VOICE_WAIT_MS);
      synth.addEventListener?.('voiceschanged', done);
    });
  }

  function stop() {
    token++;
    synth?.cancel();
    setCurrent(null);
  }

  async function speak(cardId, speech) {
    if (!synth || !Utterance) return onIssue('speechUnsupported');
    stop();
    const mine = token;
    setCurrent(cardId);
    const voices = await loadVoices();
    if (mine !== token) return;
    const picked = pickVoice(voices, speech.lang);
    if (!picked) {
      setCurrent(null);
      return onIssue('speechNoVoice');
    }
    if (!picked.local && !remoteWarned) {
      remoteWarned = true;
      onIssue('speechRemoteVoice');
    }
    const utterance = new Utterance(speech.text);
    utterance.voice = picked.voice;
    utterance.lang = speech.lang;
    utterance.rate = speech.rate;
    utterance.onend = () => {
      if (mine === token) setCurrent(null);
    };
    utterance.onerror = (event) => {
      if (mine !== token) return;
      setCurrent(null);
      if (!SILENT_ERRORS.has(event?.error)) onIssue('speechFailed');
    };
    synth.speak(utterance);
  }

  const toggle = (cardId, speech) => (currentId === cardId ? stop() : speak(cardId, speech));
  return { toggle, speak, stop, current: () => currentId };
}
