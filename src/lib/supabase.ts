import { createClient } from '@supabase/supabase-js';
import type { Database, Booking } from '../types/database';

// Estos valores se configurarán cuando conectes Supabase
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
  },
});

// Auth helpers
export const signUp = async (email: string, password: string, fullName?: string) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
      },
    },
  });
  // If signup succeeded and we have a user id, ensure a profile row exists with the provided full name
  try {
    const userId = data?.user?.id;
    if (userId) {
          try {
            // use untyped client for tables not in generated Database types
            const clientAny = supabase as unknown as { from: (table: string) => unknown };
            // runtime untyped call to profiles table
            await (clientAny.from('profiles') as unknown as { upsert: (v: unknown) => unknown }).upsert({ id: userId, full_name: fullName || null, email });
      } catch (upsertErr) {
        console.warn('Profile upsert after signUp failed:', upsertErr);
      }
    }
  } catch {
    // ignore any other errors
  }

  return { data, error };
};

export const signIn = async (email: string, password: string) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return { data, error };
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  return { error };
};

// Hotels helpers
export const getTodaysHotels = async (amenitiesFilter?: string[]) => {
  let query = supabase
    .from('hotels')
    .select('*')
    .eq('availabletoday', true)
    .order('rating', { ascending: false });

  if (amenitiesFilter && amenitiesFilter.length > 0) {
    // Filtrar hoteles que contengan todas las amenities solicitadas
    // Supabase/Postgres: usar operador @> para arrays (hotel.amenities @> ARRAY['WiFi','Piscina'])
    query = query.filter('amenities', 'contains', amenitiesFilter);
  }
  
  const { data, error } = await query;
  
  return { data, error };
};

export const getHotelsFiltered = async (opts: { amenities?: string[] } = {}) => {
  let query = supabase.from('hotels').select('*');
  if (opts.amenities && opts.amenities.length > 0) {
    query = query.filter('amenities', 'contains', opts.amenities);
  }
  const { data, error } = await query.order('rating', { ascending: false });
  return { data, error };
};

export const getHotelById = async (id: string) => {
  const { data, error } = await supabase
    .from('hotels')
    .select('*')
    .eq('id', id)
    .single();
  
  return { data, error };
};

// Bookings helpers
export const createBooking = async (booking: {
  hotel_id: string;
  price_paid: number;
  confirmation_code: string;
}) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('bookings')
    .insert({
      ...booking,
      user_id: user.id,
      date: new Date().toISOString().split('T')[0],
      // Default to 'pending' — hotel must confirm within the allowed window
      status: 'pending',
    })
    .select()
    .single();
  
  return { data, error };
};

export const getUserBookings = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  
  return { data, error };
};

// Admin bookings helpers
export const getHotelBookings = async (hotelId: string) => {
  // Use the same query as mobile app - without room relation to avoid FK dependency
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('hotel_id', hotelId)
    .in('status', ['pending', 'confirmed'])
    .order('created_at', { ascending: false });
  
  if (error) return { data, error };
  
  // Return data as-is to avoid type complications
  return { data: data as Booking[], error: null };
};

// Función para obtener booking con información del usuario
export const getBookingWithUserInfo = async (bookingId: string) => {
  // First fetch booking with hotel
  const { data: bookingData, error: bookingError } = await supabase
    .from('bookings')
    .select(`*, hotel:hotels(*)`)
    .eq('id', bookingId)
    .single();

  if (bookingError) return { data: null, error: bookingError };
  if (!bookingData) return { data: null, error: { message: 'Booking not found' } };

  // Resolve user info from profiles (preferred) or auth.users
  const userId = bookingData.user_id;
  let userInfo: Record<string, unknown> | null = null;
  if (userId) {
    try {
      // Try profiles table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const unsafeFrom = (table: string) => (supabase as unknown as any).from(table);
      const { data: profilesData } = await unsafeFrom('profiles').select('id, first_name, last_name, full_name, email, phone').eq('id', userId).single() as { data?: Record<string, unknown> };

      if (profilesData) {
        userInfo = profilesData as Record<string, unknown>;
      } else {
        // Fallback to auth.users
        const { data: usersData } = await unsafeFrom('auth.users').select('id, email').eq('id', userId).single() as { data?: Record<string, unknown> };
        if (usersData) {
          userInfo = usersData as Record<string, unknown>;
        }
      }
    } catch (err) {
      // ignore lookup errors
      console.warn('Could not resolve user profile for booking', bookingId, err);
    }
  }

  return { data: { booking: bookingData, user: userInfo }, error: null };
};

export const updateBookingStatus = async (bookingId: string, status: Booking['status']) => {
  // Si el estado es 'confirmed', usar la función especializada que maneja el pago
  if (status === 'confirmed') {
    return await confirmBookingAndReleasePayment(bookingId);
  }
  
  // Si el estado es 'checked_in', actualizar con timestamp de check-in
  if (status === 'checked_in') {
    const { data, error } = await supabase
      .from('bookings')
      .update({ 
        status: 'checked_in',
        check_in_time: new Date().toISOString()
      })
      .eq('id', bookingId)
      .select()
      .single();
    
    return { data, error };
  }
  
  // Si el estado es 'completed', usar la función especializada de check-in
  if (status === 'completed') {
    return await processCheckIn(bookingId);
  }
  
  // Para otros estados, actualizar normalmente
  const { data, error } = await supabase
    .from('bookings')
    .update({ status })
    .eq('id', bookingId)
    .select()
    .single();
  
  return { data, error };
};

// Rooms helpers
export const getRoomsByHotelId = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('hotel_id', hotelId)
    .eq('is_visible', true)
    .order('created_at', { ascending: false });
  
  return { data, error };
};

export const getAllRoomsByHotelId = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('hotel_id', hotelId)
    .order('created_at', { ascending: false });
  
  return { data, error };
};

export const getLastMinuteRooms = async (hotelId?: string) => {
  let query = supabase
    .from('rooms')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('is_visible', true)
    .eq('lastminute_visible', true);
  
  if (hotelId) {
    query = query.eq('hotel_id', hotelId);
  }
  
  const { data, error } = await query.order('lastminute_discount', { ascending: false });
  
  return { data, error };
};

export const createRoom = async (room: {
  hotel_id: string;
  name: string;
  type?: string;
  capacity?: number;
  standard_price: number;
  lastminute_discount?: number;
  images?: string[];
  description?: string;
  is_visible?: boolean;
  lastminute_visible?: boolean;
}) => {
  const { data, error } = await supabase
    .from('rooms')
    .insert(room)
    .select()
    .single();
  console.log('createRoom helper called with:', room, 'response:', { data, error });
  
  return { data, error };
};

export const updateRoom = async (roomId: string, updates: {
  name?: string;
  type?: string;
  capacity?: number;
  standard_price?: number;
  lastminute_discount?: number;
  images?: string[];
  description?: string;
  is_visible?: boolean;
  lastminute_visible?: boolean;
}) => {
  const { data, error } = await supabase
    .from('rooms')
    .update(updates)
    .eq('id', roomId)
    .select()
    .single();
  
  return { data, error };
};

export const deleteRoom = async (roomId: string) => {
  const { error } = await supabase
    .from('rooms')
    .delete()
    .eq('id', roomId);
  
  return { error };
};

// Nueva función para obtener habitaciones activas de un hotel
export const getActiveRoomsByHotelId = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('hotel_id', hotelId)
    .eq('is_visible', true)
    .eq('is_active', true) // Solo habitaciones activas
    .order('standard_price', { ascending: true }); // Ordenar por precio menor a mayor
  
  return { data, error };
};

// Hotel Admin helpers
export const signInHotelAdmin = async (email: string, password: string) => {
  try {
    // Autenticar con Supabase
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) throw authError;

    if (!authData.user) {
      throw new Error('No se pudo obtener la información del usuario');
    }

    // Verificar si es admin de hotel usando user_id
    const { data: adminData, error: adminError } = await supabase
      .from('hotel_admins')
      .select(`
        *,
        hotel:hotels(*)
      `)
      .eq('user_id', authData.user.id)
      .single();

    if (adminError) {
      await supabase.auth.signOut();
      throw new Error('Usuario no autorizado como administrador de hotel');
    }

    return { data: adminData, error: null };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
    return { data: null, error: { message: errorMessage } };
  }
};

export const createHotelAdmin = async (admin: {
  email: string;
  hotel_id: string;
  full_name: string;
  password: string;
  role?: string;
  user_id?: string;
}) => {
  const password_hash = btoa(admin.password);

  const insertPayload = {
    email: admin.email,
    hotel_id: admin.hotel_id,
    full_name: admin.full_name,
    password_hash,
    role: admin.role || 'manager',
    user_id: admin.user_id,
  };

  const { data, error } = await supabase
    .from('hotel_admins')
    .insert(insertPayload)
    .select()
    .single();

  return { data, error };
};

export const getHotelAdminByEmail = async (email: string) => {
  // First try to get the admin by email for backwards compatibility
  let { data, error } = await supabase
    .from('hotel_admins')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('email', email)
    .single();
  
  // If not found by email, try to get current user and find by user_id
  if (error && error.code === 'PGRST116') {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const result = await supabase
        .from('hotel_admins')
        .select(`
          *,
          hotel:hotels(*)
        `)
        .eq('user_id', user.id)
        .single();
      
      data = result.data;
      error = result.error;
    }
  }
  
  return { data, error };
};

export const getCurrentHotelAdmin = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    return { data: null, error: { message: 'No authenticated user' } };
  }

  const { data, error } = await supabase
    .from('hotel_admins')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('user_id', user.id)
    .single();
  
  return { data, error };
};

// Update hotel details
export const updateHotel = async (hotelId: string, updates: {
  name?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  contact_phone?: string;
  contact_email_public?: string;
  country?: string;
  city?: string;
  amenities?: string[];
  cover_image?: string;
  image?: string[];
}) => {
  const { data, error } = await supabase
    .from('hotels')
    .update(updates)
    .eq('id', hotelId)
    .select()
    .single();
  
  return { data, error };
};

// Image upload helpers
export const uploadImageToSupabase = async (file: File, bucket: string, path: string) => {
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: true
    });
  
  if (error) return { data: null, error };
  
  // Get public URL
  const { data: urlData } = supabase.storage
    .from(bucket)
    .getPublicUrl(path);
  
  return { data: { path: data.path, url: urlData.publicUrl }, error: null };
};

export const deleteImageFromSupabase = async (bucket: string, path: string) => {
  const { error } = await supabase.storage
    .from(bucket)
    .remove([path]);
  
  return { error };
};

// ==========================================
// PAYMENT RETENTION SYSTEM FUNCTIONS
// ==========================================

// Confirmar reserva y procesar depósito (10%)
export const confirmBookingAndReleasePayment = async (bookingId: string) => {
  try {
    // Usar la función RPC que maneja todo el flujo correctamente
    const { data, error } = await typedRpc('confirm_booking_and_release_deposit', { booking_id_param: bookingId });

    if (error) throw error;
    
    return data;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return { success: false, error: message };
  }
};

// Procesar check-in y cobrar monto restante (90%)
export const processCheckIn = async (bookingId: string) => {
  try {
    // Usar la función RPC para check-in
    const { data, error } = await typedRpc('process_check_in', { booking_id_param: bookingId });

    if (error) throw error;
    
    return data;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return { success: false, error: message };
  }
};

// small helper to call RPCs when Database.Functions are not fully typed
type RpcResponse = { data: unknown; error: unknown };
interface RpcClient { rpc: (name: string, params?: Record<string, unknown>) => Promise<RpcResponse>; }
const typedRpc = async (name: string, params?: Record<string, unknown>) => {
  return (supabase as unknown as RpcClient).rpc(name, params);
};

// Cancelar reserva por parte del usuario
export const cancelBookingByUser = async (bookingId: string, reason: string) => {
  try {
    // 1. Obtener la reserva actual
    const { data: currentBooking, error: fetchError } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .single();

    if (fetchError) throw fetchError;

    const canRefund = currentBooking.status === 'pending';
    const newPaymentStatus = canRefund ? 'refunded_to_user' : 'released_to_hotel';

    // 2. Actualizar la reserva
    const { data: booking, error: updateError } = await supabase
      .from('bookings')
      .update({
        status: 'cancelled',
        cancelled_by: 'user',
        cancellation_reason: reason,
        payment_status: newPaymentStatus,
        refund_processed_at: canRefund ? new Date().toISOString() : null
      })
      .eq('id', bookingId)
      .select()
      .single();

    if (updateError) throw updateError;

    // 3. Si hay reembolso, crear registro de transacción (solo del depósito)
    let refundAmount = 0;
    if (canRefund) {
      type BookingWithDeposit = Booking & { deposit_amount?: number | null };
      const b = booking as unknown as BookingWithDeposit;
      refundAmount = b.deposit_amount ?? (booking.price_paid * 0.10);

      const { error: refundError } = await supabase
        .from('app_transactions')
        .insert({
          booking_id: bookingId,
          transaction_type: 'refund',
          amount: refundAmount, // Solo reembolsar el depósito
          description: `Reembolso de depósito (10%) por cancelación de usuario: ${reason}`
        });

      if (refundError) throw refundError;
    }

    // 4. Crear notificación para el hotel
    const { error: notificationError } = await supabase
      .from('admin_notifications')
      .insert({
        hotel_id: booking.hotel_id,
        booking_id: bookingId,
        notification_type: 'cancellation_request',
        title: `Reserva ${booking.confirmation_code} cancelada por el usuario`,
        message: canRefund 
          ? `El usuario canceló la reserva y se procesó el reembolso del depósito (10%). Motivo: ${reason}`
          : `El usuario canceló la reserva pero no se procesó reembolso (ya estaba confirmada). Motivo: ${reason}`,
        priority: 'normal'
      });

    if (notificationError) throw notificationError;

    return { 
      success: true, 
      booking, 
      canRefund,
  refundAmount: canRefund ? refundAmount : 0,
      message: canRefund 
        ? 'Reserva cancelada con reembolso del depósito (10%)'
        : 'Reserva cancelada sin reembolso (ya estaba confirmada)'
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { success: false, error: message };
  }
};

// Obtener notificaciones pendientes para el admin del hotel
export const getAdminNotifications = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('admin_notifications')
    .select(`
      *,
      booking:bookings(confirmation_code, price_paid, created_at)
    `)
    .eq('hotel_id', hotelId)
    .order('created_at', { ascending: false });

  return { data, error };
};

// Obtener notificaciones no leídas (para mostrar contador)
export const getUnreadNotificationsCount = async (hotelId: string) => {
  const { count, error } = await supabase
    .from('admin_notifications')
    .select('*', { count: 'exact', head: true })
    .eq('hotel_id', hotelId)
    .eq('is_read', false);

  return { count: count || 0, error };
};

// Marcar notificación como leída
export const markNotificationAsRead = async (notificationId: string) => {
  const { error } = await supabase
    .from('admin_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId);

  return { error };
};

// Marcar todas las notificaciones como leídas
export const markAllNotificationsAsRead = async (hotelId: string) => {
  const { error } = await supabase
    .from('admin_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('hotel_id', hotelId)
    .eq('is_read', false);

  return { error };
};

// Obtener transacciones de la app para un hotel
export const getHotelTransactions = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('app_transactions')
    .select(`
      *,
      booking:bookings!inner(confirmation_code, hotel_id)
    `)
    .eq('booking.hotel_id', hotelId)
    .order('created_at', { ascending: false });

  return { data, error };
};

// Obtener reservas pendientes de confirmación
export const getPendingBookings = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('hotel_id', hotelId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  return { data, error };
};

// ==========================================
// CHECKOUT AUTOMÁTICO
// ==========================================

// Función para procesar checkouts automáticos (debe ejecutarse diariamente)
export const processAutomaticCheckouts = async () => {
  try {
    // Buscar reservas que están en checked_in y cuya fecha de checkout ya pasó
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    
    // Buscar reservas que están en check-in del día anterior o anteriores
    // Also fetch hotel's checkout_time so we can compute exact checkout datetime
    const { data: bookingsToCheckout, error: fetchError } = await supabase
      .from('bookings')
      .select(`*, hotel:hotels(checkout_time, id)`) 
      .eq('status', 'checked_in')
      .order('date', { ascending: true });

    if (fetchError) {
      console.error('Error fetching bookings for auto-checkout:', fetchError);
      return { success: false, error: fetchError.message, processed: 0 };
    }

    if (!bookingsToCheckout || bookingsToCheckout.length === 0) {
      return { success: true, message: 'No hay reservas para checkout automático', processed: 0 };
    }

    let processedCount = 0;
    const errors: string[] = [];

    // Procesar cada reserva
    for (const booking of bookingsToCheckout) {
      try {
        // Decide if booking should be checked out now.
        // If hotel.checkout_time exists, combine booking.date + checkout_time to compute checkout datetime.
        let shouldCheckout = false;

        const bookingDate = booking.date ? new Date(booking.date) : null;
        const hotelCheckoutTime = booking?.hotel?.checkout_time;

        if (!bookingDate) {
          // fallback: if booking.date is missing, consider it eligible
          shouldCheckout = true;
        } else if (hotelCheckoutTime) {
          // hotelCheckoutTime expected in 'HH:MM' format
          const [hours, minutes] = (hotelCheckoutTime || '00:00').split(':').map((v: string) => parseInt(v, 10));
          const checkoutDateTime = new Date(bookingDate);
          checkoutDateTime.setHours(isNaN(hours) ? 0 : hours, isNaN(minutes) ? 0 : minutes, 0, 0);
          if (checkoutDateTime.getTime() <= now.getTime()) shouldCheckout = true;
        } else {
          // No hotel checkout time: default behaviour - checkout if booking.date < today
          const bookingDay = bookingDate.toISOString().split('T')[0];
          if (bookingDay < today) shouldCheckout = true;
        }

        if (!shouldCheckout) {
          continue;
        }

        // Actualizar a completed
        const { error: updateError } = await supabase
          .from('bookings')
          .update({ 
            status: 'completed',
            check_out_time: now.toISOString()
          })
          .eq('id', booking.id);

        if (updateError) {
          errors.push(`Error al procesar checkout de ${booking.confirmation_code}: ${updateError.message}`);
        } else {
          processedCount++;
          console.log(`Checkout automático procesado para reserva ${booking.confirmation_code}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
        errors.push(`Error al procesar checkout de ${booking.confirmation_code}: ${errorMessage}`);
      }
    }

    return {
      success: true,
      processed: processedCount,
      total: bookingsToCheckout.length,
      errors: errors.length > 0 ? errors : undefined,
      message: `Procesados ${processedCount} de ${bookingsToCheckout.length} checkouts automáticos`
    };

  } catch (error) {
    console.error('Error en processAutomaticCheckouts:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Error desconocido',
      processed: 0
    };
  }
};

// Función para obtener todas las reservas incluyendo completed (para histórico)
export const getAllHotelBookings = async (hotelId: string) => {
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('hotel_id', hotelId)
    .order('created_at', { ascending: false });
  
  if (error) return { data, error };
  
  return { data: data as Booking[], error: null };
};

// Ratings helpers
export const getHotelRatings = async (hotelId: string, limit: number = 20, offset: number = 0) => {
  // Fetch ratings page
  const start = offset;
  const end = Math.max(offset + limit - 1, offset);
  const { data, error } = await supabase
    .from('hotel_ratings')
    .select('*')
    .eq('hotel_id', hotelId)
    .order('created_at', { ascending: false })
    .range(start, end);

  if (error) return { data: null, error };

  interface RatingRow {
    id: string;
    user_id?: string | null;
    rating?: number;
    comment?: string | null;
    created_at?: string | null;
    user_display_name?: string | null;
    user_email?: string | null;
    user_first_name?: string | null;
    user_last_name?: string | null;
    user_full_name?: string | null;
  }
  const rows = (data || []) as RatingRow[];

    // helper to perform untyped .from calls for tables not present in Database types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const unsafeFrom = (table: string) => (supabase as unknown as any).from(table);

    const userIds = Array.from(new Set(rows.map(r => r.user_id).filter(Boolean)));
  interface ProfileLookup { username?: string | null; email?: string | null; first_name?: string | null; last_name?: string | null; full_name?: string | null }
  let usersMap: Record<string, ProfileLookup> = {};
    if (userIds.length > 0) {
      try {
        interface ProfileRow { id: string; username?: string | null; email?: string | null; first_name?: string | null; last_name?: string | null; full_name?: string | null }
  // Request richer profile fields in case username is absent but names exist
        const { data: profilesData } = await unsafeFrom('profiles').select('id, first_name, last_name, full_name, username, email').in('id', userIds) as { data?: ProfileRow[] };

        if (profilesData && profilesData.length > 0) {
          usersMap = Object.fromEntries((profilesData).map((p: ProfileRow) => [p.id, {
            username: p.username || undefined,
            email: p.email || undefined,
            first_name: p.first_name || undefined,
            last_name: p.last_name || undefined,
            full_name: p.full_name || undefined,
          } as ProfileLookup]));
        } else {
          // If profiles table is empty for these users, try reading auth.users and parse raw_user_meta_data
          interface AuthUserRow { id: string; email?: string | null; raw_user_meta_data?: unknown }
          const { data: usersData } = await unsafeFrom('auth.users').select('id, email, raw_user_meta_data').in('id', userIds) as { data?: AuthUserRow[] };
          if (usersData && usersData.length > 0) {
            usersMap = Object.fromEntries((usersData).map((u: AuthUserRow) => {
              // parse raw_user_meta_data which may contain display_name, full_name, username, name, etc.
              let parsed: unknown = {};
              try {
                parsed = typeof u.raw_user_meta_data === 'string' ? JSON.parse(u.raw_user_meta_data) : (u.raw_user_meta_data || {});
              } catch {
                parsed = u.raw_user_meta_data || {};
              }
              const parsedObj = typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {} as Record<string, unknown>;
              const username = (typeof parsedObj.username === 'string' && parsedObj.username) as string | undefined
                || (typeof parsedObj.display_name === 'string' && parsedObj.display_name) as string | undefined
                || (typeof parsedObj.full_name === 'string' && parsedObj.full_name) as string | undefined
                || (typeof parsedObj.name === 'string' && parsedObj.name) as string | undefined;
              const full_name = (typeof parsedObj.full_name === 'string' && parsedObj.full_name) as string | undefined
                || (typeof parsedObj.name === 'string' && parsedObj.name) as string | undefined;
              return [u.id, {
                email: u.email || undefined,
                username: username || undefined,
                full_name: full_name || undefined,
                first_name: typeof parsedObj.first_name === 'string' ? parsedObj.first_name as string : undefined,
                last_name: typeof parsedObj.last_name === 'string' ? parsedObj.last_name as string : undefined,
              } as ProfileLookup];
            }));
          }
        }
      } catch {
        // ignore lookup errors
      }
    }

  const mapped = rows.map(r => {
    const uid = r.user_id ?? '';
    const baseUser = uid ? (usersMap[uid] || null) : null;
    // Persisted display fields from rating row
    const persistedDisplay = r.user_display_name || r.user_full_name || undefined;

    interface UserOut {
      username?: string | null;
      email?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      full_name?: string | null;
      user_display_name?: string | null;
      user_first_name?: string | null;
      user_last_name?: string | null;
      user_full_name?: string | null;
    }

    // Build a user object that merges profile/auth lookup and persisted fields from the rating row.
    // This ensures mobile/web consumers that read `user.user_display_name` or `user.username` find the value.
    const user: UserOut | null = ((): UserOut | null => {
      const u: UserOut = {} as UserOut;
      if (baseUser) {
        if (baseUser.username) u.username = baseUser.username;
        if (baseUser.email) u.email = baseUser.email;
        if (baseUser.first_name) u.first_name = baseUser.first_name;
        if (baseUser.last_name) u.last_name = baseUser.last_name;
        if (baseUser.full_name) u.full_name = baseUser.full_name;
      }

      // copy persisted rating fields into both prefixed and non-prefixed places
      if (r.user_display_name) u.user_display_name = r.user_display_name;
      if (r.user_first_name) u.user_first_name = r.user_first_name;
      if (r.user_last_name) u.user_last_name = r.user_last_name;
      if (r.user_full_name) u.user_full_name = r.user_full_name;

      // Also make non-prefixed names available for web consumers
      if (!u.first_name && r.user_first_name) u.first_name = r.user_first_name;
      if (!u.last_name && r.user_last_name) u.last_name = r.user_last_name;
      if (!u.full_name && r.user_full_name) u.full_name = r.user_full_name;

      // If we don't have a username yet but we have a persisted display value, use it (avoid emails)
      if (!u.username && persistedDisplay && typeof persistedDisplay === 'string' && !persistedDisplay.includes('@')) {
        u.username = persistedDisplay;
      }

      // If user object ended up empty, return null
  const candidates = [u.username, u.email, u.first_name, u.last_name, u.full_name, u.user_display_name, u.user_first_name, u.user_last_name, u.user_full_name];
  const hasAny = candidates.some(v => v !== undefined && v !== null && v !== '');
  return hasAny ? u : null;
    })();

    return {
      ...r,
      user,
      user_display_name: typeof r.user_display_name === 'string' ? r.user_display_name : undefined,
      user_email: typeof r.user_email === 'string' ? r.user_email : undefined,
      user_first_name: typeof r.user_first_name === 'string' ? r.user_first_name : undefined,
      user_last_name: typeof r.user_last_name === 'string' ? r.user_last_name : undefined,
      user_full_name: typeof r.user_full_name === 'string' ? r.user_full_name : undefined,
    };
  });
  // TEMP DEBUG: print rows and mapped result to help troubleshooting in the browser console
  // Removed debug logs
  return { data: mapped, error: null };
};
