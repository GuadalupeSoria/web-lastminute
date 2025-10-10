-- ========================================
-- AGREGAR CAMPO FALTANTE PARA SOLICITUDES DE REEMBOLSO
-- ========================================

-- Agregar campo para rastrear cuando se solicita un reembolso
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS refund_requested_at TIMESTAMP;

-- Actualizar el check constraint de payment_status para incluir 'refund_requested'
ALTER TABLE bookings 
DROP CONSTRAINT IF EXISTS bookings_payment_status_check;

ALTER TABLE bookings 
ADD CONSTRAINT bookings_payment_status_check 
CHECK (payment_status IN ('held', 'released_to_hotel', 'refunded_to_user', 'refund_requested'));

-- Verificar que los campos existen
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'bookings' 
AND column_name IN ('payment_status', 'refund_requested_at', 'cancelled_by')
ORDER BY column_name;