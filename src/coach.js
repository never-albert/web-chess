// Built-in Russian Voice Coach using Web Speech API (zero external deps, works on iOS 12+ Safari & desktop)

class VoiceCoach {
  constructor() {
    this.enabled = true;
    this.voice = null;
    this.lastText = '';
    this.onSpeakingChange = null;
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

    if (this.supported) {
      this._pickVoice();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
      }
    }
  }

  _pickVoice() {
    if (!this.supported) return;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (!voices.length) return;
      // Prefer Russian voices (Milena/Yuri on iOS/macOS, Google/Microsoft ru-RU on others)
      const ruVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().indexOf('ru') === 0);
      if (ruVoices.length) {
        this.voice =
          ruVoices.find((v) => /milena|yuri|katya|irina|pavel|google/i.test(v.name)) || ruVoices[0];
      }
    } catch (e) {}
  }

  stop() {
    if (!this.supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch (e) {}
    if (this.onSpeakingChange) this.onSpeakingChange(false);
  }

  speak(text) {
    if (!text) return;
    this.lastText = text;
    if (!this.enabled || !this.supported) {
      if (this.onSpeakingChange) this.onSpeakingChange(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      if (!this.voice) this._pickVoice();

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ru-RU';
      if (this.voice) utter.voice = this.voice;
      utter.rate = 0.98;
      utter.pitch = 1.0;
      utter.volume = 1.0;

      utter.onstart = () => {
        if (this.onSpeakingChange) this.onSpeakingChange(true);
      };
      utter.onend = () => {
        if (this.onSpeakingChange) this.onSpeakingChange(false);
      };
      utter.onerror = () => {
        if (this.onSpeakingChange) this.onSpeakingChange(false);
      };

      window.speechSynthesis.speak(utter);
    } catch (e) {
      if (this.onSpeakingChange) this.onSpeakingChange(false);
    }
  }

  replay() {
    if (this.lastText) this.speak(this.lastText);
  }
}

export const coach = new VoiceCoach();
