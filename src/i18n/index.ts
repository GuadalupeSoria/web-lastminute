import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Load consolidated translation files
import en from '../../public/locales/en.json';
import es from '../../public/locales/es.json';

const resources = {
  en: { translation: en },
  es: { translation: es },
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: (localStorage.getItem('app-language') as string) || 'es',
    fallbackLng: 'es',
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

export default i18n;
