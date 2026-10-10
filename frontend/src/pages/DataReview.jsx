import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Database, Save, AlertCircle, Loader2, Trash2, FileText, 
  Mic, AudioLines, CheckCircle2, ChevronDown, ChevronUp, 
  ArrowLeft, ArrowRight, PlusCircle, Check, X, Edit3, CloudCheck, RotateCcw,
  RefreshCw, Wifi, WifiOff
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { recordsApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { useNetwork } from '../contexts/NetworkContext';

const DataReview = () => {
  const { t } = useLanguage();
  const { isOnline, pendingRecords, saveOfflineRecord, syncPendingRecords, isSyncing } = useNetwork();
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  
  // Active digital form fields (if currently reviewing an unsubmitted form)
  const [activeFormFields, setActiveFormFields] = useState([]);
  
  // Saved records list from Railway SQLite backend
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [expandedRecordId, setExpandedRecordId] = useState(null);

  const loadRecords = async () => {
    setLoadingRecords(true);
    try {
      if (!isOnline) {
        const cached = localStorage.getItem('katahanda_cached_records');
        const parsed = cached ? JSON.parse(cached) : [];
        const combined = [...pendingRecords, ...parsed.filter(r => !pendingRecords.some(p => p.id === r.id))];
        setRecords(combined);
        setLoadingRecords(false);
        return;
      }

      const data = await recordsApi.getAll();
      try {
        localStorage.setItem('katahanda_cached_records', JSON.stringify(data || []));
      } catch (e) {
        console.warn('Failed to cache records:', e);
      }
      const combined = [...pendingRecords, ...(data || []).filter(r => !pendingRecords.some(p => p.id === r.id))];
      setRecords(combined);
    } catch (err) {
      console.warn("Failed to load records from backend, using cache:", err);
      try {
        const cached = localStorage.getItem('katahanda_cached_records');
        const parsed = cached ? JSON.parse(cached) : [];
        setRecords([...pendingRecords, ...parsed.filter(r => !pendingRecords.some(p => p.id === r.id))]);
      } catch {}
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    const handleSynced = () => {
      loadRecords();
    };
    window.addEventListener('katahanda:records-synced', handleSynced);
    return () => window.removeEventListener('katahanda:records-synced', handleSynced);
  }, []);

  useEffect(() => {
    // Check if there is an active form being filled
    const storedScan = sessionStorage.getItem('scanResult');
    if (storedScan) {
      try {
        const parsed = JSON.parse(storedScan);
        if (parsed.field_details && parsed.field_details.length > 0) {
          setActiveFormFields(parsed.field_details);
          return;
        }
      } catch (e) {
        console.error("Error parsing scanResult in DataReview:", e);
      }
    }

    // Otherwise load saved records
    loadRecords();
  }, [isOnline, pendingRecords.length]);

  // Update a field value during review
  const handleFieldChange = (index, value) => {
    setActiveFormFields(prev => {
      const updated = [...prev];
      if (updated[index]) {
        updated[index] = { ...updated[index], field_value: value };
      }

      // Sync back to sessionStorage
      const storedScan = sessionStorage.getItem('scanResult');
      if (storedScan) {
        try {
          const parsed = JSON.parse(storedScan);
          parsed.field_details = updated;
          sessionStorage.setItem('scanResult', JSON.stringify(parsed));
        } catch (e) {
          console.error("Failed to update sessionStorage:", e);
        }
      }
      return updated;
    });
  };

  // Jump to voice recording for this specific field
  const handleQuickVoice = (index) => {
    sessionStorage.setItem('targetVoiceFieldIndex', index.toString());
    navigate('/voice');
  };

  // Clear single field
  const handleClearField = (index) => {
    handleFieldChange(index, "");
  };

  // Upload full form to database
  const handleUploadToDatabase = async () => {
    if (!activeFormFields || activeFormFields.length === 0) return;

    setSaving(true);
    setError(null);

    try {
      let extractedName = "Unknown";
      let extractedRegion = "Unknown";
      let extractedOccupation = "Unspecified";

      for (const f of activeFormFields) {
        const lbl = ((f.field_label_si || "") + " " + (f.field_label_en || "")).toLowerCase();
        const val = (f.field_value || "").trim();
        if (!val) continue;

        if ((lbl.includes("නම") || lbl.includes("name")) && extractedName === "Unknown") {
          extractedName = val;
        } else if ((lbl.includes("ලිපිනය") || lbl.includes("ප්‍රදේශය") || lbl.includes("දිස්ත්‍රික්කය") || lbl.includes("address") || lbl.includes("region") || lbl.includes("division")) && extractedRegion === "Unknown") {
          extractedRegion = val;
        } else if ((lbl.includes("රැකියාව") || lbl.includes("occupation") || lbl.includes("job")) && extractedOccupation === "Unspecified") {
          extractedOccupation = val;
        }
      }

      if (extractedName === "Unknown") {
        const firstFilled = activeFormFields.find(f => f.field_value && f.field_value.trim().length > 0);
        if (firstFilled) {
          extractedName = firstFilled.field_value.trim();
        }
      }

      const rawTranscript = activeFormFields
        .filter(f => f.field_value && f.field_value.trim())
        .map(f => `${f.field_number || ''} ${f.field_label_si || f.field_label_en}: ${f.field_value}`)
        .join(' | ');

      const payload = {
        name: extractedName,
        region: extractedRegion,
        occupation: extractedOccupation,
        raw_transcript: rawTranscript || null,
        status: isOnline ? "synced" : "pending",
        source: "voice_form",
        form_data_json: JSON.stringify(activeFormFields)
      };

      if (!isOnline) {
        saveOfflineRecord(payload);
        setSuccess(true);
        sessionStorage.removeItem('scanResult');
        sessionStorage.removeItem('targetVoiceFieldIndex');
        sessionStorage.setItem('formResetNeeded', 'true');
        setActiveFormFields([]);
        await loadRecords();
        return;
      }

      try {
        await recordsApi.create(payload);
      } catch (cloudErr) {
        console.warn("Cloud upload failed, saving record locally:", cloudErr);
        saveOfflineRecord(payload);
      }

      setSuccess(true);
      sessionStorage.removeItem('scanResult');
      sessionStorage.removeItem('targetVoiceFieldIndex');
      sessionStorage.setItem('formResetNeeded', 'true');
      setActiveFormFields([]);
      
      // Load updated records
      await loadRecords();

    } catch (err) {
      console.error("Upload error:", err);
      setError(err.message || t('home.error_backend'));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardForm = () => {
    if (window.confirm("ඔබට මෙම පෝරමය ඉවත් කර පෙර වාර්තා වෙත යාමට අවශ්‍යද? (Discard this form?)")) {
      sessionStorage.removeItem('scanResult');
      sessionStorage.removeItem('targetVoiceFieldIndex');
      sessionStorage.setItem('formResetNeeded', 'true');
      setActiveFormFields([]);
      loadRecords();
    }
  };

  const handleDeleteRecord = async (id) => {
    if (!window.confirm("මෙම වාර්තාව දත්ත ගබඩාවෙන් මකා දැමීමට ඔබට විශ්වාසද? (Delete this record?)")) return;

    try {
      await recordsApi.delete(id);
      setRecords(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      alert("මකා දැමීම අසාර්ථක විය: " + err.message);
    }
  };

  const isReviewingForm = activeFormFields.length > 0;
  const filledCount = activeFormFields.filter(f => f.field_value && f.field_value.trim().length > 0).length;
  const progressPercent = activeFormFields.length > 0 ? Math.round((filledCount / activeFormFields.length) * 100) : 0;

  // ----------------------------------------------------------------------
  // SCENARIO 1: DIGITAL FORM REVIEW & EDIT (ACTIVE FORM)
  // ----------------------------------------------------------------------
  if (isReviewingForm) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -15 }}
        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', paddingBottom: '3.5rem' }}
      >
        {/* Top Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '0 0.25rem' }}>
          <div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)', margin: '0 0 0.25rem 0', letterSpacing: '-0.5px' }}>
              {t('review.digital_form') || "ඩිජිටල් පෝරම සමාලෝචනය"}
            </h2>
            <p style={{ margin: 0, fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              {t('review.digital_form_desc') || "හඬින් පිරවූ දත්ත පරීක්ෂා කර සංස්කරණය කරන්න"}
            </p>
          </div>

          <button
            onClick={handleDiscardForm}
            style={{
              background: 'transparent', border: 'none', color: 'var(--danger)',
              fontSize: '0.8rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px',
              padding: '0.4rem 0.6rem', cursor: 'pointer'
            }}
          >
            <Trash2 size={16} /> {t('review.discard') || "ඉවත් කරන්න"}
          </button>
        </div>

        {/* Completion Progress Banner */}
        <div style={{
          background: 'var(--bg-glass)',
          border: 'var(--glass-border)',
          borderRadius: '1rem',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--on-surface)' }}>
              {t('review.fields_completed') || "සම්පූර්ණ කළ ක්ෂේත්‍ර"}: {filledCount} / {activeFormFields.length}
            </span>
            <span style={{
              fontSize: '0.75rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px',
              background: progressPercent === 100 ? 'rgba(46,125,50,0.18)' : 'rgba(30,58,138,0.12)',
              color: progressPercent === 100 ? 'var(--success)' : 'var(--primary)'
            }}>
              {progressPercent}%
            </span>
          </div>
          <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${progressPercent}%`, height: '100%', background: progressPercent === 100 ? 'var(--success)' : 'var(--primary)', transition: 'width 0.3s ease' }} />
          </div>
        </div>

        {/* Error notification */}
        {error && (
          <div className="glass-panel" style={{
            padding: '0.75rem 1rem', border: '1px solid var(--danger)',
            background: 'color-mix(in srgb, var(--error) 10%, transparent)',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            color: 'var(--danger)', fontSize: '0.875rem'
          }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{error}</span>
            <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* Form Fields List (All Editable) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {activeFormFields.map((field, idx) => {
            const isFilled = Boolean(field.field_value && field.field_value.trim().length > 0);
            const labelText = (field.field_number ? field.field_number + " " : "") + (field.field_label_si || field.field_label_en || `Field ${idx + 1}`);
            const secondaryText = field.field_label_en && field.field_label_si ? field.field_label_en : '';

            return (
              <div 
                key={idx}
                style={{
                  background: 'var(--bg-glass)',
                  border: isFilled ? '1px solid rgba(69, 162, 158, 0.35)' : 'var(--glass-border)',
                  borderRadius: '1rem',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                {/* Field Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--on-surface)' }}>
                      {labelText}
                    </span>
                    {secondaryText && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '6px' }}>
                        ({secondaryText})
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {isFilled ? (
                      <span style={{
                        fontSize: '0.7rem', fontWeight: 600, padding: '2px 8px', borderRadius: '10px',
                        background: 'rgba(46,125,50,0.15)', color: 'var(--success)',
                        display: 'flex', alignItems: 'center', gap: '3px'
                      }}>
                        <Check size={12} strokeWidth={3} /> පිරවූ
                      </span>
                    ) : (
                      <span style={{
                        fontSize: '0.7rem', fontWeight: 500, padding: '2px 8px', borderRadius: '10px',
                        background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)'
                      }}>
                        හිස්
                      </span>
                    )}

                    {/* Quick Voice Record Trigger for this field */}
                    <button
                      type="button"
                      onClick={() => handleQuickVoice(idx)}
                      title="හඬින් කියන්න (Voice Fill)"
                      style={{
                        background: 'rgba(30, 58, 138, 0.15)',
                        border: '1px solid var(--primary)',
                        color: 'var(--primary)',
                        borderRadius: '50%',
                        width: '28px', height: '28px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Mic size={14} />
                    </button>
                  </div>
                </div>

                {/* Editable Value Box */}
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={field.field_value || ''}
                    onChange={(e) => handleFieldChange(idx, e.target.value)}
                    placeholder="අගය මෙහි සටහන් කරන්න හෝ හඬින් කියන්න..."
                    style={{
                      width: '100%',
                      padding: '0.7rem 2.5rem 0.7rem 0.85rem',
                      fontSize: '0.95rem',
                      fontWeight: 600,
                      color: 'var(--on-surface)',
                      background: 'var(--bg-surface)',
                      border: isFilled ? '1.5px solid var(--primary)' : '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '0.6rem',
                      outline: 'none',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                    }}
                  />
                  {field.field_value && (
                    <button
                      type="button"
                      onClick={() => handleClearField(idx)}
                      style={{
                        position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)',
                        background: 'transparent', border: 'none', color: 'var(--text-muted)',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                      title="Clear field"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: 'auto' }}>
          <button 
            className="btn-primary" 
            style={{
              width: '100%', padding: '0.95rem', borderRadius: 'var(--radius-pill)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              fontSize: '1rem', fontWeight: 700
            }} 
            onClick={handleUploadToDatabase}
            disabled={saving}
          >
            {saving ? (
              <>
                <Loader2 size={20} className="animate-spin" /> {t('review.uploading') || "දත්ත ගබඩාවට යවමින්..."}
              </>
            ) : (
              <>
                <Database size={20} /> {t('review.upload_db') || "දත්ත ගබඩාවට ඇතුළත් කරන්න (Upload to Database)"}
              </>
            )}
          </button>

          <button 
            className="btn-secondary" 
            style={{
              width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-pill)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              fontSize: '0.9rem'
            }} 
            onClick={() => navigate('/voice')}
          >
            <Mic size={16} /> නැවත හඬ ආදානයට (Back to Voice Entry)
          </button>
        </div>
      </motion.div>
    );
  }

  // ----------------------------------------------------------------------
  // SCENARIO 2: SAVED RECORDS DATABASE VIEW
  // ----------------------------------------------------------------------
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      style={{ display: 'flex', flexDirection: 'column', width: '100%', paddingBottom: '3.5rem', gap: '1.25rem' }}
    >
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.25rem' }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)', margin: '0 0 0.25rem 0', letterSpacing: '-0.5px' }}>
            {t('review.all_saved') || "සුරකින ලද වාර්තා"}
          </h2>
          <p style={{ margin: 0, fontSize: '0.825rem', color: 'var(--text-muted)' }}>
            {t('review.all_saved_desc') || "පෙර සුරකින ලද සියලුම පෝරම සහ වාර්තා බලන්න"}
          </p>
        </div>

        <button
          onClick={() => {
            sessionStorage.removeItem('scanResult');
            sessionStorage.removeItem('targetVoiceFieldIndex');
            sessionStorage.setItem('formResetNeeded', 'true');
            navigate('/voice');
          }}
          style={{
            background: 'var(--primary)', color: 'var(--on-primary)',
            border: 'none', borderRadius: 'var(--radius-pill)',
            padding: '0.5rem 1rem', fontSize: '0.8rem', fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <PlusCircle size={15} /> නව පෝරමයක්
        </button>
      </div>

      {/* Offline Pending Sync Banner */}
      {pendingRecords.length > 0 && (
        <div className="glass-panel" style={{
          padding: '0.85rem 1rem',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          background: 'rgba(245, 158, 11, 0.08)',
          borderRadius: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--warning)', fontSize: '0.85rem', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#F59E0B' }} />
            <span>නොබැඳිව සුරකින ලද වාර්තා {pendingRecords.length}ක් ඇත ({pendingRecords.length} offline records)</span>
          </div>
          {isOnline ? (
            <button
              onClick={() => syncPendingRecords()}
              disabled={isSyncing}
              style={{
                background: 'var(--primary)',
                color: '#fff',
                border: 'none',
                padding: '0.4rem 0.8rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer'
              }}
            >
              {isSyncing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              {isSyncing ? 'Syncing...' : 'Sync Cloud'}
            </button>
          ) : (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              සම්බන්ධ වූ පසු ස්වයංක්‍රීයව Sync වේ
            </span>
          )}
        </div>
      )}

      {/* Success alert if just saved */}
      {success && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-panel" 
          style={{
            padding: '1rem', border: '1px solid var(--success)',
            background: 'color-mix(in srgb, var(--success) 12%, transparent)',
            borderRadius: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--success)', fontSize: '0.95rem', fontWeight: 700 }}>
            <CheckCircle2 size={20} /> {t('review.upload_success') || "පෝරමය සාර්ථකව දත්ත ගබඩාවට ඇතුළත් කරන ලදී!"}
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            පෝරමය සාර්ථකව සුරකින ලදී. ඊළඟ නව පෝරමය පිරවීම ආරම්භ කරන්න.
          </p>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('scanResult');
              sessionStorage.removeItem('targetVoiceFieldIndex');
              sessionStorage.setItem('formResetNeeded', 'true');
              navigate('/voice');
            }}
            className="btn-primary"
            style={{
              padding: '0.65rem 1.25rem', fontSize: '0.875rem', fontWeight: 700,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              borderRadius: 'var(--radius-pill)', border: 'none', cursor: 'pointer', width: '100%',
              marginTop: '0.25rem'
            }}
          >
            <RotateCcw size={16} /> නව පෝරමයක් ආරම්භ කරන්න (Start Next Form)
          </button>
        </motion.div>
      )}

      {/* Database Content */}
      {loadingRecords ? (
        <div className="glass-panel" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
          <Loader2 size={40} className="animate-spin" color="var(--primary)" />
        </div>
      ) : records.length === 0 ? (
        /* Empty State */
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          background: 'var(--bg-glass)', backdropFilter: 'blur(20px)',
          border: 'var(--glass-border)', borderRadius: '1.5rem',
          boxShadow: 'var(--shadow-md)', padding: '2rem', textAlign: 'center', minHeight: '300px'
        }}>
          <div style={{ position: 'relative', width: '140px', height: '140px', marginBottom: '1.5rem', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <div style={{ position: 'absolute', width: '110px', height: '110px', borderRadius: '50%', background: 'color-mix(in srgb, var(--primary) 12%, transparent)' }}></div>
            <Database size={64} color="var(--primary)" strokeWidth={1.5} />
          </div>

          <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--on-surface)', margin: '0 0 0.5rem 0' }}>
            {t('home.no_records_title')}
          </h3>
          <p style={{ margin: '0 0 2rem 0', fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '260px' }}>
            {t('home.no_records_desc')}
          </p>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button 
              onClick={() => navigate('/scan')}
              className="btn-secondary"
              style={{ padding: '0.65rem 1.25rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <FileText size={16} /> Scan Form
            </button>
            <button 
              onClick={() => {
                sessionStorage.removeItem('scanResult');
                sessionStorage.removeItem('targetVoiceFieldIndex');
                sessionStorage.setItem('formResetNeeded', 'true');
                navigate('/voice');
              }}
              className="btn-primary"
              style={{ padding: '0.65rem 1.25rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Mic size={16} /> Voice Fill
            </button>
          </div>
        </div>
      ) : (
        /* Records List */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {records.map((r) => {
            const isExpanded = expandedRecordId === r.id;
            let parsedFields = null;
            if (r.form_data_json) {
              try {
                parsedFields = JSON.parse(r.form_data_json);
              } catch (e) {}
            }

            return (
              <motion.div
                key={r.id}
                layout
                style={{
                  background: 'var(--bg-glass)',
                  border: 'var(--glass-border)',
                  borderRadius: '1rem',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                {/* Record Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '1.05rem', fontWeight: 700, color: 'var(--on-surface)' }}>
                      {r.name || 'Unknown Entity'}
                    </h4>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>{r.region || 'Unspecified Region'}</span>
                      {r.occupation && <span>• {r.occupation}</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{
                      fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
                      background: 'rgba(46,125,50,0.15)', color: 'var(--success)', letterSpacing: '0.5px'
                    }}>
                      SYNCED
                    </span>
                    <button
                      onClick={() => handleDeleteRecord(r.id)}
                      style={{ background: 'transparent', border: 'none', color: 'var(--danger)', opacity: 0.7, cursor: 'pointer', padding: '4px' }}
                      title="Delete record"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* Timestamp */}
                <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                  {r.created_at ? new Date(r.created_at).toLocaleString() : ''}
                </div>

                {/* View Full Form Toggle */}
                {parsedFields && Array.isArray(parsedFields) && parsedFields.length > 0 && (
                  <div style={{ marginTop: '0.25rem' }}>
                    <button
                      onClick={() => setExpandedRecordId(isExpanded ? null : r.id)}
                      style={{
                        background: 'transparent', border: 'none', color: 'var(--primary)',
                        fontSize: '0.8rem', fontWeight: 600, display: 'flex', alignItems: 'center',
                        gap: '4px', cursor: 'pointer', padding: 0
                      }}
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp size={16} /> {t('review.hide_full_form') || "පෝරමය සඟවන්න"}
                        </>
                      ) : (
                        <>
                          <ChevronDown size={16} /> {t('review.view_full_form') || "සම්පූර්ණ පෝරමය බලන්න"} ({parsedFields.length} Fields)
                        </>
                      )}
                    </button>

                    {/* Expanded Digital Form View */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          style={{
                            marginTop: '0.65rem',
                            padding: '0.75rem',
                            borderRadius: '0.75rem',
                            background: 'rgba(0,0,0,0.15)',
                            border: '1px solid rgba(255,255,255,0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem'
                          }}
                        >
                          {parsedFields.map((pf, pIdx) => {
                            const pLabel = (pf.field_number ? pf.field_number + " " : "") + (pf.field_label_si || pf.field_label_en || `Field ${pIdx + 1}`);
                            return (
                              <div key={pIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: '4px' }}>
                                <span style={{ fontSize: '0.775rem', color: 'var(--text-muted)', flex: 1 }}>
                                  {pLabel}:
                                </span>
                                <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--on-surface)', flex: 1, textAlign: 'right' }}>
                                  {pf.field_value || '—'}
                                </span>
                              </div>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

export default DataReview;
