-- SQL para implementar sistema de retención de pagos
-- Ejecutar en Supabase SQL Editor

-- 1. Agregar campos para el sistema de retención de pagos
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'held' CHECK (payment_status IN ('held', 'released_to_hotel', 'refunded_to_user')),
ADD COLUMN IF NOT EXISTS app_commission_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS app_commission_rate DECIMAL(5,2) DEFAULT 10.00, -- 10% por defecto
ADD COLUMN IF NOT EXISTS hotel_payout_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS payment_released_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(20) CHECK (cancelled_by IN ('user', 'hotel', 'admin')),
ADD COLUMN IF NOT EXISTS refund_processed_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP;

-- 2. Crear tabla para tracking de transacciones de la app
CREATE TABLE IF NOT EXISTS app_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
  transaction_type VARCHAR(30) NOT NULL CHECK (transaction_type IN ('commission', 'refund', 'payout')),
  amount DECIMAL(10,2) NOT NULL,
  description TEXT,
  processed_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- 3. Crear tabla para notificaciones del admin
CREATE TABLE IF NOT EXISTS admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id UUID REFERENCES hotels(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
  notification_type VARCHAR(30) NOT NULL CHECK (notification_type IN ('pending_confirmation', 'cancellation_request', 'payment_ready')),
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  priority VARCHAR(10) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  created_at TIMESTAMP DEFAULT NOW(),
  read_at TIMESTAMP
);

-- 4. Función para calcular comisión y payout del hotel automáticamente
CREATE OR REPLACE FUNCTION calculate_booking_amounts()
RETURNS TRIGGER AS $$
BEGIN
  -- Calcular comisión de la app (10% del precio pagado)
  NEW.app_commission_amount = NEW.price_paid * (NEW.app_commission_rate / 100);
  
  -- Calcular payout del hotel (precio pagado - comisión)
  NEW.hotel_payout_amount = NEW.price_paid - NEW.app_commission_amount;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Trigger para ejecutar el cálculo automáticamente
DROP TRIGGER IF EXISTS calculate_amounts_trigger ON bookings;
CREATE TRIGGER calculate_amounts_trigger
  BEFORE INSERT OR UPDATE OF price_paid, app_commission_rate ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION calculate_booking_amounts();

-- 6. Función para crear notificación automática cuando se crea una reserva
CREATE OR REPLACE FUNCTION create_pending_confirmation_notification()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO admin_notifications (hotel_id, booking_id, notification_type, title, message, priority)
  VALUES (
    NEW.hotel_id,
    NEW.id,
    'pending_confirmation',
    'Nueva reserva pendiente de confirmación',
    'La reserva ' || NEW.confirmation_code || ' está esperando tu confirmación. El pago está retenido hasta que confirmes.',
    'urgent'
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 7. Trigger para crear notificación automáticamente
DROP TRIGGER IF EXISTS new_booking_notification_trigger ON bookings;
CREATE TRIGGER new_booking_notification_trigger
  AFTER INSERT ON bookings
  FOR EACH ROW
  WHEN (NEW.status = 'pending')
  EXECUTE FUNCTION create_pending_confirmation_notification();

-- 8. RLS Policies para admin_notifications
ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Hotel admins can view their notifications" ON admin_notifications
FOR SELECT USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Hotel admins can update their notifications" ON admin_notifications
FOR UPDATE USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

-- Política para permitir que el sistema cree notificaciones automáticamente
CREATE POLICY "Allow system to insert notifications" ON admin_notifications
FOR INSERT WITH CHECK (true);

-- 9. RLS Policies para app_transactions
ALTER TABLE app_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Hotel admins can view transactions for their bookings" ON app_transactions
FOR SELECT USING (
  booking_id IN (
    SELECT b.id FROM bookings b
    JOIN hotel_admins ha ON b.hotel_id = ha.hotel_id
    WHERE ha.user_id = auth.uid()
  )
);

-- Política para permitir que el sistema cree transacciones automáticamente
CREATE POLICY "Allow system to insert transactions" ON app_transactions
FOR INSERT WITH CHECK (true);

-- 10. Actualizar reservas existentes con valores por defecto
UPDATE bookings 
SET 
  payment_status = 'held',
  app_commission_rate = 10.00
WHERE payment_status IS NULL;

-- Recalcular montos para reservas existentes
UPDATE bookings 
SET 
  app_commission_amount = price_paid * 0.10,
  hotel_payout_amount = price_paid * 0.90
WHERE app_commission_amount = 0;

-- Comentarios para el desarrollador:
-- Este esquema implementa:
-- 1. Retención de pagos hasta confirmación del hotel
-- 2. Cálculo automático de comisión (10%) y payout del hotel
-- 3. Sistema de notificaciones para admins del hotel
-- 4. Tracking de todas las transacciones
-- 5. Políticas RLS para seguridad de datos