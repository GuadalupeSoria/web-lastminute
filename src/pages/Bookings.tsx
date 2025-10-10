import React, { useState, useEffect, useCallback } from 'react';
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
  getHotelBookings,
  getAllHotelBookings,
  getBookingWithUserInfo,
  updateBookingStatus,
  getAdminNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
  processAutomaticCheckouts,
  getPendingBookings,
} from '../lib/supabase';
import type { Booking } from '../types/database';

export const Bookings: React.FC = () => {
  const { admin } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filteredBookings, setFilteredBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedBookingUser, setSelectedBookingUser] = useState<any>(null);
  const [loadingUserInfo, setLoadingUserInfo] = useState(false);
  
  // Estados para notificaciones
  const [pendingCount, setPendingCount] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const loadNotificationsAndPending = useCallback(async () => {
    const hotelId = admin?.hotel_id ?? (admin as unknown as { hotel?: { id: string } })?.hotel?.id;
    if (!hotelId) return;

    try {
      // Cargar notificaciones
      const { data: notifData } = await getAdminNotifications(hotelId);
      if (notifData) {
        setNotifications(notifData);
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

    setFilteredBookings(filtered);
  }, [bookings, searchTerm, statusFilter]);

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
                  {pendingCount} reserva{pendingCount > 1 ? 's' : ''} pendiente{pendingCount > 1 ? 's' : ''} de confirmación
                </h3>
                <p className="mt-1 text-sm text-orange-700">
                  Tienes reservas esperando tu confirmación. Los pagos están retenidos hasta que las confirmes o canceles.
                </p>
              </div>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="ml-4 bg-orange-100 hover:bg-orange-200 text-orange-800 px-3 py-1 rounded-md text-sm font-medium transition-colors"
              >
                <Bell className="h-4 w-4 inline mr-1" />
                Ver detalles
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
                        {new Date(notification.created_at).toLocaleString()}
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
                  placeholder="Buscar por código de confirmación o habitación..."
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
             <option value="all">Todos los estados</option>
             <option value="pending">Pendientes de confirmación</option>
             <option value="confirmed">Confirmadas (listas para check-in)</option>
             <option value="checked_in">En curso (huéspedes en hotel)</option>
             <option value="completed">Completadas (histórico)</option>
                <option value="cancelled">Canceladas</option>
              </select>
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
                    Código de Confirmación
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Fecha
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Habitación
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Huéspedes
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Estado
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Pendiente por pagar
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Acciones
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
                      {booking.room_name || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {booking.guests || 1} persona{(booking.guests || 1) > 1 ? 's' : ''}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`status-badge ${getStatusColor(booking.status || 'pending')}`}>
                        {booking.status || 'pending'}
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
                            title="Cancelar"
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
              <h3 className="mt-2 text-sm font-medium text-gray-900">Sin reservas</h3>
              <p className="mt-1 text-sm text-gray-500">
                No se encontraron reservas con los filtros aplicados.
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
                  Detalles de la Reserva
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-gray-500">Código de Confirmación:</label>
                    <p className="text-sm text-gray-900">{selectedBooking.confirmation_code}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Fecha:</label>
                    <p className="text-sm text-gray-900">{new Date(selectedBooking.date).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Habitación:</label>
                    <p className="text-sm text-gray-900">{selectedBooking.room_name || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Huéspedes:</label>
                    <p className="text-sm text-gray-900">{selectedBooking.guests || 1}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Estado:</label>
                    <span className={`ml-2 status-badge ${getStatusColor(selectedBooking.status || 'pending')}`}>
                      {selectedBooking.status || 'pending'}
                    </span>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Pendiente por pagar:</label>
                        <p className="text-sm text-gray-900">{(() => {
                          const total = selectedBooking.total_public_price ?? selectedBooking.hotel_price ?? selectedBooking.room?.standard_price ?? 0;
                          const paid = selectedBooking.price_paid ?? 0;
                          const remaining = Math.max(total - paid, 0);
                          return `€${remaining.toFixed(2)}`;
                        })()}</p>
                  </div>
                  
                  {/* Información de Contacto del Cliente */}
                  <div className="border-t pt-3 mt-3">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Información del Cliente</h4>
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <div className="mb-2">
                        <label className="text-sm font-medium text-gray-500">ID del Cliente:</label>
                        <p className="text-sm text-gray-900 font-mono">{selectedBooking.user_id}</p>
                      </div>
                      <p className="text-xs text-blue-700">
                        💡 <strong>Nota:</strong> Para contactar al cliente, utiliza canales externos a la plataforma. 
                        Puedes usar el teléfono del hotel o email para comunicarte directamente.
                      </p>
                    </div>
                  </div>
                  {selectedBooking.check_in_time && (
                    <div>
                      <label className="text-sm font-medium text-gray-500">Check-in:</label>
                      <p className="text-sm text-gray-900">{selectedBooking.check_in_time}</p>
                    </div>
                  )}
                  {selectedBooking.check_out_time && (
                    <div>
                      <label className="text-sm font-medium text-gray-500">Check-out:</label>
                      <p className="text-sm text-gray-900">{selectedBooking.check_out_time}</p>
                    </div>
                  )}
                </div>
                <div className="flex justify-end space-x-2 mt-6">
                  <button
                    onClick={() => setSelectedBooking(null)}
                    className="btn-secondary"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};