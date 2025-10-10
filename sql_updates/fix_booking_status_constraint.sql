-- ========================================
-- CORRECCIÓN DE CONSTRAINT DE STATUS
-- ========================================
-- Este SQL corrige la constraint del campo status para incluir 'checked_in'

-- Eliminar la constraint existente
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;

-- Crear nueva constraint que incluye 'checked_in'
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check 
CHECK (status IN ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled'));

-- Verificar que la constraint se aplicó correctamente
SELECT conname, consrc FROM pg_constraint 
WHERE conrelid = 'bookings'::regclass 
AND conname = 'bookings_status_check';