import React, { createContext, useState, useContext, useEffect } from 'react';

const ThemeContext = createContext();
const STORAGE_KEY = 'theme';

export const useTheme = () => useContext(ThemeContext);

// Light is the default. public/index.html applies a saved dark choice before
// the first paint, so this only has to stay in step with it.
export const ThemeProvider = ({ children }) => {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(STORAGE_KEY) === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(STORAGE_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((current) => !current);

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
};
