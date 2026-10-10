import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, Square, Volume2, ShieldCheck, CheckCircle2, AlertCircle, 
  Loader2, X, Wifi, WifiOff, ArrowRight, FileText, Edit3, 
  ChevronDown, ChevronUp, Database, Check, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { voiceApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { useNetwork } from '../contexts/NetworkContext';

const getFreshDefaultFields = () => [
  { field_number: "1.", field_label_si: "සම්පූර්ණ නම", field_label_en: "Full Name", field_value: "", confidence: 1.0 },
  { field_number: "2.", field_label_si: "උපන් දිනය", field_label_en: "Date of Birth", field_value: "", confidence: 1.0 },
  { field_number: "3.", field_label_si: "ජාතික හැඳුනුම්පත් අංකය", field_label_en: "NIC Number", field_value: "", confidence: 1.0 },
  { field_number: "4.", field_label_si: "ලිපිනය / ප්‍රදේශය", field_label_en: "Address / Region", field_value: "", confidence: 1.0 },
  { field_number: "5.", field_label_si: "රැකියාව", field_label_en: "Occupation", field_value: "", confidence: 1.0 },
  { field_number: "6.", field_label_si: "දුරකථන අංකය", field_label_en: "Contact Number", field_value: "", confidence: 1.0 },
];

const VoiceEntry = () => {
  const { t } = useLanguage();
  const { isOnline } = useNetwork();
  const navigate = useNavigate();

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [error, setError] = useState(null);
  
  // Dynamic fields list
  const [fieldsList, setFieldsList] = useState(getFreshDefaultFields);
  const [selectedFieldIndex, setSelectedFieldIndex] = useState(0);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [hasScannedForm, setHasScannedForm] = useState(false);
  const [lastFilledResult, setLastFilledResult] = useState(null);
  const [showAllFields, setShowAllFields] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Complete reset to clean blank form
  const handleResetForm = (confirmPrompt = false) => {
    if (confirmPrompt && !window.confirm("පෝරමය මුල සිට ආරම්භ කිරීමට (Reset කිරීමට) ඔබට අවශ්‍යද? (Start a fresh form?)")) {
      return;
    }
    sessionStorage.removeItem('scanResult');
    sessionStorage.removeItem('targetVoiceFieldIndex');
    sessionStorage.removeItem('formResetNeeded');
    setLastFilledResult(null);
    setSelectedFieldIndex(0);
    setHasScannedForm(false);
    const fresh = getFreshDefaultFields();
    setFieldsList(fresh);
    sessionStorage.setItem('scanResult', JSON.stringify({
      success: true,
      field_count: fresh.length,
      field_details: fresh
    }));
  };

  // Load fields from scanned form or initialize with defaults
  useEffect(() => {
    try {
      // If previous form was completed/done, refresh to blank form
      const isResetNeeded = sessionStorage.getItem('formResetNeeded');
      if (isResetNeeded) {
        handleResetForm(false);
        return;
      }

      const targetIdxStr = sessionStorage.getItem('targetVoiceFieldIndex');
      let targetIdx = 0;
      if (targetIdxStr !== null) {
        targetIdx = parseInt(targetIdxStr, 10);
        sessionStorage.removeItem('targetVoiceFieldIndex');
      }

      const saved = sessionStorage.getItem('scanResult');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.field_details && parsed.field_details.length > 0) {
          setFieldsList(parsed.field_details);
          setSelectedFieldIndex(Math.min(targetIdx, parsed.field_details.length - 1));
          setHasScannedForm(Boolean(parsed.is_scanned || parsed.image_preview));
          return;
        } else if (parsed.detected_fields && parsed.detected_fields.length > 0) {
          const generated = parsed.detected_fields.map((f, i) => ({
            field_number: `${i + 1}.`,
            field_label_si: f,
            field_label_en: f,
            field_value: "",
            confidence: 1.0
          }));
          setFieldsList(generated);
          setSelectedFieldIndex(Math.min(targetIdx, generated.length - 1));
          setHasScannedForm(true);
          return;
        }
      }

      handleResetForm(false);

    } catch (e) {
      console.error('Failed to load fields in VoiceEntry:', e);
      handleResetForm(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Update a field value and persist to sessionStorage
  const handleUpdateFieldAt = (idx, newValue) => {
    setFieldsList(prev => {
      const updated = [...prev];
      if (updated[idx]) {
        updated[idx] = { ...updated[idx], field_value: newValue };
      }
      
      try {
        const saved = sessionStorage.getItem('scanResult');
        let scanObj = saved ? JSON.parse(saved) : { success: true };
        scanObj.field_details = updated;
        scanObj.field_count = updated.length;
        sessionStorage.setItem('scanResult', JSON.stringify(scanObj));
      } catch (e) {
        console.error("Failed to sync field to sessionStorage:", e);
      }

      return updated;
    });
  };

  // Immediate edit of the current voice transcribed result
  const handleEditLastFilledValue = (newVal) => {
    setLastFilledResult(prev => prev ? ({ ...prev, value: newVal }) : null);
    handleUpdateFieldAt(selectedFieldIndex, newVal);
  };

  const currentFieldObj = fieldsList[selectedFieldIndex] || fieldsList[0] || {};
  const currentFieldDisplayLabel = [
    currentFieldObj.field_number,
    currentFieldObj.field_label_si || currentFieldObj.field_label_en || `Field ${selectedFieldIndex + 1}`,
    currentFieldObj.field_label_en && currentFieldObj.field_label_si ? `(${currentFieldObj.field_label_en})` : ''
  ].filter(Boolean).join(' ');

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
          setError('පටිගත කිරීම කෙටි වැඩියි. කරුණාකර තත්පර 1-2ක් පැහැදිලිව කතා කරන්න.');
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
      const cleanLabel = currentFieldObj.field_label_si || currentFieldObj.field_label_en || `Field ${selectedFieldIndex + 1}`;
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
      
      handleUpdateFieldAt(selectedFieldIndex, filledValue);

      setLastFilledResult({
        field: currentFieldDisplayLabel,
        value: filledValue,
        raw_text: result.raw_text || "",
        confidence: result.field_details?.[0]?.confidence || 0.95
      });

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
    if (selectedFieldIndex < fieldsList.length - 1) {
      setSelectedFieldIndex(selectedFieldIndex + 1);
      setLastFilledResult(null);
    }
  };

  const filledCount = fieldsList.filter(f => f.field_value && f.field_value.trim().length > 0).length;
  const progressPercent = fieldsList.length > 0 ? Math.round((filledCount / fieldsList.length) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        gap: '1.25rem',
        position: 'relative',
        paddingBottom: '2.5rem'
      }}
    >
      {/* Background Graphic */}
      <div style={{
        position: 'absolute', top: '-120px', left: '-24px', right: '-24px', height: '320px',
        backgroundImage: 'url(/hero-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center',
        opacity: 0.12, zIndex: -1, pointerEvents: 'none',
        maskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)'
      }} />

      {/* Header Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 0.25rem', gap: '0.4rem' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)', margin: 0, letterSpacing: '-0.5px' }}>
          {t('nav.voice')}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isOnline ? (
            <Wifi size={16} color="var(--success)" strokeWidth={2.5} />
          ) : (
            <WifiOff size={16} color="var(--warning)" strokeWidth={2.5} />
          )}
          <span style={{ fontSize: '0.8rem', color: isOnline ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
            {isOnline ? t('status.online') : t('status.offline')}
          </span>
          <span style={{ 
            marginLeft: 'auto', fontSize: '0.75rem', padding: '0.2rem 0.65rem', 
            borderRadius: '1rem', background: 'rgba(69,162,158,0.15)', 
            color: 'var(--primary)', border: '1px solid rgba(69,162,158,0.3)',
            display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600
          }}>
            <FileText size={12} /> {hasScannedForm ? 'Scanned Form' : 'Digital Form'}
          </span>
        </div>
      </div>

      {/* Language / Sound Filter & New Form Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.25rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{
            padding: '0.35rem 0.85rem', fontSize: '0.8rem', fontWeight: 600,
            borderRadius: '2rem', border: '1.5px solid var(--primary)',
            color: 'var(--primary)', background: 'transparent'
          }}>
            සිංහල (SI)
          </span>
          <button 
            type="button"
            onClick={() => handleResetForm(true)}
            style={{
              padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 600,
              borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.15)',
              color: 'var(--text-muted)', background: 'var(--bg-glass)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '4px'
            }}
            title="Reset to a blank form (පෝරමය මුල සිට ආරම්භ කරන්න)"
          >
            <RotateCcw size={12} /> නව පෝරමයක්
          </button>
        </div>
        <button 
          type="button"
          onClick={() => setNoiseSuppression(!noiseSuppression)} 
          style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}
          title={noiseSuppression ? "Noise Suppression On" : "Noise Suppression Off"}
        >
          {noiseSuppression ? (
            <div style={{ position: 'relative' }}>
              <Volume2 size={22} strokeWidth={2} />
              <X size={11} strokeWidth={4} style={{ position: 'absolute', bottom: '-2px', right: '-5px' }} />
            </div>
          ) : (
            <Volume2 size={22} strokeWidth={2} />
          )}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="glass-panel" style={{
          padding: '0.75rem 1rem', border: '1px solid var(--danger)',
          background: 'color-mix(in srgb, var(--error) 10%, transparent)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--danger)', fontSize: '0.85rem'
        }}>
          <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span role="alert" style={{ flex: 1 }}>{error}</span>
          <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── CARD 1: ACTIVE FIELD & RECORDING INTERFACE ── */}
      <div style={{
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        padding: '1.25rem',
        boxShadow: 'var(--shadow-md)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        {/* Field Selection Dropdown */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, margin: 0 }}>
              {hasScannedForm ? 'ෆෝරමයේ ක්ෂේත්‍රය (Field):' : 'පිරවිය යුතු ක්ෂේත්‍රය (Field):'}
            </label>
            {noiseSuppression && (
              <span style={{
                display: 'flex', alignItems: 'center', gap: '4px',
                background: 'rgba(46,125,50,0.12)', color: 'var(--success)',
                padding: '2px 8px', borderRadius: '10px', fontSize: '0.65rem', fontWeight: 600
              }}>
                <ShieldCheck size={11} /> Noise Filter
              </span>
            )}
          </div>
          <select 
            value={selectedFieldIndex}
            onChange={(e) => {
              setSelectedFieldIndex(parseInt(e.target.value, 10));
              setLastFilledResult(null);
            }}
            disabled={isRecording || isProcessing || isPlayingTTS}
            style={{
              width: '100%', padding: '0.75rem', borderRadius: '0.6rem',
              border: 'var(--glass-border)', background: 'var(--bg-surface)',
              color: 'var(--on-surface)', fontSize: '0.95rem', fontWeight: 600, outline: 'none'
            }}
          >
            {fieldsList.map((f, idx) => {
              const isFilled = Boolean(f.field_value && f.field_value.trim());
              const label = (f.field_number ? f.field_number + " " : "") + (f.field_label_si || f.field_label_en || `Field ${idx + 1}`);
              return (
                <option key={idx} value={idx}>
                  {isFilled ? '✓ ' : '○ '} {label} {isFilled ? `(${f.field_value})` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Dynamic Center Area: Either Result/Edit View OR Recording Mic */}
        {lastFilledResult && !isRecording && !isProcessing ? (
          /* RESULT & INLINE EDIT VIEW */
          <motion.div 
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{
              width: '100%', padding: '1rem', borderRadius: '1rem',
              background: 'rgba(69, 162, 158, 0.12)', border: '1.5px solid rgba(69, 162, 158, 0.4)',
              display: 'flex', flexDirection: 'column', gap: '0.75rem',
              boxShadow: '0 2px 10px rgba(0,0,0,0.06)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600, fontSize: '0.85rem' }}>
                <CheckCircle2 size={16} /> හඬින් පිළිතුර හඳුනාගන්නා ලදී
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '3px', background: 'rgba(69,162,158,0.15)', padding: '2px 8px', borderRadius: '8px', fontWeight: 600 }}>
                <Edit3 size={11} /> සංස්කරණය
              </span>
            </div>

            {/* Directly Editable Input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                {lastFilledResult.field}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value={lastFilledResult.value}
                  onChange={(e) => handleEditLastFilledValue(e.target.value)}
                  placeholder="පිළිතුර මෙහි සංස්කරණය කරන්න..."
                  style={{
                    width: '100%',
                    padding: '0.75rem 2.5rem 0.75rem 0.85rem',
                    fontSize: '1.05rem',
                    fontWeight: 600,
                    color: 'var(--on-surface)',
                    background: 'var(--bg-surface)',
                    border: '1.5px solid var(--primary)',
                    borderRadius: '0.6rem',
                    outline: 'none',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                  }}
                />
                {lastFilledResult.value && (
                  <button
                    type="button"
                    onClick={() => handleEditLastFilledValue('')}
                    style={{
                      position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)',
                      background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                    title="Clear"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {lastFilledResult.raw_text && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', background: 'rgba(0,0,0,0.05)', padding: '4px 8px', borderRadius: '6px' }}>
                කථන පෙළ (Raw speech): "{lastFilledResult.raw_text}"
              </div>
            )}

            {/* Action buttons inside result card */}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                onClick={() => {
                  setLastFilledResult(null);
                  startRecording();
                }}
                className="btn-secondary"
                style={{ flex: 1, padding: '0.65rem 0.75rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <RotateCcw size={14} /> නැවත කියන්න
              </button>

              <button
                type="button"
                onClick={handleNextField}
                disabled={selectedFieldIndex >= fieldsList.length - 1}
                className="btn-primary"
                style={{ flex: 1.2, padding: '0.65rem 0.75rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {t('voice.next_field') || "ඊළඟ ක්ෂේත්‍රය"} <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>
        ) : isProcessing ? (
          /* PROCESSING SPINNER */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem', gap: '1rem', color: 'var(--primary)' }}>
            <Loader2 size={44} className="animate-spin" />
            <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>{t('voice.processing')}</span>
          </div>
        ) : isPlayingTTS ? (
          /* TTS PROMPT */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem', gap: '1rem', color: 'var(--primary)' }}>
            <Volume2 size={44} className="animate-pulse" />
            <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>Playing Audio Prompt...</span>
          </div>
        ) : (
          /* RECORDING BUTTON & PROMPT */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem 0' }}>
            <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ position: 'absolute', width: '130px', height: '130px', borderRadius: '50%', background: isRecording ? 'rgba(198, 40, 40, 0.1)' : 'rgba(37, 99, 235, 0.05)' }}></div>
              <div style={{ position: 'absolute', width: '105px', height: '105px', borderRadius: '50%', background: isRecording ? 'rgba(198, 40, 40, 0.15)' : 'rgba(37, 99, 235, 0.09)' }}></div>
              
              <button
                onClick={handleRecordToggle}
                disabled={isProcessing || isPlayingTTS}
                style={{
                  position: 'relative', zIndex: 10,
                  width: '76px', height: '76px', borderRadius: '50%',
                  background: isRecording ? 'var(--danger)' : 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
                  border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#fff', boxShadow: '0 6px 20px rgba(29, 78, 216, 0.35)',
                  cursor: 'pointer', outline: 'none'
                }}
                title={isRecording ? "Stop Recording" : "Start Recording"}
              >
                {isRecording ? <Square size={28} fill="currentColor" /> : <Mic size={34} strokeWidth={2} />}
              </button>
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 0.25rem 0', textAlign: 'center' }}>
              {isRecording ? t('voice.recording') : t('voice.tap_start')}
            </h3>
            <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', margin: '0 0 1rem 0', textAlign: 'center', maxWidth: '280px' }}>
              {isRecording ? 'Speak your answer clearly in Sinhala...' : `Tap mic to speak for "${currentFieldObj.field_label_si || currentFieldObj.field_label_en || ''}"`}
            </p>

            {/* Soundwave graphic */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', height: '32px', opacity: isRecording ? 1 : 0.25, transition: 'opacity 0.3s ease' }}>
              {[4, 8, 12, 18, 26, 36, 46, 36, 26, 18, 12, 8, 4].map((h, i) => (
                <motion.div 
                  key={i} 
                  animate={isRecording ? { height: [h, Math.min(h*1.5, 40), h] } : { height: h }} 
                  transition={{ repeat: Infinity, duration: 0.8, delay: i*0.05 }}
                  style={{ width: '4px', borderRadius: '2px', background: 'var(--primary)', height: `${h}px` }} 
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── CARD 2: FORM PROGRESS & ALL FIELDS SUMMARY ── */}
      <div style={{
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        padding: '1.1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        boxShadow: 'var(--shadow-sm)'
      }}>
        {/* Accordion Header */}
        <div 
          onClick={() => setShowAllFields(!showAllFields)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '2.25rem', height: '2.25rem', borderRadius: '50%', background: 'rgba(69,162,158,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)'
            }}>
              <FileText size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.925rem', color: 'var(--on-surface)' }}>
                {t('voice.all_fields') || "ෆෝරමයේ සියලුම ක්ෂේත්‍ර"}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {filledCount} / {fieldsList.length} ක්ෂේත්‍ර සම්පූර්ණයි ({progressPercent}%)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '12px',
              background: progressPercent === 100 ? 'rgba(46,125,50,0.15)' : 'rgba(30,58,138,0.12)',
              color: progressPercent === 100 ? 'var(--success)' : 'var(--primary)'
            }}>
              {progressPercent}%
            </span>
            {showAllFields ? <ChevronUp size={18} color="var(--text-muted)" /> : <ChevronDown size={18} color="var(--text-muted)" />}
          </div>
        </div>

        {/* Progress bar line */}
        <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{ width: `${progressPercent}%`, height: '100%', background: progressPercent === 100 ? 'var(--success)' : 'var(--primary)', transition: 'width 0.3s ease' }} />
        </div>

        {/* Expandable Fields List with Inline Editing */}
        {showAllFields && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.25rem', maxHeight: '250px', overflowY: 'auto', paddingRight: '4px' }}>
            {fieldsList.map((f, idx) => {
              const isSelected = idx === selectedFieldIndex;
              const isFilled = Boolean(f.field_value && f.field_value.trim());
              const label = (f.field_number ? f.field_number + " " : "") + (f.field_label_si || f.field_label_en || `Field ${idx+1}`);

              return (
                <div 
                  key={idx}
                  style={{
                    padding: '0.65rem 0.75rem',
                    borderRadius: '0.75rem',
                    background: isSelected ? 'rgba(69, 162, 158, 0.14)' : 'var(--bg-surface)',
                    border: isSelected ? '1.5px solid var(--primary)' : '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: isSelected ? 'var(--primary)' : 'var(--on-surface)' }}>
                      {label}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {isFilled ? (
                        <span style={{ fontSize: '0.7rem', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: 600 }}>
                          <Check size={12} strokeWidth={3} /> පිරවූ
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>හිස්</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFieldIndex(idx);
                          setLastFilledResult(null);
                        }}
                        title="Select for recording"
                        style={{
                          background: isSelected ? 'var(--primary)' : 'transparent',
                          color: isSelected ? 'var(--on-primary)' : 'var(--primary)',
                          border: '1px solid var(--primary)',
                          borderRadius: '50%',
                          width: '26px', height: '26px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer'
                        }}
                      >
                        <Mic size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Inline editable value input */}
                  <input
                    type="text"
                    value={f.field_value || ''}
                    onChange={(e) => handleUpdateFieldAt(idx, e.target.value)}
                    placeholder="අගය මෙහි සටහන් කරන්න (Edit value)..."
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.6rem',
                      fontSize: '0.85rem',
                      color: 'var(--on-surface)',
                      background: 'rgba(0,0,0,0.12)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '0.4rem',
                      outline: 'none',
                      fontWeight: 500
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* All Fields Completed Banner with Reset Option */}
        {progressPercent === 100 && (
          <div style={{
            background: 'rgba(46,125,50,0.12)',
            border: '1px solid rgba(46,125,50,0.35)',
            borderRadius: '0.75rem',
            padding: '0.65rem 0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontSize: '0.825rem', fontWeight: 600 }}>
              <CheckCircle2 size={16} /> සියලුම ක්ෂේත්‍ර සම්පූර්ණයි!
            </div>
            <button
              type="button"
              onClick={() => handleResetForm(true)}
              style={{
                fontSize: '0.75rem', color: 'var(--primary)', background: 'transparent',
                border: '1px solid var(--primary)', borderRadius: '1rem', padding: '0.25rem 0.6rem',
                fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
              }}
              title="Start a new form"
            >
              <RotateCcw size={12} /> නව පෝරමයක්
            </button>
          </div>
        )}

        {/* Review & Upload Form Button */}
        <button
          type="button"
          onClick={() => navigate('/review')}
          className="btn-primary"
          style={{
            width: '100%', padding: '0.85rem 1rem', borderRadius: 'var(--radius-pill)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
            fontSize: '0.95rem', marginTop: '0.25rem', fontWeight: 700
          }}
        >
          <Database size={18} /> ඩිජිටල් ෆෝරමය පරීක්ෂා කර සුරකින්න (Review & Upload)
        </button>
      </div>
    </motion.div>
  );
};

export default VoiceEntry;
