import { DARK_CSS } from "@/lib/darkTheme";
import VersionCheck from "@/components/VersionCheck";
import Heartbeat from "@/components/Heartbeat";
import AppChrome from "@/components/AppChrome";
import ChristmasMode from "@/components/ChristmasMode";
import PrivacyNotice from "@/components/PrivacyNotice";
import { BRAND_CSS } from "@/lib/brandTheme";

export const metadata = { title: "FantaSoccorritore (beta)" };
export const viewport = { width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover", themeColor: "#13294B" };

// La scelta chiaro/scuro resta salvata su questo dispositivo e si applica prima di disegnare la pagina
const THEME_BOOT = `try{if(localStorage.getItem('fs-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: BRAND_CSS }} />
        <style dangerouslySetInnerHTML={{ __html: DARK_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body style={{ margin: 0 }}><Heartbeat /><VersionCheck />{children}<AppChrome /><ChristmasMode /><PrivacyNotice /></body>
    </html>
  );
}
