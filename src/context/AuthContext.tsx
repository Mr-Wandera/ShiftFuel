import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { UserRole, ActiveShiftDetails, HealthState } from '../types';
import { api } from '../api/client';

interface AuthContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  userName: string;
  setUserName: (name: string) => void;
  activeShiftData: ActiveShiftDetails | null;
  health: HealthState | null;
  loading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<UserRole>('SUPERVISOR');
  const [userName, setUserName] = useState<string>('Sarah Connor (Supervisor)');
  const [activeShiftData, setActiveShiftData] = useState<ActiveShiftDetails | null>(null);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [healthData, activeData] = await Promise.all([
        api.getHealth(),
        api.getActiveShift(),
      ]);
      setHealth(healthData);
      setActiveShiftData(activeData);
    } catch (err: any) {
      console.error('Error fetching shift data:', err);
      setError(err.message || 'Failed to connect to ShiftFuel backend API');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        role,
        setRole,
        userName,
        setUserName,
        activeShiftData,
        health,
        loading,
        error,
        refreshData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
