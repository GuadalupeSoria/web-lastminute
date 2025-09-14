import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { 
  Calendar, 
  DollarSign, 
  Users, 
  TrendingUp,
  MapPin,
  Phone,
  Mail,
  Camera,
  Upload
} from 'lucide-react';
import { 
  getHotelBookings, 
  getAllRoomsByHotelId,
  updateHotel,
  uploadImageToSupabase 
} from '../lib/supabase';
import type { Booking, Room } from '../types/database';

export const Dashboard: React.FC = () => {
  const { admin } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditingHotel, setIsEditingHotel] = useState(false);
  interface HotelData {
    name: string;
    description: string;
    contact_phone: string;
    contact_email_public: string;
    country: string;
    province: string;
    location: string;
    city: string;
    latitude: number;
    longitude: number;
  }

  const [hotelData, setHotelData] = useState<HotelData>({
    name: admin?.hotel?.name || '',
    description: admin?.hotel?.description || '',
    contact_phone: admin?.hotel?.contact_phone || '',
    contact_email_public: admin?.hotel?.contact_email_public || '',
    country: admin?.hotel?.country || '',
  province: admin?.hotel?.province || '',
  location: admin?.hotel?.location || '',
    city: admin?.hotel?.city || '',
    latitude: admin?.hotel?.latitude || 0,
    longitude: admin?.hotel?.longitude || 0,
  });

  // Static lists for country -> provinces -> locations (minimal example)
  const countryData: Record<string, Record<string, string[]>> = {
    España: {
      'Madrid': ['Centro', 'Chamartín', 'Salamanca'],
      'Barcelona': ['Eixample', 'Gràcia', 'Gòtic'],
    },
    Argentina: {
      'Buenos Aires': ['Palermo', 'Recoleta', 'San Telmo'],
      'Córdoba': ['Nueva Córdoba', 'Centro'],
    },
    México: {
      'Ciudad de México': ['Polanco', 'Condesa', 'Roma'],
      'Jalisco': ['Guadalajara Centro', 'Zapopan'],
    }
  };

  const countries = Object.keys(countryData);
  const provincesForCountry = (country: string) => Object.keys(countryData[country] || {});
  const locationsForProvince = (country: string, province: string) => (countryData[country] && countryData[country][province]) || [];

  useEffect(() => {
    const loadDashboardData = async () => {
      if (!admin?.hotel_id) return;

      try {
        setLoading(true);
        
        // Load bookings
        const { data: bookingsData } = await getHotelBookings(admin.hotel_id);
        if (bookingsData) {
          setBookings(bookingsData);
        }

        // Load rooms
        const { data: roomsData } = await getAllRoomsByHotelId(admin.hotel_id);
        if (roomsData) {
          setRooms(roomsData);
        }
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, [admin?.hotel_id]);

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !admin?.hotel_id) return;

    try {
      const fileName = `cover-${Date.now()}.${file.name.split('.').pop()}`;
      const { data, error } = await uploadImageToSupabase(
        file, 
        'hotel-images', 
        `${admin.hotel_id}/${fileName}`
      );

      if (error) {
        console.error('Error uploading image:', error);
        return;
      }

      if (data) {
        // Update hotel with new cover image
        await updateHotel(admin.hotel_id, { cover_image: data.url });
        // Refresh page or update state
        window.location.reload();
      }
    } catch (error) {
      console.error('Error uploading image:', error);
    }
  };

  const handleSaveHotel = async () => {
    if (!admin?.hotel_id) return;

    try {
      await updateHotel(admin.hotel_id, hotelData);
      setIsEditingHotel(false);
      // Refresh page or update state
      window.location.reload();
    } catch (error) {
      console.error('Error updating hotel:', error);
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

  const todayBookings = bookings.filter(b => 
    new Date(b.date).toDateString() === new Date().toDateString()
  );
  const pendingBookings = bookings.filter(b => b.status === 'pending');
  // totalRevenue removed; revenue card no longer displayed

  // Hotel type and normalized hotel object
  type Hotel = {
    name?: string;
    description?: string;
    contact_phone?: string;
    contact_email_public?: string;
    country?: string;
    province?: string;
    location?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    cover_image?: string;
  };

  const hotel = admin ? (admin as unknown as { hotel?: Hotel }).hotel || null : null;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Calendar className="h-8 w-8 text-blue-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Reservas Hoy
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {todayBookings.length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Users className="h-8 w-8 text-yellow-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Pendientes
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {pendingBookings.length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          {/* Ingresos Totales card removed as requested */}

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-purple-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Habitaciones
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {rooms.length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        {/* Hotel Information */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-medium text-gray-900">
              Información del Hotel
            </h3>
            <button
              onClick={() => setIsEditingHotel(!isEditingHotel)}
              className="btn-primary"
            >
              {isEditingHotel ? 'Cancelar' : 'Editar'}
            </button>
          </div>

          {isEditingHotel ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Nombre del Hotel
                  </label>
                  <input
                    type="text"
                    value={hotelData.name}
                    onChange={(e) => setHotelData({...hotelData, name: e.target.value})}
                    className="input-field mt-1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={hotelData.city}
                    onChange={(e) => setHotelData({...hotelData, city: e.target.value})}
                    className="input-field mt-1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    País
                  </label>
                  <select
                    value={hotelData.country}
                    onChange={(e) => setHotelData({...hotelData, country: e.target.value, province: '', location: ''})}
                    className="input-field mt-1"
                  >
                    <option value="">Seleccionar país</option>
                    {countries.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Provincia / Estado
                  </label>
                  <select
                    value={hotelData.province}
                    onChange={(e) => setHotelData({...hotelData, province: e.target.value, location: ''})}
                    className="input-field mt-1"
                  >
                    <option value="">Seleccionar provincia</option>
                    {provincesForCountry(hotelData.country).map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Ubicación / Barrio
                  </label>
                  <select
                    value={hotelData.location}
                    onChange={(e) => setHotelData({...hotelData, location: e.target.value})}
                    className="input-field mt-1"
                  >
                    <option value="">Seleccionar ubicación</option>
                    {locationsForProvince(hotelData.country, hotelData.province).map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={hotelData.contact_phone}
                    onChange={(e) => setHotelData({...hotelData, contact_phone: e.target.value})}
                    className="input-field mt-1"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Descripción
                  </label>
                  <textarea
                    value={hotelData.description}
                    onChange={(e) => setHotelData({...hotelData, description: e.target.value})}
                    rows={3}
                    className="input-field mt-1"
                  />
                </div>
              </div>
              <div className="flex space-x-2">
                <button onClick={handleSaveHotel} className="btn-primary">
                  Guardar Cambios
                </button>
                <button 
                  onClick={() => setIsEditingHotel(false)} 
                  className="btn-secondary"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-center">
                  <MapPin className="h-5 w-5 text-gray-400 mr-2" />
                  <span className="text-gray-900">
                    {hotel?.city}, {hotel?.country}
                  </span>
                </div>
                <div className="flex items-center">
                  <Phone className="h-5 w-5 text-gray-400 mr-2" />
                  <span className="text-gray-900">
                    {hotel?.contact_phone || 'No configurado'}
                  </span>
                </div>
                <div className="flex items-center">
                  <Mail className="h-5 w-5 text-gray-400 mr-2" />
                  <span className="text-gray-900">
                    {hotel?.contact_email_public || admin?.email}
                  </span>
                </div>
              </div>
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">
                  Imagen de portada
                </h4>
                <div className="relative">
                  {hotel?.cover_image ? (
                    <img
                      src={hotel.cover_image}
                      alt="Hotel cover"
                      className="w-full h-32 object-cover rounded-lg"
                    />
                  ) : (
                    <div className="w-full h-32 bg-gray-200 rounded-lg flex items-center justify-center">
                      <Camera className="h-8 w-8 text-gray-400" />
                    </div>
                  )}
                  <label className="absolute bottom-2 right-2 bg-white p-2 rounded-full shadow-md cursor-pointer hover:bg-gray-50">
                    <Upload className="h-4 w-4 text-gray-600" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Recent Bookings */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-6">
            Reservas Recientes
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Código
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Fecha
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Estado
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Pendiente por pagar
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {bookings.slice(0, 5).map((booking) => (
                  <tr key={booking.id} className="table-row">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {booking.confirmation_code}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(booking.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`status-badge status-${booking.status}`}>
                        {booking.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {(() => {
                        const total = (booking as Booking).total_public_price ?? (booking as Booking).hotel_price ?? (booking as Booking).room?.standard_price ?? 0;
                        const paid = (booking as Booking).price_paid ?? 0;
                        const remaining = Math.max(total - paid, 0);
                        return `€${remaining.toFixed(2)}`;
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
};