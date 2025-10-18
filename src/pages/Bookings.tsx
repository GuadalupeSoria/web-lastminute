import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { 
  Search, 
  Filter,
  Eye,
  CheckCircle,
  XCircle,
  Calendar,
  Bell,
  AlertTriangle,
} from 'lucide-react';
import { 
  getAllHotelBookings,
  getBookingWithUserInfo,
  updateBookingStatus,
  getAdminNotifications,
  markNotificationAsRead,
  getPendingBookings,
} from '../lib/supabase';
import type { Booking } from '../types/database';

type UserInfo = {
  id?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  [key: string]: unknown;
};

type NotificationItem = {
  id: string;
  priority?: 'urgent' | 'normal' | string;
  title?: string;
  message?: string;
  created_at?: string;
  is_read?: boolean;
};

export const Bookings: React.FC = () => {
  const { t } = useTranslation();
  const { admin } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filteredBookings, setFilteredBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedBookingUser, setSelectedBookingUser] = useState<UserInfo | null>(null);
  const [loadingUserInfo, setLoadingUserInfo] = useState(false);
  // Helper para obtener user id de un booking con validación de tipo
  type BookingLike = Booking & { user?: { id?: string }; user_id?: string };
  const getBookingUserId = (b: BookingLike | null): string | undefined => {
    if (!b) return undefined;
    if (typeof b.user_id === 'string') return b.user_id;
    if (b.user && typeof b.user.id === 'string') return b.user.id;
    return undefined;
  };
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualCode, setManualCode] = useState('');
  
  // Estados para notificaciones
  const [pendingCount, setPendingCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const loadNotificationsAndPending = useCallback(async () => {
    const hotelId = admin?.hotel_id ?? (admin as unknown as { hotel?: { id: string } })?.hotel?.id;
    if (!hotelId) return;

    try {
      // Cargar notificaciones
      const { data: notifData } = await getAdminNotifications(hotelId);
      if (notifData && Array.isArray(notifData)) {
        const mapped = (notifData as unknown[]).map(n => {
          const item = n as Record<string, unknown>;
          return {
            id: String(item.id),
            priority: typeof item.priority === 'string' ? item.priority : undefined,
            title: typeof item.title === 'string' ? item.title : undefined,
            message: typeof item.message === 'string' ? item.message : undefined,
            created_at: typeof item.created_at === 'string' ? item.created_at : undefined,
            is_read: !!item.is_read,
          } as NotificationItem;
        });
        setNotifications(mapped);
      }

      // Contar reservas pendientes
      const { data: pendingData } = await getPendingBookings(hotelId);
      if (pendingData) {
        setPendingCount(pendingData.length);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    }
  }, [admin]);

  useEffect(() => {
    const loadBookings = async () => {
      console.log('Loading bookings...', { admin });
      // compute hotel id from possible shapes: { hotel_id } or { hotel: { id } }
      const hotelId = admin?.hotel_id ?? (admin as unknown as { hotel?: { id: string } })?.hotel?.id;
      console.log('Derived hotelId for admin:', hotelId, 'admin object:', admin);
      if (!hotelId) {
        console.log('No hotel_id found in admin, skipping bookings load');
        return;
      }

      try {
        setLoading(true);
        console.log('Calling getAllHotelBookings with hotel_id:', hotelId);
        const { data, error } = await getAllHotelBookings(hotelId as string);
        console.log('getHotelBookings response:', { data, error });
        if (data) {
          console.log('Setting bookings data:', data);
          setBookings(data);
          setFilteredBookings(data);
        }
        if (error) {
          console.error('Error in getHotelBookings:', error);
        }
      } catch (error) {
        console.error('Error loading bookings:', error);
      } finally {
        setLoading(false);
      }
    };

    loadBookings();
    loadNotificationsAndPending();
  }, [admin, loadNotificationsAndPending]);

  useEffect(() => {
    let filtered = bookings;

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(booking =>
        booking.confirmation_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        booking.room_name?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(booking => booking.status === statusFilter);
    }

    // Quick date filters
    const today = new Date();
    const toDateString = (d: Date) => d.toISOString().split('T')[0];
    if (dateFilter === 'today') {
      filtered = filtered.filter(b => toDateString(new Date(b.date)) === toDateString(today));
    } else if (dateFilter === 'yesterday') {
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      filtered = filtered.filter(b => toDateString(new Date(b.date)) === toDateString(yesterday));
    } else if (dateFilter === '3days') {
      const start = new Date(today);
      start.setDate(today.getDate() - 2); // include today, yesterday and day before
      filtered = filtered.filter(b => new Date(b.date) >= new Date(start.toISOString().split('T')[0]));
    }

    setFilteredBookings(filtered);
  }, [bookings, searchTerm, statusFilter, dateFilter]);

  // When a booking is selected, fetch the resolved user info (name, email, phone)
  useEffect(() => {
    let mounted = true;
    const fetchUserInfo = async () => {
      if (!selectedBooking) {
        if (mounted) setSelectedBookingUser(null);
        return;
      }

      try {
        setLoadingUserInfo(true);
        const result = await getBookingWithUserInfo(selectedBooking.id);
        const { data, error } = result as { data?: unknown; error?: unknown };
        if (error) {
          console.error('Error fetching booking user info:', error);
          if (mounted) setSelectedBookingUser(null);
        } else if (mounted) {
          // helper returns { booking, user }
          if (data && typeof data === 'object') {
            const dd = data as Record<string, unknown>;
            const user = dd.user as Record<string, unknown> | undefined;
            if (user) {
              setSelectedBookingUser({
                id: typeof user.id === 'string' ? user.id : undefined,
                first_name: typeof user.first_name === 'string' ? user.first_name : undefined,
                last_name: typeof user.last_name === 'string' ? user.last_name : undefined,
                full_name: typeof user.full_name === 'string' ? user.full_name : undefined,
                email: typeof user.email === 'string' ? user.email : undefined,
                phone: typeof user.phone === 'string' ? user.phone : undefined,
              });
            } else {
              setSelectedBookingUser(null);
            }
          } else {
            setSelectedBookingUser(null);
          }
        }
      } catch (err) {
        console.error('Unexpected error fetching booking user info:', err);
        if (mounted) setSelectedBookingUser(null);
      } finally {
        if (mounted) setLoadingUserInfo(false);
      }
    };

    fetchUserInfo();

    return () => { mounted = false; };
  }, [selectedBooking]);

  // Ajustar el tipo de newStatus para que sea BookingStatus | null
  const handleStatusUpdate = async (bookingId: string, newStatus: Booking['status'] | null) => {
    try {
      await updateBookingStatus(bookingId, newStatus);
      
      // Actualizar el estado local
      const updatedBookings = bookings.map(booking =>
        booking.id === bookingId ? ({ ...booking, status: newStatus }) : booking
      );
      setBookings(updatedBookings as Booking[]);
      
      if (selectedBooking?.id === bookingId) {
        setSelectedBooking({ ...selectedBooking, status: newStatus as Booking['status'] });
      }
    } catch (error) {
      console.error('Error updating booking status:', error);
    }
  };

  const handleManualCheckIn = async () => {
    if (!manualCode.trim()) return alert(t('bookings.enter_code'));
    try {
      // find booking by confirmation_code
      const matched = bookings.find(b => b.confirmation_code.toLowerCase() === manualCode.trim().toLowerCase());
      if (!matched) return alert('Código no encontrado');
      if (matched.status !== 'confirmed') return alert(t('bookings.only_confirmed_checkin'));
      await handleStatusUpdate(matched.id, 'checked_in');
      alert(t('bookings.check_in_done'));
      setShowManualModal(false);
      setManualCode('');
    } catch (error) {
      console.error('Error manual check-in:', error);
      alert(t('bookings.check_in_error'));
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'status-pending';
      case 'confirmed': return 'status-confirmed';
      case 'checked_in': return 'status-checked-in';
      case 'completed': return 'status-completed';
      case 'cancelled': return 'status-cancelled';
      default: return 'status-pending';
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Alerta de Reservas Pendientes */}
        {pendingCount > 0 && (
          <div className="bg-orange-50 border-l-4 border-orange-400 p-4 rounded-lg shadow-sm">
            <div className="flex items-center">
              <AlertTriangle className="h-5 w-5 text-orange-400 mr-3" />
              <div className="flex-1">
                <h3 className="text-sm font-medium text-orange-800">
                  {pendingCount} {t('bookings.pending_alert')}
                </h3>
                <p className="mt-1 text-sm text-orange-700">
                  {t('bookings.view_details')}
                </p>
              </div>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="ml-4 bg-orange-100 hover:bg-orange-200 text-orange-800 px-3 py-1 rounded-md text-sm font-medium transition-colors"
              >
                <Bell className="h-4 w-4 inline mr-1" />
                {t('bookings.view_details')}
              </button>
            </div>
          </div>
        )}

        {/* Panel de Notificaciones */}
        {showNotifications && notifications.length > 0 && (
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
            <div className="px-4 py-3 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Notificaciones</h3>
            </div>
            <div className="divide-y divide-gray-200">
              {notifications.slice(0, 5).map((notification) => (
                <div key={notification.id} className="p-4">
                  <div className="flex items-start">
                    <div className="flex-shrink-0">
                      {notification.priority === 'urgent' ? (
                        <AlertTriangle className="h-5 w-5 text-red-400" />
                      ) : (
                        <Bell className="h-5 w-5 text-blue-400" />
                      )}
                    </div>
                    <div className="ml-3 flex-1">
                      <p className="text-sm font-medium text-gray-900">
                        {notification.title}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {notification.message}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {notification.created_at ? new Date(notification.created_at).toLocaleString() : ''}
                      </p>
                    </div>
                    {!notification.is_read && (
                      <div className="flex-shrink-0">
                        <button
                          onClick={() => markNotificationAsRead(notification.id)}
                          className="text-xs text-blue-600 hover:text-blue-800"
                        >
                          Marcar como leída
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search and Filters */}
        <div className="card">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('bookings.search_placeholder')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field"
              >
         <option value="all">{t('bookings.all_statuses')}</option>
         <option value="pending">{t('bookings.pending')}</option>
         <option value="confirmed">{t('bookings.confirmed')}</option>
         <option value="checked_in">{t('bookings.checked_in')}</option>
         <option value="completed">{t('bookings.completed')}</option>
           <option value="cancelled">{t('bookings.cancelled')}</option>
              </select>
              <div className="ml-4 flex items-center gap-2">
                <button onClick={() => setDateFilter('all')} className={`px-2 py-1 rounded ${dateFilter === 'all' ? 'bg-gray-200' : ''}`}>Todos</button>
                <button onClick={() => setDateFilter('today')} className={`px-2 py-1 rounded ${dateFilter === 'today' ? 'bg-gray-200' : ''}`}>{t('bookings.filter.today')}</button>
                <button onClick={() => setDateFilter('yesterday')} className={`px-2 py-1 rounded ${dateFilter === 'yesterday' ? 'bg-gray-200' : ''}`}>{t('bookings.filter.yesterday')}</button>
                <button onClick={() => setDateFilter('3days')} className={`px-2 py-1 rounded ${dateFilter === '3days' ? 'bg-gray-200' : ''}`}>{t('bookings.filter.3days')}</button>
              </div>
              <div className="ml-4">
                <button onClick={() => setShowManualModal(true)} className="btn-secondary">{t('bookings.manual_input')}</button>
              </div>
            </div>
          </div>
        </div>

        {/* Bookings Table */}
        <div className="card">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.confirmation')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.date')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.room')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.guests')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.status')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.pending_payment')}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            {t('bookings.table.actions')}
                          </th>
                        </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredBookings.map((booking) => (
                  <tr key={booking.id} className="table-row">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {booking.confirmation_code}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center">
                        <Calendar className="h-4 w-4 text-gray-400 mr-2" />
                        {new Date(booking.date).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {booking.room_name || t('bookings.na')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {booking.guests || 1} {t('bookings.person', { count: booking.guests || 1 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`status-badge ${getStatusColor(booking.status || 'pending')}`}>
                        {t(`bookings.status.${booking.status || 'pending'}`) || (booking.status || 'pending')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {(() => {
                        const total = booking.total_public_price ?? booking.hotel_price ?? booking.room?.standard_price ?? 0;
                        const paid = booking.price_paid ?? 0;
                        const remaining = Math.max(total - paid, 0);
                        return `€${remaining.toFixed(2)}`;
                      })()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                      <button
                        onClick={() => setSelectedBooking(booking)}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {booking.status === 'pending' && (
                        <>
                          <button
                            onClick={() => handleStatusUpdate(booking.id, 'confirmed')}
                            className="text-green-600 hover:text-green-900"
                            title="Confirmar"
                          >
                            <CheckCircle className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleStatusUpdate(booking.id, 'cancelled')}
                            className="text-red-600 hover:text-red-900"
                            title={t('bookings.cancel')}
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      {booking.status === 'confirmed' && (
                        <button
                          onClick={() => handleStatusUpdate(booking.id, 'checked_in')}
                          className="text-purple-600 hover:text-purple-900"
                          title="Realizar Check-in manualmente"
                        >
                          <CheckCircle className="h-4 w-4" />
                        </button>
                      )}
                      {booking.status === 'checked_in' && (
                        <button
                          onClick={() => handleStatusUpdate(booking.id, 'completed')}
                          className="text-blue-600 hover:text-blue-900"
                          title="Realizar Check-out manualmente"
                        >
                          <CheckCircle className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {filteredBookings.length === 0 && (
            <div className="text-center py-8">
              <Calendar className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">{t('bookings.empty_title')}</h3>
              <p className="mt-1 text-sm text-gray-500">
                {t('bookings.empty_description')}
              </p>
              {/* Debug block: show admin and bookings raw to help diagnose missing data */}
              <div className="mt-4 text-left text-xs text-gray-600 bg-gray-50 p-3 rounded">
                <strong>DEBUG</strong>
                <div>
                  <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 200, overflow: 'auto' }}>
                    {JSON.stringify({ admin, bookings, filteredBookings }, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Booking Detail Modal */}
        {selectedBooking && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
              <div className="mt-3">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  {t('bookings.detail_title')}
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.confirmation_label')}</label>
                    <p className="text-sm text-gray-900">{selectedBooking.confirmation_code}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.date_label')}</label>
                    <p className="text-sm text-gray-900">{new Date(selectedBooking.date).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.room_label')}</label>
                    <p className="text-sm text-gray-900">{selectedBooking.room_name || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.guests_label')}</label>
                    <p className="text-sm text-gray-900">{selectedBooking.guests || 1}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.status_label')}</label>
                    <span className={`ml-2 status-badge ${getStatusColor(selectedBooking.status || 'pending')}`}>
                      {selectedBooking.status || 'pending'}
                    </span>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.detail.pending_label')}</label>
                        <p className="text-sm text-gray-900">{(() => {
                          const total = selectedBooking.total_public_price ?? selectedBooking.hotel_price ?? selectedBooking.room?.standard_price ?? 0;
                          const paid = selectedBooking.price_paid ?? 0;
                          const remaining = Math.max(total - paid, 0);
                          return `€${remaining.toFixed(2)}`;
                        })()}</p>
                  </div>
                  
                  {/* Información de Contacto del Cliente */}
                  <div className="border-t pt-3 mt-3">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">{t('bookings.detail.client_info')}</h4>
                    <div className="bg-blue-50 p-3 rounded-lg">
                      {loadingUserInfo ? (
                        <div className="text-sm text-gray-500">{t('bookings.loading_client_info')}</div>
                      ) : (
                        <div>
                          {selectedBookingUser || selectedBooking ? (
                            <div className="space-y-2">
                              <div>
                                <label className="text-sm font-medium text-gray-500">{t('bookings.client.first_name')}</label>
                                <p className="text-sm text-gray-900">
                                  {selectedBooking?.user_first_name || selectedBookingUser?.first_name || selectedBooking?.user_full_name || selectedBookingUser?.full_name || '—'}
                                </p>
                              </div>
                              <div>
                                <label className="text-sm font-medium text-gray-500">{t('bookings.client.last_name')}</label>
                                <p className="text-sm text-gray-900">{selectedBooking?.user_last_name || selectedBookingUser?.last_name || '—'}</p>
                              </div>
                              <div>
                                <label className="text-sm font-medium text-gray-500">{t('bookings.client.email')}</label>
                                <p className="text-sm text-gray-900">{selectedBooking?.user_email || selectedBookingUser?.email || '—'}</p>
                              </div>
                              <div>
                                <label className="text-sm font-medium text-gray-500">{t('bookings.client.phone')}</label>
                                <p className="text-sm text-gray-900">{selectedBooking?.user_phone || selectedBookingUser?.phone || '—'}</p>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <label className="text-sm font-medium text-gray-500">ID del Cliente:</label>
                              <p className="text-sm text-gray-900 font-mono">{getBookingUserId(selectedBooking) ?? '—'}</p>
                            </div>
                          )}
                          <p className="text-xs text-blue-700 mt-2">
                            💡 <strong>{t('bookings.note_label')}</strong> {t('bookings.note_text')}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                  {selectedBooking.check_in_time && (
                    <div>
                      <label className="text-sm font-medium text-gray-500">{t('bookings.checkin_label')}</label>
                      <p className="text-sm text-gray-900">{selectedBooking.check_in_time}</p>
                    </div>
                  )}
                  {selectedBooking.check_out_time && (
                    <div>
                      <label className="text-sm font-medium text-gray-500">{t('bookings.checkout_label')}</label>
                      <p className="text-sm text-gray-900">{selectedBooking.check_out_time}</p>
                    </div>
                  )}
                  {selectedBooking.hotel?.checkout_time && (
                    <div>
                      <label className="text-sm font-medium text-gray-500">Horario de Check-out del Hotel:</label>
                      <p className="text-sm text-gray-900">{selectedBooking.hotel.checkout_time}</p>
                    </div>
                  )}
                </div>
                <div className="flex justify-end space-x-2 mt-6">
                      <button
                        onClick={() => setSelectedBooking(null)}
                        className="btn-secondary"
                      >
                        {t('bookings.close')}
                      </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Manual Input Modal */}
        {showManualModal && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
              <div className="mt-3">
                <h3 className="text-lg font-medium text-gray-900 mb-4">{t('bookings.manual_title')}</h3>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-gray-500">{t('bookings.manual_confirmation_label')}</label>
                    <input type="text" value={manualCode} onChange={(e) => setManualCode(e.target.value)} className="input-field" />
                  </div>
                </div>
                <div className="flex justify-end space-x-2 mt-6">
                  <button onClick={() => setShowManualModal(false)} className="btn-secondary">{t('bookings.cancel')}</button>
                  <button onClick={handleManualCheckIn} className="btn-primary">{t('bookings.manual_check_in_button')}</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};