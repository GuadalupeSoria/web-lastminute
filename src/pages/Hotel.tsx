import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { Upload, X, MapPin, Save } from 'lucide-react';
import { updateHotel, uploadImageToSupabase } from '../lib/supabase';
import HotelReviews from '../components/hotel/HotelReviews';
import { supabase } from '../lib/supabase';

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
  checkout_time?: string;
}

export const Hotel: React.FC = () => {
  const { t } = useTranslation();
  const { admin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<{display_name: string, lat: string, lon: string}[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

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
    checkout_time: '',
  });

  // Amenities options
  const AMENITIES_OPTIONS = [
    t('hotel.amenities.wifi'),
    t('hotel.amenities.parking'),
    t('hotel.amenities.pool'),
    t('hotel.amenities.breakfast'),
    t('hotel.amenities.ac'),
    t('hotel.amenities.accessible'),
    t('hotel.amenities.pets'),
    t('hotel.amenities.gym'),
    t('hotel.amenities.restaurant')
  ];

  // Static lists for country
  const countries = [
    'España', 'Argentina', 'México', 'Colombia', 'Chile', 'Perú', 
    'Uruguay', 'Paraguay', 'Bolivia', 'Ecuador', 'Venezuela', 'Panamá', 
    'Costa Rica', 'Guatemala', 'El Salvador', 'Honduras', 'Nicaragua', 
    'República Dominicana', 'Puerto Rico', 'Cuba'
  ];

  // Ciudades por país
  const citiesByCountry: { [key: string]: string[] } = {
    'España': ['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Zaragoza', 'Málaga', 'Murcia', 'Palma', 'Las Palmas', 'Bilbao'],
    'Argentina': ['Buenos Aires', 'Córdoba', 'Rosario', 'Mendoza', 'Tucumán', 'La Plata', 'Mar del Plata', 'Salta', 'Santa Fe', 'San Juan'],
    'México': ['Ciudad de México', 'Guadalajara', 'Monterrey', 'Puebla', 'Tijuana', 'León', 'Juárez', 'Torreón', 'Querétaro', 'Mérida'],
    'Colombia': ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Cúcuta', 'Bucaramanga', 'Pereira', 'Santa Marta', 'Ibagué'],
    'Chile': ['Santiago', 'Valparaíso', 'Concepción', 'La Serena', 'Antofagasta', 'Temuco', 'Rancagua', 'Talca', 'Arica', 'Chillán'],
    'Perú': ['Lima', 'Arequipa', 'Trujillo', 'Chiclayo', 'Huancayo', 'Piura', 'Iquitos', 'Cusco', 'Chimbote', 'Tacna'],
  };

  useEffect(() => {
    const loadHotelData = async () => {
      if (!admin?.hotel_id) {
        console.log('❌ Web: No admin or hotel_id found:', { admin, hotel_id: admin?.hotel_id });
        return;
      }

      console.log('🔍 Web: Loading data for hotel ID:', admin.hotel_id);

      try {
        setLoading(true);
        
        // Load hotel data
        const { data: hotelData, error: hotelError } = await supabase
          .from('hotels')
          .select('*')
          .eq('id', admin.hotel_id)
          .single();
          
        if (!hotelError && hotelData) {
          console.log('🔄 Web: RAW hotel data from Supabase:', hotelData);
          console.log('🔄 Web: Loading hotel data from DB:', {
            cover_image: hotelData.cover_image,
            image: hotelData.image,
            imageCount: Array.isArray(hotelData.image) ? hotelData.image.length : 0,
            imageType: typeof hotelData.image,
            imageIsArray: Array.isArray(hotelData.image),
            fullImageData: hotelData.image,
            imageRawValue: JSON.stringify(hotelData.image)
          });

          const parseImages = (val: unknown): string[] => {
            if (!val) return [];
            if (Array.isArray(val)) return val.filter(Boolean) as string[];
            if (typeof val === 'string') {
              try {
                const parsed = JSON.parse(val);
                if (Array.isArray(parsed)) return parsed.filter(Boolean) as string[];
              } catch {
                // not JSON, fallback to single string
                return [val].filter(Boolean) as string[];
              }
            }
            return [];
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const row = hotelData as unknown as Record<string, any>;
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
            image: parseImages(hotelData.image),
            amenities: Array.isArray(hotelData.amenities) ? hotelData.amenities : [],
            checkout_time: row.checkout_time || '',
          });
        }
      } catch (error) {
        console.error('Error loading hotel data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadHotelData();
  }, [admin]);

  // Suscripción en tiempo real para sincronizar cambios
  useEffect(() => {
    if (!admin?.hotel_id) return;

    const channel = supabase
      .channel(`hotel-${admin.hotel_id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'hotels',
          filter: `id=eq.${admin.hotel_id}`,
        },
        async (payload) => {
          console.log('🔄 Web: Hotel updated in realtime:', payload);
          console.log('🔄 Web: Realtime payload new data:', payload.new);
          
          // Refrescar los datos del hotel
          const { data: updatedHotel, error } = await supabase
            .from('hotels')
            .select('*')
            .eq('id', admin.hotel_id)
            .single();

          if (!error && updatedHotel) {
            console.log('🔄 Web: Updated hotel data from realtime:', {
              cover_image: updatedHotel.cover_image,
              image: updatedHotel.image,
              imageCount: Array.isArray(updatedHotel.image) ? updatedHotel.image.length : 0
            });
            
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const updatedRow = updatedHotel as unknown as Record<string, any>;
            setHotelData({
              name: updatedHotel.name || '',
              description: updatedHotel.description || '',
              contact_phone: updatedHotel.contact_phone || '',
              contact_email_public: updatedHotel.contact_email_public || '',
              country: updatedHotel.country || '',
              city: updatedHotel.city || '',
              latitude: updatedHotel.latitude || 0,
              longitude: updatedHotel.longitude || 0,
              cover_image: updatedHotel.cover_image || '',
              image: Array.isArray(updatedHotel.image) ? updatedHotel.image : [],
              amenities: Array.isArray(updatedHotel.amenities) ? updatedHotel.amenities : [],
              checkout_time: updatedRow.checkout_time || '',
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [admin?.hotel_id]);

  // Debug: Log gallery rendering info
  React.useEffect(() => {
    console.log('🖼️ Web: Gallery render check:', {
      imageData: hotelData.image,
      imageType: typeof hotelData.image,
      isArray: Array.isArray(hotelData.image),
      length: hotelData.image?.length || 0,
      shouldShowImages: hotelData.image && Array.isArray(hotelData.image) && hotelData.image.length > 0
    });
  }, [hotelData.image]);

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>, isCover: boolean = false) => {
    const file = event.target.files?.[0];
    if (!file || !admin?.hotel_id) return;

    try {
      if (isCover) setUploadingCover(true);
      else setUploadingGallery(true);

      const fileName = `${isCover ? 'cover' : 'gallery'}-${Date.now()}.${file.name.split('.').pop()}`;
      const { data, error } = await uploadImageToSupabase(
        file, 
        'hotels', 
        `${admin.hotel_id}/${fileName}`
      );

      if (error) {
        console.error('Error uploading image:', error);
        return;
      }

      if (data) {
        if (isCover) {
          const newCoverImage = data.url;
          console.log('📸 Web: Saving cover image:', newCoverImage);
          setHotelData(prev => ({ ...prev, cover_image: newCoverImage }));
          // Guardar cover image inmediatamente
          await updateHotel(admin.hotel_id, { cover_image: newCoverImage });
        } else {
          const newImageArray = [...(hotelData.image || []), data.url];
          console.log('📸 Web: Saving gallery image:', {
            newUrl: data.url,
            previousImages: hotelData.image,
            newImageArray,
            arrayLength: newImageArray.length
          });
          setHotelData(prev => ({ 
            ...prev, 
            image: newImageArray
          }));
          // Guardar array de imágenes inmediatamente
          await updateHotel(admin.hotel_id, { image: newImageArray });
          console.log('📸 Web: Gallery image saved to DB');
        }
      }
    } catch (error) {
      console.error('Error uploading image:', error);
    } finally {
      if (isCover) setUploadingCover(false);
      else setUploadingGallery(false);
    }
  };

  const removeGalleryImage = async (index: number) => {
    const newImageArray = hotelData.image?.filter((_, i) => i !== index) || [];
    console.log('🗑️ Web: Removing gallery image:', {
      removedIndex: index,
      previousImages: hotelData.image,
      newImageArray,
      newLength: newImageArray.length
    });
    
    setHotelData(prev => ({
      ...prev,
      image: newImageArray
    }));
    
    // Guardar cambio inmediatamente
    if (admin?.hotel_id) {
      await updateHotel(admin.hotel_id, { image: newImageArray });
      console.log('🗑️ Web: Gallery image removal saved to DB');
    }
  };

  const toggleAmenity = (amenity: string) => {
    setHotelData(prev => ({
      ...prev,
      amenities: prev.amenities?.includes(amenity) 
        ? prev.amenities.filter(a => a !== amenity)
        : [...(prev.amenities || []), amenity]
    }));
  };

  const searchLocationSuggestions = async (query: string) => {
    if (!query.trim() || query.length < 3) {
      setLocationSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    
    try {
      // Obtener código de país para filtrar
      const getCountryCode = (country: string): string => {
        const countryMap: { [key: string]: string } = {
          'España': 'es', 'Argentina': 'ar', 'México': 'mx', 'Colombia': 'co', 
          'Chile': 'cl', 'Perú': 'pe', 'Uruguay': 'uy', 'Paraguay': 'py',
          'Bolivia': 'bo', 'Ecuador': 'ec', 'Venezuela': 've', 'Panamá': 'pa',
          'Costa Rica': 'cr', 'Guatemala': 'gt', 'El Salvador': 'sv', 
          'Honduras': 'hn', 'Nicaragua': 'ni', 'República Dominicana': 'do',
          'Puerto Rico': 'pr', 'Cuba': 'cu',
        };
        return countryMap[country] || '';
      };

      const countryCode = getCountryCode(hotelData.country);
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=${countryCode}&limit=5&addressdetails=1`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data && data.length > 0) {
        setLocationSuggestions(data);
        setShowSuggestions(true);
      } else {
        setLocationSuggestions([]);
        setShowSuggestions(false);
      }
    } catch (error) {
      console.error('Error buscando ubicaciones:', error);
      setLocationSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const selectLocation = (suggestion: {display_name: string, lat: string, lon: string}) => {
    // Extraer ciudad del display_name
    const parts = suggestion.display_name.split(',');
    const cityName = parts[0]?.trim();
    
    setHotelData(prev => ({
      ...prev,
      latitude: parseFloat(suggestion.lat),
      longitude: parseFloat(suggestion.lon),
      city: cityName || prev.city, // Actualizar ciudad si se puede extraer
    }));
    setLocationSearch(suggestion.display_name);
    setShowSuggestions(false);
    setLocationSuggestions([]);
  };

  const handleSaveHotel = async () => {
    if (!admin?.hotel_id) return;

    try {
      setSaving(true);
      // allow additional fields like checkout_time even if DB types are not yet updated
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await updateHotel(admin.hotel_id, hotelData as any);
      
  // Mostrar mensaje de éxito
  alert(t('hotel.info_saved'));
    } catch (error) {
      console.error('Error updating hotel:', error);
  alert(t('hotel.info_save_error'));
    } finally {
      setSaving(false);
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
        {/* Cover Image */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            {t('hotel.cover_image')}
          </h3>
          <div className="flex items-center space-x-4">
            {hotelData.cover_image && (
              <img 
                src={hotelData.cover_image} 
                alt="Cover" 
                className="w-32 h-20 object-cover rounded-lg"
                onLoad={() => console.log('✅ Web: Cover image loaded:', hotelData.cover_image)}
                onError={(e) => console.error('❌ Web: Cover image failed:', hotelData.cover_image, e)}
              />
            )}
            <div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageUpload(e, true)}
                disabled={uploadingCover}
                className="hidden"
                id="cover-upload"
              />
              <label
                htmlFor="cover-upload"
                className="btn-secondary cursor-pointer inline-flex items-center"
              >
                <Upload className="w-4 h-4 mr-2" />
                {uploadingCover ? t('hotel.uploading') : t('hotel.change_cover')}
              </label>
            </div>
          </div>
        </div>

        {/* Gallery */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            {t('hotel.gallery_title', { count: hotelData.image?.length || 0 })}
          </h3>
          <div className="grid grid-cols-4 gap-4 mb-4">
            {hotelData.image?.map((url, index) => (
              <div key={index} className="relative">
                <img 
                  src={url} 
                  alt={`Gallery ${index}`} 
                  className="w-full h-20 object-cover rounded-lg"
                  onLoad={() => console.log(`✅ Web: Gallery image ${index} loaded:`, url)}
                  onError={(e) => console.error(`❌ Web: Gallery image ${index} failed:`, url, e)}
                />
                <button
                  onClick={() => removeGalleryImage(index)}
                  className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload(e, false)}
              disabled={uploadingGallery}
              className="hidden"
              id="gallery-upload"
            />
            <label
              htmlFor="gallery-upload"
              className="btn-secondary cursor-pointer inline-flex items-center"
            >
              <Upload className="w-4 h-4 mr-2" />
                {uploadingGallery ? t('hotel.uploading') : t('hotel.add_image')}
            </label>
          </div>
        </div>

        {/* Basic Info */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">{t('hotel.basic_info')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('hotel.name')}</label>
              <input
                type="text"
                value={hotelData.name}
                onChange={(e) => setHotelData({...hotelData, name: e.target.value})}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.contact_phone')}
              </label>
              <input
                type="tel"
                value={hotelData.contact_phone}
                onChange={(e) => setHotelData({...hotelData, contact_phone: e.target.value})}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.contact_email')}
              </label>
              <input
                type="email"
                value={hotelData.contact_email_public}
                onChange={(e) => setHotelData({...hotelData, contact_email_public: e.target.value})}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.checkout_time_placeholder')}
              </label>
              <input
                type="time"
                value={hotelData.checkout_time || ''}
                onChange={(e) => setHotelData({...hotelData, checkout_time: e.target.value})}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.country')}
              </label>
              <select
                value={hotelData.country}
                onChange={(e) => setHotelData({...hotelData, country: e.target.value, city: ''})}
                className="input-field"
              >
                <option value="">Seleccionar país</option>
                {countries.map(country => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.city')}
              </label>
              <select
                value={hotelData.city}
                onChange={(e) => setHotelData({...hotelData, city: e.target.value})}
                className="input-field"
                disabled={!hotelData.country}
              >
                <option value="">Seleccionar ciudad</option>
                {hotelData.country && citiesByCountry[hotelData.country]?.map(city => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <MapPin className="w-4 h-4 inline mr-1" />
                {t('hotel.search_location')}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={locationSearch}
                  onChange={(e) => {
                    setLocationSearch(e.target.value);
                    searchLocationSuggestions(e.target.value);
                  }}
                  placeholder={t('hotel.search_placeholder')}
                  className="input-field"
                />
                {showSuggestions && locationSuggestions.length > 0 && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {locationSuggestions.map((suggestion, index) => (
                      <button
                        key={index}
                        onClick={() => selectLocation(suggestion)}
                        className="w-full text-left px-4 py-2 hover:bg-gray-100 border-b border-gray-100 last:border-b-0"
                      >
                        {suggestion.display_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.latitude')}
              </label>
              <input
                type="number"
                step="any"
                value={hotelData.latitude}
                onChange={(e) => setHotelData({...hotelData, latitude: parseFloat(e.target.value) || 0})}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('hotel.longitude')}
              </label>
              <input
                type="number"
                step="any"
                value={hotelData.longitude}
                onChange={(e) => setHotelData({...hotelData, longitude: parseFloat(e.target.value) || 0})}
                className="input-field"
              />
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            {t('hotel.description_title')}
          </h3>
          <textarea
            value={hotelData.description}
            onChange={(e) => setHotelData({...hotelData, description: e.target.value})}
            rows={4}
            className="input-field resize-none"
            placeholder={t('hotel.description_placeholder')}
          />
        </div>

        {/* Amenities */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            {t('hotel.amenities_title')}
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {AMENITIES_OPTIONS.map((amenity) => (
              <label key={amenity} className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hotelData.amenities?.includes(amenity) || false}
                  onChange={() => toggleAmenity(amenity)}
                  className="rounded border-gray-300 text-blue-600 shadow-sm focus:border-blue-300 focus:ring focus:ring-blue-200 focus:ring-opacity-50"
                />
                <span className="text-sm text-gray-700">{amenity}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            onClick={handleSaveHotel}
            disabled={saving}
            className="btn-primary flex items-center"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? t('hotel.saving') : t('hotel.save_changes')}
          </button>
        </div>

        {/* Reviews */}
        {admin?.hotel_id && (
          <div className="mt-6">
            <HotelReviews hotelId={admin.hotel_id} />
          </div>
        )}
      </div>
    </Layout>
  );
};