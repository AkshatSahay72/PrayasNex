import React, { useState } from 'react';
import { LogIn, UserPlus, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AuthPage: React.FC = () => {
  const { login, register, loginDemo, loginDemoTeacher } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password, role);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0E] text-[#FAFAFA] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg bg-[#141416] border border-[#27272A] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded bg-[#2563EB] flex items-center justify-center text-white font-bold text-xs">
              P
            </div>
            <span className="font-semibold text-sm text-[#FAFAFA]">PrayasNex</span>
          </div>
          <h1 className="text-xl font-semibold text-[#FAFAFA] pt-2">
            {mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Lecture-linked adaptive learning for students and instructors.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#0D0D0E] border border-[#27272A] text-xs">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`py-2 rounded font-medium ${
              mode === 'login' ? 'bg-[#1A1A1E] text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`py-2 rounded font-medium ${
              mode === 'register' ? 'bg-[#1A1A1E] text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-[#1F1215] border border-[#5B2126] text-[#FCA5A5] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Account Type</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'student' | 'teacher')}
                  className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] text-sm focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="student">Student</option>
                  <option value="teacher">Instructor / Teacher</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#27272A] grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              setSubmitting(true);
              setError(null);
              try {
                await loginDemo();
              } catch (err: any) {
                setError(err.message || 'Demo login failed.');
              } finally {
                setSubmitting(false);
              }
            }}
            disabled={submitting}
            className="w-full py-2 px-3 rounded-md bg-[#0D0D0E] hover:bg-[#1A1A1E] border border-[#27272A] text-xs text-[#FAFAFA] font-medium"
          >
            Demo Student
          </button>
          <button
            type="button"
            onClick={async () => {
              setSubmitting(true);
              setError(null);
              try {
                await loginDemoTeacher();
              } catch (err: any) {
                setError(err.message || 'Demo teacher login failed.');
              } finally {
                setSubmitting(false);
              }
            }}
            disabled={submitting}
            className="w-full py-2 px-3 rounded-md bg-[#0D0D0E] hover:bg-[#1A1A1E] border border-[#27272A] text-xs text-[#FAFAFA] font-medium"
          >
            Demo Teacher
          </button>
        </div>
      </div>
    </div>
  );
};
