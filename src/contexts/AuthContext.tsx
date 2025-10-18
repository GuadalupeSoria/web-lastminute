import React, { createContext, useEffect, useState } from 'react';
import type { HotelAdmin, AuthContextType } from '../types/database';
import { signInHotelAdmin, supabase, getCurrentHotelAdmin } from '../lib/supabase';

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
        // First try to get current session from Supabase
        const { data: sessionData } = await supabase.auth.getSession();
        console.log('AuthProvider: supabase.getSession result:', sessionData);

        if (sessionData && sessionData.session) {
          // If we have a session, attempt to fetch the hotel admin linked to current user
          const { data: currentAdmin, error: adminError } = await getCurrentHotelAdmin();
          if (!adminError && currentAdmin) {
            console.log('AuthProvider: Retrieved current hotel admin from supabase:', currentAdmin);
            setAdmin(currentAdmin);
            localStorage.setItem('hotelAdmin', JSON.stringify(currentAdmin));
            setLoading(false);
            return;
          }
          console.warn('AuthProvider: No current admin returned or adminError:', adminError);
        }

        // Fallback: Check localStorage
        const storedAdmin = localStorage.getItem('hotelAdmin');
        if (storedAdmin) {
          try {
            const adminData = JSON.parse(storedAdmin);
            console.log('AuthProvider: Found stored admin, setting state');
            setAdmin(adminData);
          } catch (error) {
            console.error('Error parsing stored admin:', error);
            localStorage.removeItem('hotelAdmin');
          }
        }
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
      await supabase.auth.signOut();
    } catch (error) {
      console.error('Error signing out from Supabase:', error);
    }
    setAdmin(null);
    localStorage.removeItem('hotelAdmin');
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