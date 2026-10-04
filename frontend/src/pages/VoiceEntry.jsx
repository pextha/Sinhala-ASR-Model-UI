import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Mic, Square, VolumeX, Volume2, ShieldCheck, CheckCircle2, AlertCircle, Loader2, X, Wifi, WifiOff, Cloud } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { voiceApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { playFieldAudio } from '../utils/audioUtils';

const VoiceEntry = () => {
  const { t } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [error, setError] = useState(null);
  
  // Field testing logic
  const MOCK_FIELDS = ["සම්පූර්ණ නම", "උපන් දිනය", "ලිපිනය", "රැකියාව", "මාසික ආදායම", "ඔබ විවාහකද?"];
  const [selectedField, setSelectedField] = useState(MOCK_FIELDS[0]);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const doRecording = async () => {
    setIsPlayingTTS(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression,
          echoCancellation: true,
          sampleRate: 16000,
        }
      });

      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await sendToBackend(audioBlob);
      };

      mediaRecorder.start(100);
      setIsRecording(true);
    } catch (err) {
      setError('Microphone access denied. Please allow microphone permission.');
      console.error(err);
    }
  };

  const startRecording = () => {
    setError(null);
    // 1. Play TTS Audio first
    setIsPlayingTTS(true);
    playFieldAudio(selectedField, () => {
      // 2. Start recording ONLY after audio completes
      doRecording();
    });
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setIsProcessing(true);
  };

  const sendToBackend = async (audioBlob) => {
    try {
      // Use the new fill endpoint to do ASR -> NLP -> OCR structure
      const result = await voiceApi.fill(selectedField, audioBlob);
      
      // Save it exactly like OCR does, so it goes through ScanDocument.jsx Review UI
      sessionStorage.setItem('scanResult', JSON.stringify(result));
      navigate('/scan');
      
    } catch (err) {
      setError(t('home.error_backend'));
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRecordToggle = () => {
    if (!isRecording && !isPlayingTTS) {
      startRecording();
    } else if (isRecording) {
      stopRecording();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '1.25rem', position: 'relative' }}
    >
      {/* Background Image (Absolute) */}
      <div style={{
        position: 'absolute', top: '-120px', left: '-24px', right: '-24px', height: '350px',
        backgroundImage: 'url(/hero-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center',
        opacity: 0.15, zIndex: -1, pointerEvents: 'none',
        maskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)'
      }} />

      {/* Title & Network Status */}
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 0.5rem', marginBottom: '0.25rem' }}>
        <h2 style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--primary)', margin: '0 0 0.75rem 0', letterSpacing: '-0.5px' }}>
          {t('nav.voice')}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {navigator.onLine ? (
            <Wifi size={18} color="var(--success)" strokeWidth={2.5} />
          ) : (
            <WifiOff size={18} color="var(--warning)" strokeWidth={2.5} />
          )}
          <span style={{ fontSize: '0.85rem', color: navigator.onLine ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
            {navigator.onLine ? t('status.online') : t('status.offline')}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
          <Cloud size={18} color="var(--primary)" strokeWidth={2} />
          <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 500 }}>
            {navigator.onLine ? 'Cloud OCR' : 'Local OCR'}
          </span>
        </div>
      </div>

      {/* Language / Status Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button style={{
            padding: '0.4rem 1.25rem', fontSize: '0.8rem', fontWeight: 600,
            borderRadius: '2rem', border: '1.5px solid var(--primary)',
            color: 'var(--primary)', background: 'transparent'
          }}>
            සිංහල (SI)
          </button>
          <button style={{
            padding: '0.4rem 1.25rem', fontSize: '0.8rem', fontWeight: 500,
            borderRadius: '2rem', border: '1px solid #CBD5E1',
            color: 'var(--text-muted)', background: 'transparent'
          }}>
            Code-Mixed (Sin/Eng)
          </button>
        </div>
        <button onClick={() => setNoiseSuppression(!noiseSuppression)} style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center' }}>
          {noiseSuppression ? (
            <div style={{ position: 'relative' }}>
              <Volume2 size={24} strokeWidth={2} />
              <X size={12} strokeWidth={4} style={{ position: 'absolute', bottom: '-2px', right: '-6px' }} />
            </div>
          ) : (
            <Volume2 size={24} strokeWidth={2} />
          )}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="glass-panel" style={{
          padding: '0.75rem 1rem', border: '1px solid var(--danger)',
          background: 'color-mix(in srgb, var(--error) 10%, transparent)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--danger)', fontSize: '0.875rem'
        }}>
          <AlertCircle size={16} aria-hidden="true" />
          <span role="alert">{error}</span>
        </div>
      )}

      {/* Main Recording Interface */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', padding: '1.5rem', position: 'relative',
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: 'var(--glass-border)',
        borderRadius: '1.5rem',
        boxShadow: 'var(--shadow-md)',
        minHeight: '340px'
      }}>
        {noiseSuppression && (
          <div style={{
            position: 'absolute', top: '1rem', right: '1rem', display: 'flex', alignItems: 'center', gap: '6px',
            background: 'color-mix(in srgb, var(--success) 15%, transparent)',
            padding: '0.3rem 0.8rem', borderRadius: '1rem',
            color: 'var(--success)', fontSize: '0.7rem', fontWeight: 600
          }}>
            <ShieldCheck size={14} strokeWidth={2.5} /> Noise Suppression Active
          </div>
        )}

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', width: '100%', marginTop: '2rem' }}>
          
          {/* Field Selection Dropdown for Testing */}
          <div style={{ width: '100%', marginBottom: '2rem' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem', display: 'block', fontWeight: 600 }}>Test Field:</label>
            <select 
              value={selectedField}
              onChange={(e) => setSelectedField(e.target.value)}
              disabled={isRecording || isProcessing || isPlayingTTS}
              style={{
                width: '100%', padding: '0.75rem', borderRadius: '0.5rem',
                border: 'var(--glass-border)', background: 'var(--bg-surface)',
                color: 'var(--on-surface)', fontSize: '0.9rem', outline: 'none'
              }}
            >
              {MOCK_FIELDS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          {isProcessing ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', color: 'var(--primary)', marginBottom: '2rem' }}>
              <Loader2 size={48} className="animate-spin" />
              <span style={{ fontSize: '1.25rem', fontWeight: 700 }}>{t('voice.processing')}</span>
            </div>
          ) : isPlayingTTS ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', color: 'var(--primary)', marginBottom: '2rem' }}>
              <Volume2 size={48} className="animate-pulse" />
              <span style={{ fontSize: '1.25rem', fontWeight: 700 }}>Playing Audio...</span>
            </div>
          ) : (
            <>
              {/* Huge Blue Button */}
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '1.5rem' }}>
                {/* Concentric rings */}
                <div style={{ position: 'absolute', width: '140px', height: '140px', borderRadius: '50%', background: 'rgba(37, 99, 235, 0.04)' }}></div>
                <div style={{ position: 'absolute', width: '110px', height: '110px', borderRadius: '50%', background: 'rgba(37, 99, 235, 0.08)' }}></div>
                
                <button
                  onClick={handleRecordToggle}
                  disabled={isProcessing || isPlayingTTS}
                  style={{
                    position: 'relative', zIndex: 10,
                    width: '80px', height: '80px', borderRadius: '50%',
                    background: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
                    border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', boxShadow: '0 8px 25px rgba(29, 78, 216, 0.4)',
                    cursor: 'pointer', outline: 'none'
                  }}
                >
                  {isRecording ? <Square size={32} fill="currentColor" /> : <Mic size={36} strokeWidth={2} />}
                </button>
              </div>

              <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 0.25rem 0' }}>
                {isRecording ? t('voice.recording') : t('voice.tap_start')}
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 2.5rem 0' }}>
                {isRecording ? 'Speak now' : 'Speak clearly and naturally'}
              </p>

              {/* Soundwave graphic */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', height: '50px', opacity: isRecording ? 1 : 0.2, transition: 'opacity 0.3s ease' }}>
                <div style={{ width: '60px', height: '2px', background: 'var(--text-muted)', marginRight: '8px' }}></div>
                {[4, 8, 12, 18, 26, 36, 50, 60, 50, 36, 26, 18, 12, 8, 4].map((h, i) => (
                    <motion.div key={i} animate={isRecording ? { height: [h, Math.min(h*1.5, 60), h] } : { height: h }} transition={{ repeat: Infinity, duration: 0.8, delay: i*0.05 }}
                    style={{ width: '4px', borderRadius: '2px', background: 'var(--primary)', height: `${h}px` }} />
                ))}
                <div style={{ width: '60px', height: '2px', background: 'var(--text-muted)', marginLeft: '8px' }}></div>
              </div>
            </>
          )}

        </div>
      </div>

      {/* Info Box */}
      <div style={{
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        padding: '1.25rem',
        display: 'flex',
        alignItems: 'center',
        gap: '1.25rem',
        marginBottom: '2rem'
      }}>
        <div style={{
          width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: 'var(--primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0
        }}>
          <span style={{ fontWeight: 'bold', fontSize: '1.2rem', fontStyle: 'italic' }}>i</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--primary)', lineHeight: '1.5', fontWeight: 500 }}>
          {t('voice.instruction')}
        </p>
      </div>
    </motion.div>
  );
};

export default VoiceEntry;
