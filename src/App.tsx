import { EventGallery } from "@/components/EventGallery";
import { EventOverview } from "@/components/EventOverview";
import { Events } from "@/components/Events";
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
import { AuthModal } from "@/components/AuthModal";
import { AuthProvider } from "@/context/AuthProvider";
import { useAuth } from "@/context/auth";

function AppContent() {
  const { authOpen } = useAuth();

  return (
    <>
      <Loader />
      <Grain />
      <SideNav />

      <main>
        <TopBar />
        <Hero />
        <EventOverview />
        <Marquee />
        <Events />
        <EventGallery />
        <Rules />
        <Passes />
        <Timeline />
      </main>

      <Footer />

      {authOpen && <AuthModal />}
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
