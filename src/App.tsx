import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Footer, Navigation } from "./components/Chrome";
import {
  AboutPage, ArchivePage, CategoryPage, EditionPage, HomePage, NotFoundPage,
} from "./pages/Pages";

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <a className="skip-link" href="#main">Skip to content</a>
      <Navigation />
      <main id="main" className="main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/category/:category" element={<CategoryPage />} />
          <Route path="/edition/:date" element={<EditionPage />} />
          <Route path="/archive" element={<ArchivePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </BrowserRouter>
  );
}
