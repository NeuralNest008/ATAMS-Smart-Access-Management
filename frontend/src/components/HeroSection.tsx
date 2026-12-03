import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Camera,
  History,
  Mail,
  ScanFace,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTypewriter } from '../hooks/useTypewriter';
import type { ATAMSFeature, DashboardSection } from '../types/atams';

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260601_110537_3a579fa0-7bbc-4d94-9d25-0e816c7840f5.mp4';

const TAGLINE_TEXT =
  'Intelligent Recognition. Secure Access. Smarter Protection.';

const SMART_ACCESS_MODULES: {
  title: string;
  targetSection: DashboardSection;
  contextFeature?: ATAMSFeature;
  icon: typeof ScanFace;
}[] = [
  {
    title: 'Face Recognition',
    targetSection: 'live-monitoring',
    contextFeature: 'Face Recognition',
    icon: ScanFace,
  },
  {
    title: 'Live Monitoring',
    targetSection: 'live-monitoring',
    contextFeature: 'Live Monitoring',
    icon: Camera,
  },
  {
    title: 'User Registration',
    targetSection: 'users',
    contextFeature: 'User Registration',
    icon: UserPlus,
  },
  {
    title: 'Manage Users',
    targetSection: 'users',
    icon: Users,
  },
  {
    title: 'Security Alerts',
    targetSection: 'security-alerts',
    contextFeature: 'Security Alerts',
    icon: ShieldAlert,
  },
  {
    title: 'Access History',
    targetSection: 'access-history',
    contextFeature: 'Access History',
    icon: History,
  },
  {
    title: 'Email Notifications',
    targetSection: 'security-alerts',
    contextFeature: 'Email Notifications',
    icon: Mail,
  },
];

interface HeroSectionProps {
  onOpenModule: (
    section: DashboardSection,
    contextFeature?: ATAMSFeature
  ) => void;
}

export function HeroSection({ onOpenModule }: HeroSectionProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prevMouseXRef = useRef<number | null>(null);
  const targetTimeRef = useRef<number>(0);
  const [videoReady, setVideoReady] = useState(false);

  const { displayed, done } = useTypewriter(TAGLINE_TEXT, 32, 350);

  // Preserve original desktop mouse-scrubbing & mobile autoplay behavior
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const applySeek = () => {
      if (
        window.innerWidth >= 1024 &&
        !video.seeking &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        const clamped = Math.max(
          0,
          Math.min(video.duration, targetTimeRef.current)
        );
        if (Math.abs(video.currentTime - clamped) > 0.01) {
          video.currentTime = clamped;
        }
      }
    };

    const handleLoadedMetadata = () => {
      setVideoReady(true);
      if (Number.isFinite(video.currentTime)) {
        targetTimeRef.current = video.currentTime;
      }
      if (window.innerWidth < 1024) {
        video.loop = true;
        video.autoplay = true;
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Autoplay rejected safely on restricted mobile browsers
          });
        }
      } else {
        video.pause();
        video.loop = false;
      }
    };

    const handleSeeked = () => {
      if (
        window.innerWidth >= 1024 &&
        Number.isFinite(video.duration) &&
        video.duration > 0 &&
        Math.abs(video.currentTime - targetTimeRef.current) > 0.04
      ) {
        applySeek();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (window.innerWidth < 1024) return;
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;

      if (prevMouseXRef.current === null) {
        prevMouseXRef.current = e.clientX;
        return;
      }

      const delta = e.clientX - prevMouseXRef.current;
      prevMouseXRef.current = e.clientX;

      const timeDelta = (delta / window.innerWidth) * 0.8 * video.duration;
      const nextTarget = Math.max(
        0,
        Math.min(video.duration, targetTimeRef.current + timeDelta)
      );
      targetTimeRef.current = nextTarget;

      if (!video.seeking) {
        video.currentTime = nextTarget;
      }
    };

    const handleMouseLeave = () => {
      prevMouseXRef.current = null;
    };

    const syncPlaybackMode = () => {
      if (window.innerWidth < 1024) {
        prevMouseXRef.current = null;
        video.loop = true;
        video.autoplay = true;
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Autoplay rejected safely
          });
        }
      } else {
        video.loop = false;
        video.autoplay = false;
        video.pause();
        if (Number.isFinite(video.currentTime)) {
          targetTimeRef.current = video.currentTime;
        }
      }
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('seeked', handleSeeked);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('resize', syncPlaybackMode);

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    } else {
      syncPlaybackMode();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('seeked', handleSeeked);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('resize', syncPlaybackMode);
    };
  }, []);

  return (
    <section className="relative bg-[#08101E] text-white font-sans selection:bg-sky-500/30 selection:text-white antialiased overflow-x-hidden flex flex-col lg:block lg:min-h-screen">
      {/* Original Animated Background Video Container */}
      <div className="order-last lg:order-none relative lg:absolute lg:inset-0 lg:z-0 overflow-hidden pointer-events-none w-full aspect-square md:aspect-video lg:aspect-auto lg:h-full bg-[#08101E]">
        <video
          ref={videoRef}
          muted
          playsInline
          preload="auto"
          src={HERO_VIDEO_URL}
          className={`w-full h-full object-cover object-right lg:object-[78%_bottom] brightness-105 contrast-110 transition-opacity duration-500 ${
            videoReady ? 'opacity-100' : 'opacity-90'
          }`}
        />

        {/* Subtle Dark Navy Overlay: keeps background darker on the left for text while highlighting the right-side human figure */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#070E1B]/45 lg:bg-gradient-to-r lg:from-[#070E1B]/88 lg:via-[#070E1B]/60 lg:to-[#070E1B]/18"
        />
        <div
          aria-hidden="true"
          className="hidden lg:block absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 77% 55%, rgba(56, 189, 248, 0.16), transparent 44%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#070E1B]/65 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070E1B]/65 to-transparent"
        />
      </div>

      {/* Hero Foreground Content Layer */}
      <div className="relative z-10 flex flex-col order-first lg:order-none w-full bg-[#08101E] lg:bg-transparent pb-8 lg:pb-0 lg:min-h-screen">
        <main
          id="atams-hero"
          className="w-full max-w-7xl mx-auto px-6 py-10 pt-28 lg:pt-28 flex-1 flex flex-col justify-center"
        >
          <div className="max-w-2xl">
            {/* Refined Main Heading */}
            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="text-2xl sm:text-3xl lg:text-[38px] font-semibold tracking-tight text-white leading-[1.18] mb-3"
            >
              Biometric Access Control / AI-Powered Recognition
            </motion.h1>

            {/* Refined Smaller Tagline */}
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-base sm:text-lg lg:text-xl font-normal text-slate-200/90 leading-relaxed mb-10 min-h-[1.75em]"
            >
              {displayed}
              {!done && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[0.95em] bg-sky-400 ml-1 align-middle animate-blink"
                />
              )}
            </motion.p>

            {/* SMART ACCESS CONTROL MODULES */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              <h2 className="text-[11px] font-semibold tracking-[0.16em] uppercase text-sky-400/90 mb-3.5">
                SMART ACCESS CONTROL MODULES
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {SMART_ACCESS_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.title}
                      type="button"
                      onClick={() =>
                        onOpenModule(mod.targetSection, mod.contextFeature)
                      }
                      className="group flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl bg-[#0B162C]/70 hover:bg-[#112242]/90 backdrop-blur-md border border-white/15 hover:border-sky-400/50 text-left transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/10 text-sky-400 group-hover:bg-sky-500 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" strokeWidth={1.8} />
                        </div>
                        <span className="text-xs sm:text-[13px] font-medium text-white truncate">
                          {mod.title}
                        </span>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-300 transition-colors shrink-0" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </main>
      </div>
    </section>
  );
}
