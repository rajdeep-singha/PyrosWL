import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { Home, DownloadPage, InvitePage } from "@/pages";

// The docs and the fonts of their equations load only when someone opens them.
const DocsPage = lazy(() => import("@/pages/DocsPage").then((m) => ({ default: m.DocsPage })));

// The visitor counter's script exists only on Vercel; anywhere else it's an error on every page.
const hosted = /(^|\.)getpyros\.com$|\.vercel\.app$/.test(location.hostname);

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    else document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);
  const docs = <Suspense fallback={<div className="waiting" />}><DocsPage /></Suspense>;
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/docs" element={docs} />
        <Route path="/docs/:page" element={docs} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="/invite" element={<InvitePage />} />
        <Route path="*" element={<Home />} />
      </Routes>
      {hosted && <Analytics />}
    </>
  );
}
