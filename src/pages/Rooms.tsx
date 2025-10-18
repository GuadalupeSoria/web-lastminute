import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { 
  Plus, 
  Edit3, 
  Trash2, 
  Eye, 
  EyeOff,
  Upload,
  X
} from 'lucide-react';
import { 
  getAllRoomsByHotelId,
  createRoom,
  updateRoom,
  deleteRoom,
  uploadImageToSupabase
} from '../lib/supabase';
import type { Room } from '../types/database';

export const Rooms: React.FC = () => {
  const { t } = useTranslation();
  const { admin } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    type: '',
    capacity: 2,
    standard_price: 0,
    lastminute_discount: 0,
    description: '',
    is_visible: true,
    lastminute_visible: true,
  });

  const [uploadingImages, setUploadingImages] = useState<File[]>([]);

  useEffect(() => {
    const loadRooms = async () => {
      if (!admin?.hotel_id) return;

      try {
        setLoading(true);
        const { data } = await getAllRoomsByHotelId(admin.hotel_id);
        if (data) {
          setRooms(data);
        }
      } catch (error) {
        console.error('Error loading rooms:', error);
      } finally {
        setLoading(false);
      }
    };

    loadRooms();
  }, [admin?.hotel_id]);

  const resetForm = () => {
    setFormData({
      name: '',
      type: '',
      capacity: 2,
      standard_price: 0,
      lastminute_discount: 0,
      description: '',
      is_visible: true,
      lastminute_visible: true,
    });
    setUploadingImages([]);
  };

  const handleCreateRoom = () => {
    resetForm();
    setEditingRoom(null);
    setIsCreateModalOpen(true);
  };

  const handleEditRoom = (room: Room) => {
    setFormData({
      name: room.name,
      type: room.type || '',
      capacity: room.capacity || 2,
      standard_price: room.standard_price,
      lastminute_discount: room.lastminute_discount || 0,
      description: room.description || '',
      is_visible: room.is_visible ?? true,
      lastminute_visible: room.lastminute_visible ?? true,
    });
    setEditingRoom(room);
    setIsCreateModalOpen(true);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setUploadingImages(prev => [...prev, ...files]);
  };

  const removeImage = (index: number) => {
    setUploadingImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admin?.hotel_id) return;

    try {
      setIsSubmitting(true);
      
      // Upload images first
      const imageUrls: string[] = [];
      for (const file of uploadingImages) {
        const fileName = `room-${Date.now()}-${file.name}`;
        const { data, error } = await uploadImageToSupabase(
          file,
          'room-images',
          `${admin.hotel_id}/${fileName}`
        );
        if (!error && data) {
          imageUrls.push(data.url);
        }
      }

      const roomData = {
        ...formData,
        hotel_id: admin.hotel_id,
        images: editingRoom ? [...(editingRoom.images || []), ...imageUrls] : imageUrls,
      };
      // Ensure type is valid for DB constraint
      if (!roomData.type) roomData.type = 'individual';

      if (editingRoom) {
        // Update existing room
        await updateRoom(editingRoom.id, roomData);
        setRooms(prev => prev.map(room => 
          room.id === editingRoom.id ? { ...room, ...roomData } : room
        ));
      } else {
        // Create new room
        console.log('Creating room with payload:', roomData);
        const { data, error } = await createRoom(roomData);
        console.log('createRoom response:', { data, error });
        if (error) {
          console.error('Error from createRoom:', error);
        }
        if (data) {
          setRooms(prev => [...prev, data]);
        }
      }

      setIsCreateModalOpen(false);
      resetForm();
    } catch (error) {
      console.error('Error saving room:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!confirm(t('rooms.delete_confirm'))) return;

    try {
      await deleteRoom(roomId);
      setRooms(prev => prev.filter(room => room.id !== roomId));
    } catch (error) {
      console.error('Error deleting room:', error);
    }
  };

  const toggleVisibility = async (room: Room, field: 'is_visible' | 'lastminute_visible') => {
    try {
      const newValue = !room[field];
      await updateRoom(room.id, { [field]: newValue });
      setRooms(prev => prev.map(r => 
        r.id === room.id ? { ...r, [field]: newValue } : r
      ));
    } catch (error) {
      console.error('Error updating room visibility:', error);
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
        {/* Header */}
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-semibold text-gray-900">{t('rooms.manage_rooms')}</h1>
          <button
            onClick={handleCreateRoom}
            className="btn-primary flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>{t('rooms.new_room')}</span>
          </button>
        </div>

        {/* Rooms Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map((room) => (
            <div key={room.id} className="card">
              {/* Room Image */}
              <div className="h-48 bg-gray-200 rounded-lg mb-4 flex items-center justify-center overflow-hidden">
                {room.images && room.images.length > 0 ? (
                  <img
                    src={room.images[0]}
                    alt={room.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-gray-400">{t('rooms.no_image')}</span>
                )}
              </div>

              {/* Room Info */}
              <div className="space-y-2">
                <div className="flex justify-between items-start">
                  <h3 className="text-lg font-medium text-gray-900">{room.name}</h3>
                  <div className="flex space-x-1">
                    <button
                      onClick={() => toggleVisibility(room, 'is_visible')}
                      className={`p-1 rounded ${room.is_visible ? 'text-green-600' : 'text-gray-400'}`}
                      title={room.is_visible ? t('rooms.visible') : t('rooms.hidden')}
                    >
                      {room.is_visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      onClick={() => handleEditRoom(room)}
                      className="p-1 text-blue-600 hover:text-blue-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteRoom(room.id)}
                      className="p-1 text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-gray-600">{room.type}</p>
                <p className="text-sm text-gray-500">{t('rooms.capacity')}: {room.capacity || 2} {t('rooms.people')}</p>
                
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-lg font-semibold text-gray-900">
                      €{room.standard_price}
                    </span>
                    {room.lastminute_discount && room.lastminute_discount > 0 && (
                      <span className="text-sm text-green-600 ml-2">
                        -{room.lastminute_discount}% {t('rooms.off')}
                      </span>
                    )}
                  </div>
                  {room.lastminute_visible && (
                    <span className="px-2 py-1 bg-orange-100 text-orange-800 text-xs rounded-full">
                      {t('rooms.last_minute')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {rooms.length === 0 && (
            <div className="text-center py-12">
            <h3 className="mt-2 text-sm font-medium text-gray-900">{t('rooms.no_rooms')}</h3>
              <p className="mt-1 text-sm text-gray-500">
                {t('rooms.create_first_room')}
              </p>
            <div className="mt-6">
              <button onClick={handleCreateRoom} className="btn-primary">
                <Plus className="h-4 w-4 mr-2" />
                {t('rooms.new_room')}
              </button>
            </div>
          </div>
        )}

        {/* Create/Edit Modal */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-10 mx-auto p-5 border w-full max-w-2xl shadow-lg rounded-md bg-white">
              <div className="mt-3">
                  <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium text-gray-900">
                    {editingRoom ? t('rooms.edit_room') : t('rooms.new_room')}
                  </h3>
                  <button
                    onClick={() => setIsCreateModalOpen(false)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.name')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        className="input-field mt-1"
                        placeholder={t('rooms.placeholder_example')}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.type')}
                      </label>
                      <select
                        value={formData.type}
                        onChange={(e) => setFormData({...formData, type: e.target.value})}
                        className="input-field mt-1"
                      >
                        <option value="">{t('rooms.select_type')}</option>
                        <option value="individual">{t('rooms.type_individual')}</option>
                        <option value="doble">{t('rooms.type_double')}</option>
                        <option value="suite">{t('rooms.type_suite')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.capacity')}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={formData.capacity}
                        onChange={(e) => setFormData({...formData, capacity: parseInt(e.target.value)})}
                        className="input-field mt-1"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.standard_price')} *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        value={formData.standard_price}
                        onChange={(e) => setFormData({...formData, standard_price: parseFloat(e.target.value)})}
                        className="input-field mt-1"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.lastminute_discount')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={formData.lastminute_discount}
                        onChange={(e) => setFormData({...formData, lastminute_discount: parseFloat(e.target.value)})}
                        className="input-field mt-1"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                        {t('rooms.description')}
                      </label>
                    <textarea
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      rows={3}
                      className="input-field mt-1"
                      placeholder={t('rooms.description_placeholder')}
                    />
                  </div>

                  {/* Image Upload */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('rooms.images')}
                    </label>
                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                        id="room-images"
                      />
                      <label
                        htmlFor="room-images"
                        className="cursor-pointer flex flex-col items-center"
                      >
                        <Upload className="h-8 w-8 text-gray-400" />
                        <span className="mt-2 text-sm text-gray-600">
                          {t('rooms.click_to_upload')}
                        </span>
                      </label>
                    </div>

                    {/* Preview uploaded images */}
                    {uploadingImages.length > 0 && (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {uploadingImages.map((file, index) => (
                          <div key={index} className="relative">
                            <img
                              src={URL.createObjectURL(file)}
                              alt={`Preview ${index}`}
                              className="w-full h-20 object-cover rounded"
                            />
                            <button
                              type="button"
                              onClick={() => removeImage(index)}
                              className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-1"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Visibility Settings */}
                  <div className="flex space-x-4">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.is_visible}
                        onChange={(e) => setFormData({...formData, is_visible: e.target.checked})}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">{t('rooms.visible')}</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.lastminute_visible}
                        onChange={(e) => setFormData({...formData, lastminute_visible: e.target.checked})}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">{t('rooms.last_minute')}</span>
                    </label>
                  </div>

                  <div className="flex justify-end space-x-2 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsCreateModalOpen(false)}
                      className="btn-secondary"
                    >
                      {t('rooms.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-primary"
                    >
                      {isSubmitting ? t('rooms.saving') : (editingRoom ? t('rooms.update') : t('rooms.create'))}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};