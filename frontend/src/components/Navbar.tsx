import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ScanFace } from 'lucide-react';
import type { DashboardSection } from '../types/atams';

interface NavbarProps {
  currentView: 'hero' | 'dashboard';
  activeSection: DashboardSection;
  onNavigateHero: () => void;
  onNavigateDashboard: (section: DashboardSection) => void;
}

const NAV_ITEMS: { label: string; section: DashboardSection }[] = [
  { label: 'Overview', section: 'overview' },
  { label: 'Live Monitoring', section: 'live-monitoring' },
  { label: 'Users', section: 'users' },
  { label: 'Security Alerts', section: 'security-alerts' },
  { label: 'Access History', section: 'access-history' },
];

export function Navbar({
  currentView,
  activeSection,
  onNavigateHero,
  onNavigateDashboard,
}: NavbarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 16);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileMenuOpen]);

  const handleSelectNav = (section: DashboardSection) => {
    setIsMobileMenuOpen(false);
    onNavigateDashboard(section);
  };

  const handleLogoClick = () => {
    setIsMobileMenuOpen(false);
    onNavigateHero();
  };

  const isHero = currentView === 'hero';

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isHero
            ? isScrolled
              ? 'bg-[#070E1B]/80 backdrop-blur-md border-b border-white/10'
              : 'bg-transparent border-b border-transparent'
            : 'bg-[#0B0F16]/95 backdrop-blur-md border-b border-[#263244]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between gap-6">
          {/* Left: ATAMS Logo */}
          <button
            type="button"
            onClick={handleLogoClick}
            className={`flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 rounded-lg py-1 pr-2 cursor-pointer shrink-0 ${
              isHero
                ? 'focus-visible:ring-[#0284C7]'
                : 'focus-visible:ring-[#3B82F6]'
            }`}
            aria-label="ATAMS Home"
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-sm transition-colors duration-200 ${
                isHero
                  ? 'bg-white/10 border border-white/15 text-sky-400 group-hover:bg-sky-500 group-hover:text-white'
                  : 'bg-[#151D29] border border-[#263244] text-[#22D3EE] group-hover:bg-[#3B82F6] group-hover:text-[#F5F7FA] group-hover:border-[#3B82F6]'
              }`}
            >
              <ScanFace className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div className="flex flex-col">
              <span
                className={`text-base font-semibold tracking-tight leading-none whitespace-nowrap ${
                  isHero ? 'text-white' : 'text-[#F5F7FA]'
                }`}
              >
                ATAMS
              </span>
              <span
                className={`text-[10px] font-medium tracking-[0.14em] uppercase mt-1 whitespace-nowrap ${
                  isHero ? 'text-slate-300' : 'text-[#A5B0BF]'
                }`}
              >
                SMART ACCESS MANAGEMENT
              </span>
            </div>
          </button>

          {/* Center: Desktop Navigation (Dashboard view only) */}
          {!isHero && (
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-7"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.section;
                return (
                  <button
                    key={item.section}
                    type="button"
                    onClick={() => handleSelectNav(item.section)}
                    className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] rounded ${
                      isActive
                        ? 'text-[#22D3EE]'
                        : 'text-[#A5B0BF] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: OPEN DASHBOARD (+ Mobile Hamburger on Dashboard view) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectNav('overview')}
              className={`${
                isHero ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center justify-center px-4 py-2.5 text-xs font-semibold tracking-wider uppercase rounded-lg transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 ${
                isHero
                  ? 'bg-white/10 hover:bg-[#0284C7] text-white border border-white/20 hover:border-[#0284C7] backdrop-blur-md focus-visible:ring-[#0284C7] focus-visible:ring-offset-2'
                  : 'bg-[#3B82F6] hover:bg-[#2563EB] text-[#F5F7FA] border border-[#3B82F6] active:scale-[0.98] focus-visible:ring-[#22D3EE]'
              }`}
            >
              OPEN DASHBOARD
            </button>

            {!isHero && (
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-expanded={isMobileMenuOpen}
                aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="lg:hidden relative w-11 h-11 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-[#263244] bg-[#111722] text-[#F5F7FA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              >
                <motion.span
                  animate={
                    isMobileMenuOpen
                      ? { rotate: 45, y: 7 }
                      : { rotate: 0, y: 0 }
                  }
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="w-5 h-[2px] bg-[#F5F7FA] rounded-full block origin-center"
                />
                <motion.span
                  animate={
                    isMobileMenuOpen
                      ? { opacity: 0, scaleX: 0 }
                      : { opacity: 1, scaleX: 1 }
                  }
                  transition={{ duration: 0.16, ease: 'easeInOut' }}
                  className="w-5 h-[2px] bg-[#F5F7FA] rounded-full block"
                />
                <motion.span
                  animate={
                    isMobileMenuOpen
                      ? { rotate: -45, y: -7 }
                      : { rotate: 0, y: 0 }
                  }
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="w-5 h-[2px] bg-[#F5F7FA] rounded-full block origin-center"
                />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Full-Screen Overlay (Dashboard view) */}
      <AnimatePresence>
        {!isHero && isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-40 lg:hidden bg-[#080B10]/95 backdrop-blur-xl flex flex-col justify-between pt-28 pb-10 px-6"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleLogoClick}
                className="text-left py-3.5 px-4 rounded-xl text-2xl font-medium tracking-tight text-[#A5B0BF] hover:bg-[#111722] hover:text-[#F5F7FA] transition-colors cursor-pointer"
              >
                Home
              </button>
              {NAV_ITEMS.map((item, idx) => {
                const isActive = activeSection === item.section;
                return (
                  <motion.button
                    key={item.section}
                    type="button"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * (idx + 1), duration: 0.2 }}
                    onClick={() => handleSelectNav(item.section)}
                    className={`text-left py-3.5 px-4 rounded-xl text-2xl font-medium tracking-tight transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#22D3EE] bg-[#111722] border border-[#263244]'
                        : 'text-[#F5F7FA] hover:bg-[#111722]'
                    }`}
                  >
                    {item.label}
                  </motion.button>
                );
              })}
            </nav>

            <div className="pt-6 border-t border-[#263244] flex flex-col gap-3">
              <button
                type="button"
                onClick={() => handleSelectNav('overview')}
                className="w-full py-3.5 px-6 rounded-xl bg-[#3B82F6] text-[#F5F7FA] text-sm font-semibold tracking-wider uppercase text-center hover:bg-[#2563EB] transition-colors cursor-pointer"
              >
                OPEN DASHBOARD
              </button>
              <p className="text-xs text-[#A5B0BF] text-center">
                ATAMS · AI-Powered Smart Access Management System
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
