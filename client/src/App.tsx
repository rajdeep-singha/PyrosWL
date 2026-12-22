import { useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { Navbar, Footer, theme, globalStyles } from "@/components";
import { Home, DocsPage, DownloadPage } from "@/pages";

function Docs() {
  return (
    <div style={{ background: theme.colors.bg, color: theme.colors.textPrimary, minHeight: "100vh", fontFamily: theme.fonts.sans }}>
      <style>{globalStyles}</style>
      <Navbar />
      <DocsPage />
      <Footer />
    </div>
  );
}

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/docs" element={<Docs />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="*" element={<Home />} />
      </Routes>
      <Analytics />
    </>
  );
}
