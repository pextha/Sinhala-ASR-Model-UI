import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Camera, Mic, FileText, Settings } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const BottomNavigation = () => {
  const { t } = useLanguage();

  return (
    <div style={{
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'flex-end',
      paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
      paddingLeft: '0.85rem',
      paddingRight: '0.85rem',
      pointerEvents: 'none',
      zIndex: 50,
    }}>
      <nav style={{
        pointerEvents: 'auto',
        position: 'relative',
        width: '100%',
        maxWidth: '440px',
        height: '4.15rem',
        background: 'var(--bg-surface)',
        borderRadius: '2.25rem',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.08), 0 2px 8px rgba(0, 0, 0, 0.04)',
        border: 'var(--glass-border)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 68px 1fr 1fr',
        alignItems: 'center',
        padding: '0 0.25rem',
      }}>
        {/* Left Item 1: Dashboard */}
        <NavItem to="/" icon={Home} label={t('nav.dashboard')} />

        {/* Left Item 2: Scan */}
        <NavItem to="/scan" icon={Camera} label={t('nav.scan')} />

        {/* Center Slot for FAB */}
        <div style={{ width: '68px', height: '100%' }} />

        {/* Right Item 3: Records */}
        <NavItem to="/review" icon={FileText} label={t('nav.review')} />

        {/* Right Item 4: Settings */}
        <NavItem to="/settings" icon={Settings} label={t('nav.settings')} />

        {/* Centered Floating Action Button for Voice */}
        <NavLink 
          to="/voice" 
          style={({ isActive }) => ({
            pointerEvents: 'auto',
            position: 'absolute',
            top: '-18px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '3.75rem',
            height: '3.75rem',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            zIndex: 60,
            textDecoration: 'none',
            boxShadow: '0 0 0 6px var(--background), 0 8px 24px rgba(29, 78, 216, 0.45)',
            transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          })}
          title={t('nav.voice')}
        >
          {({ isActive }) => (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: isActive ? 'scale(1.08)' : 'scale(1)',
              transition: 'transform 0.2s ease',
            }}>
              <Mic size={26} strokeWidth={2.2} />
            </div>
          )}
        </NavLink>
      </nav>
    </div>
  );
};

const NavItem = ({ to, icon: Icon, label }) => {
  return (
    <NavLink 
      to={to} 
      style={{ 
        textDecoration: 'none', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center',
        padding: '3px 0',
        width: '100%',
        height: '100%',
      }}
    >
      {({ isActive }) => (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
          transition: 'all 0.2s ease',
          width: '100%',
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '36px',
            height: '24px',
            borderRadius: '12px',
            background: isActive ? 'color-mix(in srgb, var(--primary) 12%, transparent)' : 'transparent',
            transition: 'all 0.2s ease',
          }}>
            <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} />
          </div>
          <span style={{ 
            fontSize: '0.67rem', 
            fontWeight: isActive ? 700 : 500,
            color: isActive ? 'var(--primary)' : 'var(--text-muted)',
            whiteSpace: 'nowrap',
            letterSpacing: '-0.2px',
            lineHeight: 1.1,
            transition: 'color 0.2s ease',
          }}>
            {label}
          </span>
          <div style={{
            height: '2.5px',
            width: '12px',
            background: isActive ? 'var(--primary)' : 'transparent',
            borderRadius: '2px',
            opacity: isActive ? 1 : 0,
            transform: isActive ? 'scaleX(1)' : 'scaleX(0)',
            transition: 'all 0.2s ease',
          }} />
        </div>
      )}
    </NavLink>
  );
};

export default BottomNavigation;
