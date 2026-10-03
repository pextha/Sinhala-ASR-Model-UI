import React from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';

import BottomNavigation from './components/BottomNavigation';
import Header from './components/Header';

import Home from './pages/Home';
import ScanDocument from './pages/ScanDocument';
import VoiceEntry from './pages/VoiceEntry';
import DataReview from './pages/DataReview';
import Settings from './pages/Settings';

import { ThemeProvider } from './contexts/ThemeContext';
import { LanguageProvider } from './contexts/LanguageContext';

function App() {
  const location = useLocation();

  return (
    <ThemeProvider>
      <LanguageProvider>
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
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
