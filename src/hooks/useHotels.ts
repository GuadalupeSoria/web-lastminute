// Hook para manejar hoteles - versión web compatible con lastminute-main
import { useState, useCallback } from 'react';
import { backendAPI } from '../lib/backendAPI';

// Interfaces basadas en los tipos de la base de datos
interface Hotel {
  id: string;
  name: string;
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
  price?: number;
  rating?: number;
  rooms?: Room[];
  hasVisibleRooms?: boolean;
  minRoomPrice?: number;
  distance?: number;
}

interface Room {
  id: string;
  hotel_id: string;
  name: string;
  type?: string;
  capacity?: number;
  standard_price: number;
  lastminute_discount?: number;
  images?: string[];
  description?: string;
  is_visible: boolean;
  is_active: boolean;
  lastminute_visible?: boolean;
}

interface HotelFilters {
  city?: string;
  country?: string;
  amenities?: string[];
  min_price?: number;
  max_price?: number;
  min_rating?: number;
  latitude?: number;
  longitude?: number;
  radius_km?: number;
  sort_by?: 'price' | 'rating' | 'distance' | 'name';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

// Hook principal para manejar hoteles (compatible con la API móvil)
export const useHotels = () => {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentFilters, setCurrentFilters] = useState<HotelFilters>({});
  
  // Estados adicionales para compatibilidad con la UI existente
  const [searchQuery, setSearchQuery] = useState('');
  const [amenitiesFilter, setAmenitiesFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'distance' | 'price' | 'rating'>('distance');

  // Cargar hoteles con filtros
  const loadHotels = useCallback(async (filters: HotelFilters = {}) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.getHotels(filters);
      
      if (response.success) {
        setHotels(response.hotels || []);
        setCurrentFilters(filters);
      } else {
        throw new Error(response.message || 'Error al cargar hoteles');
      }
    } catch (error: any) {
      console.error('Error al cargar hoteles:', error);
      setError(error.message || 'Error al cargar hoteles');
      setHotels([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cargar hoteles cercanos
  const loadNearbyHotels = useCallback(async (
    latitude: number, 
    longitude: number, 
    radiusKm: number = 50,
    additionalFilters: Omit<HotelFilters, 'latitude' | 'longitude' | 'radius_km'> = {}
  ) => {
    const filters: HotelFilters = {
      ...additionalFilters,
      latitude,
      longitude,
      radius_km: radiusKm,
      sort_by: 'distance',
      order: 'asc'
    };

    return loadHotels(filters);
  }, [loadHotels]);

  // Obtener hotel por ID
  const getHotelById = useCallback(async (hotelId: string): Promise<Hotel | null> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.getHotelById(hotelId);

      if (response.success) {
        return response.hotel;
      } else {
        throw new Error(response.message || 'Hotel no encontrado');
      }
    } catch (error: any) {
      console.error('Error al obtener hotel:', error);
      setError(error.message || 'Error al obtener hotel');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Filtrar hoteles por amenidades
  const filterByAmenities = useCallback((amenities: string[]) => {
    const filters: HotelFilters = {
      ...currentFilters,
      amenities,
    };
    return loadHotels(filters);
  }, [currentFilters, loadHotels]);

  // Filtrar hoteles por rango de precio
  const filterByPriceRange = useCallback((minPrice?: number, maxPrice?: number) => {
    const filters: HotelFilters = {
      ...currentFilters,
      min_price: minPrice,
      max_price: maxPrice,
    };
    return loadHotels(filters);
  }, [currentFilters, loadHotels]);

  // Filtrar hoteles por ubicación
  const filterByLocation = useCallback((city?: string, country?: string) => {
    const filters: HotelFilters = {
      ...currentFilters,
      city,
      country,
    };
    return loadHotels(filters);
  }, [currentFilters, loadHotels]);

  // Ordenar hoteles
  const sortHotels = useCallback((sortBy: 'price' | 'rating' | 'distance' | 'name', order: 'asc' | 'desc' = 'desc') => {
    const filters: HotelFilters = {
      ...currentFilters,
      sort_by: sortBy,
      order,
    };
    return loadHotels(filters);
  }, [currentFilters, loadHotels]);

  // Limpiar filtros
  const clearFilters = useCallback(() => {
    return loadHotels({});
  }, [loadHotels]);

  // Refrescar hoteles con filtros actuales
  const refresh = useCallback(() => {
    return loadHotels(currentFilters);
  }, [currentFilters, loadHotels]);

  // Calcular hoteles filtrados (aplicar filtros locales)
  const filteredHotels = hotels.filter(hotel => {
    // Filtro de búsqueda por nombre
    if (searchQuery && !hotel.name?.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    
    // Filtro de amenidades
    if (amenitiesFilter.length > 0) {
      const hotelAmenities = hotel.amenities || [];
      const hasAllAmenities = amenitiesFilter.every(filter => 
        hotelAmenities.includes(filter)
      );
      if (!hasAllAmenities) return false;
    }
    
    return true;
  });

  // Actualizar información del hotel
  const updateHotel = useCallback(async (hotelId: string, updates: Partial<Hotel>): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.updateHotel(hotelId, updates);

      if (response.success) {
        // Actualizar el hotel en la lista local si existe
        setHotels(prev => prev.map(hotel => 
          hotel.id === hotelId ? { ...hotel, ...updates } : hotel
        ));
        return true;
      } else {
        throw new Error(response.message || 'Error al actualizar hotel');
      }
    } catch (error: any) {
      console.error('Error al actualizar hotel:', error);
      setError(error.message || 'Error al actualizar hotel');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    // Estado
    hotels,
    isLoading,
    error,
    currentFilters,
    
    // Estados de UI
    searchQuery,
    setSearchQuery,
    amenitiesFilter,
    setAmenitiesFilter,
    sortBy,
    setSortBy,
    filteredHotels,

    // Funciones principales
    loadHotels,
    loadNearbyHotels,
    getHotelById,
    updateHotel,
    refresh,

    // Funciones de filtrado
    filterByAmenities,
    filterByPriceRange,
    filterByLocation,
    sortHotels,
    clearFilters,
  };
};

// Hook para manejar habitaciones
export const useRooms = () => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cargar habitaciones por hotel ID
  const loadRoomsByHotel = useCallback(async (hotelId: string) => {
    try {
      setIsLoading(true);
      setError(null);

      // Usar exactamente el mismo endpoint que lastminute-main
      const response = await backendAPI.getRooms(hotelId);

      if (response.success) {
        setRooms(response.data || []);
      } else {
        throw new Error(response.message || 'Error al cargar habitaciones');
      }
    } catch (error: any) {
      console.error('Error al cargar habitaciones:', error);
      setError(error.message || 'Error al cargar habitaciones');
      setRooms([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Crear habitación (requiere autenticación de admin)
  const createRoom = useCallback(async (roomData: Omit<Room, 'id'>) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.createRoom(roomData);

      if (response.success) {
        // Recargar habitaciones del hotel
        await loadRoomsByHotel(roomData.hotel_id);
        return response.data;
      } else {
        throw new Error(response.message || 'Error al crear habitación');
      }
    } catch (error: any) {
      console.error('Error al crear habitación:', error);
      setError(error.message || 'Error al crear habitación');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [loadRoomsByHotel]);

  // Actualizar habitación
  const updateRoom = useCallback(async (roomId: string, updates: Partial<Room>) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.updateRoom(roomId, updates);

      if (response.success) {
        // Recargar habitaciones del hotel
        const hotelId = updates.hotel_id || response.data?.hotel_id;
        if (hotelId) {
          await loadRoomsByHotel(hotelId);
        }
        return response.data;
      } else {
        throw new Error(response.message || 'Error al actualizar habitación');
      }
    } catch (error: any) {
      console.error('Error al actualizar habitación:', error);
      setError(error.message || 'Error al actualizar habitación');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [loadRoomsByHotel]);

  // Eliminar habitación
  const deleteRoom = useCallback(async (roomId: string, hotelId?: string) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await backendAPI.deleteRoom(roomId);

      if (response.success) {
        // Recargar habitaciones del hotel si se proporciona hotelId
        if (hotelId) {
          await loadRoomsByHotel(hotelId);
        } else {
          // Filtrar la habitación eliminada de la lista actual
          setRooms(prev => prev.filter(room => room.id !== roomId));
        }
        return true;
      } else {
        throw new Error(response.message || 'Error al eliminar habitación');
      }
    } catch (error: any) {
      console.error('Error al eliminar habitación:', error);
      setError(error.message || 'Error al eliminar habitación');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [loadRoomsByHotel]);

  return {
    // Estado
    rooms,
    isLoading,
    error,

    // Funciones
    loadRoomsByHotel,
    createRoom,
    updateRoom,
    deleteRoom,
  };
};

// Utilidades para hoteles (compatibles con lastminute-main)
export const hotelUtils = {
  // Calcular distancia entre dos puntos usando la fórmula de Haversine
  calculateDistance: (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return Infinity;
    
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  },

  // Obtener imagen principal del hotel
  getHotelMainImage: (hotel: Hotel): string => {
    if (hotel.cover_image) return hotel.cover_image;
    
    if (hotel.image) {
      if (Array.isArray(hotel.image) && hotel.image.length > 0) {
        return hotel.image[0];
      }
      if (typeof hotel.image === 'string') {
        return hotel.image;
      }
    }
    
    return 'https://via.placeholder.com/400x250/E5E7EB/9CA3AF?text=Hotel';
  },

  // Calcular precio mínimo de habitaciones
  getMinRoomPrice: (hotel: Hotel): number => {
    if (!hotel.rooms || hotel.rooms.length === 0) {
      return hotel.price || 0;
    }

    const visibleRooms = hotel.rooms.filter(room => room.is_active && room.is_visible);
    if (visibleRooms.length === 0) {
      return hotel.price || 0;
    }

    const prices = visibleRooms.map(room => {
      const basePrice = Number(room.standard_price || 0);
      const discount = Number(room.lastminute_discount || 50);
      return Math.round(basePrice * (1 - discount / 100));
    });

    return Math.min(...prices);
  },

  // Filtrar hoteles por distancia
  filterHotelsByDistance: (hotels: Hotel[], latitude: number, longitude: number, radiusKm: number): Hotel[] => {
    return hotels.filter(hotel => {
      if (!hotel.latitude || !hotel.longitude) return false;
      const distance = hotelUtils.calculateDistance(latitude, longitude, hotel.latitude, hotel.longitude);
      return distance <= radiusKm;
    });
  },

  // Ordenar hoteles por diferentes criterios
  sortHotels: (hotels: Hotel[], sortBy: 'price' | 'rating' | 'distance' | 'name', order: 'asc' | 'desc' = 'desc'): Hotel[] => {
    const sorted = [...hotels].sort((a, b) => {
      let valueA: number | string;
      let valueB: number | string;

      switch (sortBy) {
        case 'price':
          valueA = hotelUtils.getMinRoomPrice(a);
          valueB = hotelUtils.getMinRoomPrice(b);
          break;
        case 'rating':
          valueA = a.rating || 0;
          valueB = b.rating || 0;
          break;
        case 'distance':
          valueA = a.distance || Infinity;
          valueB = b.distance || Infinity;
          break;
        case 'name':
          valueA = a.name || '';
          valueB = b.name || '';
          break;
        default:
          return 0;
      }

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return order === 'asc' 
          ? valueA.localeCompare(valueB)
          : valueB.localeCompare(valueA);
      }

      const numA = Number(valueA);
      const numB = Number(valueB);
      
      return order === 'asc' ? numA - numB : numB - numA;
    });

    return sorted;
  }
};