import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, Square, Volume2, ShieldCheck, CheckCircle2, AlertCircle, 
  Loader2, X, Wifi, WifiOff, ArrowRight, FileText, Edit3, 
  ChevronDown, ChevronUp, Database, Sparkles, Check
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { voiceApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';

const DEFAULT_FORM_FIELDS = [
  { field_number: "1.", field_label_si: "සම්පූර්ණ නම", field_label_en: "Full Name", field_value: "", confidence: 1.0 },
  { field_number: "2.", field_label_si: "උපන් දිනය", field_label_en: "Date of Birth", field_value: "", confidence: 1.0 },
  { field_number: "3.", field_label_si: "ජාතික හැඳුනුම්පත් අංකය", field_label_en: "NIC Number", field_value: "", confidence: 1.0 },
  { field_number: "4.", field_label_si: "ලිපිනය / ප්‍රදේශය", field_label_en: "Address / Region", field_value: "", confidence: 1.0 },
  { field_number: "5.", field_label_si: "රැකියාව", field_label_en: "Occupation", field_value: "", confidence: 1.0 },
  { field_number: "6.", field_label_si: "දුරකථන අංකය", field_label_en: "Contact Number", field_value: "", confidence: 1.0 },
];

const VoiceEntry = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [error, setError] = useState(null);
  
  // Dynamic fields list
  const [fieldsList, setFieldsList] = useState(DEFAULT_FORM_FIELDS);
  const [selectedFieldIndex, setSelectedFieldIndex] = useState(0);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [hasScannedForm, setHasScannedForm] = useState(false);
  const [lastFilledResult, setLastFilledResult] = useState(null);
  const [showAllFields, setShowAllFields] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Load fields from scanned form or initialize with defaults
  useEffect(() => {
    try {
      // Check if user came from Review page with a specific target field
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
          setHasScannedForm(true);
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

      // If no scanned form, initialize default structured fields
      setFieldsList(DEFAULT_FORM_FIELDS);
      setSelectedFieldIndex(Math.min(targetIdx, DEFAULT_FORM_FIELDS.length - 1));
      sessionStorage.setItem('scanResult', JSON.stringify({
        success: true,
        field_count: DEFAULT_FORM_FIELDS.length,
        field_details: DEFAULT_FORM_FIELDS
      }));

    } catch (e) {
      console.error('Failed to load fields in VoiceEntry:', e);
      setFieldsList(DEFAULT_FORM_FIELDS);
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
      
      // Update field in list and storage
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

  // Form completion stats
  const filledCount = fieldsList.filter(f => f.field_value && f.field_value.trim().length > 0).length;
  const progressPercent = fieldsList.length > 0 ? Math.round((filledCount / fieldsList.length) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '1.25rem', position: 'relative', paddingBottom: '1.5rem' }}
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
          <span style={{ 
            marginLeft: 'auto', fontSize: '0.75rem', padding: '0.25rem 0.75rem', 
            borderRadius: '1rem', background: 'rgba(69,162,158,0.15)', 
            color: 'var(--primary)', border: '1px solid rgba(69,162,158,0.3)',
            display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600
          }}>
            <FileText size={13} /> {hasScannedForm ? 'Scanned Form' : 'Digital Form'}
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
        display: 'flex', flexDirection: 'column',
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

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', width: '100%', marginTop: '0.5rem' }}>
          
          {/* Field Selection Dropdown */}
          <div style={{ width: '100%', marginBottom: '1.25rem' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem', display: 'block', fontWeight: 600 }}>
              {hasScannedForm ? 'ෆෝරමයේ ක්ෂේත්‍රය තෝරන්න (Select Field):' : 'පිරවිය යුතු ක්ෂේත්‍රය (Select Field to Fill):'}
            </label>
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
                color: 'var(--on-surface)', fontSize: '0.95rem', outline: 'none',
                fontWeight: 600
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

          {/* Last Result Card (EDITABLE ON THE SPOT) */}
          {lastFilledResult && !isRecording && !isProcessing && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                width: '100%', padding: '1rem', borderRadius: '1rem',
                background: 'rgba(69, 162, 158, 0.12)', border: '1.5px solid rgba(69, 162, 158, 0.4)',
                marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem',
                boxShadow: '0 4px 15px rgba(0,0,0,0.1)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600, fontSize: '0.85rem' }}>
                  <CheckCircle2 size={16} /> හඬින් පිළිතුර උපුටා ගන්නා ලදී (Answer Detected)
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(69,162,158,0.15)', padding: '2px 8px', borderRadius: '10px', fontWeight: 600 }}>
                  <Edit3 size={11} /> සංස්කරණය කළ හැක
                </span>
              </div>

              {/* Directly Editable Input */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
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
                  කථන පෙළ (Raw Speech): "{lastFilledResult.raw_text}"
                </div>
              )}

              {/* Action buttons */}
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button
                  onClick={handleNextField}
                  disabled={selectedFieldIndex >= fieldsList.length - 1}
                  className="btn-primary"
                  style={{ flex: 1, padding: '0.6rem 0.75rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  {t('voice.next_field') || "ඊළඟ ක්ෂේත්‍රය"} <ArrowRight size={14} />
                </button>
                <button
                  onClick={() => navigate('/review')}
                  className="btn-secondary"
                  style={{ flex: 1, padding: '0.6rem 0.75rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <FileText size={14} /> {t('voice.review_form') || "පෝරමය සමාලෝචනය"}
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

              <h3 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 0.25rem 0', textAlign: 'center' }}>
                {isRecording ? t('voice.recording') : t('voice.tap_start')}
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 1.5rem 0', textAlign: 'center' }}>
                {isRecording ? 'Speak your answer clearly in Sinhala...' : `Tap mic to speak for "${currentFieldObj.field_label_si || currentFieldObj.field_label_en || ''}"`}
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

      {/* Form Progress & All Fields Summary Accordion */}
      <div style={{
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        padding: '1.25rem',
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
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--on-surface)' }}>
                {t('voice.all_fields') || "ෆෝරමයේ සියලුම ක්ෂේත්‍ර"}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {filledCount} / {fieldsList.length} ක්ෂේත්‍ර සම්පූර්ණයි ({progressPercent}%)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontSize: '0.75rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px',
              background: progressPercent === 100 ? 'rgba(46,125,50,0.15)' : 'rgba(30,58,138,0.12)',
              color: progressPercent === 100 ? 'var(--success)' : 'var(--primary)'
            }}>
              {progressPercent}%
            </span>
            {showAllFields ? <ChevronUp size={20} color="var(--text-muted)" /> : <ChevronDown size={20} color="var(--text-muted)" />}
          </div>
        </div>

        {/* Progress bar line */}
        <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{ width: `${progressPercent}%`, height: '100%', background: progressPercent === 100 ? 'var(--success)' : 'var(--primary)', transition: 'width 0.3s ease' }} />
        </div>

        {/* Expandable Fields List with Inline Editing */}
        {showAllFields && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.5rem', maxHeight: '280px', overflowY: 'auto', paddingRight: '4px' }}>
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

        {/* Big Review & Upload Button */}
        <button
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

      {/* Info Box */}
      <div style={{
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        padding: '1rem',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        marginBottom: '0.5rem'
      }}>
        <div style={{
          width: '2.25rem', height: '2.25rem', borderRadius: '50%', background: 'var(--primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0
        }}>
          <span style={{ fontWeight: 'bold', fontSize: '1.1rem', fontStyle: 'italic' }}>i</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--primary)', lineHeight: '1.5', fontWeight: 500 }}>
          {t('voice.instruction')}
        </p>
      </div>
    </motion.div>
  );
};

export default VoiceEntry;
