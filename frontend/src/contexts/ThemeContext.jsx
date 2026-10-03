import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

const THEME_VERSION = '2'; // bump this to reset all saved preferences

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    const savedVersion = localStorage.getItem('app-theme-version');
    // If saved version doesn't match, clear old preference and default to light
    if (savedVersion !== THEME_VERSION) {
      localStorage.removeItem('app-theme');
      localStorage.setItem('app-theme-version', THEME_VERSION);
    }
    const savedTheme = localStorage.getItem('app-theme');
    return savedTheme || 'light'; // default to light
  });

  useEffect(() => {
    localStorage.setItem('app-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Apply immediately on mount (before first paint if possible)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
