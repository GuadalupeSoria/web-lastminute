import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useBookings } from '../hooks/useBookings';
import { Layout } from '../components/layout/Layout';
import { 
  Camera,
  StopCircle,
  Scan,
  CheckCircle,
  XCircle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode, Html5QrcodeScanner } from 'html5-qrcode';

// Tipo compatible con el hook
type BookingType = {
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
  qr_code?: string;
  guests?: number;
  room?: { standard_price?: number; [key: string]: unknown };
};

export const QRScanner: React.FC = () => {
  const { admin } = useAuth();
  const { t } = useTranslation();
  const { bookings, loadHotelBookings, getBookingById, updateBookingStatus, isLoading } = useBookings();
  const [isScanning, setIsScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState<string>('');
  const [booking, setBooking] = useState<BookingType | null>(null);
  const [error, setError] = useState<string>('');
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const html5Ref = useRef<Html5Qrcode | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCamera, setSelectedCamera] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    return () => {
      // Cleanup scanner on unmount
      if (scannerRef.current) {
        scannerRef.current.clear();
      }
      if (html5Ref.current) {
        html5Ref.current.stop().catch(() => {});
        html5Ref.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const hasTouch = () => {
      try {
        const nav = navigator as Navigator & { maxTouchPoints?: number };
        return 'maxTouchPoints' in nav && (nav.maxTouchPoints || 0) > 0;
      } catch {
        return false;
      }
    };
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || ('ontouchstart' in window && hasTouch());
    setIsMobile(!!mobile);
  }, []);

  const startScanning = async () => {
    setError('');
    setScannedCode('');
    setBooking(null);
    setIsScanning(true);

    try {
      // List cameras if we haven't
      if (cameras.length === 0) {
        const devices = await Html5Qrcode.getCameras();
        const cams = (devices || []).map(d => ({ id: d.id, label: d.label || d.id }));
        setCameras(cams);
        if (cams.length > 0) setSelectedCamera(cams[0].id);
      }

      const cameraId = selectedCamera || (cameras[0] && cameras[0].id);
      if (!cameraId) {
        setError(t('qr.no_camera'));
        setIsScanning(false);
        return;
      }

      // Use Html5Qrcode directly to have better control
      const html5Qr = new Html5Qrcode('qr-reader');
      html5Ref.current = html5Qr;

      await html5Qr.start(
        { deviceId: { exact: cameraId } },
        { fps: 10, qrbox: 250 },
        (decodedText: string) => {
          setScannedCode(decodedText);
          handleQRCode(decodedText);
          stopScanning();
        },
        () => {
          // ignore expected scan misses
        }
      );
    } catch (err: unknown) {
      console.error('Error starting camera scanner:', err);
      setError(t('qr.no_camera_access'));
      setIsScanning(false);
    }
  };

  const refreshCameras = async () => {
    try {
      const devices = await Html5Qrcode.getCameras();
      const cams = (devices || []).map(d => ({ id: d.id, label: d.label || d.id }));
      setCameras(cams);
      if (cams.length > 0) setSelectedCamera(cams[0].id);
    } catch (error) {
      console.error('Error listing cameras:', error);
      setError(t('qr.cameras_list_error'));
    }
  };

  const stopScanning = () => {
    if (html5Ref.current) {
      html5Ref.current.stop().catch(() => {});
      html5Ref.current = null;
    }
    if (scannerRef.current) {
      scannerRef.current.clear();
      scannerRef.current = null;
    }
    setIsScanning(false);
  };

  const handleQRCode = async (qrCode: string) => {
    if (!admin?.hotel_id) return;

    try {
      setError('');

      // Load hotel bookings if not already loaded
      if (bookings.length === 0) {
        await loadHotelBookings(admin.hotel_id);
      }

      // Try to parse QR data (could be JSON from mobile app)
      try {
        const qrData = JSON.parse(qrCode);
        if (qrData.type === 'booking' && qrData.bookingId) {
          // Validate hotel
          if (qrData.hotelId !== admin.hotel_id) {
            setError(t('qr.wrong_hotel'));
            return;
          }
          // Get full booking data
          const fullBooking = await getBookingById(qrData.bookingId);
          if (fullBooking) {
            setBooking(fullBooking as BookingType);
          } else {
            setError(t('qr.booking_not_found'));
          }
          return;
        }
      } catch {
        // Not JSON, treat as simple code
      }

      // Find booking by QR code or confirmation code
      const foundBooking = bookings.find((b) => {
        const booking = b as BookingType;
        return booking.qr_code === qrCode || 
               booking.confirmation_code === qrCode ||
               qrCode.includes(booking.confirmation_code);
      });

      if (!foundBooking) {
        setError(t('qr.booking_not_found'));
        return;
      }

      setBooking(foundBooking as BookingType);
    } catch (error) {
      console.error('Error processing QR code:', error);
      setError(t('qr.process_error'));
    }
  };

  const handleManualInput = () => {
    const code = prompt(t('qr.manual_prompt'));
    if (code) {
      setScannedCode(code);
      handleQRCode(code);
    }
  };

  const handleCheckIn = async () => {
    if (!booking) return;

    try {
      // Verificar que la reserva esté confirmada antes del check-in
      if (booking.status !== 'confirmed') {
        setError(t('qr.must_be_confirmed'));
        return;
      }

      // Marcar como check-in (en curso)
      await updateBookingStatus(booking.id, 'checked_in');
      setBooking({ ...booking, status: 'checked_in' });
      
      // Mostrar mensaje de éxito
  alert(t('qr.checkin_success'));
    } catch (error) {
      console.error('Error during check-in:', error);
      setError(t('qr.checkin_error'));
    }
  };

  const handleCheckOut = async () => {
    if (!booking) return;

    try {
      // Verificar que la reserva esté en check-in antes del check-out
      if (booking.status !== 'checked_in') {
        setError(t('qr.must_be_checked_in'));
        return;
      }

      // Marcar como completada
      await updateBookingStatus(booking.id, 'completed');
      setBooking({ ...booking, status: 'completed' });
      
      // Mostrar mensaje de éxito
  alert(t('qr.checkout_success'));
    } catch (error) {
      console.error('Error during check-out:', error);
      setError(t('qr.checkout_error'));
    }
  };

  const resetScanner = () => {
    setScannedCode('');
    setBooking(null);
    setError('');
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
            <div className="text-center">
              <h1 className="text-2xl font-semibold text-gray-900 mb-2">
                {t('qr.scanner_title')}
              </h1>
              <p className="text-gray-600">
                {t('qr.scanner_description')}
              </p>
            </div>

        {/* Scanner Control */}
        <div className="card text-center">
          {!isScanning ? (
            <div className="space-y-4">
              <div className="flex justify-center space-x-4 items-center">
                {isMobile ? (
                  <>
                    <button
                      onClick={startScanning}
                      className="btn-primary flex items-center space-x-2"
                    >
                      <Camera className="h-5 w-5" />
                      <span>{t('qr.start_scanner')}</span>
                    </button>
                    <div className="flex items-center space-x-2">
                      <label className="text-sm text-gray-600">{t('qr.camera_label')}</label>
                      <select
                        value={selectedCamera || ''}
                        onChange={(e) => setSelectedCamera(e.target.value)}
                        className="border rounded-md px-2 py-1 text-sm"
                      >
                        <option value="">{t('qr.select_camera')}</option>
                        {cameras.map(c => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                      <button onClick={refreshCameras} className="btn-secondary px-2 py-1 text-sm">{t('qr.refresh_cameras')}</button>
                    </div>
                    <button
                      onClick={handleManualInput}
                      className="btn-secondary flex items-center space-x-2"
                    >
                      <Scan className="h-5 w-5" />
                      <span>{t('qr.manual_input')}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-sm text-gray-600">{t('qr.mobile_only')}</div>
                    <button
                      onClick={handleManualInput}
                      className="btn-secondary flex items-center space-x-2"
                    >
                      <Scan className="h-5 w-5" />
                      <span>Entrada Manual</span>
                    </button>
                  </>
                )}
              </div>
              {isMobile && (
                      <p className="text-sm text-gray-500">
                  {t('qr.camera_permission')}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-lg font-medium text-gray-900">
                {t('qr.scanning')}
              </p>
              <button
                onClick={stopScanning}
                className="btn-danger flex items-center space-x-2 mx-auto"
              >
                <StopCircle className="h-5 w-5" />
                <span>{t('qr.stop')}</span>
              </button>
            </div>
          )}
        </div>

        {/* QR Scanner Container */}
        {isScanning && (
          <div className="card">
            <div id="qr-reader" className="w-full"></div>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="card bg-red-50 border-red-200">
            <div className="flex items-center space-x-2 text-red-700">
              <XCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="card text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">{t('qr.processing_code')}</p>
          </div>
        )}

        {/* Scanned Code Result */}
        {scannedCode && !isLoading && (
          <div className="card">
            <div className="text-center space-y-4">
                <div className="flex items-center justify-center space-x-2 text-green-700">
                <CheckCircle className="h-5 w-5" />
                <span className="font-medium">{t('qr.code_scanned')}</span>
              </div>
              <div className="bg-gray-100 p-3 rounded-lg">
                <code className="text-sm">{scannedCode}</code>
              </div>
            </div>
          </div>
        )}

        {/* Booking Information */}
        {booking && (
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              {t('bookings.detail_title')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.detail.confirmation_label')}
                </label>
                <p className="text-sm text-gray-900">{booking.confirmation_code}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.detail.date_label')}
                </label>
                <p className="text-sm text-gray-900">
                  {new Date(booking.date).toLocaleDateString()}
                </p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.detail.room_label')}
                </label>
                <p className="text-sm text-gray-900">{booking.room_name || t('bookings.na')}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.client.guests_label') || t('bookings.client.guests')}
                </label>
                <p className="text-sm text-gray-900">{booking.guests || 1}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.detail.status_label')}
                </label>
                <span className={`status-badge status-${booking.status || 'pending'}`}>
                  {t(`bookings.status.${booking.status}`) || booking.status}
                </span>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  {t('bookings.detail.pending_label')}
                </label>
                <p className="text-sm text-gray-900">{(() => {
                  const total = booking.total_public_price ?? booking.hotel_price ?? booking.room?.standard_price ?? 0;
                  const paid = booking.price_paid ?? 0;
                  const remaining = Math.max(total - paid, 0);
                  return `€${remaining.toFixed(2)}`;
                })()}</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-center space-x-4 mt-6">
              {booking.status === 'pending' && (
                <div className="text-center">
                  <p className="text-yellow-600 mb-2">{t('bookings.pending_alert')}</p>
                  <p className="text-sm text-gray-500">{t('bookings.confirm_from_dashboard')}</p>
                </div>
              )}
              
              {booking.status === 'confirmed' && (
                <button
                  onClick={handleCheckIn}
                  className="btn-primary flex items-center space-x-2"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>{t('qr.checkin_button')}</span>
                </button>
              )}

              {booking.status === 'checked_in' && (
                <button
                  onClick={handleCheckOut}
                  className="btn-primary flex items-center space-x-2"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>{t('qr.checkout_button')}</span>
                </button>
              )}

              {booking.status === 'completed' && (
                <div className="text-center">
                  <CheckCircle className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <p className="text-green-700 font-medium">{t('qr.completed_title')}</p>
                  <p className="text-sm text-gray-500">{t('qr.completed_subtitle')}</p>
                </div>
              )}

              <button
                onClick={resetScanner}
                className="btn-secondary"
              >
                {t('qr.scan_another')}
              </button>
            </div>
          </div>
        )}

        {/* Instructions */}
        <div className="card bg-blue-50 border-blue-200">
          <h4 className="font-medium text-blue-900 mb-2">{t('qr.instructions.title')}</h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>{t('qr.instructions.scan_start')}</li>
            <li>{t('qr.instructions.aim_camera')}</li>
            <li>{t('qr.instructions.auto_process')}</li>
            <li>{t('qr.instructions.use_manual')}</li>
            <li>{t('qr.instructions.checkin_checkout')}</li>
          </ul>
        </div>
      </div>
    </Layout>
  );
};