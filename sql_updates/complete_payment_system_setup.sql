-- ========================================
-- INSTRUCCIONES DE INSTALACIÓN
-- ========================================
-- 1. Ejecutar este archivo completo en el SQL Editor de Supabase
-- 2. Verificar que todas las consultas se ejecuten sin errores
-- 3. Probar creando una nueva reserva desde la app móvil
-- 4. Verificar que aparezcan las notificaciones en el dashboard web

-- ========================================
-- PASO 1: Actualizar esquema de bookings
-- ========================================

-- Agregar nuevas columnas para el sistema de retención de pagos
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'held' CHECK (payment_status IN ('held', 'released_to_hotel', 'refunded_to_user')),
ADD COLUMN IF NOT EXISTS app_commission_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS app_commission_rate DECIMAL(5,2) DEFAULT 10.00,
ADD COLUMN IF NOT EXISTS hotel_payout_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS payment_released_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(20) CHECK (cancelled_by IN ('user', 'hotel', 'admin')),
ADD COLUMN IF NOT EXISTS refund_processed_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP;

-- ========================================
-- PASO 2: Crear tabla de transacciones
-- ========================================

CREATE TABLE IF NOT EXISTS app_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
  transaction_type VARCHAR(30) NOT NULL CHECK (transaction_type IN ('commission', 'refund', 'payout')),
  amount DECIMAL(10,2) NOT NULL,
  description TEXT,
  processed_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- ========================================
-- PASO 3: Crear tabla de notificaciones
-- ========================================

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

-- ========================================
-- PASO 4: Crear funciones automáticas
-- ========================================

-- Función para calcular comisiones automáticamente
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

-- Trigger para calcular montos automáticamente
DROP TRIGGER IF EXISTS calculate_amounts_trigger ON bookings;
CREATE TRIGGER calculate_amounts_trigger
  BEFORE INSERT OR UPDATE OF price_paid, app_commission_rate ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION calculate_booking_amounts();

-- Función para crear notificaciones automáticas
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

-- Trigger para crear notificaciones automáticamente
DROP TRIGGER IF EXISTS new_booking_notification_trigger ON bookings;
CREATE TRIGGER new_booking_notification_trigger
  AFTER INSERT ON bookings
  FOR EACH ROW
  WHEN (NEW.status = 'pending')
  EXECUTE FUNCTION create_pending_confirmation_notification();

-- ========================================
-- PASO 5: Configurar Row Level Security
-- ========================================

-- RLS para admin_notifications
ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;

-- Política para que los admins vean solo sus notificaciones
DROP POLICY IF EXISTS "Hotel admins can view their notifications" ON admin_notifications;
CREATE POLICY "Hotel admins can view their notifications" ON admin_notifications
FOR SELECT USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

-- Política para actualizar notificaciones
DROP POLICY IF EXISTS "Hotel admins can update their notifications" ON admin_notifications;
CREATE POLICY "Hotel admins can update their notifications" ON admin_notifications
FOR UPDATE USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

-- RLS para app_transactions
ALTER TABLE app_transactions ENABLE ROW LEVEL SECURITY;

-- Política para que los admins vean transacciones de sus hoteles
DROP POLICY IF EXISTS "Hotel admins can view transactions for their bookings" ON app_transactions;
CREATE POLICY "Hotel admins can view transactions for their bookings" ON app_transactions
FOR SELECT USING (
  booking_id IN (
    SELECT b.id FROM bookings b
    JOIN hotel_admins ha ON b.hotel_id = ha.hotel_id
    WHERE ha.user_id = auth.uid()
  )
);

-- ========================================
-- PASO 6: Actualizar datos existentes
-- ========================================

-- Actualizar reservas existentes con valores por defecto
UPDATE bookings 
SET 
  payment_status = CASE 
    WHEN status = 'pending' THEN 'held'
    WHEN status = 'confirmed' THEN 'released_to_hotel'
    WHEN status = 'cancelled' THEN 'refunded_to_user'
    ELSE 'held'
  END,
  app_commission_rate = 10.00
WHERE payment_status IS NULL;

-- Recalcular montos para reservas existentes
UPDATE bookings 
SET 
  app_commission_amount = price_paid * 0.10,
  hotel_payout_amount = price_paid * 0.90
WHERE app_commission_amount = 0 OR app_commission_amount IS NULL;

-- ========================================
-- PASO 7: Crear notificaciones para reservas pendientes existentes
-- ========================================

-- Crear notificaciones para reservas pending que no tengan notificación
INSERT INTO admin_notifications (hotel_id, booking_id, notification_type, title, message, priority)
SELECT 
  b.hotel_id,
  b.id,
  'pending_confirmation',
  'Reserva pendiente de confirmación',
  'La reserva ' || b.confirmation_code || ' está esperando tu confirmación desde ' || 
  DATE_TRUNC('day', b.created_at)::DATE || '. El pago está retenido hasta que confirmes.',
  'urgent'
FROM bookings b
WHERE b.status = 'pending'
  AND NOT EXISTS (
    SELECT 1 FROM admin_notifications an 
    WHERE an.booking_id = b.id 
    AND an.notification_type = 'pending_confirmation'
  );

-- ========================================
-- VERIFICACIÓN FINAL
-- ========================================

-- Mostrar conteo de reservas pendientes por hotel
SELECT 
  h.name as hotel_name,
  COUNT(*) as reservas_pendientes
FROM bookings b
JOIN hotels h ON b.hotel_id = h.id
WHERE b.status = 'pending'
GROUP BY h.id, h.name
ORDER BY reservas_pendientes DESC;

-- Mostrar notificaciones creadas
SELECT 
  h.name as hotel_name,
  an.title,
  an.priority,
  an.created_at
FROM admin_notifications an
JOIN hotels h ON an.hotel_id = h.id
WHERE an.notification_type = 'pending_confirmation'
ORDER BY an.created_at DESC
LIMIT 10;

-- ========================================
-- INSTRUCCIONES FINALES
-- ========================================

-- Una vez ejecutado este script:
-- 1. Ve al dashboard web del hotel (web-lastminute)
-- 2. Deberías ver alertas naranjas para reservas pendientes
-- 3. Crea una nueva reserva desde la app móvil
-- 4. Verifica que aparezca inmediatamente en el dashboard
-- 5. Confirma la reserva y verifica que se procese el pago
-- 6. Prueba cancelar una reserva desde la app y verifica el reembolso

COMMENT ON TABLE admin_notifications IS 'Sistema de notificaciones para administradores de hotel con alertas de reservas pendientes';
COMMENT ON TABLE app_transactions IS 'Registro de todas las transacciones: comisiones, reembolsos y pagos a hoteles';
COMMENT ON FUNCTION calculate_booking_amounts() IS 'Calcula automáticamente la comisión (10%) y el payout del hotel';
COMMENT ON FUNCTION create_pending_confirmation_notification() IS 'Crea notificaciones automáticas cuando se hace una nueva reserva';