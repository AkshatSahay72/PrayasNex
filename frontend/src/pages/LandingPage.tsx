import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileCheck2,
  GitBranch,
  GraduationCap,
  Layers,
  Menu,
  Mic,
  Moon,
  Sparkles,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import heroBookImg from '../assets/hero-book.jpg';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';
import { IconButton, PrimaryButton, SecondaryButton } from '../components/ui/Buttons';

interface LandingPageProps {
  onGoToAuth: (mode: 'login' | 'register') => void;
}

const CAPABILITIES = [
  {
    title: 'Concept-Level Learning',
    description: 'Track understanding at the individual concept level using Bayesian Knowledge Tracing.',
    icon: Layers,
    tone: 'bg-[var(--pn-sky)] text-[#2563EB] dark:text-[#7CAEFF]',
  },
  {
    title: 'Smart Recommendations',
    description: 'Get personalized next steps based on mastery and prerequisite gaps.',
    icon: Compass,
    tone: 'bg-[var(--pn-lavender)] text-[#6D28D9] dark:text-[#C4B5FD]',
  },
  {
    title: 'Targeted Lecture Clips',
    description: 'Find relevant YouTube lecture segments instead of repeatedly watching entire videos.',
    icon: Video,
    tone: 'bg-[var(--pn-mint)] text-[#16A36A] dark:text-[#4ADE80]',
  },
  {
    title: 'Intelligent Practice',
    description: 'Practice questions, receive grading, and track mistakes.',
    icon: FileCheck2,
    tone: 'bg-[var(--pn-peach)] text-[#C27803] dark:text-[#FBBF24]',
  },
  {
    title: 'Voice-Based Learning',
    description: 'Explain concepts through speech or text and receive separate academic and communication feedback.',
    icon: Mic,
    tone: 'bg-[var(--pn-sky)] text-[#2563EB] dark:text-[#7CAEFF]',
  },
  {
    title: 'Smart Revision',
    description: 'Review concepts based on scheduled spaced repetition.',
    icon: CalendarClock,
    tone: 'bg-[var(--pn-mint)] text-[#16A36A] dark:text-[#4ADE80]',
  },
  {
    title: 'Learning Analytics',
    description: 'Understand strengths, weaknesses, and progress.',
    icon: BarChart3,
    tone: 'bg-[var(--pn-lavender)] text-[#6D28D9] dark:text-[#C4B5FD]',
  },
  {
    title: 'Teacher Mentorship',
    description: 'Teachers can inspect progress, identify class bottlenecks, and guide students.',
    icon: Users,
    tone: 'bg-[var(--pn-peach)] text-[#C27803] dark:text-[#FBBF24]',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Assess your knowledge',
    detail: 'Take a subject baseline diagnostic or concept check without exposing answers prematurely.',
  },
  {
    step: '02',
    title: 'Identify concept gaps',
    detail: 'Bayesian Knowledge Tracing pinpoints weak concepts and missing prerequisite foundations.',
  },
  {
    step: '03',
    title: 'Learn through targeted content',
    detail: 'Read focused study guides or watch only the exact timestamped YouTube lecture clip you need.',
  },
  {
    step: '04',
    title: 'Practice, revise, and improve',
    detail: 'Resolve entries in your Mistake Bank, explain concepts aloud, and complete spaced repetition reviews.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onGoToAuth }) => {
  const { isDark, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navLinks = [
    { label: 'Home', href: '#home' },
    { label: 'Features', href: '#features' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'For Students', href: '#for-students' },
    { label: 'For Teachers', href: '#for-teachers' },
  ];

  return (
    <div className="min-h-screen bg-[var(--pn-cream)] text-[var(--pn-text)] flex flex-col">
      {/* A. Navigation */}
      <header className="sticky top-0 z-40 border-b border-[var(--pn-border)] bg-[var(--pn-cream)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#home" className="focus:outline-none">
            <BrandLogo size="md" />
          </a>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[var(--pn-text-secondary)] hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <IconButton
              label={isDark ? 'Switch to light theme' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              {isDark ? <Sun className="w-4 h-4 text-[#F0B44C]" /> : <Moon className="w-4 h-4" />}
            </IconButton>
            <div className="hidden sm:flex items-center gap-2">
              <SecondaryButton size="sm" onClick={() => onGoToAuth('login')}>
                Login
              </SecondaryButton>
              <PrimaryButton size="sm" onClick={() => onGoToAuth('register')}>
                Get Started
              </PrimaryButton>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((p) => !p)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-xl text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-[var(--pn-border)] bg-[var(--pn-surface)] px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-2 text-sm font-medium">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileNavOpen(false)}
                  className="py-1.5 text-[var(--pn-text-secondary)] hover:text-[var(--pn-navy)]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--pn-border)]">
              <SecondaryButton size="sm" onClick={() => onGoToAuth('login')}>
                Login
              </SecondaryButton>
              <PrimaryButton size="sm" onClick={() => onGoToAuth('register')}>
                Get Started
              </PrimaryButton>
            </div>
          </div>
        )}
      </header>

      {/* B. Hero Section with Signature Open-Book Visual */}
      <section
        id="home"
        className="relative overflow-hidden bg-gradient-to-b from-[var(--pn-cream)] via-[var(--pn-cream)] to-[var(--pn-bg)] py-14 sm:py-20 lg:py-24"
      >
        {/* Subtle organic background shapes */}
        <div
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[var(--pn-sky)] opacity-60 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-[var(--pn-lavender)] opacity-50 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Headline & CTA */}
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-sm)] text-xs font-semibold text-[#243B53] dark:text-[#7CAEFF]">
              <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>AI-Powered Adaptive Academic Workspace</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9] leading-[1.12] tracking-tight">
              Learn Smarter. Understand Deeper. Grow Every Day.
            </h1>

            <p className="text-base sm:text-lg text-[var(--pn-text-secondary)] max-w-xl leading-relaxed">
              Your learning journey, powered by adaptive intelligence. Master concepts, discover what to learn next, and turn every mistake into progress.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <PrimaryButton
                size="lg"
                onClick={() => onGoToAuth('register')}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Start Learning
              </PrimaryButton>
              <a href="#features">
                <SecondaryButton size="lg">
                  Explore Platform
                </SecondaryButton>
              </a>
            </div>

            {/* Trust / Real Capability Indicators */}
            <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[var(--pn-border)]">
              {[
                { label: 'BKT Mastery Model', sub: 'Concept-level tracing' },
                { label: 'Prerequisite Graph', sub: 'Gap remediation' },
                { label: 'Timestamped Clips', sub: 'Whisper-indexed video' },
                { label: 'Voice Evaluation', sub: 'Decoupled scoring' },
              ].map((item) => (
                <div key={item.label} className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="text-[11px] text-[var(--pn-text-secondary)] pl-4">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Signature Open-Book Visual + Floating Academic Elements */}
          <div className="lg:col-span-6 relative flex items-center justify-center">
            <div className="relative w-full max-w-xl">
              {/* Subtle glowing knowledge nodes */}
              <div
                className="hidden sm:block absolute -top-3 left-10 w-3.5 h-3.5 rounded-full bg-[#3B82F6]/45 blur-[1px] animate-pulse-glow pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="hidden sm:block absolute top-1/4 -right-2 w-3 h-3 rounded-full bg-[#16A36A]/50 blur-[1px] animate-pulse-glow pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="hidden sm:block absolute bottom-12 left-4 w-2.5 h-2.5 rounded-full bg-[#E5A13B]/55 blur-[1px] animate-pulse-glow pointer-events-none"
                aria-hidden="true"
              />

              {/* Signature Open-Book Visual */}
              <div className="relative rounded-3xl overflow-hidden border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] bg-[#FFFDF7] animate-float-book">
                <img
                  src={heroBookImg}
                  alt="Open hardcover academic book representing structured concept mastery on PrayasNex"
                  className="w-full h-auto object-cover aspect-[4/3] block"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-tr from-[#243B53]/5 via-transparent to-[#EAF3FF]/20 pointer-events-none"
                  aria-hidden="true"
                />
              </div>

              {/* Floating Translucent Concept Card 1 (Top-Left) */}
              <div className="hidden sm:flex items-center gap-3 absolute -top-4 -left-3 lg:-left-6 px-4 py-3 rounded-2xl bg-[var(--pn-surface)]/92 backdrop-blur-md border border-[var(--pn-border)] shadow-[var(--pn-shadow-md)] animate-float-card-a">
                <div className="w-9 h-9 rounded-xl bg-[var(--pn-mint)] text-[#16A36A] flex items-center justify-center shrink-0">
                  <GitBranch className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <div className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">Knowledge Graph</div>
                  <div className="text-[11px] text-[var(--pn-text-secondary)]">Prerequisite dependencies</div>
                </div>
              </div>

              {/* Floating Translucent Progress Card 2 (Bottom-Right) */}
              <div className="hidden sm:block absolute -bottom-4 -right-2 lg:-right-5 w-60 px-4 py-3.5 rounded-2xl bg-[var(--pn-surface)]/92 backdrop-blur-md border border-[var(--pn-border)] shadow-[var(--pn-shadow-md)] animate-float-card-b">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">Concept Readiness</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pn-sky)] text-[#2563EB] dark:text-[#7CAEFF]">
                    Adaptive BKT
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--pn-surface-subtle)] overflow-hidden">
                  <div className="w-3/4 h-full rounded-full bg-[#3B82F6]" />
                </div>
                <div className="mt-1.5 text-[11px] text-[var(--pn-text-secondary)]">
                  Next: Targeted practice &amp; review
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* C. Platform Capabilities */}
      <section id="features" className="py-16 sm:py-20 bg-[var(--pn-bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
              Platform Capabilities
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              Every tool designed around how deep understanding actually works
            </h2>
            <p className="text-sm sm:text-base text-[var(--pn-text-secondary)]">
              Built on Bayesian Knowledge Tracing, prerequisite graphs, and multimodal study workflows.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-5 sm:p-6 shadow-[var(--pn-shadow-sm)] hover:-translate-y-0.5 hover:shadow-[var(--pn-shadow-md)] transition-all duration-200 space-y-3.5"
                >
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${cap.tone}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                    {cap.title}
                  </h3>
                  <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* D. How It Works */}
      <section id="how-it-works" className="py-16 sm:py-20 bg-[var(--pn-surface)] border-y border-[var(--pn-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
              How It Works
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              Four focused steps from uncertainty to mastery
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-cream)] dark:bg-[var(--pn-surface-subtle)] p-6 space-y-3"
              >
                <span className="inline-flex px-2.5 py-1 rounded-lg bg-[var(--pn-sky)] text-[#2563EB] dark:text-[#7CAEFF] font-mono text-xs font-bold tabular-nums">
                  Step {item.step}
                </span>
                <h3 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                  {item.title}
                </h3>
                <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* E. Student and Teacher Sections */}
      <section className="py-16 sm:py-20 bg-[var(--pn-bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* For Students */}
          <div
            id="for-students"
            className="rounded-3xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-7 sm:p-9 shadow-[var(--pn-shadow-sm)] space-y-5"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--pn-sky)] text-[#2563EB] dark:text-[#7CAEFF] text-xs font-semibold">
              <GraduationCap className="w-4 h-4" />
              <span>For Students</span>
            </div>
            <h3 className="text-2xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              A personal academic assistant built for clarity
            </h3>
            <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
              See exactly where you stand on every concept, watch only the lecture clips you need, and build lasting understanding without guesswork.
            </p>
            <ul className="space-y-2.5 text-sm text-[var(--pn-text)]">
              {[
                'Interactive prerequisite Knowledge Map colored by real-time mastery',
                'Distraction-free MCQ assessments with post-submission explanations',
                'Voice Practice Studio that separates academic accuracy from fluency',
                'Mistake Bank with Comeback XP and spaced-repetition revision reminders',
                'Dynamic Weak, Strong, and Combined markdown study sheets',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0 mt-1" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <PrimaryButton onClick={() => onGoToAuth('register')} rightIcon={<ArrowRight className="w-4 h-4" />}>
                Start as a Student
              </PrimaryButton>
            </div>
          </div>

          {/* For Teachers */}
          <div
            id="for-teachers"
            className="rounded-3xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-7 sm:p-9 shadow-[var(--pn-shadow-sm)] space-y-5"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--pn-mint)] text-[#12784E] dark:text-[#4ADE80] text-xs font-semibold">
              <BookOpen className="w-4 h-4" />
              <span>For Teachers</span>
            </div>
            <h3 className="text-2xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              Actionable insight into every learner and bottleneck
            </h3>
            <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
              Monitor class-wide mastery gaps, validate prerequisite edges, review flagged voice explanations, and send targeted guidance in seconds.
            </p>
            <ul className="space-y-2.5 text-sm text-[var(--pn-text)]">
              {[
                'Inspect individual student concept mastery and unresolved mistakes',
                'Spot class-wide bottlenecks and broadcast guidance to struggling learners',
                'Review low-confidence ASR voice responses and override academic scores',
                'Calibrate and validate prerequisite graph weights',
                'Export anonymized learner-concept research logs in CSV or JSON',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#3B82F6] shrink-0 mt-1" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <SecondaryButton onClick={() => onGoToAuth('login')} rightIcon={<ArrowRight className="w-4 h-4" />}>
                Open Teacher Portal
              </SecondaryButton>
            </div>
          </div>
        </div>
      </section>

      {/* F. Final CTA */}
      <section className="py-16 sm:py-20 bg-[var(--pn-cream)] border-t border-[var(--pn-border)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <h2 className="text-3xl sm:text-4xl font-extrabold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Your next level of learning starts here.
          </h2>
          <p className="text-base text-[var(--pn-text-secondary)] max-w-xl mx-auto">
            Create a student or instructor account, or explore the live adaptive platform immediately with a one-click demo session.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <PrimaryButton size="lg" onClick={() => onGoToAuth('register')} rightIcon={<ArrowRight className="w-4 h-4" />}>
              Start Learning
            </PrimaryButton>
            <SecondaryButton size="lg" onClick={() => onGoToAuth('login')}>
              Sign In to Workspace
            </SecondaryButton>
          </div>
        </div>
      </section>

      {/* G. Footer */}
      <footer className="border-t border-[var(--pn-border)] bg-[var(--pn-surface)] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--pn-text-secondary)]">
          <BrandLogo size="sm" />
          <div className="flex flex-wrap items-center gap-6 font-medium">
            <a href="#home" className="hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)]">About</a>
            <a href="#features" className="hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)]">Features</a>
            <button
              type="button"
              onClick={() => onGoToAuth('login')}
              className="hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)]"
            >
              Login
            </button>
            <a href="mailto:support@prayasnex.edu" className="hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)]">
              Contact
            </a>
          </div>
          <div>© {new Date().getFullYear()} PrayasNex. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
};
