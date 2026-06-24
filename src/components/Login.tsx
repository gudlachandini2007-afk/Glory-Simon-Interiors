import React, { useState } from 'react';
import { UserRole } from '../types';
import { LogIn, UserCheck, ShieldCheck, Mail, Lock, UserPlus, Phone, MapPin, Eye, EyeOff, Key, RefreshCw, CheckCircle, ArrowLeft, Copy } from 'lucide-react';

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [role, setRole] = useState<UserRole>('client');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password flow states
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotAction, setForgotAction] = useState<'reveal' | 'reset' | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  const handleRoleSelect = (selectedRole: UserRole) => {
    setRole(selectedRole);
    setError(null);
    setSuccess(null);
    setRevealedPassword(null);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const endpoint = isSignUp ? '/api/auth/signup' : '/api/auth/login';
    const payload = isSignUp 
      ? { email, name, password, role, phone, location }
      : { email, password, role };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      if (isSignUp) {
        setSuccess('Account created successfully! Auto-logging you in...');
        setTimeout(() => {
          onLoginSuccess(data.token, data.user);
        }, 1200);
      } else {
        onLoginSuccess(data.token, data.user);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword !== confirmPassword) {
      setError("New passwords do not match. Please verify.");
      return;
    }

    setRecoveryLoading(true);

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail, role, newPassword })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Reset failed');
      }

      setSuccess("Your password was updated successfully! Directing you back to sign in.");
      setEmail(forgotEmail);
      setPassword(newPassword);
      setTimeout(() => {
        setIsForgotPassword(false);
        setForgotAction(null);
        setNewPassword('');
        setConfirmPassword('');
        setError(null);
        setSuccess(null);
      }, 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRecoveryLoading(false);
    }
  };

  const autofillDemoAccount = (roleFill: UserRole) => {
    setRole(roleFill);
    if (roleFill === 'manager') {
      setEmail('manager@gmail.com');
      setPassword('password');
    } else {
      setEmail('client@gmail.com');
      setPassword('password');
    }
    setIsSignUp(false);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#E6E6FA] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center animate-fade-in">
        {/* Company Header */}
        <span className="inline-flex items-center justify-center p-2 rounded-xl bg-purple-50 mb-3 border border-purple-100">
          <span className="text-xl font-bold text-purple-700 tracking-wider">GS</span>
        </span>
        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 font-sans">
          Glory Simon Interiors
        </h2>
        <p className="mt-2 text-sm text-slate-500 max-w-xs mx-auto">
          Milestone Billings, Invoicing, Snag Clearances & Retention Fund Tracker
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-2xl">
          
          {/* Role selection tab */}
          <div className="grid grid-cols-2 gap-3 mb-6 p-1 bg-slate-100 rounded-xl" id="role-selector">
            <button
              onClick={() => handleRoleSelect('client')}
              className={`flex items-center justify-center py-2.5 px-3 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                role === 'client'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-white/40'
              }`}
            >
              <UserCheck className="w-4 h-4 mr-2" />
              Client Portal
            </button>
            <button
              onClick={() => handleRoleSelect('manager')}
              className={`flex items-center justify-center py-2.5 px-3 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                role === 'manager'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-white/40'
              }`}
            >
              <ShieldCheck className="w-4 h-4 mr-2" />
              Manager Hub
            </button>
          </div>

          {/* Form */}
          {isForgotPassword ? (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <Key className="w-4 h-4 text-purple-600 animate-pulse" />
                  Password Recovery
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setForgotAction(null);
                    setRevealedPassword(null);
                    setError(null);
                    setSuccess(null);
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                </button>
              </div>
              
              <p className="text-xs text-slate-500 leading-relaxed">
                Retrieve your registered password or configure a brand new login key for your <span className="font-semibold text-slate-700">{role === 'manager' ? 'Manager Hub' : 'Client Portal'}</span>.
              </p>

              {error && (
                <div className="p-3 bg-red-50 text-red-600 text-xs rounded-xl border border-red-100 flex items-start animate-fade-in">
                  <span>{error}</span>
                </div>
              )}
              
              {success && (
                <div className="p-3 bg-green-50 text-green-700 text-xs rounded-xl border border-green-100 animate-fade-in">
                  {success}
                </div>
              )}

              {/* Email address input always shown */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Registered Email Address
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      setRevealedPassword(null);
                    }}
                    placeholder={role === 'manager' ? "manager@gmail.com" : "client@gmail.com"}
                    className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              {forgotAction === null ? (
                <div className="grid grid-cols-2 gap-3 pt-2 animate-fade-in">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!forgotEmail) {
                        setError("Please enter your registered email address first.");
                        return;
                      }
                      setError(null);
                      setSuccess(null);
                      setRevealedPassword(null);
                      setRecoveryLoading(true);
                      try {
                        const response = await fetch('/api/auth/recover-password', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ email: forgotEmail, role })
                        });
                        const data = await response.json();
                        if (!response.ok) {
                          throw new Error(data.error || 'Recovery failed');
                        }
                        setRevealedPassword(data.password);
                        setSuccess(`Success! Account credentials located for ${data.name}.`);
                      } catch (err: any) {
                        setError(err.message);
                      } finally {
                        setRecoveryLoading(false);
                      }
                    }}
                    disabled={recoveryLoading}
                    className="flex flex-col items-center justify-center p-4 border border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100 hover:border-slate-300 cursor-pointer transition text-center"
                  >
                    <Key className="w-5 h-5 text-purple-600 mb-2" />
                    <span className="text-[11px] font-bold text-slate-800">Reveal Current Password</span>
                    <span className="text-[9px] text-slate-400 mt-1">Instant retrieval</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!forgotEmail) {
                        setError("Please enter your registered email address first.");
                        return;
                      }
                      setError(null);
                      setSuccess(null);
                      setRevealedPassword(null);
                      setForgotAction('reset');
                    }}
                    className="flex flex-col items-center justify-center p-4 border border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100 hover:border-slate-300 cursor-pointer transition text-center"
                  >
                    <RefreshCw className="w-5 h-5 text-blue-600 mb-2" />
                    <span className="text-[11px] font-bold text-slate-800">Create New Password</span>
                    <span className="text-[9px] text-slate-400 mt-1">Set a fresh credential</span>
                  </button>
                </div>
              ) : null}

              {/* If we successfully revealed the current password */}
              {revealedPassword && (
                <div className="p-4 bg-purple-50/70 border border-purple-100 rounded-xl space-y-2 mt-4 animate-fade-in">
                  <div className="flex items-center gap-2 text-purple-800 font-bold text-xs">
                    <CheckCircle className="w-4 h-4 text-purple-600" />
                    <span>Your Password Has Been Retrieved</span>
                  </div>
                  <div className="flex items-center justify-between bg-white p-3 border border-purple-200 rounded-xl font-mono text-sm text-slate-800">
                    <span>{revealedPassword}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(revealedPassword);
                        alert("Password copied to clipboard!");
                      }}
                      className="text-xs text-purple-700 hover:text-purple-900 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(forgotEmail);
                      setPassword(revealedPassword);
                      setIsForgotPassword(false);
                      setForgotAction(null);
                      setRevealedPassword(null);
                      setError(null);
                      setSuccess(null);
                    }}
                    className="w-full py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 transition cursor-pointer"
                  >
                    Load Credential & Sign In
                  </button>
                </div>
              )}

              {/* If we chose to create/reset a new password */}
              {forgotAction === 'reset' && (
                <form onSubmit={handleResetPassword} className="space-y-4 mt-2 animate-fade-in">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Enter New Password
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type="password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New strong password"
                        className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotAction(null);
                        setError(null);
                        setSuccess(null);
                      }}
                      className="w-1/3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={recoveryLoading}
                      className="w-2/3 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition cursor-pointer flex justify-center items-center gap-1"
                    >
                      {recoveryLoading ? "Saving..." : "Confirm & Update"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form className="space-y-4 animate-fade-in" onSubmit={handleAuth}>
              {error && (
                <div className="p-3 bg-red-50 text-red-600 text-xs rounded-lg border border-red-100 flex items-start">
                  <span>{error}</span>
                </div>
              )}
              
              {success && (
                <div className="p-3 bg-green-50 text-green-700 text-xs rounded-lg border border-green-100">
                  {success}
                </div>
              )}

              {isSignUp && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                      <LogIn className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sarah Connor"
                      className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. client@gmail.com"
                    className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              {isSignUp && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Phone Number
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Phone className="w-4.5 h-4.5" />
                      </span>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Property Location
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <MapPin className="w-4.5 h-4.5" />
                      </span>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g. Sunset Blvd"
                        className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Password
                  </label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotPassword(true);
                        setForgotEmail(email); // prefill with whatever was typed in email address
                        setError(null);
                        setSuccess(null);
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                    <Lock className="w-4 text-slate-400 h-4" />
                  </span>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="block w-full pl-10 pr-10 py-2 border border-slate-300 rounded-xl bg-slate-50/50 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-xl shadow-xs text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Processing...
                  </span>
                ) : isSignUp ? (
                  <span className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4" /> Register & Open Portal
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <LogIn className="w-4 h-4" /> Sign In securely
                  </span>
                )}
              </button>
            </form>
          )}

          {/* Toggle login vs signup (Only show when not in forgot password mode) */}
          {!isForgotPassword && (
            <div className="mt-6 text-center text-xs">
              <button
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError(null);
                  setSuccess(null);
                }}
                className="text-blue-600 hover:text-blue-700 hover:underline font-bold cursor-pointer"
              >
                {isSignUp 
                  ? "Already have an interior account? Sign In" 
                  : "New client with Glory Simon? Create Client Portal"}
              </button>
            </div>
          )}

          <div className="mt-6 relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400">Demo Access</span>
            </div>
          </div>

          {/* Quick links to demo accounts */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => autofillDemoAccount('client')}
              type="button"
              className="flex flex-col items-center p-2 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 text-left transition"
            >
              <span className="text-[10px] uppercase font-bold text-slate-400">Client Demo</span>
              <span className="text-[11px] text-slate-700 font-semibold truncate hover:text-slate-900">client@gmail.com</span>
            </button>
            <button
              onClick={() => autofillDemoAccount('manager')}
              type="button"
              className="flex flex-col items-center p-2 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 text-left transition"
            >
              <span className="text-[10px] uppercase font-bold text-slate-400">Manager Demo</span>
              <span className="text-[11px] text-slate-700 font-semibold truncate hover:text-slate-900">manager@gmail.com</span>
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
