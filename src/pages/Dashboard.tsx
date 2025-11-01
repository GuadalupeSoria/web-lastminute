import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { useHotels, useRooms } from '../hooks/useHotels';
import { useBookings } from '../hooks/useBookings';
import { Layout } from '../components/layout/Layout';
import {
  Calendar,
  Users,
  TrendingUp,
  MapPin,
  Phone,
  Mail,
  Edit
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Booking } from '../types/database';

export const Dashboard: React.FC = () => {
  const { t } = useTranslation();
  const { admin } = useAuth();
  const navigate = useNavigate();
  const { getHotelById } = useHotels();
  const { loadRoomsByHotel, rooms } = useRooms();
  const { loadHotelBookings, bookings } = useBookings();
  const [loading, setLoading] = useState(true);

  interface HotelData {
    name: string;
    description: string;
    contact_phone: string;
    contact_email_public: string;
    country: string;
    city: string;
    latitude: number;
    longitude: number;
    cover_image?: string;
    image?: string[];
    amenities?: string[];
  }

  const [hotelData, setHotelData] = useState<HotelData>({
    name: '',
    description: '',
    contact_phone: '',
    contact_email_public: '',
    country: '',
    city: '',
    latitude: 0,
    longitude: 0,
    cover_image: '',
    image: [],
    amenities: [],
  });

  const [stats, setStats] = useState({
    totalBookings: 0,
    pendingBookings: 0,
    confirmedBookings: 0,
    completedBookings: 0,
    totalRevenue: 0,
  });

  // Calcular estadísticas cuando cambien las reservas (como en lastminute-main)
  useEffect(() => {
    if (bookings.length > 0) {
      const totalBookings = bookings.length;
      const pendingBookings = bookings.filter(b => b.status === 'pending').length;
      const confirmedBookings = bookings.filter(b => b.status === 'confirmed').length;
      const completedBookings = bookings.filter(b => b.status === 'completed').length;
      const totalRevenue = bookings
        .filter(b => b.status === 'completed')
        .reduce((sum, b) => sum + (b.total_public_price || 0), 0);

      setStats({
        totalBookings,
        pendingBookings,
        confirmedBookings,
        completedBookings,
        totalRevenue,
      });
    }
  }, [bookings]);

  useEffect(() => {
    const loadDashboardData = async () => {
      if (!admin?.hotel_id) {
        console.log('No hotel_id available');
        return;
      }

      try {
        setLoading(true);
        console.log('Loading dashboard data for hotel:', admin.hotel_id);
        console.log('Admin object:', admin);
        console.log('Admin hotel:', admin.hotel);
        
        // Usar admin.hotel si existe (viene del /auth/me), sino hacer llamada
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let hotelData: any = admin.hotel;
        
        if (!hotelData) {
          console.log('No hotel in admin object, fetching from API...');
          hotelData = await getHotelById(admin.hotel_id);
        } else {
          console.log('✅ Using hotel data from admin object');
        }
          
        if (hotelData) {
          console.log('Hotel data loaded:', hotelData);
          setHotelData({
            name: hotelData.name || '',
            description: hotelData.description || '',
            contact_phone: hotelData.contact_phone || '',
            contact_email_public: hotelData.contact_email_public || '',
            country: hotelData.country || '',
            city: hotelData.city || '',
            latitude: hotelData.latitude || 0,
            longitude: hotelData.longitude || 0,
            cover_image: hotelData.cover_image || '',
            image: Array.isArray(hotelData.image) ? hotelData.image : [],
            amenities: Array.isArray(hotelData.amenities) ? hotelData.amenities : [],
          });
        } else {
          console.error('Error loading hotel data: Hotel not found');
        }
        
        // Load bookings usando el hook
        await loadHotelBookings(admin.hotel_id);
        
        // Load rooms usando el hook  
        await loadRoomsByHotel(admin.hotel_id);
        
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin?.hotel_id]);

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  // const todayBookings = bookings.filter(b => 
  //   new Date(b.date).toDateString() === new Date().toDateString()
  // );
  // const pendingBookings = bookings.filter(b => b.status === 'pending');
  // totalRevenue removed; revenue card no longer displayed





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
                    {t('dashboard.reservas_totales')}
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {stats.totalBookings}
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
                    {t('dashboard.pendientes')}
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {stats.pendingBookings}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-purple-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    {t('dashboard.habitaciones')}
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {rooms.length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-8 w-8 text-green-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    {t('dashboard.ingresos_totales')}
                  </dt>
                  <dd className="text-lg font-medium text-gray-900">
                    ${stats.totalRevenue.toFixed(2)}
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
              {t('dashboard.informacion_hotel')}
            </h3>
            <button
              onClick={() => navigate('/hotel')}
              className="btn-primary flex items-center"
            >
              <Edit className="w-4 h-4 mr-2" />
              {t('dashboard.gestionar_hotel')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">
                  {hotelData?.name || t('dashboard.hotel_sin_nombre')}
                </h4>
                <p className="text-gray-600 text-sm">
                  {hotelData?.description || t('dashboard.sin_descripcion')}
                </p>
              </div>
              <div className="flex items-center">
                <MapPin className="h-5 w-5 text-gray-400 mr-2" />
                <span className="text-gray-900">
                  {hotelData?.city || t('dashboard.city')}, {hotelData?.country || t('dashboard.country')}
                </span>
              </div>
              <div className="flex items-center">
                <Phone className="h-5 w-5 text-gray-400 mr-2" />
                <span className="text-gray-900">
                  {hotelData?.contact_phone || t('dashboard.no_configured')}
                </span>
              </div>
              <div className="flex items-center">
                <Mail className="h-5 w-5 text-gray-400 mr-2" />
                <span className="text-gray-900">
                  {hotelData?.contact_email_public || admin?.email}
                </span>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-2">{t('dashboard.cover_image')}</h4>
              <div className="relative">
                {hotelData?.cover_image ? (
                  <img
                    src={hotelData.cover_image}
                    alt="Hotel cover"
                    className="w-full h-32 object-cover rounded-lg"
                  />
                ) : (
                  <div className="w-full h-32 bg-gray-200 rounded-lg flex items-center justify-center">
                    <span className="text-gray-400">{t('dashboard.sin_imagen')}</span>
                  </div>
                )}
              </div>
              {hotelData?.image && hotelData.image.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs text-gray-500">
                    {t('dashboard.gallery_count', { count: hotelData.image.length })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Bookings */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-6">
            {t('dashboard.recent_bookings')}
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {t('dashboard.code')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {t('dashboard.date')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {t('dashboard.status')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {t('dashboard.pending_payment')}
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
                          {t(`bookings.status.${booking.status}`) || booking.status}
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