import { createContext, useContext, useState, useEffect } from 'react';

// 1. Create the empty shared memory box
const AuthContext = createContext(null);

// Key name we use to save the JWT wristband in the browser's localStorage
const TOKEN_KEY = 'ecodex_token';

export function AuthProvider({ children }) {
  // Store the current logged-in user (null = logged out)
  const [user, setUser] = useState(null);

  // Load any saved wristband from localStorage when the app starts
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));

  // Track if we are still checking the saved wristband with the backend
  const [loading, setLoading] = useState(true);

  // 2. Helper to save/remove the wristband in both React state and localStorage
  function saveToken(newToken) {
    if (newToken) {
      localStorage.setItem(TOKEN_KEY, newToken);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
    setToken(newToken);
  }

  // 3. On page refresh, check if the saved token is still valid using GET /api/auth/me
  useEffect(() => {
    async function loadUser() {
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`, // Hand the wristband to the bouncer
          },
        });

        if (!res.ok) {
          // Token expired or invalid -> clear it out
          saveToken(null);
          setUser(null);
        } else {
          const data = await res.json();
          setUser(data.user);
        }
      } catch (err) {
        console.error('Failed to restore session:', err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    loadUser();
  }, [token]);

  // 4. Register action -> calls POST /api/auth/register
  async function register(username, email, password) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Registration failed.');
    }

    saveToken(data.token);
    setUser(data.user);
    return data.user;
  }

  // 5. Login action -> calls POST /api/auth/login
  async function login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Login failed.');
    }

    saveToken(data.token);
    setUser(data.user);
    return data.user;
  }

  // 6. Update Profile action -> calls PUT /api/auth/me
  async function updateProfile(newUsername, sharePublicMap) {
    const res = await fetch('/api/auth/me', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`, // Hand the wristband to the bouncer
      },
      body: JSON.stringify({
        username: newUsername,
        share_public_map: sharePublicMap,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update profile.');
    }

    setUser(data.user);
    return data.user;
  }

  // 6b. Change Password action -> calls PUT /api/auth/password
  async function changePassword(currentPassword, newPassword) {
    const res = await fetch('/api/auth/password', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update password.');
    }

    return data.message;
  }

  // 6c. Delete Account action -> calls DELETE /api/auth/me
  async function deleteAccount() {
    const res = await fetch('/api/auth/me', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to delete account.');
    }

    saveToken(null);
    setUser(null);
  }

  // 7. Logout action -> simply throw the wristband away
  function logout() {
    saveToken(null);
    setUser(null);
  }

  // Share everything with any component wrapped inside <AuthProvider>
  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        register,
        login,
        updateProfile,
        changePassword,
        deleteAccount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// 8. Custom hook so other pages can simply write: const { user, login } = useAuth();
export function useAuth() {
  return useContext(AuthContext);
}