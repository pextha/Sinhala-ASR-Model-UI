/**
 * Utility functions for generating and playing field label audio.
 * Uses pre-generated MP3 files for known fields, falling back to Web Speech API
 * when no pre-generated audio is found.
 */

/**
 * Computes a SHA-256 hash of a string, exactly like Python's hashlib.sha256(str.encode()).hexdigest()
 */
async function getSHA256Hash(text) {
  const msgUint8 = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

/**
 * Attempts to play the pre-generated MP3 for a field label.
 * If the file doesn't exist (404), it falls back to window.speechSynthesis.
 * 
 * @param {string} fieldLabel - The text of the field label to be spoken.
 * @param {function} onComplete - Callback executed when the audio finishes playing (or immediately if fallback fails).
 */
export async function playFieldAudio(fieldLabel, onComplete) {
  if (!fieldLabel) {
    if (onComplete) onComplete();
    return;
  }

  try {
    const hash = await getSHA256Hash(fieldLabel);
    const audioUrl = `/audio/fields/${hash}.mp3`;
    
    const audio = new Audio(audioUrl);
    
    audio.onended = () => {
      if (onComplete) onComplete();
    };

    audio.onerror = () => {
      // Audio file not found or failed to load, use fallback
      console.warn(`[Audio] Pre-generated MP3 not found for "${fieldLabel}". Falling back to Web Speech API.`);
      fallbackToTTS(fieldLabel, onComplete);
    };

    await audio.play();
  } catch (error) {
    console.error(`[Audio] Error attempting to play MP3:`, error);
    fallbackToTTS(fieldLabel, onComplete);
  }
}

/**
 * Fallback to Web Speech API. If 'si' voice is unavailable, it immediately triggers onComplete
 * so the UI can proceed with text-only prompts without silently failing.
 */
function fallbackToTTS(fieldLabel, onComplete) {
  if (!('speechSynthesis' in window)) {
    console.warn('[Audio] Web Speech API not supported. Proceeding silently.');
    if (onComplete) onComplete();
    return;
  }

  // Cancel any ongoing speech
  window.speechSynthesis.cancel();

  const voices = window.speechSynthesis.getVoices();
  const sinhalaVoice = voices.find(v => v.lang.includes('si'));

  if (!sinhalaVoice) {
    console.warn('[Audio] No Sinhala (si) voice pack installed on this device. Proceeding silently.');
    // Fire callback immediately so UI doesn't hang waiting for an audio that sounds like gibberish
    if (onComplete) onComplete();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(fieldLabel);
  utterance.voice = sinhalaVoice;
  utterance.lang = 'si-LK';
  utterance.rate = 0.9; // Slightly slower for clarity
  
  utterance.onend = () => {
    if (onComplete) onComplete();
  };

  utterance.onerror = (e) => {
    console.error('[Audio] TTS Error:', e);
    if (onComplete) onComplete();
  };

  window.speechSynthesis.speak(utterance);
}
