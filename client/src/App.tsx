import { useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { Home, DocsPage, DownloadPage } from "@/pages";

// The visitor counter's script exists only on Vercel; anywhere else it's an error on every page.
const hosted = /(^|\.)getpyros\.com$|\.vercel\.app$/.test(location.hostname);

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    else document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="*" element={<Home />} />
      </Routes>
      {hosted && <Analytics />}
    </>
  );
}
