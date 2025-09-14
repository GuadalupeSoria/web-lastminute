import { createClient } from '@supabase/supabase-js';
import { Database } from '../types/database';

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
  console.log('getHotelBookings called with hotelId:', hotelId);
  
  // Use the same query as mobile app - without room relation to avoid FK dependency
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      hotel:hotels(*)
    `)
    .eq('hotel_id', hotelId)
    .order('created_at', { ascending: false });
  
  console.log('getHotelBookings result:', { data, error, count: data?.length });
  
  if (error) return { data, error };
  
  let bookings = (data || []);
  
  // Enrich bookings with room data if room_name contains a UUID (room id)
  try {
    const possibleRoomIds = Array.from(new Set(bookings
      .map(b => b.room_name)
      .filter(Boolean)
      .filter((v: unknown) => typeof v === 'string' && /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/.test(v))));

    if (possibleRoomIds.length > 0) {
      const { data: roomsData, error: roomsError } = await supabase
        .from('rooms')
        .select('*')
        .in('id', possibleRoomIds as string[]);

      if (!roomsError && roomsData) {
        const roomsMap: Record<string, unknown> = {};
        (roomsData || []).forEach((r: unknown) => { 
          const room = r as { id: string; name: string };
          roomsMap[room.id] = room; 
        });
        bookings = bookings.map((b: unknown) => {
          const booking = b as { room_name?: string };
          if (booking.room_name && roomsMap[booking.room_name]) {
            const room = roomsMap[booking.room_name] as { name: string };
            return { ...booking, room: roomsMap[booking.room_name], room_name: room.name };
          }
          return booking;
        });
      }
    }
  } catch (err) {
    console.warn('Error enriching bookings with rooms:', err);
  }
  
  console.log('Final processed bookings:', bookings);
  
  return { data: bookings, error: null };
};

export const updateBookingStatus = async (bookingId: string, status: string) => {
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
  // Hash password (simplified for demo)
  const password_hash = btoa(admin.password); // Use proper hashing in production
  
  const insertPayload: Record<string, unknown> = {
    email: admin.email,
    hotel_id: admin.hotel_id,
    full_name: admin.full_name,
    password_hash,
    role: admin.role || 'manager',
  };

  if (admin.user_id) insertPayload.user_id = admin.user_id;
  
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