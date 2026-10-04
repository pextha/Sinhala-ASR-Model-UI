import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Square, Volume2, ShieldCheck, CheckCircle2, AlertCircle, Loader2, X, Wifi, WifiOff, Cloud, ArrowRight, RotateCcw, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { voiceApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { playFieldAudio } from '../utils/audioUtils';

const DEFAULT_MOCK_FIELDS = [
  "සම්පූර්ණ නම",
  "උපන් දිනය",
  "ලිපිනය",
  "රැකියාව",
  "මාසික ආදායම",
  "ඔබ විවාහකද?"
];

const VoiceEntry = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [error, setError] = useState(null);
  
  // Dynamic fields from scanned form or fallback
  const [fields, setFields] = useState(DEFAULT_MOCK_FIELDS);
  const [selectedField, setSelectedField] = useState(DEFAULT_MOCK_FIELDS[0]);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [hasScannedForm, setHasScannedForm] = useState(false);
  const [lastFilledResult, setLastFilledResult] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Load fields from scanned form if available
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('scanResult');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.field_details && parsed.field_details.length > 0) {
          const loadedLabels = parsed.field_details.map(f => {
            const label = f.field_label_si || f.field_label_en || `Field ${f.field_number || ''}`;
            return (f.field_number ? `${f.field_number} ` : '') + label;
          });
          setFields(loadedLabels);
          setSelectedField(loadedLabels[0]);
          setHasScannedForm(true);
        } else if (parsed.detected_fields && parsed.detected_fields.length > 0) {
          setFields(parsed.detected_fields);
          setSelectedField(parsed.detected_fields[0]);
          setHasScannedForm(true);
        }
      }
    } catch (e) {
      console.error('Failed to load fields from scanResult in VoiceEntry:', e);
    }
  }, []);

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
          echoCancellation: false,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });

      audioChunksRef.current = [];

      // Detect supported mimeType across Android WebViews and browsers
      const supportedMime = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/aac',
        'audio/ogg'
      ].find(type => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) || '';

      const options = supportedMime ? { mimeType: supportedMime } : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const totalBytes = audioChunksRef.current.reduce((acc, c) => acc + c.size, 0);
        if (totalBytes < 1500) {
          setError('පටිගත කිරීම කෙටි වැඩියි. කරුණාකර තත්පර 1-2ක් පැහැදිලිව කතා කරන්න. (Recording too short. Please speak clearly for at least 1-2 seconds.)');
          setIsProcessing(false);
          return;
        }
        const actualType = mediaRecorder.mimeType || supportedMime || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualType });
        await sendToBackend(audioBlob);
      };

      mediaRecorder.start(250);
      setIsRecording(true);
    } catch (err) {
      setError('Microphone access denied. Please grant microphone permission in app settings.');
      console.error(err);
      setIsProcessing(false);
    }
  };

  const startRecording = () => {
    setError(null);
    setLastFilledResult(null);
    doRecording();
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
      // Strip leading field numbers if present for clean extraction prompt
      const cleanLabel = selectedField.replace(/^[\d\.\(\)\w\s]+\s*-\s*|^[\d\.\(\)]+\s*/, '') || selectedField;
      const result = await voiceApi.fill(cleanLabel, audioBlob);
      
      if (result.success === false && result.message) {
        setError(result.message);
        return;
      }

      const filledValue = result.field_details?.[0]?.field_value || result.raw_text || "";
      if (!filledValue) {
        setError('හඬින් පිළිතුරක් හඳුනාගත නොහැකි විය. කරුණාකර මයික්‍රෆෝනයට ළංවී නැවත කතා කරන්න.');
        return;
      }
      
      setLastFilledResult({
        field: selectedField,
        value: filledValue,
        raw_text: result.raw_text || "",
        confidence: result.field_details?.[0]?.confidence || 0.95
      });

      // Update sessionStorage('scanResult') so form state is preserved
      const saved = sessionStorage.getItem('scanResult');
      let updatedScan = result;
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed && Array.isArray(parsed.field_details)) {
            const idx = parsed.field_details.findIndex(f => {
              const label = ((f.field_number ? `${f.field_number} ` : '') + (f.field_label_si || f.field_label_en || '')).trim();
              return label === selectedField || f.field_label_si === cleanLabel || f.field_label_en === cleanLabel;
            });
            if (idx >= 0) {
              parsed.field_details[idx].field_value = filledValue;
              parsed.field_details[idx].confidence = result.field_details?.[0]?.confidence || 0.95;
            } else {
              parsed.field_details.push({
                field_number: "",
                field_label_si: cleanLabel,
                field_label_en: cleanLabel,
                field_label_ta: "",
                field_value: filledValue,
                confidence: 0.95
              });
            }
            updatedScan = parsed;
          }
        } catch (e) {
          console.error("Failed to update scanResult in VoiceEntry:", e);
        }
      }
      sessionStorage.setItem('scanResult', JSON.stringify(updatedScan));

    } catch (err) {
      setError(err.message || t('home.error_backend'));
      console.error('Voice fill error:', err);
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

  const handleNextField = () => {
    const curIdx = fields.indexOf(selectedField);
    if (curIdx >= 0 && curIdx < fields.length - 1) {
      setSelectedField(fields[curIdx + 1]);
    }
    setLastFilledResult(null);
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
          {hasScannedForm && (
            <span style={{ 
              marginLeft: 'auto', fontSize: '0.75rem', padding: '0.2rem 0.6rem', 
              borderRadius: '1rem', background: 'rgba(69,162,158,0.15)', 
              color: 'var(--primary)', border: '1px solid rgba(69,162,158,0.3)',
              display: 'flex', alignItems: 'center', gap: '4px'
            }}>
              <FileText size={12} /> Scanned Form Active
            </span>
          )}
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
        </div>
        <button 
          onClick={() => setNoiseSuppression(!noiseSuppression)} 
          style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}
          title={noiseSuppression ? "Noise Suppression On" : "Noise Suppression Off"}
        >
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
          <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span role="alert" style={{ flex: 1 }}>{error}</span>
          <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}>
            <X size={16} />
          </button>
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

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', width: '100%', marginTop: '1rem' }}>
          
          {/* Field Selection Dropdown */}
          <div style={{ width: '100%', marginBottom: '1.5rem' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem', display: 'block', fontWeight: 600 }}>
              {hasScannedForm ? 'ෆෝරමයේ ක්ෂේත්‍රය තෝරන්න (Select Field):' : 'පරීක්ෂණ ක්ෂේත්‍රය (Test Field):'}
            </label>
            <select 
              value={selectedField}
              onChange={(e) => {
                setSelectedField(e.target.value);
                setLastFilledResult(null);
              }}
              disabled={isRecording || isProcessing || isPlayingTTS}
              style={{
                width: '100%', padding: '0.75rem', borderRadius: '0.5rem',
                border: 'var(--glass-border)', background: 'var(--bg-surface)',
                color: 'var(--on-surface)', fontSize: '0.95rem', outline: 'none'
              }}
            >
              {fields.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          {/* Last Result Card */}
          {lastFilledResult && !isRecording && !isProcessing && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                width: '100%', padding: '1rem', borderRadius: '0.75rem',
                background: 'rgba(69, 162, 158, 0.12)', border: '1px solid rgba(69, 162, 158, 0.35)',
                marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600, fontSize: '0.85rem' }}>
                <CheckCircle2 size={16} /> පිළිතුර සාර්ථකව උපුටා ගන්නා ලදී (Answer Filled)
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--primary)' }}>
                {lastFilledResult.value || "(හිස් අගයකි)"}
              </div>
              {lastFilledResult.raw_text && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  කථන පෙළ: "{lastFilledResult.raw_text}"
                </div>
              )}
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  onClick={handleNextField}
                  disabled={fields.indexOf(selectedField) >= fields.length - 1}
                  className="btn-primary"
                  style={{ flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  ඊළඟ ක්ෂේත්‍රය (Next) <ArrowRight size={14} />
                </button>
                <button
                  onClick={() => navigate('/scan')}
                  className="btn-secondary"
                  style={{ flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  ෆෝරමය බලන්න (Review)
                </button>
              </div>
            </motion.div>
          )}

          {isProcessing ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', color: 'var(--primary)', marginBottom: '2rem' }}>
              <Loader2 size={48} className="animate-spin" />
              <span style={{ fontSize: '1.25rem', fontWeight: 700 }}>{t('voice.processing')}</span>
            </div>
          ) : isPlayingTTS ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', color: 'var(--primary)', marginBottom: '2rem' }}>
              <Volume2 size={48} className="animate-pulse" />
              <span style={{ fontSize: '1.25rem', fontWeight: 700 }}>Playing Audio Prompt...</span>
            </div>
          ) : (
            <>
              {/* Record Button */}
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div style={{ position: 'absolute', width: '140px', height: '140px', borderRadius: '50%', background: 'rgba(37, 99, 235, 0.04)' }}></div>
                <div style={{ position: 'absolute', width: '110px', height: '110px', borderRadius: '50%', background: 'rgba(37, 99, 235, 0.08)' }}></div>
                
                <button
                  onClick={handleRecordToggle}
                  disabled={isProcessing || isPlayingTTS}
                  style={{
                    position: 'relative', zIndex: 10,
                    width: '80px', height: '80px', borderRadius: '50%',
                    background: isRecording ? 'var(--danger)' : 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
                    border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', boxShadow: '0 8px 25px rgba(29, 78, 216, 0.4)',
                    cursor: 'pointer', outline: 'none'
                  }}
                  title={isRecording ? "Stop Recording" : "Start Recording"}
                >
                  {isRecording ? <Square size={32} fill="currentColor" /> : <Mic size={36} strokeWidth={2} />}
                </button>
              </div>

              <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 0.25rem 0' }}>
                {isRecording ? t('voice.recording') : t('voice.tap_start')}
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 2rem 0' }}>
                {isRecording ? 'Speak your answer now in Sinhala' : 'Tap mic and speak your answer clearly'}
              </p>

              {/* Soundwave graphic */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', height: '40px', opacity: isRecording ? 1 : 0.2, transition: 'opacity 0.3s ease' }}>
                <div style={{ width: '50px', height: '2px', background: 'var(--text-muted)', marginRight: '8px' }}></div>
                {[4, 8, 12, 18, 26, 36, 50, 60, 50, 36, 26, 18, 12, 8, 4].map((h, i) => (
                    <motion.div 
                      key={i} 
                      animate={isRecording ? { height: [h, Math.min(h*1.5, 50), h] } : { height: h }} 
                      transition={{ repeat: Infinity, duration: 0.8, delay: i*0.05 }}
                      style={{ width: '4px', borderRadius: '2px', background: 'var(--primary)', height: `${h}px` }} 
                    />
                ))}
                <div style={{ width: '50px', height: '2px', background: 'var(--text-muted)', marginLeft: '8px' }}></div>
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
