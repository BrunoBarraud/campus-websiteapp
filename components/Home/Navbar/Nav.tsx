"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect } from "react";
import { useSchool } from "@/app/lib/contexts/ThemeProvider";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import NotificationBell from "@/components/notifications/NotificationBell";

const LoadingNav = () => (
  <nav className="sticky top-0 left-0 w-full h-16 bg-white/80 backdrop-blur-sm border-b border-gray-200 z-[60]">
    <div className="w-full px-4 sm:px-6 h-full flex items-center justify-between">
      <div className="flex items-center">
        <div className="h-8 w-8 rounded-full bg-gray-200 animate-pulse" />
        <span className="ml-2 text-lg font-bold text-gray-900">
          Campus Virtual
        </span>
      </div>
    </div>
  </nav>
);

const Nav = () => {
  const [mounted, setMounted] = useState(false);
  const { school } = useSchool();
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  const { status } = useSession();
  const pathname = usePathname();
  // La campanita solo dentro del campus y con sesión iniciada
  const showBell = status === "authenticated" && !pathname?.startsWith("/campus/auth");

  // Mount effect - SIEMPRE se ejecuta
  useEffect(() => {
    setMounted(true);
    if (school) {
      setLogoSrc(school.logoUrl || "/images/logo-velez.png");
    }
  }, [school]);

  // Si no está montado, mostrar loading nav
  if (!mounted || !school) {
    return <LoadingNav />;
  }

  return (
    <nav 
      className={`sticky top-0 transition-all duration-200 h-16 z-[60] ${school.id === 'velez' ? 'shadow-lg' : 'shadow-sm border-b border-gray-100'}`}
      style={{ backgroundColor: school.navBg || '#ffffff' }}
    >
      <div className="flex items-center h-full justify-between w-full px-4 sm:px-6">
        {/* Logo and Title */}
        <div className="flex items-center space-x-1 sm:space-x-2">
          <Link href="/campus/dashboard" className="flex items-center group">
            <div className="w-12 h-12 flex justify-center items-center">
              <Image
                src={logoSrc || ""}
                alt={`Logo ${school.name}`}
                width={40}
                height={40}
                className="w-10 h-10 object-contain transition-all duration-300 group-hover:scale-110 cursor-pointer filter drop-shadow-sm group-hover:drop-shadow-lg"
                onError={() => {}}
              />
            </div>
          </Link>

          {/* Estilo especial para "Campus Virtual" con colores específicos */}
          <div className="flex items-center space-x-0.5 sm:space-x-1">
            <span 
              className="text-base sm:text-lg uppercase font-bold px-1 sm:px-2 py-0.5 rounded-lg shadow-md"
              style={{ 
                backgroundColor: school.id === 'velez' ? '#fbbf24' : 'var(--primary)', 
                color: school.id === 'velez' ? '#4c0519' : 'var(--primary-foreground)' 
              }}
            >
              Campus
            </span>
            <span 
              className="text-base sm:text-lg uppercase font-bold px-1 sm:px-2 py-0.5 rounded-lg shadow-md"
              style={{ 
                color: school.id === 'velez' ? '#fbbf24' : 'var(--primary)',
                backgroundColor: school.id === 'velez' ? '#4c0519' : 'transparent',
                border: school.id === 'velez' ? 'none' : '1px solid var(--primary)'
              }}
            >
              Virtual
            </span>
          </div>
        </div>

        {showBell && <NotificationBell onDark={(school.navBg ?? "#ffffff").toLowerCase() !== "#ffffff"} />}
      </div>
    </nav>
  );
};

export default Nav;
