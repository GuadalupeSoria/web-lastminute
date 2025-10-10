// Generated types from Supabase
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled'

export interface Database {
  public: {
    Tables: {
      bookings: {
        Row: {
          confirmation_code: string
          created_at: string | null
          date: string
          hotel_id: string
          id: string
          price_paid: number
          hotel_price: number | null
          total_public_price: number | null
          status: BookingStatus | null
          user_id: string
          room_name: string | null
          room_amenities: string[] | null
          guests: number | null
          check_in_time: string | null
          check_out_time: string | null
          qr_code: string | null
          confirmed_at: string | null
          cancel_allowed_until: string | null
          cancellation_processed_at: string | null
          cancellation_offer: Json | null
        }
        Insert: {
          confirmation_code: string
          created_at?: string | null
          date?: string
          hotel_id: string
          id?: string
          price_paid: number
          hotel_price?: number | null
          total_public_price?: number | null
          status?: BookingStatus | null
          user_id: string
          room_name?: string | null
          room_amenities?: string[] | null
          guests?: number | null
          check_in_time?: string | null
          check_out_time?: string | null
          qr_code?: string | null
          confirmed_at?: string | null
          cancel_allowed_until?: string | null
          cancellation_processed_at?: string | null
          cancellation_offer?: Json | null
        }
        Update: {
          confirmation_code?: string
          created_at?: string | null
          date?: string
          hotel_id?: string
          id?: string
          price_paid?: number
          hotel_price?: number | null
          total_public_price?: number | null
          status?: BookingStatus | null
          user_id?: string
          room_name?: string | null
          room_amenities?: string[] | null
          guests?: number | null
          check_in_time?: string | null
          check_out_time?: string | null
          qr_code?: string | null
          confirmed_at?: string | null
          cancel_allowed_until?: string | null
          cancellation_processed_at?: string | null
          cancellation_offer?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      hotels: {
        Row: {
          amenities: string[] | null
          availabletoday: boolean | null
          city: string
          country: string | null
          contact_email_public: string | null
          contact_phone: string | null
          created_at: string | null
          description: string
          id: string
          image: string[] | null
          cover_image: string | null
          latitude: number | null
          longitude: number | null
          name: string
          price: number
          rating: number | null
          rating_count: number | null
          owner_id: string | null
        }
        Insert: {
          amenities?: string[] | null
          availabletoday?: boolean | null
          city: string
          country?: string | null
          contact_email_public?: string | null
          contact_phone?: string | null
          created_at?: string | null
          description: string
          id?: string
          image?: string[] | null
          cover_image?: string | null
          latitude?: number | null
          longitude?: number | null
          name: string
          price: number
          rating?: number | null
          rating_count?: number | null
          owner_id?: string | null
        }
        Update: {
          amenities?: string[] | null
          availabletoday?: boolean | null
          city?: string
          country?: string | null
          contact_email_public?: string | null
          contact_phone?: string | null
          created_at?: string | null
          description?: string
          id?: string
          image?: string[] | null
          cover_image?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string
          price?: number
          rating?: number | null
          rating_count?: number | null
          owner_id?: string | null
        }
        Relationships: []
      }
      rooms: {
        Row: {
          id: string
          hotel_id: string
          name: string
          type: string | null
          capacity: number | null
          standard_price: number
          lastminute_discount: number | null
          images: string[] | null
          description: string | null
          is_visible: boolean | null
          is_active: boolean | null
          lastminute_visible: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          hotel_id: string
          name: string
          type?: string | null
          capacity?: number | null
          standard_price: number
          lastminute_discount?: number | null
          images?: string[] | null
          description?: string | null
          is_visible?: boolean | null
          is_active?: boolean | null
          lastminute_visible?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          hotel_id?: string
          name?: string
          type?: string | null
          capacity?: number | null
          standard_price?: number
          lastminute_discount?: number | null
          images?: string[] | null
          description?: string | null
          is_visible?: boolean | null
          is_active?: boolean | null
          lastminute_visible?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rooms_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      hotel_admins: {
        Row: {
          id: string
          email: string
          hotel_id: string
          full_name: string
          password_hash: string
          role: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          email: string
          hotel_id: string
          full_name: string
          password_hash: string
          role?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          email?: string
          hotel_id?: string
          full_name?: string
          password_hash?: string
          role?: string | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hotel_admins_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      hotel_ratings: {
        Row: {
          id: string
          hotel_id: string
          user_id: string
          booking_id: string
          rating: number
          comment: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          hotel_id: string
          user_id: string
          booking_id: string
          rating: number
          comment?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          hotel_id?: string
          user_id?: string
          booking_id?: string
          rating?: number
          comment?: string | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hotel_ratings_hotel_id_fkey"
            columns: ["hotel_id"]
            isOneToOne: false
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hotel_ratings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      booking_status: BookingStatus
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

// Type aliases for easier use
export type Hotel = Database['public']['Tables']['hotels']['Row']
export type Room = Database['public']['Tables']['rooms']['Row']
export type HotelAdmin = Database['public']['Tables']['hotel_admins']['Row']
export type HotelRating = Database['public']['Tables']['hotel_ratings']['Row']
// Booking puede incluir la relación `hotel` cuando se selecciona con `hotel:hotels(*)`
export type Booking = Database['public']['Tables']['bookings']['Row'] & {
  hotel?: Database['public']['Tables']['hotels']['Row'] | null
  room?: Database['public']['Tables']['rooms']['Row'] | null
}

// Additional helper types
export type HotelInsert = Database['public']['Tables']['hotels']['Insert']
export type RoomInsert = Database['public']['Tables']['rooms']['Insert']
export type HotelAdminInsert = Database['public']['Tables']['hotel_admins']['Insert']
export type BookingInsert = Database['public']['Tables']['bookings']['Insert']
export type HotelRatingInsert = Database['public']['Tables']['hotel_ratings']['Insert']

export interface User {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

import type { 
  User as SupabaseUser, 
  Session as SupabaseSession, 
  AuthResponse 
} from '@supabase/supabase-js';

// Auth context types
export interface AuthContextType {
  user: SupabaseUser | null;
  session: SupabaseSession | null;
  admin?: HotelAdmin | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResponse>;
  signOut: () => Promise<void>;
}