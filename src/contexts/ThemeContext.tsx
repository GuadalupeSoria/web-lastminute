import React, { createContext, useContext, useEffect, useState } from 'react';
import themeTokens from '../theme';

export type Theme = 'light' | 'dark' | 'auto';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    return (localStorage.getItem('app-theme') as Theme) || 'light';
  });

  useEffect(() => {
    const apply = (t: Theme) => {
      let resolved: 'light' | 'dark' = 'light';
      if (t === 'auto') {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        resolved = prefersDark ? 'dark' : 'light';
      } else {
        resolved = t === 'dark' ? 'dark' : 'light';
      }

      // set data-theme attribute
      document.documentElement.setAttribute('data-theme', resolved);

      // also apply CSS variables directly as a fallback
      const tokens = themeTokens[resolved];
      Object.entries(tokens).forEach(([k, v]) => {
        document.documentElement.style.setProperty(k, v as string);
      });
    };

    apply(theme);
    localStorage.setItem('app-theme', theme);
  }, [theme]);

  const setTheme = (t: Theme) => setThemeState(t);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
