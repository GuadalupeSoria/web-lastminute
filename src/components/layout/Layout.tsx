import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { 
  Home, 
  Calendar, 
  Settings, 
  LogOut,
  Hotel,
  Building2,
  Scan
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { admin, signOut } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  const navigation = [
    { name: t('layout.nav.dashboard'), href: '/dashboard', icon: Home },
    { name: t('layout.nav.hotel'), href: '/hotel', icon: Building2 },
    { name: t('layout.nav.bookings'), href: '/bookings', icon: Calendar },
    { name: t('layout.nav.rooms'), href: '/rooms', icon: Hotel },
    { name: t('layout.nav.qr_scanner'), href: '/qr-scanner', icon: Scan },
    { name: t('layout.nav.settings'), href: '/settings', icon: Settings },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <div className="w-64 bg-white shadow-sm border-r border-gray-200">
        <div className="flex flex-col h-full">
          {/* Logo/Header */}
          <div className="flex items-center px-6 py-4 border-b border-gray-200">
            <Hotel className="h-8 w-8 text-blue-600" />
            <span className="ml-2 text-xl font-semibold text-gray-900">
              {t('layout.logo')}
            </span>
          </div>

          {/* Hotel Info */}
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-sm font-medium text-gray-900 truncate">
              {t('layout.admin_panel')}
            </h3>
            {/* <p className="text-xs text-gray-500">ID Hotel: {admin?.hotel_id}</p> */}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`sidebar-item ${isActive(item.href) ? 'active' : ''}`}
                >
                  <Icon className="mr-3 h-5 w-5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* User Info and Logout */}
          <div className="border-t border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {admin?.full_name}
                </p>
                <p className="text-xs text-gray-500 truncate">{admin?.email}</p>
              </div>
              <button
                onClick={signOut}
                className="ml-3 flex-shrink-0 p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4">
            <h1 className="text-2xl font-semibold text-gray-900">
              {navigation.find(item => isActive(item.href))?.name || t('layout.nav.dashboard')}
            </h1>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
};