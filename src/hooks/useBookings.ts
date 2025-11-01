// Hook para manejar reservas - versión web compatible con lastminute-main
import { useState, useCallback } from 'react';
import { backendAPI } from '../lib/backendAPI';

// Interfaces basadas en los tipos de la base de datos
interface Booking {
  id: string;
  hotel_id: string;
  user_id?: string;
  room_name?: string;
  date: string;
  price_paid: number;
  total_public_price?: number;
  hotel_price?: number;
  confirmation_code: string;
  status: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
  payment_status?: string;
  created_at: string;
  check_in_time?: string;
  check_out_time?: string;
  cancelled_by?: string;
  cancellation_reason?: string;
  hotel?: any;
  user?: any;
}

interface CreateBookingData {
  hotel_id: string;
  room_id?: string;
  room_name?: string;
  total_public_price: number;
  check_in_date?: string;
  check_out_date?: string;
  guests?: number;
  special_requests?: string;
}

interface BookingFilters {
  status?: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
  hotel_id?: string;
  date_from?: string;
  date_to?: string;
}

// Hook principal para manejar reservas (compatible con la API móvil)
export const useBookings = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cargar reservas del usuario actual
  const loadUserBookings = useCallback(async (filters: BookingFilters = {}) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.getBookings(filters);

      if (response.success) {
        setBookings(response.data || []);
      } else {
        throw new Error(response.message || 'Error al cargar reservas');
      }
    } catch (error: any) {
      console.error('Error al cargar reservas:', error);
      setError(error.message || 'Error al cargar reservas');
      setBookings([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cargar reservas de un hotel específico (para admin)
  const loadHotelBookings = useCallback(async (hotelId: string, filters: Omit<BookingFilters, 'hotel_id'> = {}) => {
    try {
      setIsLoading(true);
      setError(null);

      const queryParams = new URLSearchParams({
        hotelId,
        ...Object.fromEntries(
          Object.entries(filters).filter(([_, value]) => value !== undefined && value !== null && value !== '')
        )
      });

      const response = await backendAPI.getBookings(Object.fromEntries(queryParams));

      if (response.success) {
        setBookings(response.data || []);
      } else {
        throw new Error(response.message || 'Error al cargar reservas del hotel');
      }
    } catch (error: any) {
      console.error('Error al cargar reservas del hotel:', error);
      setError(error.message || 'Error al cargar reservas del hotel');
      setBookings([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Crear nueva reserva
  const createBooking = useCallback(async (bookingData: CreateBookingData): Promise<Booking> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.createBooking(bookingData);

      if (response.success) {
        // Añadir la nueva reserva a la lista
        const newBooking = response.data;
        setBookings(prev => [newBooking, ...prev]);
        return newBooking;
      } else {
        throw new Error(response.message || 'Error al crear reserva');
      }
    } catch (error: any) {
      console.error('Error al crear reserva:', error);
      setError(error.message || 'Error al crear reserva');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Obtener reserva por ID
  const getBookingById = useCallback(async (bookingId: string): Promise<Booking | null> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.getBookingById(bookingId);

      if (response.success) {
        return response.data;
      } else {
        throw new Error(response.message || 'Reserva no encontrada');
      }
    } catch (error: any) {
      console.error('Error al obtener reserva:', error);
      setError(error.message || 'Error al obtener reserva');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Actualizar estado de reserva
  const updateBookingStatus = useCallback(async (bookingId: string, status: Booking['status']): Promise<Booking | null> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.updateBookingStatus(bookingId, status);

      if (response.success) {
        const updatedBooking = response.data;
        
        // Actualizar la reserva en la lista local
        setBookings(prev => prev.map(booking => 
          booking.id === bookingId ? { ...booking, ...updatedBooking } : booking
        ));
        
        return updatedBooking;
      } else {
        throw new Error(response.message || 'Error al actualizar reserva');
      }
    } catch (error: any) {
      console.error('Error al actualizar reserva:', error);
      setError(error.message || 'Error al actualizar reserva');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cancelar reserva
  const cancelBooking = useCallback(async (bookingId: string, reason?: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.cancelBooking(bookingId, reason);

      if (response.success) {
        // Actualizar la reserva en la lista local
        setBookings(prev => prev.map(booking => 
          booking.id === bookingId 
            ? { ...booking, status: 'cancelled' as const, cancellation_reason: reason }
            : booking
        ));
        
        return true;
      } else {
        throw new Error(response.message || 'Error al cancelar reserva');
      }
    } catch (error: any) {
      console.error('Error al cancelar reserva:', error);
      setError(error.message || 'Error al cancelar reserva');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Confirmar reserva (para admin)
  const confirmBooking = useCallback(async (bookingId: string): Promise<boolean> => {
    return updateBookingStatus(bookingId, 'confirmed').then(result => !!result);
  }, [updateBookingStatus]);

  // Marcar como check-in (para admin)
  const checkInBooking = useCallback(async (bookingId: string): Promise<boolean> => {
    return updateBookingStatus(bookingId, 'checked_in').then(result => !!result);
  }, [updateBookingStatus]);

  // Completar reserva (para admin)
  const completeBooking = useCallback(async (bookingId: string): Promise<boolean> => {
    return updateBookingStatus(bookingId, 'completed').then(result => !!result);
  }, [updateBookingStatus]);

  // Refrescar lista de reservas
  const refresh = useCallback(() => {
    return loadUserBookings();
  }, [loadUserBookings]);

  // Filtros útiles
  const getPendingBookings = useCallback(() => {
    return bookings.filter(booking => booking.status === 'pending');
  }, [bookings]);

  const getConfirmedBookings = useCallback(() => {
    return bookings.filter(booking => booking.status === 'confirmed');
  }, [bookings]);

  const getActiveBookings = useCallback(() => {
    return bookings.filter(booking => 
      ['pending', 'confirmed', 'checked_in'].includes(booking.status)
    );
  }, [bookings]);

  const getCompletedBookings = useCallback(() => {
    return bookings.filter(booking => 
      ['completed', 'cancelled'].includes(booking.status)
    );
  }, [bookings]);

  return {
    // Estado
    bookings,
    isLoading,
    error,

    // Funciones principales
    loadUserBookings,
    loadHotelBookings,
    createBooking,
    getBookingById,
    updateBookingStatus,
    cancelBooking,
    refresh,

    // Funciones de admin
    confirmBooking,
    checkInBooking,
    completeBooking,

    // Filtros
    getPendingBookings,
    getConfirmedBookings,
    getActiveBookings,
    getCompletedBookings,
  };
};

// Hook para estadísticas de reservas (útil para dashboards)
export const useBookingStats = () => {
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    confirmed: 0,
    checked_in: 0,
    completed: 0,
    cancelled: 0,
    revenue: 0,
  });
  const [isLoading, setIsLoading] = useState(false);

  const calculateStats = useCallback((bookings: Booking[]) => {
    const newStats = {
      total: bookings.length,
      pending: bookings.filter(b => b.status === 'pending').length,
      confirmed: bookings.filter(b => b.status === 'confirmed').length,
      checked_in: bookings.filter(b => b.status === 'checked_in').length,
      completed: bookings.filter(b => b.status === 'completed').length,
      cancelled: bookings.filter(b => b.status === 'cancelled').length,
      revenue: bookings
        .filter(b => ['confirmed', 'checked_in', 'completed'].includes(b.status))
        .reduce((sum, b) => sum + (b.total_public_price || b.price_paid || 0), 0),
    };
    
    setStats(newStats);
    return newStats;
  }, []);

  const loadStatsForHotel = useCallback(async (hotelId: string) => {
    try {
      setIsLoading(true);
      
      const response = await backendAPI.getBookings({ hotel_id: hotelId });
      
      if (response.success) {
        return calculateStats(response.bookings || []);
      } else {
        throw new Error(response.message || 'Error al cargar estadísticas');
      }
    } catch (error) {
      console.error('Error al cargar estadísticas:', error);
      return stats;
    } finally {
      setIsLoading(false);
    }
  }, [calculateStats, stats]);

  return {
    stats,
    isLoading,
    calculateStats,
    loadStatsForHotel,
  };
};