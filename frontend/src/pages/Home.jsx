import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { FileText, Mic, CheckCircle, ChevronRight, Loader2, WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { statsApi, recordsApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { useNetwork } from '../contexts/NetworkContext';

const CACHED_STATS_KEY = 'katahanda_cached_stats';
const CACHED_RECORDS_KEY = 'katahanda_cached_records';

const Home = () => {
  const { t } = useLanguage();
  const { isOnline, isSyncing, pendingCount, pendingRecords, syncPendingRecords } = useNetwork();
  
  const [stats, setStats] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHED_STATS_KEY);
      return cached ? JSON.parse(cached) : {
        total_voice_records: 0,
        total_forms_scanned: 0,
        pending_count: 0,
        synced_count: 0,
      };
    } catch {
      return {
        total_voice_records: 0,
        total_forms_scanned: 0,
        pending_count: 0,
        synced_count: 0,
      };
    }
  });

  const [records, setRecords] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHED_RECORDS_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    if (!isOnline) {
      // Offline mode: load from cache + local pending records
      try {
        const cachedStats = localStorage.getItem(CACHED_STATS_KEY);
        const parsedStats = cachedStats ? JSON.parse(cachedStats) : { total_voice_records: 0, total_forms_scanned: 0, synced_count: 0, pending_count: 0 };
        setStats({
          ...parsedStats,
          pending_count: pendingRecords.length,
          total_voice_records: (parsedStats.total_voice_records || 0) + pendingRecords.length,
        });

        const cachedRecs = localStorage.getItem(CACHED_RECORDS_KEY);
        const parsedRecs = cachedRecs ? JSON.parse(cachedRecs) : [];
        // Combine pending records at top with cached records
        const combined = [...pendingRecords, ...parsedRecs.filter(r => !pendingRecords.some(p => p.id === r.id))];
        setRecords(combined.slice(0, 5));
      } catch (e) {
        console.error('Error reading offline cache:', e);
      }
      setLoading(false);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [statsData, recordsData] = await Promise.all([
        statsApi.get(),
        recordsApi.getAll(),
      ]);

      const mergedStats = {
        ...statsData,
        pending_count: (statsData.pending_count || 0) + pendingRecords.length,
        total_voice_records: (statsData.total_voice_records || 0) + pendingRecords.length,
      };
      setStats(mergedStats);

      // Cache stats & records locally for offline access
      try {
        localStorage.setItem(CACHED_STATS_KEY, JSON.stringify(statsData));
        localStorage.setItem(CACHED_RECORDS_KEY, JSON.stringify(recordsData));
      } catch (e) {
        console.warn('Failed to cache stats/records in localStorage:', e);
      }

      // Prepend any local pending records
      const combined = [...pendingRecords, ...recordsData.filter(r => !pendingRecords.some(p => p.id === r.id))];
      setRecords(combined.slice(0, 5));
    } catch (err) {
      console.warn('Failed to fetch from backend, checking offline cache:', err);
      // Fallback to offline cache
      try {
        const cachedStats = localStorage.getItem(CACHED_STATS_KEY);
        if (cachedStats) setStats(JSON.parse(cachedStats));
        const cachedRecs = localStorage.getItem(CACHED_RECORDS_KEY);
        if (cachedRecs) setRecords(JSON.parse(cachedRecs).slice(0, 5));
      } catch {
        setError(t('home.error_backend'));
      }
    } finally {
      setLoading(false);
    }
  }, [isOnline, pendingRecords, t]);

  useEffect(() => {
    fetchData();

    const handleSynced = () => {
      fetchData();
    };

    window.addEventListener('katahanda:records-synced', handleSynced);
    return () => window.removeEventListener('katahanda:records-synced', handleSynced);
  }, [fetchData]);

  const formatTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const diff = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)} mins ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
    return date.toLocaleDateString();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.3 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}
    >
      {/* Offline info banner */}
      {!isOnline && (
        <div className="glass-panel" style={{
          padding: '0.65rem 1rem',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          background: 'rgba(245, 158, 11, 0.08)',
          display: 'flex', alignItems: 'center', gap: '0.6rem',
          color: 'var(--warning)', fontSize: '0.8rem',
          borderRadius: 'var(--radius-md)'
        }}>
          <WifiOff size={16} aria-hidden="true" />
          <span>{t('status.offline_banner')}</span>
        </div>
      )}

      {/* Error banner */}
      {error && isOnline && (
        <div className="glass-panel" style={{
          padding: '0.75rem 1rem',
          border: '1px solid var(--danger)',
          background: 'color-mix(in srgb, var(--error) 10%, transparent)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--danger)', fontSize: '0.875rem'
        }}>
          <WifiOff size={16} aria-hidden="true" />
          <span role="alert">{error}</span>
        </div>
      )}

      {/* Hero Section */}
      <div style={{
        position: 'relative',
        margin: '-1.25rem -1.25rem 0 -1.25rem', // Bleed into page-wrapper padding
        padding: '0 1.25rem 1rem 1.25rem',
        overflow: 'hidden',
        minHeight: '140px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        zIndex: 1
      }}>
        {/* Background Image */}
        <div style={{
          position: 'absolute',
          top: -20, right: 0, bottom: 0, left: '20%',
          backgroundImage: 'url(/hero-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          opacity: 0.85,
          zIndex: -2,
          borderBottomLeftRadius: '30%'
        }}></div>
        {/* Gradient Overlays for blending */}
        <div style={{
          position: 'absolute',
          top: 0, right: 0, bottom: 0, left: 0,
          background: 'linear-gradient(to right, var(--bg-color) 45%, transparent 100%), linear-gradient(to bottom, transparent 40%, var(--bg-color) 100%)',
          zIndex: -1
        }}></div>

        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--on-surface)', margin: 0, lineHeight: 1.2 }}>
          {t('home.greeting')}
        </h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', marginBottom: '0.75rem', fontWeight: 500 }}>
          {t('home.welcome')}
        </p>

        {/* Online / Offline Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '3px 10px',
            borderRadius: '999px',
            background: isOnline ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${isOnline ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
          }}>
            {isOnline ? (
              <>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10B981', boxShadow: '0 0 8px #10B981' }} />
                <Wifi size={13} color="var(--success)" strokeWidth={2.5} />
              </>
            ) : (
              <>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#F59E0B' }} />
                <WifiOff size={13} color="var(--warning)" strokeWidth={2.5} />
              </>
            )}
            <span style={{ 
              fontSize: '0.75rem', 
              color: isOnline ? 'var(--success)' : 'var(--warning)',
              fontWeight: 700,
              letterSpacing: '0.2px'
            }}>
              {isOnline ? t('status.online') : t('status.offline')}
            </span>
          </div>

          {isSyncing && (
            <span style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '4px', 
              fontSize: '0.72rem', 
              color: 'var(--info)',
              fontWeight: 600
            }}>
              <Loader2 size={12} className="animate-spin" /> {t('status.syncing')}
            </span>
          )}

          {isOnline && pendingCount > 0 && !isSyncing && (
            <button
              onClick={() => syncPendingRecords()}
              style={{
                background: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: 'var(--primary)',
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <RefreshCw size={10} /> Sync {pendingCount} Pending
            </button>
          )}
        </div>
      </div>

      {/* Overview Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        {/* Voice Records Card */}
        <div style={{ 
          background: 'var(--bg-glass)',
          borderRadius: 'var(--radius-lg)', 
          padding: '1.25rem',
          position: 'relative',
          overflow: 'hidden',
          border: '1px solid rgba(16, 185, 129, 0.2)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {/* Decorative wave graphic */}
          <div style={{ position: 'absolute', bottom: -10, right: -10, opacity: 0.1, color: '#10B981' }}>
            <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20M17 5v14M22 10v4M7 5v14M2 10v4"/>
            </svg>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
            <div style={{ 
              width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669'
            }}>
              <Mic size={20} />
            </div>
            {loading ? <Loader2 size={14} className="animate-spin text-muted" /> : (
              <span style={{ 
                background: 'rgba(16, 185, 129, 0.15)', color: '#059669', 
                padding: '0.2rem 0.5rem', borderRadius: 'var(--radius-pill)', 
                fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.5px'
              }}>
                +{stats.synced_count} {t('home.synced')}
              </span>
            )}
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--on-surface)', marginBottom: '0', lineHeight: 1 }}>
              {loading ? '—' : stats.total_voice_records}
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, margin: 0 }}>{t('home.voice_records')}</p>
              <ChevronRight size={16} color="#059669" />
            </div>
          </div>
        </div>

        {/* Forms Scanned Card */}
        <div style={{ 
          background: 'var(--bg-glass)',
          borderRadius: 'var(--radius-lg)', 
          padding: '1.25rem',
          position: 'relative',
          overflow: 'hidden',
          border: '1px solid rgba(245, 158, 11, 0.2)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {/* Decorative graphic */}
          <div style={{ position: 'absolute', bottom: -10, right: -10, opacity: 0.1, color: '#D97706' }}>
            <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
            </svg>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
            <div style={{ 
              width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706'
            }}>
              <FileText size={20} />
            </div>
            {loading ? <Loader2 size={14} className="animate-spin text-muted" /> : (
              <span style={{ 
                background: 'rgba(245, 158, 11, 0.15)', color: '#D97706', 
                padding: '0.2rem 0.5rem', borderRadius: 'var(--radius-pill)', 
                fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.5px'
              }}>
                {stats.pending_count} {t('home.pending')}
              </span>
            )}
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--on-surface)', marginBottom: '0', lineHeight: 1 }}>
              {loading ? '—' : stats.total_forms_scanned}
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, margin: 0 }}>{t('home.forms_scanned')}</p>
              <ChevronRight size={16} color="#D97706" />
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Button */}
      <Link to="/scan" style={{ textDecoration: 'none' }}>
        <div style={{
          padding: '1.25rem',
          background: 'linear-gradient(90deg, #1D4ED8 0%, #3B82F6 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderRadius: 'var(--radius-lg)', 
          boxShadow: '0 8px 16px rgba(2, 136, 209, 0.25)',
          position: 'relative', overflow: 'hidden'
        }}>
          {/* Faint wave in background */}
          <div style={{ position: 'absolute', right: '4rem', opacity: 0.15, color: '#fff' }}>
            <svg width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20M17 5v14M22 10v4M7 5v14M2 10v4"/>
            </svg>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', zIndex: 1 }}>
            <div style={{
              width: '3.5rem', height: '3.5rem', borderRadius: '50%', background: 'rgba(255,255,255,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
              backdropFilter: 'blur(5px)'
            }}>
              <Mic size={28} />
            </div>
            <div>
              <h4 style={{ fontSize: '1.1rem', marginBottom: '0.25rem', color: '#fff', fontWeight: 700 }}>{t('home.start_survey')}</h4>
              <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.8)', margin: 0 }}>{t('home.scan_or_voice')}</p>
            </div>
          </div>
          <div style={{
            width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#1D4ED8', zIndex: 1, flexShrink: 0
          }}>
            <ChevronRight size={20} strokeWidth={3} />
          </div>
        </div>
      </Link>

      {/* Recent Activity */}
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ background: 'var(--bg-glass)', padding: '0.4rem', borderRadius: 'var(--radius-sm)', border: 'var(--glass-border)' }}>
              <FileText size={16} color="var(--primary)" />
            </div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--on-surface)' }}>{t('home.recent_entries')}</h3>
          </div>
          <Link to="/review" style={{ fontSize: '0.8rem', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '2px' }}>
            {t('home.view_all')} <ChevronRight size={14} />
          </Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {loading ? (
            <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto' }} />
            </div>
          ) : records.length === 0 ? (
            <div className="glass-panel" style={{ 
              padding: '2.5rem 1.5rem', 
              textAlign: 'center', 
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
              background: 'var(--bg-glass)'
            }}>
              <div style={{ position: 'relative' }}>
                <FileText size={64} color="var(--primary)" strokeWidth={1.5} />
                <div style={{ position: 'absolute', bottom: -5, right: -10, background: 'var(--surface)', borderRadius: '50%', padding: '4px' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                  </svg>
                </div>
              </div>
              <div>
                <h4 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--on-surface)', marginBottom: '0.25rem' }}>No records yet!</h4>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Start a new survey to begin collecting data.</p>
              </div>
              <Link to="/scan" className="btn-primary" style={{ textDecoration: 'none', padding: '0.75rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', borderRadius: 'var(--radius-pill)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                Start Survey
              </Link>
            </div>
          ) : (
            records.map((item, i) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                className="glass-panel"
                style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{
                    width: '2.5rem', height: '2.5rem', borderRadius: '50%',
                    background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    <FileText size={16} color="var(--primary)" />
                  </div>
                  <div>
                    <h5 style={{ fontSize: '0.95rem', marginBottom: '0.2rem', fontWeight: 600 }}>{item.name}</h5>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {item.region} • {formatTime(item.created_at)}
                    </span>
                  </div>
                </div>
                {item.status === 'synced'
                  ? <CheckCircle size={20} color="var(--success)" aria-label="Synced" />
                  : <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--warning)', display: 'inline-block' }} aria-hidden="true" />
                      <span className="status-badge status-pending" style={{ fontSize: '0.7rem' }}>Pending</span>
                    </span>
                }
              </motion.div>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default Home;
