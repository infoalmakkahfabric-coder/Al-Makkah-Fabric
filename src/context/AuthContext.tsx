import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  AdminRole,
  AdminUser,
  CustomerAccountProfile,
  ModeratorAccount,
} from '../types/ecommerce';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import { safeFetchJson } from '../utils/safeFetchJson';

const DEFAULT_BOOTSTRAP_SUPER_ADMIN = 'info.almakkahfabric@gmail.com';

interface PhoneRegisterPayload {
  name: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  area: string;
  postcode?: string;
  addressDetails: string;
  password: string;
}

interface CustomerProfileSavePayload {
  name: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  area: string;
  postcode?: string;
  addressDetails: string;
}

interface AuthContextValue {
  user: User | null;
  adminProfile: AdminUser | null;
  moderatorSession: ModeratorAccount | null;
  primaryAdminEmail: string;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  authError: string | null;
  customerProfile: CustomerAccountProfile | null;
  loginWithGoogle: () => Promise<{ isAdmin: boolean }>;
  loginWithModeratorId: (moderatorId: string, password: string) => Promise<ModeratorAccount>;
  registerWithPhone: (payload: PhoneRegisterPayload) => Promise<CustomerAccountProfile>;
  loginWithPhone: (phone: string, password: string) => Promise<CustomerAccountProfile>;
  saveCustomerProfile: (payload: CustomerProfileSavePayload) => Promise<CustomerAccountProfile>;
  logout: () => Promise<void>;
  getToken: () => Promise<string | null>;
  hasRole: (roles: AdminRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [moderatorSession, setModeratorSession] = useState<ModeratorAccount | null>(null);
  const [moderatorToken, setModeratorToken] = useState<string | null>(null);
  const [primaryAdminEmail, setPrimaryAdminEmail] = useState<string>(DEFAULT_BOOTSTRAP_SUPER_ADMIN);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [customerProfile, setCustomerProfile] = useState<CustomerAccountProfile | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);

  const resolveFirebaseAdmin = useCallback(async (firebaseUser: User): Promise<AdminUser | null> => {
    if (!firebaseUser.email || !firebaseUser.emailVerified) {
      return null;
    }

    const email = firebaseUser.email.toLowerCase();

    // Check configurable primary super admin email
    let activePrimaryEmail = DEFAULT_BOOTSTRAP_SUPER_ADMIN;
    try {
      const cfgSnap = await getDoc(doc(db, 'system_config', 'primary_admin'));
      if (cfgSnap.exists()) {
        const cfgEmail = String((cfgSnap.data() as { primaryEmail?: string }).primaryEmail || '').toLowerCase();
        if (cfgEmail.includes('@')) {
          activePrimaryEmail = cfgEmail;
        }
      }
    } catch {
      // ignore if system_config doesn't exist yet
    }
    setPrimaryAdminEmail(activePrimaryEmail);

    const adminRef = doc(db, 'admins', firebaseUser.uid);
    const adminSnap = await getDoc(adminRef);

    if (adminSnap.exists()) {
      const data = adminSnap.data() as AdminUser;
      if (email === activePrimaryEmail && (data.role !== 'super_admin' || !data.isActive)) {
        await updateDoc(adminRef, { role: 'super_admin', isActive: true });
        return { ...data, role: 'super_admin', isActive: true };
      }
      if (data.isActive) {
        return data;
      }
      return null;
    }

    if (email === activePrimaryEmail) {
      const newAdmin: AdminUser = {
        uid: firebaseUser.uid,
        email,
        displayName: firebaseUser.displayName || 'Super Admin',
        role: 'super_admin',
        isActive: true,
        createdAt: serverTimestamp(),
      };
      await setDoc(adminRef, newAdmin);
      return newAdmin;
    }

    const inviteRef = doc(db, 'admin_invites', email);
    const inviteSnap = await getDoc(inviteRef);
    if (inviteSnap.exists()) {
      const invite = inviteSnap.data() as { role: AdminRole; isActive: boolean };
      if (invite.isActive) {
        const newAdmin: AdminUser = {
          uid: firebaseUser.uid,
          email,
          displayName: firebaseUser.displayName || email,
          role: invite.role,
          isActive: true,
          createdAt: serverTimestamp(),
        };
        await setDoc(adminRef, newAdmin);
        return newAdmin;
      }
    }

    return null;
  }, []);

  const loadOrInitGoogleCustomer = useCallback(async (firebaseUser: User): Promise<CustomerAccountProfile | null> => {
    if (!firebaseUser.email || !firebaseUser.emailVerified) return null;
    try {
      const custRef = doc(db, 'customer_accounts', firebaseUser.uid);
      const snap = await getDoc(custRef);
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        return {
          id: firebaseUser.uid,
          authMode: 'google',
          email: String(d.email || firebaseUser.email),
          name: String(d.displayName || firebaseUser.displayName || 'সম্মানিত ক্রেতা'),
          phone: String(d.phone || ''),
          division: String(d.division || 'ঢাকা'),
          district: String(d.district || 'ঢাকা'),
          upazila: String(d.upazila || 'ঢাকা উত্তর সিটি কর্পোরেশন'),
          area: String(d.area || 'বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)'),
          postcode: String(d.postcode || ''),
          addressDetails: String(d.addressDetails || ''),
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      }

      const initialDoc = {
        uid: firebaseUser.uid,
        email: firebaseUser.email.toLowerCase(),
        displayName: (firebaseUser.displayName || firebaseUser.email.split('@')[0] || 'সম্মানিত ক্রেতা').slice(0, 120),
        phone: '',
        division: 'ঢাকা',
        district: 'ঢাকা',
        upazila: 'ঢাকা উত্তর সিটি কর্পোরেশন',
        area: 'বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)',
        postcode: '',
        addressDetails: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(custRef, initialDoc);
      return {
        id: firebaseUser.uid,
        authMode: 'google',
        email: initialDoc.email,
        name: initialDoc.displayName,
        phone: '',
        division: initialDoc.division,
        district: initialDoc.district,
        upazila: initialDoc.upazila,
        area: initialDoc.area,
        postcode: '',
        addressDetails: '',
      };
    } catch (err) {
      console.warn('Google customer profile load notice:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser) {
        setAdminProfile(null);
        // Preserve phone-based customer session if user only signed out from Google or wasn't using Google
        setCustomerProfile((prev) => (prev?.authMode === 'google' ? null : prev));
        setAuthReady(true);
        return;
      }

      if (!firebaseUser.email || !firebaseUser.emailVerified) {
        setAdminProfile(null);
        setAuthError('শুধুমাত্র ভেরিফাইড Google/Gmail অ্যাকাউন্ট অনুমোদিত।');
        setAuthReady(true);
        return;
      }

      try {
        const resolvedAdmin = await resolveFirebaseAdmin(firebaseUser);
        setAdminProfile(resolvedAdmin);

        const cust = await loadOrInitGoogleCustomer(firebaseUser);
        if (cust) {
          setCustomerProfile(cust);
          setCustomerToken(null);
        }
      } catch (err) {
        console.error('Auth verification failed:', err);
        setAdminProfile(null);
        setAuthError('অ্যাকাউন্ট যাচাই করতে সমস্যা হয়েছে।');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [resolveFirebaseAdmin, loadOrInitGoogleCustomer]);

  const loginWithGoogle = async (): Promise<{ isAdmin: boolean }> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const resolvedAdmin = await resolveFirebaseAdmin(cred.user);
      setAdminProfile(resolvedAdmin);
      const cust = await loadOrInitGoogleCustomer(cred.user);
      if (cust) {
        setCustomerProfile(cust);
        setCustomerToken(null);
      }
      return { isAdmin: Boolean(resolvedAdmin && resolvedAdmin.isActive) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google সাইন-ইন ব্যর্থ হয়েছে';
      setAuthError(msg);
      throw err;
    }
  };

  const loginWithModeratorId = async (moderatorId: string, password: string): Promise<ModeratorAccount> => {
    setAuthError(null);
    const data = await safeFetchJson<{ moderator?: ModeratorAccount; token?: string; error?: string }>(
      '/api/moderator/login',
      {
        method: 'POST',
        body: JSON.stringify({ moderatorId, password }),
      }
    );
    if (!data?.moderator || !data?.token) {
      throw new Error(data?.error || 'মডারেটর লগইন তথ্য অসম্পূর্ণ।');
    }
    setModeratorSession(data.moderator);
    setModeratorToken(String(data.token));
    return data.moderator;
  };

  const registerWithPhone = async (payload: PhoneRegisterPayload): Promise<CustomerAccountProfile> => {
    const data = await safeFetchJson<{ profile?: CustomerAccountProfile; token?: string; error?: string }>(
      '/api/customer/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!data?.profile || !data?.token) {
      throw new Error(data?.error || 'অ্যাকাউন্ট তৈরির উত্তর অসম্পূর্ণ।');
    }
    setCustomerToken(String(data.token));
    setCustomerProfile(data.profile);
    return data.profile;
  };

  const loginWithPhone = async (phone: string, password: string): Promise<CustomerAccountProfile> => {
    const data = await safeFetchJson<{ profile?: CustomerAccountProfile; token?: string; error?: string }>(
      '/api/customer/login',
      {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      }
    );
    if (!data?.profile || !data?.token) {
      throw new Error(data?.error || 'লগইন তথ্য অসম্পূর্ণ।');
    }
    setCustomerToken(String(data.token));
    setCustomerProfile(data.profile);
    return data.profile;
  };

  const saveCustomerProfile = async (payload: CustomerProfileSavePayload): Promise<CustomerAccountProfile> => {
    if (customerProfile?.authMode === 'google' && auth.currentUser) {
      const uid = auth.currentUser.uid;
      const custRef = doc(db, 'customer_accounts', uid);
      const snap = await getDoc(custRef);
      const updatePayload = {
        uid,
        email: (auth.currentUser.email || '').toLowerCase(),
        displayName: payload.name.trim().slice(0, 120),
        phone: payload.phone.trim().slice(0, 20),
        division: payload.division.trim().slice(0, 80),
        district: payload.district.trim().slice(0, 80),
        upazila: payload.upazila.trim().slice(0, 80),
        area: payload.area.trim().slice(0, 120),
        postcode: (payload.postcode || '').trim().slice(0, 20),
        addressDetails: payload.addressDetails.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
        ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
      };
      if (snap.exists()) {
        await updateDoc(custRef, updatePayload);
      } else {
        await setDoc(custRef, updatePayload);
      }
      const next: CustomerAccountProfile = {
        id: uid,
        authMode: 'google',
        email: updatePayload.email,
        name: updatePayload.displayName,
        phone: updatePayload.phone,
        division: updatePayload.division,
        district: updatePayload.district,
        upazila: updatePayload.upazila,
        area: updatePayload.area,
        postcode: updatePayload.postcode,
        addressDetails: updatePayload.addressDetails,
      };
      setCustomerProfile(next);
      return next;
    }

    if (customerToken) {
      const data = await safeFetchJson<{ profile?: CustomerAccountProfile; error?: string }>(
        '/api/customer/profile',
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${customerToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      if (!data?.profile) {
        throw new Error(data?.error || 'প্রোফাইল আপডেটের উত্তর অসম্পূর্ণ।');
      }
      setCustomerProfile(data.profile);
      return data.profile;
    }

    throw new Error('প্রোফাইল আপডেট করতে আগে লগইন করুন।');
  };

  const logout = async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setAdminProfile(null);
    setModeratorSession(null);
    setModeratorToken(null);
    setCustomerProfile(null);
    setCustomerToken(null);
  };

  const getToken = async () => {
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'auth/token');
      }
    }
    if (moderatorToken) {
      return moderatorToken;
    }
    return null;
  };

  const hasRole = (roles: AdminRole[]) => {
    if (adminProfile && adminProfile.isActive) {
      return roles.includes(adminProfile.role);
    }
    if (moderatorSession && moderatorSession.isActive) {
      return roles.includes(moderatorSession.role);
    }
    return false;
  };

  const isAuthorizedAdmin = Boolean(
    (adminProfile && adminProfile.isActive) || (moderatorSession && moderatorSession.isActive)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        adminProfile,
        moderatorSession,
        primaryAdminEmail,
        authReady,
        isAuthorizedAdmin,
        authError,
        customerProfile,
        loginWithGoogle,
        loginWithModeratorId,
        registerWithPhone,
        loginWithPhone,
        saveCustomerProfile,
        logout,
        getToken,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
