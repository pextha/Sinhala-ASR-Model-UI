import React, { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';

import BottomNavigation from './components/BottomNavigation';
import Header from './components/Header';
import PreLoader from './components/PreLoader';

import Home from './pages/Home';
import ScanDocument from './pages/ScanDocument';
import VoiceEntry from './pages/VoiceEntry';
import DataReview from './pages/DataReview';
import Settings from './pages/Settings';

import { ThemeProvider } from './contexts/ThemeContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { NetworkProvider } from './contexts/NetworkContext';

function App() {
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(true);

  const handlePreloaderComplete = React.useCallback(() => {
    setIsLoading(false);
  }, []);

  return (
    <ThemeProvider>
      <LanguageProvider>
        <NetworkProvider>
          <AnimatePresence>
            {isLoading && (
              <PreLoader key="katahanda-preloader" onComplete={handlePreloaderComplete} />
            )}
          </AnimatePresence>

          <div className="app-container">
            <Header />
            <div className="page-wrapper hide-scrollbar">
              <AnimatePresence mode="wait">
                <Routes location={location} key={location.pathname}>
                  <Route path="/" element={<Home />} />
                  <Route path="/scan" element={<ScanDocument />} />
                  <Route path="/voice" element={<VoiceEntry />} />
                  <Route path="/review" element={<DataReview />} />
                  <Route path="/settings" element={<Settings />} />
                </Routes>
              </AnimatePresence>
            </div>
            <BottomNavigation />
          </div>
        </NetworkProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
