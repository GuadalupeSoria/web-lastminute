-- ========================================
-- CORRECCIÓN DE POLÍTICAS RLS PARA ADMIN_NOTIFICATIONS Y APP_TRANSACTIONS
-- ========================================
-- Este SQL corrige las políticas de seguridad para permitir la inserción automática de notificaciones y transacciones

-- ========================================
-- CORRECCIÓN PARA ADMIN_NOTIFICATIONS
-- ========================================

-- Eliminar políticas existentes si existen
DROP POLICY IF EXISTS "Hotel admins can view their notifications" ON admin_notifications;
DROP POLICY IF EXISTS "Hotel admins can update their notifications" ON admin_notifications;
DROP POLICY IF EXISTS "System can create admin notifications" ON admin_notifications;
DROP POLICY IF EXISTS "Allow system to insert notifications" ON admin_notifications;

-- Política para SELECT (visualizar notificaciones)
CREATE POLICY "Hotel admins can view their notifications" ON admin_notifications
FOR SELECT USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

-- Política para UPDATE (marcar como leído, etc.)
CREATE POLICY "Hotel admins can update their notifications" ON admin_notifications
FOR UPDATE USING (
  hotel_id IN (
    SELECT hotel_id FROM hotel_admins 
    WHERE user_id = auth.uid()
  )
);

-- Política para INSERT (permitir que el sistema cree notificaciones automáticamente)
CREATE POLICY "Allow system to insert notifications" ON admin_notifications
FOR INSERT WITH CHECK (true);

-- ========================================
-- CORRECCIÓN PARA APP_TRANSACTIONS
-- ========================================

-- Eliminar políticas existentes si existen
DROP POLICY IF EXISTS "Hotel admins can view transactions for their bookings" ON app_transactions;
DROP POLICY IF EXISTS "Allow system to insert transactions" ON app_transactions;

-- Política para SELECT (visualizar transacciones)
CREATE POLICY "Hotel admins can view transactions for their bookings" ON app_transactions
FOR SELECT USING (
  booking_id IN (
    SELECT b.id FROM bookings b
    JOIN hotel_admins ha ON b.hotel_id = ha.hotel_id
    WHERE ha.user_id = auth.uid()
  )
);

-- Política para INSERT (permitir que el sistema cree transacciones automáticamente)
CREATE POLICY "Allow system to insert transactions" ON app_transactions
FOR INSERT WITH CHECK (true);

-- ========================================
-- VERIFICACIÓN
-- ========================================

-- Verificar políticas de admin_notifications
SELECT 'admin_notifications' as tabla, schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies 
WHERE tablename = 'admin_notifications'
ORDER BY policyname;

-- Verificar políticas de app_transactions
SELECT 'app_transactions' as tabla, schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies 
WHERE tablename = 'app_transactions'
ORDER BY policyname;