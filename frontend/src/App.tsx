/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AtamsDashboard } from './components/AtamsDashboard';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import type { ATAMSFeature, DashboardSection } from './types/atams';

const VALID_SECTIONS: DashboardSection[] = [
  'overview',
  'live-monitoring',
  'users',
  'security-alerts',
  'access-history',
  'integration',
];

function parseHashRoute(): {
  view: 'hero' | 'dashboard';
  section: DashboardSection;
} {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('dashboard')) {
    const parts = hash.split('/');
    const maybeSection = parts[1] as DashboardSection | undefined;
    if (maybeSection && VALID_SECTIONS.includes(maybeSection)) {
      return { view: 'dashboard', section: maybeSection };
    }
    return { view: 'dashboard', section: 'overview' };
  }
  return { view: 'hero', section: 'overview' };
}

export default function App() {
  const initialRoute = parseHashRoute();
  const [currentView, setCurrentView] = useState<'hero' | 'dashboard'>(
    initialRoute.view
  );
  const [activeSection, setActiveSection] = useState<DashboardSection>(
    initialRoute.section
  );
  const [dashboardContext, setDashboardContext] = useState<ATAMSFeature[]>([]);

  useEffect(() => {
    const handleHashChange = () => {
      const next = parseHashRoute();
      setCurrentView(next.view);
      setActiveSection(next.section);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateToHero = () => {
    window.location.hash = '';
    setCurrentView('hero');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToDashboard = (
    section: DashboardSection = 'overview',
    contextFeatures?: ATAMSFeature[]
  ) => {
    if (contextFeatures !== undefined) {
      setDashboardContext(contextFeatures);
    }
    window.location.hash = `#/dashboard/${section}`;
    setActiveSection(section);
    setCurrentView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenModule = (
    section: DashboardSection,
    contextFeature?: ATAMSFeature
  ) => {
    navigateToDashboard(section, contextFeature ? [contextFeature] : []);
  };

  return (
    <div
      className={`min-h-screen font-sans antialiased ${
        currentView === 'dashboard'
          ? 'bg-[#080B10] text-[#F5F7FA] [color-scheme:dark]'
          : 'bg-white text-neutral-900'
      }`}
    >
      <Navbar
        currentView={currentView}
        activeSection={activeSection}
        onNavigateHero={navigateToHero}
        onNavigateDashboard={(section) => navigateToDashboard(section)}
      />

      {currentView === 'hero' ? (
        <HeroSection onOpenModule={handleOpenModule} />
      ) : (
        <AtamsDashboard
          activeSection={activeSection}
          selectedFeaturesContext={dashboardContext}
          onChangeSection={(section) => navigateToDashboard(section)}
          onClearContext={() => setDashboardContext([])}
          onBackToHero={navigateToHero}
        />
      )}
    </div>
  );
}
