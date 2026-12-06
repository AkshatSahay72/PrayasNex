import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  LogIn,
  Moon,
  Sun,
  UserPlus,
} from 'lucide-react';
import heroBookImg from '../assets/hero-book.jpg';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';
import { IconButton, PrimaryButton, SecondaryButton } from '../components/ui/Buttons';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  onBackToLanding?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onBackToLanding,
}) => {
  const { login, register, loginDemo, loginDemoTeacher } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateForm = (): string | null => {
    if (mode === 'register' && name.trim().length < 2) {
      return 'Please enter your full name (at least 2 characters).';
    }
    if (!email.trim() || !email.includes('@')) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password, role);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (kind: 'student' | 'teacher') => {
    setSubmitting(true);
    setError(null);
    try {
      if (kind === 'student') {
        await loginDemo();
      } else {
        await loginDemoTeacher();
      }
    } catch (err: any) {
      setError(err?.message || 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--pn-cream)] text-[var(--pn-text)] flex flex-col">
      {/* Minimal Header */}
      <header className="px-4 sm:px-8 py-4 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-3">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--pn-text-secondary)] hover:text-[var(--pn-navy)] hover:bg-[var(--pn-surface)] border border-transparent hover:border-[var(--pn-border)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          )}
          <BrandLogo size="sm" />
        </div>
        <IconButton
          label={isDark ? 'Switch to light theme' : 'Switch to dark mode'}
          onClick={toggleTheme}
        >
          {isDark ? <Sun className="w-4 h-4 text-[#F0B44C]" /> : <Moon className="w-4 h-4" />}
        </IconButton>
      </header>

      {/* Main Split Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Side: Book Illustration & Academic Context */}
          <div className="hidden lg:flex lg:col-span-6 flex-col space-y-6 pr-4">
            <div className="rounded-3xl overflow-hidden border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] bg-[#FFFDF7]">
              <img
                src={heroBookImg}
                alt="Open book academic workspace"
                className="w-full h-auto object-cover aspect-[4/3]"
              />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                Your adaptive academic workspace awaits.
              </h2>
              <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
                Track mastery concept by concept, watch targeted lecture segments, and collaborate with mentors using real-time Bayesian Knowledge Tracing.
              </p>
            </div>
          </div>

          {/* Right Side: Clean White Authentication Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="rounded-3xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                  {mode === 'login' ? 'Welcome back' : 'Create your account'}
                </h1>
                <p className="text-sm text-[var(--pn-text-secondary)]">
                  {mode === 'login'
                    ? 'Sign in to continue your personalized learning journey.'
                    : 'Register as a student or teacher to start with zero-clutter adaptive learning.'}
                </p>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 rounded-xl font-semibold transition-all ${
                    mode === 'login'
                      ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                      : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 rounded-xl font-semibold transition-all ${
                    mode === 'register'
                      ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                      : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-[#FFF0E6] dark:bg-[#38261E] border border-[#E45D5D]/35 text-[#B91C1C] dark:text-[#FCA5A5] text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E45D5D]" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 text-sm" noValidate>
                {mode === 'register' && (
                  <>
                    <div>
                      <label htmlFor="auth-role" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                        I am joining as a
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setRole('student')}
                          className={`p-3 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold ${
                            role === 'student'
                              ? 'bg-[var(--pn-sky)] border-[#3B82F6] text-[#1D4ED8] dark:text-[#7CAEFF]'
                              : 'bg-[var(--pn-surface)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                          }`}
                        >
                          <GraduationCap className="w-4 h-4 shrink-0" />
                          <span>Student</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRole('teacher')}
                          className={`p-3 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold ${
                            role === 'teacher'
                              ? 'bg-[var(--pn-mint)] border-[#16A36A] text-[#12784E] dark:text-[#4ADE80]'
                              : 'bg-[var(--pn-surface)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                          }`}
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span>Teacher</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Priya Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] focus:outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@university.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] focus:outline-none focus:border-[#3B82F6]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <PrimaryButton
                  type="submit"
                  loading={submitting}
                  className="w-full"
                  leftIcon={mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                >
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                </PrimaryButton>
              </form>

              {/* Explicitly labeled Demo Experiences */}
              <div className="pt-4 border-t border-[var(--pn-border)] space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)] text-center">
                  Quick Demo Access
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <SecondaryButton
                    size="sm"
                    disabled={submitting}
                    onClick={() => handleDemoLogin('student')}
                  >
                    Demo Student
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    disabled={submitting}
                    onClick={() => handleDemoLogin('teacher')}
                  >
                    Demo Teacher
                  </SecondaryButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
