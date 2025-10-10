-- CORRECCIÓN RÁPIDA PARA ERROR DE RESERVAS
-- Ejecuta solo estas dos líneas para solucionar el problema inmediatamente:

-- Permitir inserción de notificaciones automáticas
CREATE POLICY IF NOT EXISTS "Allow system to insert notifications" ON admin_notifications
FOR INSERT WITH CHECK (true);

-- Permitir inserción de transacciones automáticas  
CREATE POLICY IF NOT EXISTS "Allow system to insert transactions" ON app_transactions
FOR INSERT WITH CHECK (true);