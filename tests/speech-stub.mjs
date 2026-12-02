// Speech synthesis doubles. `createFakeSynth` serves node unit tests; `speechStubScript` replaces the
// browser globals through page.addInitScript(fn, options) so E2E never plays real audio.
const VOICE_SETS = {
  local: [{ name: 'Stub US', lang: 'en-US', localService: true }],
  remote: [{ name: 'Stub Online', lang: 'en-US', localService: false }],
  none: [],
};

export function createFakeSynth({ voices = VOICE_SETS.local } = {}) {
  const listeners = new Set();
  const synth = {
    voices,
    spoken: [],
    active: null,
    getVoices: () => synth.voices,
    addEventListener: (type, fn) => type === 'voiceschanged' && listeners.add(fn),
    removeEventListener: (type, fn) => type === 'voiceschanged' && listeners.delete(fn),
    speak(utterance) {
      synth.active = utterance;
      synth.spoken.push({
        text: utterance.text,
        lang: utterance.lang,
        rate: utterance.rate,
        voiceName: utterance.voice?.name ?? null,
      });
      utterance.onstart?.({});
    },
    cancel() {
      const utterance = synth.active;
      synth.active = null;
      utterance?.onerror?.({ error: 'interrupted' });
    },
    finish() {
      const utterance = synth.active;
      synth.active = null;
      utterance?.onend?.({});
    },
    emitVoices(next) {
      synth.voices = next;
      [...listeners].forEach((fn) => fn());
    },
  };
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  return { synth, Utterance: FakeUtterance };
}

// Runs inside the page: must stay self-contained (no closures over module scope).
export function speechStubScript({ mode = 'local', delayMs = null } = {}) {
  if (mode === 'unsupported') {
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
    return;
  }
  const sets = {
    local: [{ name: 'Stub US', lang: 'en-US', localService: true }],
    remote: [{ name: 'Stub Online', lang: 'en-US', localService: false }],
    none: [],
  };
  const state = (window.__speech = { spoken: [], active: null, timer: null });
  const finish = () => {
    clearTimeout(state.timer);
    const utterance = state.active;
    state.active = null;
    utterance?.onend?.({});
  };
  state.finish = finish;
  class StubUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const stub = {
    getVoices: () => sets[mode] ?? [],
    addEventListener() {},
    removeEventListener() {},
    speak(utterance) {
      state.active = utterance;
      state.spoken.push({
        text: utterance.text,
        lang: utterance.lang,
        rate: utterance.rate,
        voiceName: utterance.voice?.name ?? null,
      });
      utterance.onstart?.({});
      if (delayMs !== null) state.timer = setTimeout(finish, delayMs);
    },
    cancel() {
      clearTimeout(state.timer);
      const utterance = state.active;
      state.active = null;
      utterance?.onerror?.({ error: 'interrupted' });
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: stub, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: StubUtterance,
    configurable: true,
  });
}
