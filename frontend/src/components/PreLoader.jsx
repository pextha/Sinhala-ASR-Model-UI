import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

const PreLoader = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('ආයුබෝවන්! පද්ධතිය සක්‍රීය වෙමින් පවතී...');
  const [subStatus, setSubStatus] = useState('Welcome! Initializing Katahanda AI Engine');

  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const startTime = Date.now();
    const duration = 2200; // 2.2 seconds for smooth presentation

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const currentProgress = Math.min(Math.round((elapsed / duration) * 100), 100);
      setProgress(currentProgress);

      if (currentProgress < 35) {
        setStatusText('ආයුබෝවන්! පද්ධතිය සක්‍රීය වෙමින් පවතී...');
        setSubStatus('Welcome! Connecting Speech & Vision Pipeline');
      } else if (currentProgress < 75) {
        setStatusText('Edge ASR සහ Multimodal Models සූදානම්...');
        setSubStatus('Loading Offline & Cloud Sync Services');
      } else {
        setStatusText('සාදරයෙන් පිළිගනිමු! (Ready)');
        setSubStatus('Katahanda Assistant is Ready');
      }

      if (elapsed >= duration) {
        clearInterval(interval);
        setTimeout(() => {
          if (onCompleteRef.current) onCompleteRef.current();
        }, 200);
      }
    }, 30);

    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      className="preloader-overlay"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'radial-gradient(circle at 50% 35%, #0F1D38 0%, #0B1329 55%, #050811 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#F8FAFC',
        padding: '2rem 1.5rem',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      {/* Background ambient glowing orbs */}
      <div
        style={{
          position: 'absolute',
          width: '380px',
          height: '380px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(56, 189, 248, 0.16) 0%, rgba(2, 132, 199, 0.04) 55%, transparent 70%)',
          filter: 'blur(50px)',
          top: '35%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          maxWidth: '380px',
          width: '100%',
          textAlign: 'center',
        }}
      >
        {/* Welcome / Ayubowan Greetings Header */}
        <motion.div
          initial={{ y: -6, opacity: 1 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          style={{ marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 14px',
              borderRadius: '999px',
              background: 'rgba(56, 189, 248, 0.1)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              marginBottom: '0.75rem',
            }}
          >
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#38BDF8', boxShadow: '0 0 8px #38BDF8' }} />
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#38BDF8', letterSpacing: '1px', textTransform: 'uppercase' }}>
              Sri Lanka GovTech AI
            </span>
          </div>

          <h1
            style={{
              fontSize: '2.4rem',
              fontWeight: 800,
              margin: '0 0 4px 0',
              background: 'linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 45%, #38BDF8 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '-0.3px',
              lineHeight: 1.15,
            }}
          >
            ආයුබෝවන්
          </h1>
          <h2
            style={{
              fontSize: '1.15rem',
              fontWeight: 700,
              margin: 0,
              color: '#94A3B8',
              letterSpacing: '3px',
              textTransform: 'uppercase',
            }}
          >
            WELCOME
          </h2>
        </motion.div>

        {/* Animated Katahanda Soundwave Logo Card */}
        <motion.div
          initial={{ scale: 0.94, opacity: 1 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          style={{
            position: 'relative',
            width: '96px',
            height: '96px',
            borderRadius: '28px',
            background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.9) 0%, rgba(15, 23, 42, 0.96) 100%)',
            border: '1px solid rgba(56, 189, 248, 0.32)',
            boxShadow: '0 16px 40px -10px rgba(2, 132, 199, 0.4), 0 0 25px 0 rgba(56, 189, 248, 0.18)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.25rem',
          }}
        >
          {/* Animated 5 Soundwave bars */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5.5px', height: '52px' }}>
            {[
              { minH: 10, maxH: 24, delay: 0 },
              { minH: 18, maxH: 40, delay: 0.15 },
              { minH: 26, maxH: 52, delay: 0.3 },
              { minH: 18, maxH: 40, delay: 0.45 },
              { minH: 10, maxH: 24, delay: 0.6 },
            ].map((bar, i) => (
              <motion.div
                key={i}
                animate={{
                  height: [bar.minH, bar.maxH, bar.minH],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 0.95,
                  ease: 'easeInOut',
                  delay: bar.delay,
                }}
                style={{
                  width: '6px',
                  borderRadius: '999px',
                  background: 'linear-gradient(180deg, #38BDF8 0%, #0284C7 60%, #06B6D4 100%)',
                  boxShadow: '0 0 10px rgba(56, 189, 248, 0.75)',
                }}
              />
            ))}
          </div>
        </motion.div>

        {/* Brand Name & Tagline */}
        <motion.div
          initial={{ y: 0, opacity: 1 }}
          animate={{ y: 0, opacity: 1 }}
          style={{ marginBottom: '1.75rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: '#38BDF8' }}>කටහඬ</span>
            <span style={{ color: '#475569', fontSize: '1rem' }}>&bull;</span>
            <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#F8FAFC', letterSpacing: '0.5px' }}>KATAHANDA</span>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#94A3B8', fontWeight: 500 }}>
            Speak it. Scan it. Done.
          </p>
        </motion.div>

        {/* Glowing Progress Bar */}
        <div style={{ width: '100%', marginBottom: '1rem' }}>
          <div
            style={{
              width: '100%',
              height: '5px',
              background: 'rgba(30, 41, 59, 0.85)',
              borderRadius: '999px',
              overflow: 'hidden',
              position: 'relative',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.5)',
            }}
          >
            <motion.div
              style={{
                height: '100%',
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 60%, #67E8F9 100%)',
                borderRadius: '999px',
                boxShadow: '0 0 14px rgba(56, 189, 248, 0.9)',
                transition: 'width 0.12s ease-out',
              }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '0.5rem',
              fontSize: '0.72rem',
              color: '#64748B',
              fontWeight: 600,
            }}
          >
            <span>Starting Assistant</span>
            <span style={{ color: '#38BDF8' }}>{progress}%</span>
          </div>
        </div>

        {/* Dynamic Status Text */}
        <motion.div
          key={statusText}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          style={{ display: 'flex', flexDirection: 'column', gap: '2px', minHeight: '38px' }}
        >
          <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#E2E8F0' }}>
            {statusText}
          </span>
          <span style={{ fontSize: '0.72rem', color: '#64748B' }}>
            {subStatus}
          </span>
        </motion.div>
      </div>

      {/* Footer Branding */}
      <div
        style={{
          position: 'absolute',
          bottom: '22px',
          fontSize: '0.68rem',
          color: '#475569',
          letterSpacing: '0.4px',
          textAlign: 'center',
        }}
      >
        GovTech Sinhala Speech & Document Digitization Assistant
      </div>
    </motion.div>
  );
};

export default PreLoader;
