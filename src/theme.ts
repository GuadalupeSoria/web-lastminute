export const themeTokens = {
  light: {
    '--bg': '#F9FAFB',
    '--surface': '#FFFFFF',
    '--surface-2': '#F3F4F6',
    '--text': '#111827',
    '--muted': '#6B7280',
    '--muted-2': '#9CA3AF',
    '--primary': '#2563EB',
    '--accent': '#F97316',
    '--border': 'rgba(148,163,184,0.12)',
    '--success': '#16A34A',
    '--danger': '#DC2626'
  },
  dark: {
    '--bg': '#0B1220',
    '--surface': '#0F1724',
    '--surface-2': '#0B1220',
    '--text': '#F3F4F6',
    '--muted': '#9CA3AF',
    '--muted-2': '#6B7280',
    '--primary': '#60A5FA',
    '--accent': '#FB923C',
    '--border': 'rgba(255,255,255,0.06)',
    '--success': '#34D399',
    '--danger': '#FB7185'
  }
} as const;

export type ThemeName = 'light' | 'dark' | 'auto';
export type Theme = ThemeName;

export default themeTokens;
