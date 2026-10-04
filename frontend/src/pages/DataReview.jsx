import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Save, AlertCircle, Loader2, Database, Trash2, FileText, Mic, AudioLines } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { recordsApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';

const DataReview = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  
  const [rawText, setRawText] = useState('');
  const [formalizedData, setFormalizedData] = useState(null);
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  
  useEffect(() => {
    const storedVoice = sessionStorage.getItem('voiceResult');
    const storedScan = sessionStorage.getItem('scanResult');
    
    if (storedVoice) {
      const parsed = JSON.parse(storedVoice);
      setRawText(parsed.transcription || '');
      setFormalizedData(parsed.translation_json || null);
    } else if (storedScan) {
      const parsed = JSON.parse(storedScan);
      setRawText(parsed.raw_text || '');
      setFormalizedData(null);
    } else {
      // Fetch saved records
      setLoadingRecords(true);
      recordsApi.getAll()
        .then(data => setRecords(data || []))
        .catch(err => console.error(err))
        .finally(() => setLoadingRecords(false));
    }
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    
    try {
      const payload = {
        name: formalizedData?.Name || 'Unknown Entity',
        region: formalizedData?.["DS Division"] || formalizedData?.District || 'Unspecified',
        address: formalizedData?.Address || '',
        id_number: formalizedData?.["ID Number"] || formalizedData?.NIC || '',
        contact: formalizedData?.["Phone Number"] || formalizedData?.["Contact Number"] || '',
        raw_text: rawText,
        source: sessionStorage.getItem('voiceResult') ? 'voice' : 'scan'
      };
      
      await recordsApi.create(payload);
      
      setSuccess(true);
      sessionStorage.removeItem('voiceResult');
      sessionStorage.removeItem('scanResult');
      
      setTimeout(() => {
        navigate('/');
      }, 1500);
      
    } catch (err) {
      setError(t('home.error_backend'));
      setSaving(false);
    }
  };

  const handleClear = () => {
    sessionStorage.removeItem('voiceResult');
    sessionStorage.removeItem('scanResult');
    setRawText('');
    setFormalizedData(null);
  };

  const isReviewing = !!rawText || !!formalizedData;

  // ----------------------------------------------------------------------
  // Saved Records View (Empty State & List)
  // ----------------------------------------------------------------------
  if (!isReviewing) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        style={{ display: 'flex', flexDirection: 'column', height: '100%', paddingBottom: '2rem' }}
      >
        {/* Page Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0 0.5rem', marginBottom: '1.5rem' }}>
          <div style={{
            width: '3.5rem', height: '3.5rem', borderRadius: '1rem',
            background: 'color-mix(in srgb, var(--primary) 12%, transparent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)',
            boxShadow: 'var(--shadow-sm)', flexShrink: 0
          }}>
            <FileText size={32} strokeWidth={2.5} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--on-surface)', margin: '0 0 0.25rem 0' }}>
              {t('nav.review')}
            </h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              View and manage your previously saved voice-to-text records.
            </p>
          </div>
        </div>

        {/* Empty State Card */}
        {loadingRecords ? (
          <div className="glass-panel" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <Loader2 size={40} className="animate-spin" color="var(--primary)" />
          </div>
        ) : records.length === 0 ? (
          <div style={{
            flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: 'var(--bg-glass)', backdropFilter: 'blur(20px)',
            border: 'var(--glass-border)', borderRadius: '1.5rem',
            boxShadow: 'var(--shadow-md)', padding: '2rem', textAlign: 'center'
          }}>
            {/* Custom Illustration */}
            <div style={{ position: 'relative', width: '160px', height: '160px', marginBottom: '1.5rem', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <div style={{ position: 'absolute', width: '120px', height: '120px', borderRadius: '50%', background: 'color-mix(in srgb, var(--primary) 12%, transparent)' }}></div>
              <div style={{ position: 'relative', zIndex: 2, top: '-10px', color: 'var(--primary)' }}>
                <svg width="90" height="90" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22 19C22 20.1046 21.1046 21 20 21H4C2.89543 21 2 20.1046 2 19V6C2 4.89543 2.89543 4 4 4H9.5L12 7H20C21.1046 7 22 7.89543 22 9V19Z" fill="currentColor"/>
                  <path d="M12 9H18V10.5H12V9ZM12 12.5H18V14H12V12.5ZM12 16H15.5V17.5H12V16Z" fill="var(--bg-surface)" opacity="0.8"/>
                </svg>
              </div>
              <div style={{ 
                position: 'absolute', bottom: '15px', right: '15px', zIndex: 3,
                width: '50px', height: '50px', borderRadius: '50%', background: 'var(--primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'var(--shadow-glow)', border: '4px solid var(--bg-surface)'
              }}>
                <AudioLines size={24} color="var(--on-primary)" strokeWidth={2.5} />
              </div>
              {/* Sparkles */}
              <div style={{ position: 'absolute', top: '20px', right: '30px', color: 'var(--primary)' }}>✦</div>
              <div style={{ position: 'absolute', left: '20px', top: '50px', color: 'var(--primary)', opacity: 0.6 }}>✦</div>
            </div>

            <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--on-surface)', margin: '0 0 0.5rem 0' }}>
              {t('home.no_records_title')}
            </h3>
            <p style={{ margin: '0 0 2rem 0', fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '240px' }}>
              Your converted files will appear here after you save them.
            </p>

            <button 
              onClick={() => navigate('/voice')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                padding: '0.75rem 2rem', background: 'var(--bg-surface)',
                border: '1.5px solid var(--primary)', borderRadius: '2rem',
                color: 'var(--primary)', fontWeight: 600, fontSize: '0.9rem',
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              <Mic size={18} strokeWidth={2.5} /> Start a New Scan
            </button>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {records.map(r => (
              <div key={r.id} className="glass-panel" style={{ padding: '1rem' }}>
                <h4 style={{ margin: '0 0 0.25rem 0', color: 'var(--primary)' }}>{r.name || 'Unknown Entity'}</h4>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.created_at}</p>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    );
  }

  // ----------------------------------------------------------------------
  // Data Review View (Before Saving)
  // ----------------------------------------------------------------------
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', height: '100%', paddingBottom: '1rem' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Database size={20} color="var(--primary)" /> {t('review.title')}
        </h3>
        {(rawText || formalizedData) && (
          <button onClick={handleClear} style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', background: 'none', border: 'none' }}>
            <Trash2 size={16} /> Clear
          </button>
        )}
      </div>

      {error && (
        <div className="glass-panel" style={{ padding: '0.75rem', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}
      
      {success && (
        <div className="glass-panel" style={{ padding: '0.75rem', border: '1px solid var(--success)', color: 'var(--success)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Database size={16} /> Saved securely to local database.
        </div>
      )}

      {/* Raw vs Formalized Visual */}
      <div className="glass-panel" style={{ padding: '1.5rem', textAlign: 'center', flex: 1, overflowY: 'auto' }}>
        <h4 style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem' }}>{t('review.raw')}</h4>
        <p style={{ fontStyle: 'italic', marginBottom: '1.5rem', fontFamily: 'var(--font-heading)', color: 'var(--text-main)' }}>
          "{rawText || t('review.no_raw')}"
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.5rem' }}>
          <div style={{ width: '2px', height: '30px', background: 'linear-gradient(to bottom, var(--text-muted), var(--primary))' }} />
        </div>
        <h4 style={{ color: 'var(--primary)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem' }}>{t('review.formalized')}</h4>
        
        {formalizedData ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.75rem', textAlign: 'left' }}>
            {Object.entries(formalizedData).map(([key, value]) => (
              <div key={key} style={{ background: 'var(--bg-glass)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', border: 'var(--glass-border)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{key}</div>
                <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>{value?.toString() || '—'}</div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{t('review.no_formalized')}</p>
        )}
      </div>

      <div style={{ marginTop: 'auto' }}>
        <button 
          className="btn-primary" 
          style={{ width: '100%', padding: '1rem', borderRadius: '2rem' }} 
          onClick={handleSave}
          disabled={saving || (!rawText && !formalizedData) || success}
        >
          {saving ? <><Loader2 size={20} className="animate-spin" /> {t('review.saving')}</> : <><Save size={20} /> {t('review.save')}</>}
        </button>
      </div>
    </motion.div>
  );
};

export default DataReview;
