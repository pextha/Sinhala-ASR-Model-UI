import React from 'react';
import { Bell, Wifi, WifiOff, Sun, Moon, ChevronLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';

const Header = () => {
  const [isOnline, setIsOnline] = React.useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { language, toggleLanguage, t } = useLanguage();
  
  // Dynamic title based on route
  const getTitle = () => {
    switch (location.pathname) {
      case '/': return t('nav.dashboard');
      case '/scan': return t('nav.scan');
      case '/voice': return t('nav.voice');
      case '/review': return t('nav.review');
      case '/settings': return t('nav.settings');
      default: return t('header.default');
    }
  };

  const showBackButton = location.pathname !== '/';

  const [showNotifications, setShowNotifications] = React.useState(false);
  
  // Mock notifications
  const notifications = [
    { id: 1, title: language === 'si' ? 'ක්ලවුඩ් සමමුහුර්තකරණය සාර්ථකයි' : 'Cloud Sync Complete', text: language === 'si' ? 'වාර්තා 5ක් සාර්ථකව උඩුගත කරන ලදී.' : '5 records were successfully uploaded.', time: language === 'si' ? 'දැන්' : 'Just now', unread: true },
    { id: 2, title: language === 'si' ? 'නව ආකෘතියක් ඇත' : 'New Model Available', text: language === 'si' ? 'Sinhala ASR v2 භාවිතා කිරීමට සූදානම්.' : 'Sinhala ASR v2 is ready to use.', time: language === 'si' ? 'පැය 2කට පෙර' : '2 hours ago', unread: true },
    { id: 3, title: language === 'si' ? 'කටහඬ වෙත සාදරයෙන් පිළිගනිමු' : 'Welcome to Katahanda', text: language === 'si' ? 'ඔබගේ පළමු සමීක්ෂණය අදම අරඹන්න.' : 'Start your first voice survey today.', time: language === 'si' ? 'දින 1කට පෙර' : '1 day ago', unread: false }
  ];

  return (
    <header style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '1.25rem 1.5rem',
      background: 'transparent',
      position: 'relative',
      zIndex: 50 // increased z-index for dropdown
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* Dashboard & Smart Scan Brand Lockup */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>

            <div style={{ display: 'flex', alignItems: 'center' }}>
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="waveGradient" x1="20" y1="4" x2="20" y2="36" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="var(--primary)" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
                <path d="M6 18V22M13 10V30M20 4V36M27 10V30M34 18V22" stroke="url(#waveGradient)" strokeWidth="4.5" strokeLinecap="round" />
              </svg>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: '1.05' }}>
              <h1 style={{ fontSize: '1.25rem', margin: '0 0 2px 0', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.2px' }}>කටහඬ</h1>
              <h2 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.3px' }}>Katahanda</h2>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '3px', letterSpacing: '0.1px' }}>Speak it. Scan it. Done.</span>
            </div>
          </div>
      </div>
      
      <div style={{ display: 'flex', gap: '10px' }}>
        <button 
          className="btn-icon-only glass-panel" 
          onClick={toggleLanguage}
          style={{ width: '2.5rem', height: '2.5rem', fontSize: '0.8rem', fontWeight: 'bold' }}
        >
          {language === 'en' ? 'EN' : 'සිං'}
        </button>

        <button 
          className="btn-icon-only glass-panel" 
          onClick={toggleTheme}
          style={{ width: '2.5rem', height: '2.5rem' }}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div style={{ position: 'relative' }}>
          <button 
            className="btn-icon-only glass-panel" 
            style={{ width: '2.5rem', height: '2.5rem', position: 'relative', background: showNotifications ? '#EFF6FF' : 'var(--glass-bg)', color: showNotifications ? 'var(--info)' : 'inherit' }}
            onClick={() => setShowNotifications(!showNotifications)}
          >
            <Bell size={20} />
            {/* Notification Badge */}
            <span style={{
              position: 'absolute',
              top: '8px',
              right: '8px',
              width: '8px',
              height: '8px',
              backgroundColor: 'var(--danger)',
              borderRadius: '50%',
              boxShadow: '0 0 10px var(--danger)'
            }}></span>
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <div style={{
              position: 'absolute',
              top: '3.5rem',
              right: 0,
              width: '300px',
              background: 'var(--bg-glass)',
              backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)',
              border: 'var(--glass-border)',
              borderRadius: '1.25rem',
              boxShadow: 'var(--shadow-md)',
              overflow: 'hidden',
              zIndex: 100
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid rgba(128,128,128,0.1)' }}>
                <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--on-surface)' }}>{language === 'si' ? 'දැනුම්දීම්' : 'Notifications'}</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--info)', fontWeight: 600, cursor: 'pointer' }}>{language === 'si' ? 'සියල්ල කියවූ ලෙස සලකුණු කරන්න' : 'Mark all read'}</span>
              </div>
              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {notifications.map((notif, i) => (
                  <div key={notif.id} style={{
                    padding: '1rem',
                    borderBottom: i === notifications.length - 1 ? 'none' : '1px solid rgba(128,128,128,0.08)',
                    background: notif.unread ? 'color-mix(in srgb, var(--info) 6%, transparent)' : 'transparent',
                    display: 'flex',
                    gap: '0.75rem'
                  }}>
                    <div style={{
                      width: '8px', height: '8px', borderRadius: '50%', background: notif.unread ? 'var(--info)' : 'transparent',
                      marginTop: '6px', flexShrink: 0
                    }} />
                    <div>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '0.85rem', fontWeight: 600, color: 'var(--on-surface)' }}>{notif.title}</h4>
                      <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>{notif.text}</p>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 500 }}>{notif.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
