import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Camera, Mic, FileText, Settings } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLanguage } from '../contexts/LanguageContext';

const BottomNavigation = () => {
  const { t } = useLanguage();

  return (
    <>
      <nav style={{
        position: 'absolute',
        bottom: '1rem',
        left: '1.25rem',
        right: '1.25rem',
        height: '4.5rem',
        background: 'var(--bg-surface)',
        borderRadius: '2.5rem',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.06)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0 0.5rem',
        zIndex: 50,
      }}>
        <div style={{ display: 'flex', width: '40%', justifyContent: 'space-around', paddingLeft: '0.5rem' }}>
          <NavItem to="/" icon={Home} label={t('nav.dashboard')} />
          <NavItem to="/scan" icon={Camera} label={t('nav.scan')} />
        </div>
        
        {/* Empty space for FAB */}
        <div style={{ width: '20%' }}></div>
        
        <div style={{ display: 'flex', width: '40%', justifyContent: 'space-around', paddingRight: '0.5rem' }}>
          <NavItem to="/review" icon={FileText} label={t('nav.review')} />
          <NavItem to="/settings" icon={Settings} label={t('nav.settings')} />
        </div>
      </nav>
      
      {/* Centered Floating Action Button for Voice */}
      <NavLink 
        to="/voice" 
        style={({ isActive }) => ({
          position: 'absolute',
          bottom: '1.8rem',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '4.5rem',
          height: '4.5rem',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          zIndex: 60,
          textDecoration: 'none',
          /* The white halo ring around the FAB */
          boxShadow: '0 0 0 8px var(--bg-color), 0 10px 25px rgba(29, 78, 216, 0.4)',
        })}
      >
        <Mic size={32} strokeWidth={2} />
      </NavLink>
    </>
  );
};

const NavItem = ({ to, icon: Icon, label }) => {
  return (
    <NavLink 
      to={to} 
      style={{ textDecoration: 'none' }}
    >
      {({ isActive }) => (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '4px',
          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
          transition: 'color 0.3s ease',
          minWidth: '3.5rem',
          paddingTop: '6px'
        }}>
          <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
          <span style={{ 
            fontSize: '0.65rem', 
            fontWeight: isActive ? 600 : 500,
            color: isActive ? 'var(--primary)' : 'var(--text-muted)'
          }}>
            {label}
          </span>
          <div style={{
            height: '3px',
            width: '100%',
            background: isActive ? 'var(--primary)' : 'transparent',
            borderRadius: '2px',
            marginTop: '2px',
            opacity: isActive ? 1 : 0,
            transform: isActive ? 'scaleX(1)' : 'scaleX(0)',
            transition: 'all 0.3s ease'
          }}></div>
        </div>
      )}
    </NavLink>
  );
};

export default BottomNavigation;
