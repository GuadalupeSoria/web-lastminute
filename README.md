# Hotel Admin Dashboard - Web Version

Panel de administración web para hoteles, desarrollado con React, TypeScript, Tailwind CSS y Supabase.

## Características

- 🔐 **Autenticación segura** para administradores de hotel
- 📊 **Dashboard principal** con estadísticas en tiempo real
- 📅 **Gestión de reservas** con estados y filtros
- 🏨 **Administración de habitaciones** (próximamente)
- 🗺️ **Gestión de ubicación** con mapas interactivos (próximamente)
- 📱 **Escáner QR** para check-in/check-out (próximamente)
- 🖼️ **Subida de imágenes** para hoteles y habitaciones
- 📱 **Diseño responsive** optimizado para escritorio y móvil

## Tecnologías Utilizadas

- **React 18** con TypeScript
- **Vite** para desarrollo y build
- **Tailwind CSS** para estilos
- **React Router** para navegación
- **Supabase** para base de datos y autenticación
- **Lucide React** para iconos

## Configuración del Proyecto

### 1. Instalación de dependencias

```bash
npm install
```

### 2. Configuración de variables de entorno

Copia el archivo de ejemplo y configura tus credenciales de Supabase:

```bash
cp .env.example .env
```

Edita el archivo `.env` con tus credenciales:

```env
VITE_SUPABASE_URL=tu_url_de_supabase
VITE_SUPABASE_ANON_KEY=tu_clave_anonima_de_supabase
```

### 3. Ejecutar en desarrollo

```bash
npm run dev
```

La aplicación estará disponible en `http://localhost:5173`

### 4. Build para producción

```bash
npm run build
```

## Credenciales de Prueba

Para probar la aplicación, puedes usar:
- **Email**: cualquier email válido registrado en la tabla hotel_admins
- **Contraseña**: admin123

## Próximas Funcionalidades

- [ ] **Gestión de habitaciones** - CRUD completo con imágenes
- [ ] **Mapas interactivos** - Gestión de ubicación del hotel
- [ ] **Escáner QR** - Check-in/check-out con webcam
- [ ] **Reportes y analytics** - Gráficos de ocupación e ingresos
