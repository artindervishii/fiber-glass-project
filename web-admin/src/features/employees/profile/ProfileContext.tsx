'use client';

import { createContext, type ReactNode, useContext } from 'react';
import type { Employee } from '../api';

interface ProfileValue {
  employee: Employee;
  /** Opens the Edit employee drawer (the header button and the Details card both use it). */
  openEdit: () => void;
}

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ value, children }: { value: ProfileValue; children: ReactNode }) {
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

function useProfile(): ProfileValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('An employee profile tab is used outside the employee profile');
  return value;
}

/** The employee whose profile is open; the profile layout loads it once for every tab. */
export function useProfileEmployee(): Employee {
  return useProfile().employee;
}

export function useOpenEdit(): () => void {
  return useProfile().openEdit;
}
