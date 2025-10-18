import React, { useState, useEffect } from 'react';
import { Layout } from '../components/layout/Layout';
import {
  Globe,
  Moon,
  Sun,
  Bell,
  Shield,
  Database,
  Download,
  Trash2,
  Save,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';

export const Settings: React.FC = () => {
  const { admin } = useAuth();
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [language, setLanguage] = useState<string>(i18n.language || 'es');
  const [notifications, setNotifications] = useState({
    email: true,
    push: false,
    newBookings: true,
    cancellations: true,
    paymentUpdates: true,
  });
  const [privacy, setPrivacy] = useState({
    shareAnalytics: false,
    allowMarketing: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const savedLanguage = localStorage.getItem('app-language') || i18n.language || 'es';
    const savedTheme = (localStorage.getItem('app-theme') as string) || theme || 'light';
    const savedNotifications = localStorage.getItem('app-notifications');
    const savedPrivacy = localStorage.getItem('app-privacy');

  setLanguage(savedLanguage);
  // validar y castear tema guardado
    const allowedThemes = ['light', 'dark', 'auto'] as const;
    const isTheme = (v: unknown): v is (typeof allowedThemes)[number] =>
      typeof v === 'string' && (allowedThemes as readonly string[]).includes(v);
    const safeTheme = isTheme(savedTheme) ? savedTheme : 'light';
    setTheme(safeTheme);

    if (savedNotifications) {
      try {
        setNotifications(JSON.parse(savedNotifications));
      } catch (e) {
        console.error('Error parsing saved notifications:', e);
      }
    }

    if (savedPrivacy) {
      try {
        setPrivacy(JSON.parse(savedPrivacy));
      } catch (e) {
        console.error('Error parsing saved privacy:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveSettings = async () => {
    setSaving(true);

    try {
  localStorage.setItem('app-language', language);
  localStorage.setItem('app-theme', theme);
      localStorage.setItem('app-notifications', JSON.stringify(notifications));
      localStorage.setItem('app-privacy', JSON.stringify(privacy));

      // Cambiar idioma en i18n
  try { await i18n.changeLanguage(language); } catch (e) { console.error(e); }

      // Aplicar tema (ThemeContext ya lo aplica)

      await new Promise(resolve => setTimeout(resolve, 300));

      alert(t('settings.settings_saved'));
    } catch (error) {
      console.error('Error saving settings:', error);
      alert(t('settings.settings_save_error'));
    } finally {
      setSaving(false);
    }
  };

  // cuando el usuario cambia el select de idioma, aplicar inmediatamente
  const handleLanguageChange = async (code: string) => {
    setLanguage(code);
    try {
      await i18n.changeLanguage(code);
      localStorage.setItem('app-language', code);
    } catch (e) {
      console.error('Error changing language:', e);
    }
  };

  // cuando el usuario cambia el tema mediante los botones, persistir
  const handleSetTheme = (t: 'light' | 'dark' | 'auto') => {
    setTheme(t);
    localStorage.setItem('app-theme', t);
  };

  const handleExportData = () => {
    const data = {
      admin_info: {
        id: admin?.id,
        email: admin?.email,
        hotel_id: admin?.hotel_id,
      },
      settings: {
        language,
        theme,
        notifications,
        privacy,
      },
      export_date: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hotel-admin-data-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleClearCache = () => {
    const keysToKeep = ['app-language', 'app-theme', 'app-notifications', 'app-privacy'];
    const allKeys = Object.keys(localStorage);

    allKeys.forEach(key => {
      if (!keysToKeep.includes(key)) {
        localStorage.removeItem(key);
      }
    });

    alert(t('settings.clear_cache'));
  };

  const languages = [
    { code: 'es', name: 'Español' },
    { code: 'en', name: 'English' },
    { code: 'fr', name: 'Français' },
    { code: 'pt', name: 'Português' },
    { code: 'it', name: 'Italiano' },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Idioma */}
        <div className="card">
          <div className="flex items-center mb-4">
            <Globe className="h-5 w-5 text-blue-600 mr-3" />
            <h3 className="text-lg font-medium text-gray-900">
              {t('settings.language_region')}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.interface_language')}
              </label>
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="input-field"
              >
                {languages.map(lang => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.date_format')}
              </label>
              <select className="input-field">
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tema */}
        <div className="card">
          <div className="flex items-center mb-4">
            {theme === 'light' ? (
              <Sun className="h-5 w-5 text-yellow-600 mr-3" />
            ) : (
              <Moon className="h-5 w-5 text-indigo-600 mr-3" />
            )}
            <h3 className="text-lg font-medium text-gray-900">
              {t('settings.appearance')}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => handleSetTheme('light')}
              className={`p-4 border rounded-lg flex flex-col items-center space-y-2 ${
                theme === 'light'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <Sun className="h-6 w-6 text-yellow-600" />
              <span className="text-sm font-medium">{t('settings.light')}</span>
            </button>
            <button
              onClick={() => handleSetTheme('dark')}
              className={`p-4 border rounded-lg flex flex-col items-center space-y-2 ${
                theme === 'dark'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <Moon className="h-6 w-6 text-indigo-600" />
              <span className="text-sm font-medium">{t('settings.dark')}</span>
            </button>
            <button
              onClick={() => handleSetTheme('auto')}
              className={`p-4 border rounded-lg flex flex-col items-center space-y-2 ${
                theme === 'auto'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <RefreshCw className="h-6 w-6 text-gray-600" />
              <span className="text-sm font-medium">{t('settings.auto')}</span>
            </button>
          </div>
        </div>

        {/* Notificaciones */}
        <div className="card">
          <div className="flex items-center mb-4">
            <Bell className="h-5 w-5 text-green-600 mr-3" />
            <h3 className="text-lg font-medium text-gray-900">
              {t('settings.notifications')}
            </h3>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.email_notifications')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.receive_email_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications.email}
                  onChange={(e) => setNotifications(prev => ({
                    ...prev,
                    email: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.new_bookings')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.new_bookings_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications.newBookings}
                  onChange={(e) => setNotifications(prev => ({
                    ...prev,
                    newBookings: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.cancellations')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.cancellations_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications.cancellations}
                  onChange={(e) => setNotifications(prev => ({
                    ...prev,
                    cancellations: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.payment_updates')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.payment_updates_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications.paymentUpdates}
                  onChange={(e) => setNotifications(prev => ({
                    ...prev,
                    paymentUpdates: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after;border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Privacidad */}
        <div className="card">
          <div className="flex items-center mb-4">
            <Shield className="h-5 w-5 text-purple-600 mr-3" />
            <h3 className="text-lg font-medium text-gray-900">
              {t('settings.privacy')}
            </h3>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.share_analytics')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.share_analytics_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.shareAnalytics}
                  onChange={(e) => setPrivacy(prev => ({
                    ...prev,
                    shareAnalytics: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after;border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after;border-gray-300 after;border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-900">
                  {t('settings.marketing_communications')}
                </label>
                <p className="text-xs text-gray-500">
                  {t('settings.marketing_communications_info')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.allowMarketing}
                  onChange={(e) => setPrivacy(prev => ({
                    ...prev,
                    allowMarketing: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after;border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after;border-gray-300 after;border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Gestión de Datos */}
        <div className="card">
          <div className="flex items-center mb-4">
            <Database className="h-5 w-5 text-indigo-600 mr-3" />
            <h3 className="text-lg font-medium text-gray-900">
              {t('settings.data_management')}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={handleExportData}
              className="btn-secondary flex items-center justify-center"
            >
              <Download className="h-4 w-4 mr-2" />
              {t('settings.export_data')}
            </button>
            <button
              onClick={handleClearCache}
              className="btn-secondary flex items-center justify-center"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              {t('settings.clear_cache')}
            </button>
            <button
              onClick={() => {
                if (confirm(t('settings.reset_confirm')) ) {
                  setLanguage('es');
                  setTheme('light');
                  setNotifications({
                    email: true,
                    push: false,
                    newBookings: true,
                    cancellations: true,
                    paymentUpdates: true,
                  });
                  setPrivacy({
                    shareAnalytics: false,
                    allowMarketing: false,
                  });
                  alert(t('settings.settings_reset'));
                }
              }}
              className="btn-secondary flex items-center justify-center text-red-600 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t('settings.reset')}
            </button>
          </div>
        </div>

        {/* Guardar Cambios */}
        <div className="flex justify-end">
          <button
            onClick={handleSaveSettings}
            disabled={saving}
            className="btn-primary flex items-center"
          >
            <Save className="h-4 w-4 mr-2" />
            {saving ? t('settings.saving') : t('settings.save_configuration')}
          </button>
        </div>
      </div>
    </Layout>
  );
};