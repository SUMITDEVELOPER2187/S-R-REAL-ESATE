import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiRequest } from '@/lib/api';
import { isValidEmail } from '@/lib/validation';

function AuthPage({
  authMode,
  authLoading,
  setAuthMode,
  authForm,
  setAuthForm,
  onAuthSubmit,
  isAuthenticated,
  message,
  messageType,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [showForgot, setShowForgot] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetForm, setResetForm] = useState({
    email: '',
    code: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [resetMessage, setResetMessage] = useState('');
  const [resetMessageType, setResetMessageType] = useState('info');

  function updateField(field, value) {
    setAuthForm({ ...authForm, [field]: value });
  }

  function updateResetField(field, value) {
    setResetForm((prev) => ({ ...prev, [field]: value }));
  }

  async function requestResetCode(event) {
    event.preventDefault();
    if (!isValidEmail(resetForm.email)) {
      setResetMessage('Enter a valid email address.');
      setResetMessageType('error');
      return;
    }
    setResetLoading(true);
    setResetMessage('');
    try {
      const res = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email: resetForm.email },
      });
      setResetStep(2);
      setResetMessage(res.message || 'Reset code sent.');
      setResetMessageType('success');
    } catch (err) {
      setResetMessage(err.message);
      setResetMessageType('error');
    } finally {
      setResetLoading(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    if (String(resetForm.newPassword || '').length < 6) {
      setResetMessage('Password must be at least 6 characters.');
      setResetMessageType('error');
      return;
    }
    if (resetForm.newPassword !== resetForm.confirmPassword) {
      setResetMessage('Passwords do not match.');
      setResetMessageType('error');
      return;
    }
    setResetLoading(true);
    setResetMessage('');
    try {
      const res = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: {
          email: resetForm.email,
          code: resetForm.code,
          newPassword: resetForm.newPassword,
        },
      });
      setResetMessage(res.message || 'Password reset successful.');
      setResetMessageType('success');
      setShowForgot(false);
      setResetStep(1);
      setAuthMode('login');
      setAuthForm((prev) => ({ ...prev, email: resetForm.email, password: '' }));
      setResetForm({
        email: '',
        code: '',
        newPassword: '',
        confirmPassword: '',
      });
    } catch (err) {
      setResetMessage(err.message);
      setResetMessageType('error');
    } finally {
      setResetLoading(false);
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('forgot') === '1') {
      setAuthMode('login');
      setShowForgot(true);
    }
  }, [location.search, setAuthMode]);

  return (
    <main className="container page">
      <section className="panel section-head">
        <p className="eyebrow">Authentication</p>
        <h2>{authMode === 'login' ? 'Login to your account' : 'Create your account'}</h2>
      </section>
      <section className="panel auth-page-panel">
        <div className="auth-switch">
          <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Login</button>
          <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Register</button>
        </div>
        <form onSubmit={onAuthSubmit}>
          {authMode === 'register' ? (
            <>
              <input
                value={authForm.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Full name"
                minLength={2}
                required
              />
            </>
          ) : null}
          <input
            type="email"
            value={authForm.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="Email"
            required
          />
          <input
            type="password"
            value={authForm.password}
            onChange={(e) => updateField('password', e.target.value)}
            placeholder="Password"
            minLength={6}
            required
          />
          {authMode === 'register' ? (
            <>
              <input
                value={authForm.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="Phone"
                pattern="[0-9+\-\s()]{7,16}"
              />
              <select
                value={authForm.role}
                onChange={(e) => updateField('role', e.target.value)}
              >
                <option value="buyer">Buyer</option>
                <option value="seller">Seller</option>
              </select>
            </>
          ) : null}
          <button className="btn primary" type="submit" disabled={authLoading}>
            {authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
        {authMode === 'login' ? (
          <button className="btn ghost auth-forgot-toggle" onClick={() => setShowForgot((prev) => !prev)}>
            {showForgot ? 'Hide Forgot Password' : 'Forgot password?'}
          </button>
        ) : null}
        {showForgot ? (
          <section className="forgot-panel">
            <h3>Reset your password</h3>
            {resetStep === 1 ? (
              <form onSubmit={requestResetCode} className="forgot-form">
                <input
                  type="email"
                  value={resetForm.email}
                  onChange={(e) => updateResetField('email', e.target.value)}
                  placeholder="Registered email"
                  required
                />
                <button className="btn primary" type="submit" disabled={resetLoading}>
                  {resetLoading ? 'Sending code...' : 'Send Reset Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={resetPassword} className="forgot-form">
                <input
                  type="email"
                  value={resetForm.email}
                  onChange={(e) => updateResetField('email', e.target.value)}
                  placeholder="Registered email"
                  required
                />
                <input
                  value={resetForm.code}
                  onChange={(e) => updateResetField('code', e.target.value)}
                  placeholder="6-digit reset code"
                  required
                />
                <input
                  type="password"
                  minLength={6}
                  value={resetForm.newPassword}
                  onChange={(e) => updateResetField('newPassword', e.target.value)}
                  placeholder="New password"
                  required
                />
                <input
                  type="password"
                  minLength={6}
                  value={resetForm.confirmPassword}
                  onChange={(e) => updateResetField('confirmPassword', e.target.value)}
                  placeholder="Confirm new password"
                  required
                />
                <div className="forgot-actions">
                  <button className="btn primary" type="submit" disabled={resetLoading}>
                    {resetLoading ? 'Resetting...' : 'Reset Password'}
                  </button>
                  <button className="btn ghost" type="button" onClick={() => setResetStep(1)}>
                    Request New Code
                  </button>
                </div>
              </form>
            )}
            {resetMessage ? (
              <p className={resetMessageType === 'error' ? 'status-bad' : 'status-ok'}>{resetMessage}</p>
            ) : null}
          </section>
        ) : null}
        {message ? <p className={messageType === 'error' ? 'status-bad' : messageType === 'success' ? 'status-ok' : ''}>{message}</p> : null}
      </section>
    </main>
  );
}


export default AuthPage;
