import React, { createContext, useEffect, useState } from 'react';
import type { HotelAdmin, AuthContextType } from '../types/database';
import { signInHotelAdmin, getCurrentHotelAdmin, signOut as apiSignOut } from '../lib/backendAPI';

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [admin, setAdmin] = useState<HotelAdmin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Immediate check - start loading as false to show login
    console.log('AuthProvider: Initializing...');
    (async () => {
      try {
        // Check if we have stored tokens
        const storedTokens = localStorage.getItem('auth_tokens');
        if (storedTokens) {
          try {
            // If we have tokens, try to get current admin from backend (includes hotel data)
            const { data: currentAdmin, error: adminError } = await getCurrentHotelAdmin();
            if (!adminError && currentAdmin) {
              console.log('AuthProvider: Retrieved current hotel admin from backend with hotel:', currentAdmin);
              console.log('AuthProvider: Hotel data included:', currentAdmin.hotel);
              setAdmin(currentAdmin);
              // Guardar en localStorage para cache (aunque siempre se consulta backend primero)
              localStorage.setItem('hotelAdmin', JSON.stringify(currentAdmin));
              setLoading(false);
              return;
            }
            console.warn('AuthProvider: No current admin returned or adminError:', adminError);
            // Si falla, limpiar tokens inválidos
            localStorage.removeItem('auth_tokens');
            localStorage.removeItem('hotelAdmin');
          } catch (error) {
            console.warn('AuthProvider: Error fetching current admin, clearing tokens:', error);
            localStorage.removeItem('auth_tokens');
            localStorage.removeItem('hotelAdmin');
          }
        }

        // Si no hay tokens válidos, limpiar estado
        setAdmin(null);
        localStorage.removeItem('hotelAdmin');
      } catch (err) {
        console.error('AuthProvider: Error during init session/admin fetch:', err);
      } finally {
        setLoading(false);
        console.log('AuthProvider: Loading set to false');
      }
    })();
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      console.log('AuthProvider: Attempting sign in...');
      
      const { data, error } = await signInHotelAdmin(email, password);
      
      if (error || !data) {
        console.error('AuthProvider: Sign in failed:', error);
        return { error: new Error(error?.message || 'Failed to sign in') };
      }

      // The signInHotelAdmin function now returns the full admin data with hotel info
      console.log('Sign in successful, admin data:', data);
      setAdmin(data);
      localStorage.setItem('hotelAdmin', JSON.stringify(data));
      
      return { error: null };
    } catch (error) {
      console.error('Sign in error:', error);
      return { error: error instanceof Error ? error : new Error('Unknown error') };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    console.log('AuthProvider: Signing out...');
    try {
      await apiSignOut();
    } catch (error) {
      console.error('Error signing out from backend:', error);
    }
    setAdmin(null);
    localStorage.removeItem('hotelAdmin');
    localStorage.removeItem('auth_tokens');
  };

  const value: AuthContextType = {
    user: null,
    session: null,
    admin,
    loading,
    signIn,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};