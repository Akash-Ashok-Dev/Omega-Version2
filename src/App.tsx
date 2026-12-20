import { EventGallery } from "@/components/EventGallery";
import { Events } from "@/components/Events";
import { FAQ } from "@/components/FAQ";
import { Footer } from "@/components/Footer";
import { Grain } from "@/components/Grain";
import { Hero } from "@/components/Hero";
import { Loader } from "@/components/Loader";
import { Marquee } from "@/components/Marquee";
import { Passes } from "@/components/Passes";
import { Rules } from "@/components/Rules";
import { Timeline } from "@/components/Timeline";
import { SideNav } from "@/components/SideNav";
import { TopBar } from "@/components/TopBar";
import { AmbassadorModal } from "@/components/AmbassadorModal";
import { AuthModal } from "@/components/AuthModal";
import { AuthProvider } from "@/context/AuthProvider";
import { useAuth } from "@/context/auth";

function AppContent() {
  const { authOpen, ambassadorOpen } = useAuth();

  return (
    <>
      <Loader />
      <Grain />
      <SideNav />

      <main>
        <TopBar />
        <Hero />
        <Marquee />
        <Events />
        <EventGallery />
        <Rules />
        <Passes />
        <Timeline />
        <FAQ />
      </main>

      <Footer />

      {authOpen && <AuthModal />}
      {ambassadorOpen && <AmbassadorModal />}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
