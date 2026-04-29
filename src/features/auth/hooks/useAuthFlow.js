import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { validateAuthForm } from '@/lib/validation';

export function useAuthFlow({ setMessage, setMessageType }) {
  const [token, setToken] = useState(localStorage.getItem('sd_token') || '');
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('sd_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'buyer', phone: '' });
  const [authLoading, setAuthLoading] = useState(false);

  const isAuthenticated = Boolean(token && user);

  function logout() {
    setToken('');
    setUser(null);
    localStorage.removeItem('sd_token');
    localStorage.removeItem('sd_user');
    setMessage('Logged out');
    setMessageType('info');
  }

  useEffect(() => {
    if (!token) return;
    apiRequest('/auth/me', { token })
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('sd_user', JSON.stringify(res.user));
      })
      .catch(() => logout());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setMessage('');
    setMessageType('info');
    const authErrors = validateAuthForm(authMode, authForm);
    if (Object.keys(authErrors).length > 0) {
      setMessage(Object.values(authErrors)[0]);
      setMessageType('error');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const body = authMode === 'login'
        ? { email: authForm.email, password: authForm.password }
        : authForm;
      const res = await apiRequest(endpoint, { method: 'POST', body });
      setToken(res.token);
      setUser(res.user);
      localStorage.setItem('sd_token', res.token);
      localStorage.setItem('sd_user', JSON.stringify(res.user));
      setMessage(`${authMode === 'login' ? 'Login' : 'Registration'} successful`);
      setMessageType('success');
      setAuthForm({ name: '', email: '', password: '', role: 'buyer', phone: '' });
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    } finally {
      setAuthLoading(false);
    }
  }

  return {
    token,
    user,
    setUser,
    isAuthenticated,
    authMode,
    setAuthMode,
    authForm,
    setAuthForm,
    authLoading,
    handleAuthSubmit,
    logout,
  };
}
