// js/speech.js - Lógica de Web Speech API (Entrada por voz y síntesis de audio)

class SpeechService {
  constructor() {
    this.recognition = null;
    this.synth = window.speechSynthesis;
    this.currentUtterance = null;
    this.isListening = false;
    
    this.initRecognition();
  }

  // Inicializar reconocimiento de voz (Speech-to-Text)
  initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = 'es-MX';
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;
    } else {
      console.warn('[Speech] Reconocimiento de voz no soportado en este navegador.');
    }
  }

  // Activar escucha por voz
  startListening(onResult, onStart, onEnd, onError) {
    if (!this.recognition) {
      if (onError) onError('Reconocimiento de voz no soportado.');
      return;
    }

    if (this.isListening) {
      this.stopListening();
      return;
    }

    this.recognition.onstart = () => {
      this.isListening = true;
      if (onStart) onStart();
    };

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      if (onResult) onResult(transcript);
    };

    this.recognition.onerror = (event) => {
      console.error('[Speech] Error de reconocimiento:', event.error);
      this.isListening = false;
      if (onError) onError(event.error);
    };

    this.recognition.onend = () => {
      this.isListening = false;
      if (onEnd) onEnd();
    };

    this.recognition.start();
  }

  // Detener escucha
  stopListening() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
      this.isListening = false;
    }
  }

  // Reproducir texto en voz alta (Text-to-Speech)
  speak(text, useAccessibilityMode = false, onStart = null, onEnd = null) {
    if (!this.synth) {
      console.warn('[Speech] Síntesis de voz no soportada en este navegador.');
      return;
    }

    // Cancelar reproducción actual
    this.stopSpeaking();

    // Eliminar emojis y caracteres raros para una lectura fluida
    const cleanText = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');

    this.currentUtterance = new SpeechSynthesisUtterance(cleanText);
    
    // Configurar velocidad (más despacio si está activo el modo accesible para adultos mayores)
    this.currentUtterance.rate = useAccessibilityMode ? 0.82 : 0.95;
    this.currentUtterance.pitch = 1.0;

    // Buscar una voz en español de preferencia
    const voices = this.synth.getVoices();
    const spanishVoice = voices.find(v => v.lang.startsWith('es-MX') || v.lang.startsWith('es'));
    if (spanishVoice) {
      this.currentUtterance.voice = spanishVoice;
    }

    this.currentUtterance.onstart = () => {
      if (onStart) onStart();
    };

    this.currentUtterance.onend = () => {
      this.currentUtterance = null;
      if (onEnd) onEnd();
    };

    this.currentUtterance.onerror = (e) => {
      console.error('[Speech] Error de síntesis de voz:', e);
      this.currentUtterance = null;
      if (onEnd) onEnd();
    };

    this.synth.speak(this.currentUtterance);
  }

  // Detener audio
  stopSpeaking() {
    if (this.synth && this.synth.speaking) {
      this.synth.cancel();
    }
  }
}

// Exportar globalmente
const speech = new SpeechService();

// Recargar voces cuando estén disponibles (algunos navegadores las cargan asíncronamente)
if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    // Solo despierta el cargado de voces para caché del navegador
    window.speechSynthesis.getVoices();
  };
}
