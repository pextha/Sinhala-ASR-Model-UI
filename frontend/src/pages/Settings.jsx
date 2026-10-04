import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Settings as SettingsIcon, Globe, Moon, Cloud, HardDrive, Shield, Trash2, Info, ChevronRight } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';

const Settings = () => {
  const { t, language, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [clearing, setClearing] = useState(false);

  const handleClearData = () => {
    setClearing(true);
    setTimeout(() => {
      setClearing(false);
      // In a real app, clear local DB / IndexedDB here
    }, 1500);
  };

  const Section = ({ title, children }) => (
    <div style={{ marginBottom: '2rem' }}>
      <h3 style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.75rem', paddingLeft: '0.5rem' }}>
        {title}
      </h3>
      <div style={{
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
        border: 'var(--glass-border)',
        borderRadius: '1.25rem',
        boxShadow: 'var(--shadow-md)',
        overflow: 'hidden'
      }}>
        {children}
      </div>
    </div>
  );

  const SettingRow = ({ icon: Icon, title, subtitle, action, isDanger, isLast }) => (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '1.25rem',
      borderBottom: isLast ? 'none' : '1px solid rgba(128,128,128,0.1)',
      cursor: typeof action === 'function' ? 'pointer' : 'default'
    }} onClick={typeof action === 'function' ? action : undefined}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div style={{
          width: '2.5rem', height: '2.5rem', borderRadius: '50%',
          background: isDanger ? 'rgba(239, 68, 68, 0.1)' : 'color-mix(in srgb, var(--info) 12%, transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: isDanger ? 'var(--error)' : 'var(--info)'
        }}>
          <Icon size={20} />
        </div>
        <div>
          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: isDanger ? 'var(--error)' : 'var(--on-surface)' }}>{title}</h4>
          {subtitle && <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{subtitle}</p>}
        </div>
      </div>
      <div>
        {typeof action !== 'function' && action}
      </div>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', paddingBottom: '4rem', overflowY: 'auto' }}
      className="hide-scrollbar"
    >
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0 0.5rem', marginBottom: '2rem' }}>
        <div style={{
          width: '3.5rem', height: '3.5rem', borderRadius: '1rem',
          background: 'color-mix(in srgb, var(--info) 12%, transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--info)',
          boxShadow: 'var(--shadow-sm)', flexShrink: 0
        }}>
          <SettingsIcon size={32} strokeWidth={2.5} />
        </div>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--on-surface)', margin: '0 0 0.25rem 0' }}>
            {t('nav.settings') || 'Settings'}
          </h2>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
            Manage your preferences and application data.
          </p>
        </div>
      </div>

      <Section title={t('settings.preferences')}>
        <SettingRow
          icon={Globe}
          title={t('settings.lang')}
          subtitle={t('settings.lang_desc')}
          action={
            <div style={{ display: 'flex', background: 'color-mix(in srgb, var(--text-muted) 12%, transparent)', borderRadius: '2rem', padding: '4px' }}>
              <button 
                onClick={language !== 'en' ? toggleLanguage : undefined}
                style={{ padding: '0.4rem 1rem', borderRadius: '2rem', fontSize: '0.8rem', fontWeight: 600, border: 'none', background: language === 'en' ? 'var(--bg-surface)' : 'transparent', color: language === 'en' ? 'var(--primary)' : 'var(--text-muted)', boxShadow: language === 'en' ? 'var(--shadow-sm)' : 'none' }}>
                EN
              </button>
              <button 
                onClick={language !== 'si' ? toggleLanguage : undefined}
                style={{ padding: '0.4rem 1rem', borderRadius: '2rem', fontSize: '0.8rem', fontWeight: 600, border: 'none', background: language === 'si' ? 'var(--bg-surface)' : 'transparent', color: language === 'si' ? 'var(--primary)' : 'var(--text-muted)', boxShadow: language === 'si' ? 'var(--shadow-sm)' : 'none' }}>
                සිං
              </button>
            </div>
          }
        />
        <SettingRow
          icon={Moon}
          title={t('settings.theme')}
          subtitle={t('settings.theme_desc')}
          action={
            <button onClick={toggleTheme} style={{ padding: '0.5rem 1rem', borderRadius: '2rem', background: 'color-mix(in srgb, var(--primary) 12%, transparent)', color: 'var(--primary)', border: '1px solid color-mix(in srgb, var(--primary) 30%, transparent)', fontSize: '0.8rem', fontWeight: 600 }}>
              {theme === 'dark' ? t('settings.light') : t('settings.dark')}
            </button>
          }
          isLast
        />
      </Section>

      <Section title={t('settings.data')}>
        <SettingRow
          icon={Cloud}
          title={t('settings.cloud')}
          subtitle={t('settings.cloud_desc')}
          action={
            <div 
              onClick={() => setSyncEnabled(!syncEnabled)}
              style={{ width: '44px', height: '24px', background: syncEnabled ? 'var(--info)' : 'var(--text-muted)', borderRadius: '12px', position: 'relative', cursor: 'pointer', transition: '0.3s' }}>
              <div style={{ position: 'absolute', top: '2px', left: syncEnabled ? '22px' : '2px', width: '20px', height: '20px', background: '#fff', borderRadius: '50%', transition: '0.3s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
            </div>
          }
        />
        <SettingRow
          icon={HardDrive}
          title={t('settings.local')}
          subtitle="Currently using 2.4 MB"
          action={<ChevronRight size={20} color="var(--text-muted)" />}
        />
        <SettingRow
          icon={Trash2}
          title={t('settings.clear')}
          subtitle={t('settings.clear_desc')}
          isDanger
          action={
            <button 
              onClick={handleClearData} 
              disabled={clearing}
              style={{ padding: '0.5rem 1rem', borderRadius: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--error)', border: '1px solid rgba(239, 68, 68, 0.2)', fontSize: '0.8rem', fontWeight: 600 }}>
              {clearing ? t('settings.clearing') : t('settings.clear_btn')}
            </button>
          }
          isLast
        />
      </Section>

      <Section title={t('settings.sys')}>
        <SettingRow
          icon={Shield}
          title={t('settings.privacy')}
          action={<ChevronRight size={20} color="var(--text-muted)" />}
        />
        <SettingRow
          icon={Info}
          title={t('settings.about')}
          subtitle="Version 2.0.1 (Build 4452)"
          action={<ChevronRight size={20} color="var(--text-muted)" />}
          isLast
        />
      </Section>
      
      <div style={{ textAlign: 'center', marginTop: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
        Katahanda Government Service Portal<br />
        Developed by AI
      </div>

    </motion.div>
  );
};

export default Settings;
