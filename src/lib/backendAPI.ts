// API client para web-lastminute que usa el backend seguro

/**
 * Configuración dinámica de API base URL para compatibilidad con lastminute-main
 * Usa la misma lógica de resolución que la app móvil
 */
function resolveAPIBaseURL(): string {
  // Para web siempre usamos localhost en desarrollo (sin proxy)
  if (import.meta.env.DEV) {
    return 'http://localhost:4000/api';
  }
  
  // En producción, usar variable de entorno o fallback
  return import.meta.env.VITE_API_BASE_URL || 'https://tu-backend-produccion.com/api';
}

export const API_BASE_URL = resolveAPIBaseURL();

// Debug: log resolved API base para confirmación
console.log('[backendAPI] API_BASE_URL ->', API_BASE_URL);

// Interfaces
interface User {
  id: string;
  email: string;
  full_name?: string;
  role: 'user' | 'hotel_admin';
}

interface HotelAdmin {
  id: string;
  hotel_id: string;
  role: string;
  full_name: string;
  email: string;
  hotel?: any;
}

interface AuthResponse {
  success: boolean;
  data?: {
    user: User;
    hotel_admin?: HotelAdmin;
    tokens: {
      access_token: string;
      refresh_token: string;
      token_type: string;
      expires_in: number;
    };
  };
  message?: string;
}

// Token storage para web
class WebTokenStorage {
  getTokens() {
    const tokens = localStorage.getItem('auth_tokens');
    return tokens ? JSON.parse(tokens) : null;
  }

  setTokens(tokens: any) {
    localStorage.setItem('auth_tokens', JSON.stringify(tokens));
  }

  clearTokens() {
    localStorage.removeItem('auth_tokens');
  }
}

const tokenStorage = new WebTokenStorage();

// API client principal
class BackendAPI {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async makeRequest(endpoint: string, options: RequestInit = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    
    console.log('[BackendAPI] Making request to:', url);
    console.log('[BackendAPI] Options:', options);
    
    const config: RequestInit = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    // Agregar token si está disponible y no es una ruta de auth
    if (!endpoint.includes('/auth/')) {
      const tokens = tokenStorage.getTokens();
      if (tokens?.access_token) {
        config.headers = {
          ...config.headers,
          Authorization: `Bearer ${tokens.access_token}`,
        };
      }
    }

    console.log('[BackendAPI] Final config:', config);

    // Función fetchWithTimeout similar a lastminute-main
    const fetchWithTimeout = async (input: RequestInfo, init: RequestInit = {}, timeoutMs = 20000) => {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(input, { ...init, signal: controller.signal });
        return resp;
      } finally {
        clearTimeout(id);
      }
    };

    const start = Date.now();
    console.log(`[BackendAPI] request -> ${url}`, { method: config.method || 'GET', headers: config.headers, body: options.body });

    try {
      console.log('[BackendAPI] About to fetch...');
      const response = await fetchWithTimeout(url, config, 20000);
      const took = Date.now() - start;
      console.log('[BackendAPI] Response received:', response);
      
      // Verificar si la respuesta tiene contenido
      const contentType = response.headers.get('content-type');
      console.log('[BackendAPI] Content-Type:', contentType);
      
      let data;
      try {
        data = await response.json();
      } catch (err) {
        console.warn(`[BackendAPI] No JSON response from ${url}`, err);
        throw err;
      }
      
      console.log(`[BackendAPI] response <- ${url} (status: ${response.status}) took ${took}ms`);
      console.log('[BackendAPI] Response data:', data);

      if (!response.ok) {
        throw new Error(data.message || data.error || `HTTP ${response.status}`);
      }

      return data;
    } catch (error: any) {
      const took = Date.now() - start;
      if (error.name === 'AbortError') {
        console.error(`[BackendAPI] Timeout after ${took}ms calling ${url}`);
      } else {
        console.error(`[BackendAPI] Error calling ${url}:`, error, `(took ${took}ms)`);
      }
      throw error;
    }
  }

  // Auth methods
  async signUp(email: string, password: string, fullName: string) {
    const response = await this.makeRequest('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        full_name: fullName,
      }),
    });

    if (response.success && response.data?.tokens) {
      tokenStorage.setTokens(response.data.tokens);
    }

    return response;
  }

  async signIn(email: string, password: string) {
    const response = await this.makeRequest('/auth/signin', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
      }),
    });

    if (response.success && response.data?.tokens) {
      tokenStorage.setTokens(response.data.tokens);
    }

    return response;
  }

  async signOut() {
    try {
      await this.makeRequest('/auth/signout', {
        method: 'POST',
      });
    } finally {
      tokenStorage.clearTokens();
    }
  }

  async getCurrentUser() {
    return this.makeRequest('/auth/me');
  }

  // Hotels methods
  async getHotels(filters: any = {}) {
    const queryParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]: [string, any]) => {
      if (value !== undefined && value !== null && value !== '') {
        if (Array.isArray(value)) {
          value.forEach((v: any) => queryParams.append(key, String(v)));
        } else {
          queryParams.append(key, String(value));
        }
      }
    });

    const endpoint = `/hotels${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return this.makeRequest(endpoint);
  }

  async getHotelById(id: string) {
    return this.makeRequest(`/hotels/${id}`);
  }

  async createHotel(hotelData: any) {
    return this.makeRequest('/hotels', {
      method: 'POST',
      body: JSON.stringify(hotelData),
    });
  }

  async updateHotel(id: string, updates: any) {
    return this.makeRequest(`/hotels/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  // Rooms methods
  async getRooms(hotelId: string) {
    return this.makeRequest(`/rooms?hotelId=${hotelId}`);
  }

  async getRoomById(id: string) {
    return this.makeRequest(`/rooms/${id}`);
  }

  async createRoom(roomData: any) {
    return this.makeRequest('/rooms', {
      method: 'POST',
      body: JSON.stringify(roomData),
    });
  }

  async updateRoom(id: string, updates: any) {
    return this.makeRequest(`/rooms/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteRoom(id: string) {
    return this.makeRequest(`/rooms/${id}`, {
      method: 'DELETE',
    });
  }

  // Bookings methods
  async getBookings(filters: any = {}) {
    const queryParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]: [string, any]) => {
      if (value !== undefined && value !== null && value !== '') {
        queryParams.append(key, String(value));
      }
    });

    const endpoint = `/bookings${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return this.makeRequest(endpoint);
  }

  async getBookingById(id: string) {
    return this.makeRequest(`/bookings/${id}`);
  }

  async createBooking(bookingData: any) {
    return this.makeRequest('/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingData),
    });
  }

  async updateBookingStatus(id: string, status: string) {
    return this.makeRequest(`/bookings/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  async cancelBooking(id: string, reason?: string) {
    return this.makeRequest(`/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // Reviews methods
  async getReviews(hotelId: string) {
    return this.makeRequest(`/reviews?hotelId=${hotelId}`);
  }

  async createReview(reviewData: any) {
    return this.makeRequest('/reviews', {
      method: 'POST',
      body: JSON.stringify(reviewData),
    });
  }

  // Admin methods
  async getAdminMe() {
    return this.makeRequest('/admin/me');
  }

  async registerAdmin(adminData: any) {
    return this.makeRequest('/admin/register', {
      method: 'POST',
      body: JSON.stringify(adminData),
    });
  }

  // Upload methods
  async uploadRoomImage(file: File, hotelId: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('hotelId', hotelId);

    const tokens = tokenStorage.getTokens();
    const response = await fetch(`${this.baseUrl}/upload/room-image`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens?.access_token}`,
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || `HTTP ${response.status}`);
    }
    return data;
  }

  async removeUpload(bucket: string, path: string) {
    return this.makeRequest('/upload/remove', {
      method: 'POST',
      body: JSON.stringify({ bucket, path }),
    });
  }
}

// Instancia global del API
const api = new BackendAPI();
export { api as backendAPI };

// Funciones helper para compatibilidad con el código existente
export const signUp = async (email: string, password: string, fullName?: string) => {
  try {
    const response = await api.signUp(email, password, fullName || '');
    return { data: response.data, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    const response = await api.signIn(email, password);
    return { data: response.data, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const signOut = async () => {
  try {
    await api.signOut();
    return { error: null };
  } catch (error) {
    return { error };
  }
};

export const getTodaysHotels = async (amenitiesFilter?: string[]) => {
  try {
    const filters: any = {};
    if (amenitiesFilter && amenitiesFilter.length > 0) {
      filters.amenities = amenitiesFilter;
    }
    const response = await api.getHotels(filters);
    return { data: response.hotels, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getHotelsFiltered = async (opts: { amenities?: string[] } = {}) => {
  try {
    const response = await api.getHotels(opts);
    return { data: response.hotels, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getHotelById = async (id: string) => {
  try {
    const response = await api.getHotelById(id);
    return { data: response.hotel, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const createBooking = async (booking: {
  hotel_id: string;
  price_paid: number;
  confirmation_code?: string;
  room_name?: string;
}) => {
  try {
    const response = await api.createBooking({
      hotel_id: booking.hotel_id,
      total_public_price: booking.price_paid,
      room_name: booking.room_name,
      // El confirmation_code se genera en el backend
    });
    return { data: response.booking, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getUserBookings = async () => {
  try {
    const response = await api.getBookings();
    return { data: response.bookings, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

// Funciones admin
export const signInHotelAdmin = async (email: string, password: string) => {
  try {
    const response = await api.signIn(email, password);
    
    // Verificar si es admin de hotel
    if (response.success && response.data?.hotel_admin) {
      return { data: response.data.hotel_admin, error: null };
    } else {
      return { data: null, error: { message: 'Usuario no autorizado como administrador de hotel' } };
    }
  } catch (error) {
    return { data: null, error: { message: error instanceof Error ? error.message : 'Error desconocido' } };
  }
};

export const getCurrentHotelAdmin = async () => {
  try {
    const response = await api.getCurrentUser();
    if (response.success && response.data?.hotel_admin) {
      return { data: response.data.hotel_admin, error: null };
    } else {
      return { data: null, error: { message: 'No hay admin de hotel autenticado' } };
    }
  } catch (error) {
    return { data: null, error: { message: error instanceof Error ? error.message : 'Error desconocido' } };
  }
};

export const getHotelBookings = async (hotelId: string) => {
  try {
    const response = await api.getBookings({ hotel_id: hotelId });
    return { data: response.bookings, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getAllHotelBookings = async (hotelId: string) => {
  try {
    const response = await api.getBookings({ hotel_id: hotelId });
    return { data: response.bookings, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getBookingWithUserInfo = async (bookingId: string) => {
  try {
    const response = await api.getBookingById(bookingId);
    return { 
      data: { 
        booking: response.booking, 
        user: response.user 
      }, 
      error: response.success ? null : new Error(response.message) 
    };
  } catch (error) {
    return { data: null, error };
  }
};

export const updateBookingStatus = async (bookingId: string, status: string) => {
  try {
    const response = await api.updateBookingStatus(bookingId, status);
    return { data: response.booking, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getRoomsByHotelId = async (hotelId: string) => {
  try {
    const response = await api.getRooms(hotelId);
    return { data: response.rooms, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getAllRoomsByHotelId = async (hotelId: string) => {
  try {
    const response = await api.getRooms(hotelId);
    return { data: response.rooms, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const createRoom = async (room: any) => {
  try {
    const response = await api.createRoom(room);
    return { data: response.room, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const updateRoom = async (roomId: string, updates: any) => {
  try {
    const response = await api.updateRoom(roomId, updates);
    return { data: response.room, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const deleteRoom = async (roomId: string) => {
  try {
    const response = await api.deleteRoom(roomId);
    return { data: response.success, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const updateHotel = async (hotelId: string, updates: any) => {
  try {
    const response = await api.updateHotel(hotelId, updates);
    return { data: response.hotel, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

// Upload helpers
export const uploadImageToSupabase = async (file: File, bucket: string, path: string) => {
  try {
    // Para web, usamos el endpoint de upload del backend
    const response = await api.uploadRoomImage(file, bucket); // bucket = hotelId in this context
    return { 
      data: { 
        path: response.path, 
        url: response.url 
      }, 
      error: response.success ? null : new Error(response.message) 
    };
  } catch (error) {
    return { data: null, error };
  }
};

export const deleteImageFromSupabase = async (bucket: string, path: string) => {
  try {
    const response = await api.removeUpload(bucket, path);
    return { error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { error };
  }
};

// Funciones que aún no están implementadas en el backend (placeholders)
export const getAdminNotifications = async (hotelId: string) => {
  console.warn('getAdminNotifications not fully implemented in backend yet');
  return { data: [], error: null };
};

export const markNotificationAsRead = async (notificationId: string) => {
  console.warn('markNotificationAsRead not implemented in backend yet');
  return { error: null };
};

export const getPendingBookings = async (hotelId: string) => {
  try {
    const response = await api.getBookings({ hotel_id: hotelId, status: 'pending' });
    return { data: response.bookings, error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getHotelRatings = async (hotelId: string, limit: number = 20, offset: number = 0) => {
  try {
    const response = await api.getReviews(hotelId);
    return { data: response.reviews || [], error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

// Funciones de pago que necesitan implementación en backend
export const confirmBookingAndReleasePayment = async (bookingId: string) => {
  console.warn('confirmBookingAndReleasePayment not implemented in backend yet');
  return { success: false, error: 'Function not implemented in backend' };
};

export const processCheckIn = async (bookingId: string) => {
  console.warn('processCheckIn not implemented in backend yet');
  return { success: false, error: 'Function not implemented in backend' };
};

export const cancelBookingByUser = async (bookingId: string, reason: string) => {
  try {
    const response = await api.cancelBooking(bookingId, reason);
    return { 
      success: response.success, 
      booking: response.booking,
      canRefund: response.canRefund,
      refundAmount: response.refundAmount,
      message: response.message,
      error: response.success ? null : response.message 
    };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Error desconocido' };
  }
};

// Funciones adicionales que pueden necesitarse
export const getLastMinuteRooms = async (hotelId?: string) => {
  try {
    const filters: any = { lastminute_visible: true };
    if (hotelId) filters.hotel_id = hotelId;
    const response = await api.getRooms(hotelId || '');
    return { data: response.rooms?.filter((r: any) => r.lastminute_visible), error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};

export const getActiveRoomsByHotelId = async (hotelId: string) => {
  try {
    const response = await api.getRooms(hotelId);
    return { data: response.rooms?.filter((r: any) => r.is_active && r.is_visible), error: response.success ? null : new Error(response.message) };
  } catch (error) {
    return { data: null, error };
  }
};