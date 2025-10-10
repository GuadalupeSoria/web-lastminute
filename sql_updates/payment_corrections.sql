-- ========================================
-- CORRECCIÓN DEL SISTEMA DE PAGOS
-- ========================================
-- Ejecutar este SQL DESPUÉS del anterior para corregir:
-- 1. Agregar columnas faltantes para check-in/check-out
-- 2. Corregir el flujo de pagos (10% depósito + 90% en el hotel)
-- 3. Configurar reembolso automático por tiempo

-- ========================================
-- PASO 1: Agregar columnas faltantes y corregir constraints
-- ========================================

-- Agregar columnas para check-in y check-out
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS check_in_time TIMESTAMP,
ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMP,
ADD COLUMN IF NOT EXISTS auto_refund_scheduled_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS deposit_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS remaining_amount DECIMAL(10,2) DEFAULT 0;

-- Corregir constraint de status para incluir 'checked_in'
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check 
CHECK (status IN ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled'));

-- ========================================
-- PASO 2: Corregir función de cálculo de montos
-- ========================================

CREATE OR REPLACE FUNCTION calculate_booking_amounts()
RETURNS TRIGGER AS $$
BEGIN
  -- Calcular depósito (10% del precio total)
  NEW.deposit_amount = NEW.price_paid * 0.10;
  
  -- Calcular monto restante (90% se paga en el hotel)
  NEW.remaining_amount = NEW.price_paid * 0.90;
  
  -- La comisión de la app es del 10% del precio total
  NEW.app_commission_amount = NEW.price_paid * (NEW.app_commission_rate / 100);
  
  -- El hotel recibe el 90% cuando el cliente hace check-in
  NEW.hotel_payout_amount = NEW.remaining_amount;
  
  -- Programar reembolso automático en 1 hora si no se confirma
  IF NEW.status = 'pending' THEN
    NEW.auto_refund_scheduled_at = NOW() + INTERVAL '1 hour';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ========================================
-- PASO 3: Función para reembolso automático
-- ========================================

CREATE OR REPLACE FUNCTION process_auto_refunds()
RETURNS INTEGER AS $$
DECLARE
  refunded_count INTEGER := 0;
  booking_record RECORD;
BEGIN
  -- Buscar reservas pendientes que han superado el tiempo límite
  FOR booking_record IN
    SELECT * FROM bookings 
    WHERE status = 'pending' 
    AND auto_refund_scheduled_at < NOW()
    AND payment_status = 'held'
  LOOP
    -- Procesar reembolso automático
    UPDATE bookings 
    SET 
      status = 'cancelled',
      payment_status = 'refunded_to_user',
      cancelled_by = 'system',
      cancellation_reason = 'Reembolso automático: Hotel no confirmó en el tiempo límite',
      refund_processed_at = NOW()
    WHERE id = booking_record.id;
    
    -- Crear registro de transacción
    INSERT INTO app_transactions (booking_id, transaction_type, amount, description)
    VALUES (
      booking_record.id,
      'refund',
      booking_record.deposit_amount,
      'Reembolso automático de depósito por falta de confirmación del hotel'
    );
    
    -- Crear notificación para el hotel
    INSERT INTO admin_notifications (hotel_id, booking_id, notification_type, title, message, priority)
    VALUES (
      booking_record.hotel_id,
      booking_record.id,
      'cancellation_request',
      'Reserva cancelada automáticamente',
      'La reserva ' || booking_record.confirmation_code || ' fue cancelada automáticamente por falta de confirmación. El depósito fue reembolsado al usuario.',
      'high'
    );
    
    refunded_count := refunded_count + 1;
  END LOOP;
  
  RETURN refunded_count;
END;
$$ LANGUAGE plpgsql;

-- ========================================
-- PASO 4: Crear función para check-in
-- ========================================

CREATE OR REPLACE FUNCTION process_check_in(booking_id_param UUID)
RETURNS JSON AS $$
DECLARE
  booking_record RECORD;
  result JSON;
BEGIN
  -- Obtener la reserva
  SELECT * INTO booking_record FROM bookings WHERE id = booking_id_param;
  
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Reserva no encontrada');
  END IF;
  
  IF booking_record.status != 'confirmed' THEN
    RETURN json_build_object('success', false, 'error', 'La reserva debe estar confirmada para hacer check-in');
  END IF;
  
  -- Actualizar con check-in
  UPDATE bookings 
  SET 
    check_in_time = NOW(),
    status = 'checked_in'
  WHERE id = booking_id_param;
  
  -- Crear transacción del pago restante (esto se cobraría en el hotel)
  INSERT INTO app_transactions (booking_id, transaction_type, amount, description)
  VALUES (
    booking_id_param,
    'payout',
    booking_record.remaining_amount,
    'Pago restante procesado en check-in físico'
  );
  
  RETURN json_build_object(
    'success', true, 
    'message', 'Check-in procesado correctamente',
    'remaining_amount', booking_record.remaining_amount
  );
END;
$$ LANGUAGE plpgsql;

-- ========================================
-- PASO 5: Actualizar función de confirmación
-- ========================================

CREATE OR REPLACE FUNCTION confirm_booking_and_release_deposit(booking_id_param UUID)
RETURNS JSON AS $$
DECLARE
  booking_record RECORD;
  result JSON;
BEGIN
  -- Obtener la reserva
  SELECT * INTO booking_record FROM bookings WHERE id = booking_id_param;
  
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Reserva no encontrada');
  END IF;
  
  IF booking_record.status != 'pending' THEN
    RETURN json_build_object('success', false, 'error', 'Solo se pueden confirmar reservas pendientes');
  END IF;
  
  -- Confirmar la reserva (depósito se mantiene, resto se paga en check-in)
  UPDATE bookings 
  SET 
    status = 'confirmed',
    confirmed_at = NOW(),
    auto_refund_scheduled_at = NULL  -- Cancelar reembolso automático
  WHERE id = booking_id_param;
  
  -- Crear registro de comisión (del depósito)
  INSERT INTO app_transactions (booking_id, transaction_type, amount, description)
  VALUES (
    booking_id_param,
    'commission',
    booking_record.deposit_amount,
    'Depósito confirmado para reserva ' || booking_record.confirmation_code
  );
  
  -- Marcar notificación como leída
  UPDATE admin_notifications 
  SET is_read = true, read_at = NOW()
  WHERE booking_id = booking_id_param AND notification_type = 'pending_confirmation';
  
  RETURN json_build_object(
    'success', true, 
    'message', 'Reserva confirmada. Depósito procesado, resto se cobra en check-in',
    'deposit_amount', booking_record.deposit_amount,
    'remaining_amount', booking_record.remaining_amount
  );
END;
$$ LANGUAGE plpgsql;

-- ========================================
-- PASO 6: Actualizar datos existentes
-- ========================================

-- Actualizar reservas existentes con nuevos cálculos
UPDATE bookings 
SET 
  deposit_amount = price_paid * 0.10,
  remaining_amount = price_paid * 0.90
WHERE deposit_amount = 0 OR deposit_amount IS NULL;

-- ========================================
-- PASO 7: Crear job para reembolsos automáticos
-- ========================================

-- Esta sería una tarea cron que ejecutarías cada 10 minutos
-- Por ahora, puedes ejecutar manualmente cuando sea necesario:
-- SELECT process_auto_refunds();

-- ========================================
-- VERIFICACIÓN
-- ========================================

-- Mostrar estructura actualizada
SELECT 
  confirmation_code,
  status,
  price_paid,
  deposit_amount,
  remaining_amount,
  auto_refund_scheduled_at,
  created_at
FROM bookings 
WHERE status = 'pending'
ORDER BY created_at DESC
LIMIT 5;

COMMENT ON FUNCTION process_auto_refunds() IS 'Procesa reembolsos automáticos para reservas no confirmadas después de 1 hora';
COMMENT ON FUNCTION process_check_in(UUID) IS 'Procesa check-in y cobra el monto restante (90%)';
COMMENT ON FUNCTION confirm_booking_and_release_deposit(UUID) IS 'Confirma reserva y procesa solo el depósito (10%)';