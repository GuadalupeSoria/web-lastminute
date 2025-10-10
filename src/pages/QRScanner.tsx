import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { 
  Camera,
  StopCircle,
  Scan,
  CheckCircle,
  XCircle
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeScanner } from 'html5-qrcode';
import { getHotelBookings, updateBookingStatus } from '../lib/supabase';
import type { Booking } from '../types/database';

export const QRScanner: React.FC = () => {
  const { admin } = useAuth();
  const [isScanning, setIsScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState<string>('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(false);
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
        setError('No se detectó ninguna cámara. Usa Entrada Manual.');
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
      setError('No se pudo acceder a la cámara. Verifica permisos o usa Entrada Manual.');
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
      setError('No se pudieron listar cámaras');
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
      setLoading(true);
      setError('');

      // Get all bookings for this hotel
      const { data: bookings } = await getHotelBookings(admin.hotel_id);
      
      if (!bookings) {
        setError('Error al buscar reservas');
        return;
      }

      // Find booking by QR code or confirmation code
      const foundBooking = bookings.find(b => 
        b.qr_code === qrCode || 
        b.confirmation_code === qrCode ||
        qrCode.includes(b.confirmation_code)
      );

      if (!foundBooking) {
        setError('Reserva no encontrada con este código QR');
        return;
      }

      setBooking(foundBooking);
    } catch (error) {
      console.error('Error processing QR code:', error);
      setError('Error al procesar el código QR');
    } finally {
      setLoading(false);
    }
  };

  const handleManualInput = () => {
    const code = prompt('Ingresa el código de confirmación manualmente:');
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
        setError('La reserva debe estar confirmada antes del check-in');
        return;
      }

      // Marcar como check-in (en curso)
      await updateBookingStatus(booking.id, 'checked_in');
      setBooking({ ...booking, status: 'checked_in' });
      
      // Mostrar mensaje de éxito
      alert('Check-in realizado exitosamente. El huésped está ahora en el hotel.');
    } catch (error) {
      console.error('Error during check-in:', error);
      setError('Error al realizar check-in');
    }
  };

  const handleCheckOut = async () => {
    if (!booking) return;

    try {
      // Verificar que la reserva esté en check-in antes del check-out
      if (booking.status !== 'checked_in') {
        setError('El huésped debe haber hecho check-in antes del check-out');
        return;
      }

      // Marcar como completada
      await updateBookingStatus(booking.id, 'completed');
      setBooking({ ...booking, status: 'completed' });
      
      // Mostrar mensaje de éxito
      alert('Check-out realizado exitosamente. La reserva está ahora completada.');
    } catch (error) {
      console.error('Error during check-out:', error);
      setError('Error al realizar check-out');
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
            Escáner QR
          </h1>
          <p className="text-gray-600">
            Escanea códigos QR de reservas para check-in/check-out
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
                      <span>Iniciar Escáner</span>
                    </button>
                    <div className="flex items-center space-x-2">
                      <label className="text-sm text-gray-600">Cámara:</label>
                      <select
                        value={selectedCamera || ''}
                        onChange={(e) => setSelectedCamera(e.target.value)}
                        className="border rounded-md px-2 py-1 text-sm"
                      >
                        <option value="">Seleccionar cámara</option>
                        {cameras.map(c => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                      <button onClick={refreshCameras} className="btn-secondary px-2 py-1 text-sm">Refrescar cámaras</button>
                    </div>
                    <button
                      onClick={handleManualInput}
                      className="btn-secondary flex items-center space-x-2"
                    >
                      <Scan className="h-5 w-5" />
                      <span>Entrada Manual</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-sm text-gray-600">Escáner disponible sólo en dispositivos móviles. Usa la entrada manual.</div>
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
                  Asegúrate de permitir el acceso a la cámara cuando se solicite
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-lg font-medium text-gray-900">
                Escaneando...
              </p>
              <button
                onClick={stopScanning}
                className="btn-danger flex items-center space-x-2 mx-auto"
              >
                <StopCircle className="h-5 w-5" />
                <span>Detener</span>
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
        {loading && (
          <div className="card text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Procesando código...</p>
          </div>
        )}

        {/* Scanned Code Result */}
        {scannedCode && !loading && (
          <div className="card">
            <div className="text-center space-y-4">
              <div className="flex items-center justify-center space-x-2 text-green-700">
                <CheckCircle className="h-5 w-5" />
                <span className="font-medium">Código Escaneado</span>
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
              Información de la Reserva
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Código de Confirmación:
                </label>
                <p className="text-sm text-gray-900">{booking.confirmation_code}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Fecha:
                </label>
                <p className="text-sm text-gray-900">
                  {new Date(booking.date).toLocaleDateString()}
                </p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Habitación:
                </label>
                <p className="text-sm text-gray-900">{booking.room_name || 'N/A'}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Huéspedes:
                </label>
                <p className="text-sm text-gray-900">{booking.guests || 1}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Estado Actual:
                </label>
                <span className={`status-badge status-${booking.status || 'pending'}`}>
                  {booking.status || 'pending'}
                </span>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Pendiente por pagar:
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
                  <p className="text-yellow-600 mb-2">Esta reserva aún no ha sido confirmada por el hotel</p>
                  <p className="text-sm text-gray-500">Debe confirmarla primero desde el dashboard de reservas</p>
                </div>
              )}
              
              {booking.status === 'confirmed' && (
                <button
                  onClick={handleCheckIn}
                  className="btn-primary flex items-center space-x-2"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>Realizar Check-In</span>
                </button>
              )}

              {booking.status === 'checked_in' && (
                <button
                  onClick={handleCheckOut}
                  className="btn-primary flex items-center space-x-2"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>Realizar Check-Out</span>
                </button>
              )}

              {booking.status === 'completed' && (
                <div className="text-center">
                  <CheckCircle className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <p className="text-green-700 font-medium">Reserva Completada</p>
                  <p className="text-sm text-gray-500">El huésped ya hizo check-out</p>
                </div>
              )}

              <button
                onClick={resetScanner}
                className="btn-secondary"
              >
                Escanear Otro
              </button>
            </div>
          </div>
        )}

        {/* Instructions */}
        <div className="card bg-blue-50 border-blue-200">
          <h4 className="font-medium text-blue-900 mb-2">Instrucciones:</h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• Haz clic en "Iniciar Escáner" para activar la cámara</li>
            <li>• Apunta la cámara hacia el código QR de la reserva</li>
            <li>• El código se procesará automáticamente cuando se detecte</li>
            <li>• Usa "Entrada Manual" si el código QR no se puede escanear</li>
            <li>• Realiza check-in/check-out según el estado de la reserva</li>
          </ul>
        </div>
      </div>
    </Layout>
  );
};